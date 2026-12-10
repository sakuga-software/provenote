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

    private func call(_ function: String, _ arguments: [Any]) throws -> String {
        try queue.sync {
            let context = try loadContext()
            lastError = nil
            let result = context.objectForKeyedSubscript("Provenote")?
                .objectForKeyedSubscript(function)?
                .call(withArguments: arguments)
            if let lastError { throw CoreError.script(lastError) }
            guard let json = result?.toString() else { throw CoreError.script("Réponse vide du moteur") }
            return json
        }
    }

    func audit(_ data: Data) throws -> AuditReport {
        let json = try call("auditBase64", [data.base64EncodedString()])
        return try JSONDecoder().decode(AuditReport.self, from: Data(json.utf8))
    }

    func clean(_ data: Data, mode: CleanMode, removeSoftware: Bool) throws -> (Data, CleanOutput) {
        let json = try call("cleanBase64", [data.base64EncodedString(), mode.rawValue, removeSoftware])
        let output = try JSONDecoder().decode(CleanOutput.self, from: Data(json.utf8))
        guard let bytes = Data(base64Encoded: output.bytes) else { throw CoreError.script("Copie illisible") }
        return (bytes, output)
    }
}
