import AppKit
import Foundation
import Observation

@Observable
final class FileItem: Identifiable {
    let id = UUID()
    let url: URL
    var report: AuditReport?
    var error: String?
    var include = true
    var acknowledged = false
    var output: CleanOutput?
    var outputURL: URL?

    init(url: URL) {
        self.url = url
    }

    var name: String { url.lastPathComponent }
    var isGenerative: Bool { report?.verdict == .generative }
}

@Observable
final class AppModel {
    var items: [FileItem] = []
    var selection: FileItem.ID?
    var mode: CleanMode = .targeted
    var busy = false
    var lastMessage: String?

    var removeSoftware: Bool = UserDefaults.standard.object(forKey: "removeSoftware") as? Bool ?? false {
        didSet {
            UserDefaults.standard.set(removeSoftware, forKey: "removeSoftware")
            for item in items where item.output == nil { audit(item) }
        }
    }

    var selected: FileItem? { items.first { $0.id == selection } }

    static let extensions: Set<String> = ["jpg", "jpeg", "png", "webp", "heic", "heif"]

    func add(_ urls: [URL]) {
        let files = urls.flatMap(expand).filter { url in !items.contains { $0.url == url } }
        let newItems = files.map(FileItem.init)
        items.append(contentsOf: newItems)
        if selection == nil { selection = newItems.first?.id }
        newItems.forEach(audit)
    }

    private func audit(_ item: FileItem) {
        let removeSoftware = self.removeSoftware
        Task.detached(priority: .userInitiated) {
            do {
                let data = try Data(contentsOf: item.url)
                let report = try CoreEngine.shared.audit(data, removeSoftware: removeSoftware)
                await MainActor.run {
                    item.report = report
                    item.include = report.needsTargetedClean
                }
            } catch {
                await MainActor.run { item.error = error.localizedDescription }
            }
        }
    }

    private func expand(_ url: URL) -> [URL] {
        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory) else { return [] }
        if !isDirectory.boolValue {
            return Self.extensions.contains(url.pathExtension.lowercased()) ? [url] : []
        }
        let enumerator = FileManager.default.enumerator(at: url, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])
        return (enumerator?.allObjects as? [URL] ?? [])
            .filter { Self.extensions.contains($0.pathExtension.lowercased()) }
            .sorted { $0.path < $1.path }
    }

    func isEligible(_ item: FileItem) -> Bool {
        guard let report = item.report, item.include, item.output == nil else { return false }
        if item.isGenerative && !item.acknowledged { return false }
        return mode == .all || report.needsTargetedClean
    }

    var eligible: [FileItem] { items.filter(isEligible) }

    func count(_ verdict: Verdict) -> Int { items.filter { $0.report?.verdict == verdict }.count }

    func remove(_ item: FileItem) {
        items.removeAll { $0.id == item.id }
        if selection == item.id { selection = items.first?.id }
    }

    /// Writes each copy next to its original with a `-provenote` suffix. The original file never changes.
    func cleanEligible() {
        let targets = eligible
        guard !targets.isEmpty else { return }
        busy = true
        let mode = self.mode
        let removeSoftware = self.removeSoftware
        Task.detached(priority: .userInitiated) {
            var written: [URL] = []
            var failures: [String] = []
            for item in targets {
                do {
                    let data = try Data(contentsOf: item.url)
                    let (bytes, output) = try CoreEngine.shared.clean(data, mode: mode, removeSoftware: removeSoftware)
                    let destination = Self.copyURL(for: item.url)
                    try bytes.write(to: destination, options: .withoutOverwriting)
                    written.append(destination)
                    await MainActor.run {
                        item.output = output
                        item.outputURL = destination
                    }
                } catch {
                    failures.append("\(item.name) : \(error.localizedDescription)")
                }
            }
            let writtenCopies = written
            let failureLines = failures
            await MainActor.run {
                self.busy = false
                self.lastMessage = failureLines.isEmpty
                    ? "\(writtenCopies.count) copie\(writtenCopies.count > 1 ? "s" : "") écrite\(writtenCopies.count > 1 ? "s" : "") à côté des originaux."
                    : failureLines.joined(separator: "\n")
                if !writtenCopies.isEmpty { NSWorkspace.shared.activateFileViewerSelecting(writtenCopies) }
            }
        }
    }

    static func copyURL(for url: URL) -> URL {
        let directory = url.deletingLastPathComponent()
        let stem = url.deletingPathExtension().lastPathComponent
        let ext = url.pathExtension
        var candidate = directory.appendingPathComponent("\(stem)-provenote").appendingPathExtension(ext)
        var n = 2
        while FileManager.default.fileExists(atPath: candidate.path) {
            candidate = directory.appendingPathComponent("\(stem)-provenote-\(n)").appendingPathExtension(ext)
            n += 1
        }
        return candidate
    }
}
