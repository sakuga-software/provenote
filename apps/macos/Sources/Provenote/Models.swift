import Foundation

enum CleanMode: String, Codable, CaseIterable, Identifiable {
    case targeted
    case all

    var id: String { rawValue }
    var label: String { self == .targeted ? "Ciblé" : "Tout supprimer" }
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
}

struct AuditReport: Codable, Hashable {
    let format: String
    let verdict: Verdict
    let findings: [Finding]
    let imageDigest: String
    let warnings: [String]
    let layout: [Block]

    var needsTargetedClean: Bool { findings.contains { $0.removedBy.contains(.targeted) } }
}

struct CleanOutput: Codable {
    let bytes: String
    let mode: CleanMode
    let removed: [Finding]
    let kept: [Finding]
    let before: AuditReport
    let after: AuditReport
    let imageDataIdentical: Bool
}
