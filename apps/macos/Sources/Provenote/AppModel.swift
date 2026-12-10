import AppKit
import UniformTypeIdentifiers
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
    var mainCause: Cause? { report?.causes.first }
}

struct CauseGroup: Identifiable {
    let cause: Cause
    let items: [FileItem]
    var id: String { cause.id }
}

struct BatchResult {
    let copies: [URL]
    let failures: [String]
    let destination: ExportDestination
}

enum ExportDestination: Equatable {
    /// A `provenote` folder next to each original. Copies keep their names.
    case subfolder
    /// Next to each original, with a `-provenote` suffix.
    case beside
    /// One folder for all copies. Copies keep their names.
    case folder(URL)

    static let subfolderName = "provenote"

    var label: String {
        switch self {
        case .subfolder: return "Dossier « \(Self.subfolderName) » à côté des photos"
        case .beside: return "À côté des originaux (-provenote)"
        case .folder(let url): return url.lastPathComponent
        }
    }

    func copyURL(for url: URL) -> URL {
        let source = url.deletingLastPathComponent()
        let base = url.deletingPathExtension().lastPathComponent
        let (directory, stem): (URL, String) = switch self {
        case .subfolder: (source.appendingPathComponent(Self.subfolderName, isDirectory: true), base)
        case .beside: (source, "\(base)-provenote")
        case .folder(let folder): (folder, folder.standardizedFileURL == source.standardizedFileURL ? "\(base)-provenote" : base)
        }
        let ext = url.pathExtension
        var candidate = directory.appendingPathComponent(stem).appendingPathExtension(ext)
        var n = 2
        while FileManager.default.fileExists(atPath: candidate.path) {
            candidate = directory.appendingPathComponent("\(stem)-\(n)").appendingPathExtension(ext)
            n += 1
        }
        return candidate
    }

    fileprivate var stored: String {
        switch self {
        case .subfolder: return "subfolder"
        case .beside: return "beside"
        case .folder(let url): return url.path
        }
    }

    fileprivate init(stored: String?) {
        switch stored {
        case nil, "subfolder": self = .subfolder
        case "beside": self = .beside
        case let path?: self = .folder(URL(fileURLWithPath: path, isDirectory: true))
        }
    }
}

@Observable
final class AppModel {
    static let overviewID = UUID()

    var items: [FileItem] = []
    var selection: UUID? = AppModel.overviewID
    var mode: CleanMode = .targeted
    var busy = false
    var progress = 0
    var lastBatch: BatchResult?
    var confirmingGenerative = false

    var removeSoftware: Bool = UserDefaults.standard.object(forKey: "removeSoftware") as? Bool ?? false {
        didSet {
            UserDefaults.standard.set(removeSoftware, forKey: "removeSoftware")
            for item in items where item.output == nil { audit(item) }
        }
    }

    var destination = ExportDestination(stored: UserDefaults.standard.string(forKey: "exportDestination")) {
        didSet { UserDefaults.standard.set(destination.stored, forKey: "exportDestination") }
    }

    var revealAfterClean: Bool = UserDefaults.standard.object(forKey: "revealAfterClean") as? Bool ?? true {
        didSet { UserDefaults.standard.set(revealAfterClean, forKey: "revealAfterClean") }
    }

    var selected: FileItem? { items.first { $0.id == selection } }
    var showsOverview: Bool { selection == Self.overviewID || selected == nil }

    static let extensions: Set<String> = ["jpg", "jpeg", "png", "webp", "heic", "heif"]

    func add(_ urls: [URL]) {
        let files = urls.flatMap(expand).filter { url in !items.contains { $0.url == url } }
        let newItems = files.map(FileItem.init)
        items.append(contentsOf: newItems)
        selection = items.count == 1 ? items.first?.id : Self.overviewID
        lastBatch = nil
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
            .filter { !$0.deletingPathExtension().lastPathComponent.hasSuffix("-provenote") }
            .sorted { $0.path.localizedStandardCompare($1.path) == .orderedAscending }
    }

