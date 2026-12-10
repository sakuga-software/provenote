import Foundation
import JavaScriptCore

enum CoreError: LocalizedError {
    case bundleMissing
    case script(String)

    var errorDescription: String? {
        switch self {
        case .bundleMissing: return "Le moteur provenote-core.js est introuvable."
        case .script(let message): return message
        }
    }
}

/// Runs the shared TypeScript core in JavaScriptCore.
/// A `JSContext` is not thread-safe, so every call goes through one serial queue.
final class CoreEngine: @unchecked Sendable {
    static let shared = CoreEngine()

    private let queue = DispatchQueue(label: "provenote.core")
    private var context: JSContext?
    private var lastError: String?

    private func loadContext() throws -> JSContext {
        if let context { return context }
        guard let url = Self.scriptURL(), let source = try? String(contentsOf: url, encoding: .utf8) else {
            throw CoreError.bundleMissing
        }
        guard let context = JSContext() else { throw CoreError.bundleMissing }
        context.exceptionHandler = { [weak self] _, exception in
            self?.lastError = exception?.toString()
        }
        context.evaluateScript(source)
        if let lastError { throw CoreError.script(lastError) }
        self.context = context
        return context
    }

    private static func scriptURL() -> URL? {
        if let url = Bundle.main.url(forResource: "provenote-core", withExtension: "js") { return url }
        if let path = ProcessInfo.processInfo.environment["PROVENOTE_CORE"] { return URL(fileURLWithPath: path) }
        return nil
    }

    private func function(_ name: String, in context: JSContext) -> JSValue? {
        context.objectForKeyedSubscript("Provenote")?.objectForKeyedSubscript(name)
    }

    private func check() throws {
        if let lastError { throw CoreError.script(lastError) }
    }

    func audit(_ data: Data, removeSoftware: Bool) throws -> AuditReport {
        try queue.sync {
            let context = try loadContext()
            lastError = nil
            let result = function("auditBytes", in: context)?.call(withArguments: [Self.uint8Array(data, in: context), removeSoftware])
            try check()
            guard let json = result?.toString() else { throw CoreError.script("Réponse vide du moteur") }
            return try JSONDecoder().decode(AuditReport.self, from: Data(json.utf8))
        }
    }

    func clean(_ data: Data, mode: CleanMode, removeSoftware: Bool) throws -> (Data, CleanOutput) {
        try queue.sync {
            let context = try loadContext()
            lastError = nil
            let result = function("cleanBytes", in: context)?
                .call(withArguments: [Self.uint8Array(data, in: context), mode.rawValue, removeSoftware])
            try check()
            guard let result, let json = result.objectForKeyedSubscript("json")?.toString(),
                  let bytes = result.objectForKeyedSubscript("bytes"), let copy = Self.data(of: bytes, in: context)
            else { throw CoreError.script("Copie illisible") }
            return (copy, try JSONDecoder().decode(CleanOutput.self, from: Data(json.utf8)))
        }
    }

    /// Copies the file once into memory that JavaScriptCore owns and frees. Base64 strings cost seconds on large photos.
    private static func uint8Array(_ data: Data, in context: JSContext) -> JSValue {
        let count = data.count
        let buffer = UnsafeMutableRawPointer.allocate(byteCount: max(count, 1), alignment: 16)
        data.copyBytes(to: buffer.assumingMemoryBound(to: UInt8.self), count: count)
        var exception: JSValueRef?
        let array = JSObjectMakeTypedArrayWithBytesNoCopy(
            context.jsGlobalContextRef, kJSTypedArrayTypeUint8Array, buffer, count,
            { bytes, _ in bytes?.deallocate() }, nil, &exception
        )
        return JSValue(jsValueRef: array, in: context)
    }

    private static func data(of value: JSValue, in context: JSContext) -> Data? {
        let ctx = context.jsGlobalContextRef
        var exception: JSValueRef?
        guard let object = JSValueToObject(ctx, value.jsValueRef, &exception),
              let base = JSObjectGetTypedArrayBytesPtr(ctx, object, &exception) else { return nil }
        let offset = JSObjectGetTypedArrayByteOffset(ctx, object, &exception)
        let length = JSObjectGetTypedArrayByteLength(ctx, object, &exception)
        return Data(bytes: base.advanced(by: offset), count: length)
    }
}
