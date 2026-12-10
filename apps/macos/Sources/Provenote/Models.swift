import Foundation

enum CleanMode: String, Codable, CaseIterable, Identifiable {
    case targeted
    case all

    var id: String { rawValue }
    var label: String { self == .targeted ? "Mention IA seulement" : "Toutes les infos" }
}

enum Severity: String, Codable {
    case aiLabel = "ai-label"
    case provenance
    case info
}

enum Verdict: String, Codable {
    case clean
    case provenance
    case aiLabel = "ai-label"
    case generative
}

struct Finding: Codable, Hashable {
    let kind: String
    let severity: Severity
    let generative: Bool
    let location: String
    let title: String
    let detail: String
    let tool: String?
    let removedBy: [CleanMode]
}

struct Block: Codable, Hashable {
    let label: String
    let size: Int
    let role: String
    let flagged: Bool?
    let title: String?
    let about: String?
    let findings: [Int]?
}

struct Credits: Codable, Hashable {
    let copyright: String?
    let author: String?
}

enum CauseLevel: String, Codable, Comparable {
    case generative
    case label
    case provenance

    private var rank: Int { self == .generative ? 0 : self == .label ? 1 : 2 }
    static func < (a: Self, b: Self) -> Bool { a.rank < b.rank }
}

struct Cause: Codable, Hashable, Identifiable {
    let id: String
    let level: CauseLevel
    let short: String
    let title: String
    let explanation: String
    let fix: String?
    let evidence: [String]
    let findings: [Int]
}

struct AuditReport: Codable, Hashable {
    let format: String
    let verdict: Verdict
    let findings: [Finding]
    let imageDigest: String
    let warnings: [String]
    let layout: [Block]
    let causes: [Cause]
    let credits: Credits

    var needsTargetedClean: Bool { findings.contains { $0.removedBy.contains(.targeted) } }
}

struct CleanOutput: Codable {
    let mode: CleanMode
    let removed: [Finding]
    let kept: [Finding]
    let before: AuditReport
    let after: AuditReport
    let imageDataIdentical: Bool
}