    var analyzing: Int { items.filter { $0.report == nil && $0.error == nil }.count }

    /// The item has something to clean in the current mode, and the user did not exclude it.
    func wantsClean(_ item: FileItem) -> Bool {
        guard let report = item.report, item.include, item.output == nil else { return false }
        return mode == .all || report.needsTargetedClean
    }

    func isEligible(_ item: FileItem) -> Bool {
        wantsClean(item) && (!item.isGenerative || item.acknowledged)
    }

    var eligible: [FileItem] { items.filter(isEligible) }
    var wanted: [FileItem] { items.filter(wantsClean) }
    var needsAcknowledgement: [FileItem] { wanted.filter { $0.isGenerative && !$0.acknowledged } }
    var cleaned: [FileItem] { items.filter { $0.output != nil } }

    var causeGroups: [CauseGroup] {
        var order: [String] = []
        var groups: [String: (Cause, [FileItem])] = [:]
        for item in items {
            for cause in item.report?.causes ?? [] {
                if groups[cause.id] == nil {
                    order.append(cause.id)
                    groups[cause.id] = (cause, [])
                }
                groups[cause.id]!.1.append(item)
            }
        }
        return order.map { CauseGroup(cause: groups[$0]!.0, items: groups[$0]!.1) }
            .sorted { ($0.cause.level, -$0.items.count) < ($1.cause.level, -$1.items.count) }
    }

    var withoutCause: [FileItem] { items.filter { $0.report != nil && $0.report!.causes.isEmpty } }

    func acknowledgeAll() {
        for item in items where item.isGenerative { item.acknowledged = true }
    }

    func setAllIncluded(_ include: Bool) {
        for item in items where item.report != nil && item.output == nil {
            item.include = include && (mode == .all || item.report!.needsTargetedClean)
        }
    }

    func remove(_ item: FileItem) {
        items.removeAll { $0.id == item.id }
        if selection == item.id { selection = Self.overviewID }
    }

    func clear() {
        items.removeAll()
        selection = Self.overviewID
        lastBatch = nil
    }

    /// Asks once for the whole batch if some files declare a real generative edit.
    func requestClean() {
        if needsAcknowledgement.isEmpty { cleanEligible() } else { confirmingGenerative = true }
    }

    /// Writes a cleaned copy of each eligible file. The original file never changes.
    func cleanEligible() {
        let targets = eligible
        guard !targets.isEmpty, !busy else { return }
        busy = true
        progress = 0
        let mode = self.mode
        let removeSoftware = self.removeSoftware
        let destination = self.destination
        let reveal = revealAfterClean
        Task.detached(priority: .userInitiated) {
            var written: [URL] = []
            var failures: [String] = []
            for item in targets {
                do {
                    let data = try Data(contentsOf: item.url)
                    let (bytes, output) = try CoreEngine.shared.clean(data, mode: mode, removeSoftware: removeSoftware)
                    let copy = destination.copyURL(for: item.url)
                    try FileManager.default.createDirectory(at: copy.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try bytes.write(to: copy, options: .withoutOverwriting)
                    written.append(copy)
                    await MainActor.run {
                        item.output = output
                        item.outputURL = copy
                        self.progress += 1
                    }
                } catch {
                    failures.append("\(item.name) : \(error.localizedDescription)")
                }
            }
            let result = BatchResult(copies: written, failures: failures, destination: destination)
            await MainActor.run {
                self.busy = false
                self.lastBatch = result
                if reveal && !result.copies.isEmpty { NSWorkspace.shared.activateFileViewerSelecting(result.copies) }
            }
        }
    }

    func openPanel() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = true
        panel.allowedContentTypes = [.jpeg, .png, .webP, .heic, .heif]
        panel.message = "Choisissez des photos ou un dossier"
        if panel.runModal() == .OK { add(panel.urls) }
    }

    func chooseExportFolder() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.prompt = "Choisir"
        panel.message = "Dossier où provenote écrit les copies nettoyées"
        if panel.runModal() == .OK, let url = panel.url { destination = .folder(url) }
    }
}
