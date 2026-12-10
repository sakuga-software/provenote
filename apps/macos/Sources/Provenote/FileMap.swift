import SwiftUI

enum BlockFate {
    case kept, removed, partly

    var label: String {
        switch self {
        case .kept: return "Gardé"
        case .removed: return "Retiré"
        case .partly: return "En partie retiré"
        }
    }

    var symbol: String {
        switch self {
        case .kept: return "checkmark.circle"
        case .removed: return "trash"
        case .partly: return "scissors"
        }
    }
}

extension Block {
    func fate(in report: AuditReport, mode: CleanMode) -> BlockFate {
        let related = (findings ?? []).map { report.findings[$0] }
        if related.isEmpty { return .kept }
        let removed = related.filter { $0.removedBy.contains(mode) }.count
        if removed == 0 { return .kept }
        if label == "EXIF" && mode == .all { return .partly }
        return removed == related.count ? .removed : .partly
    }

    func causes(in report: AuditReport) -> [Cause] {
        let mine = Set(findings ?? [])
        return report.causes.filter { !mine.isDisjoint(with: $0.findings) }
    }
}

/// The parts of the file, in file order. Click a part to see what it contains and what the copy keeps.
struct FileMapView: View {
    let report: AuditReport
    @Environment(AppModel.self) private var model
    @State private var open: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Ce que contient le fichier").font(.headline)
            Text("Cliquez sur une partie pour savoir ce qu'elle contient et ce que la copie en garde.")
                .font(.callout)
                .foregroundStyle(.secondary)
            GeometryReader { geometry in
                let layout = report.layout
                let weights = layout.map(weight)
                let sum = weights.reduce(0, +)
                let available = geometry.size.width - CGFloat(layout.count - 1) * 3
                HStack(spacing: 3) {
                    ForEach(Array(layout.enumerated()), id: \.offset) { index, block in
                        let width = available * weights[index] / sum
                        Button {
                            open = index
                        } label: {
                            BlockTile(block: block, width: width, selected: open == index)
                        }
                        .buttonStyle(.plain)
                        .frame(width: width, height: 46)
                        .help(block.title ?? block.label)
                        .popover(isPresented: Binding(get: { open == index }, set: { if !$0 { open = nil } }), arrowEdge: .bottom) {
                            BlockDetail(block: block, report: report, mode: model.mode)
                        }
                    }
                }
            }
            .frame(height: 46)
            Legend()
        }
        .padding(.top, 6)
    }

    private func weight(_ block: Block) -> CGFloat {
        let total = Double(max(1, report.layout.reduce(0) { $0 + $1.size }))
        let base = max(1.0, log10(Double(block.size) + 1))
        return CGFloat(block.role == "image" ? base + 3 + 6 * Double(block.size) / total : base)
    }
}

private struct BlockTile: View {
    let block: Block
    let width: CGFloat
    let selected: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if width > 52 {
                Text(block.role == "image" ? "Photo" : block.label).lineLimit(1)
                Text(formatSize(block.size)).opacity(0.75).lineLimit(1)
            }
        }
        .font(.system(size: 10, weight: .medium))
        .padding(5)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .foregroundStyle(block.flagged == true || block.role == "image" ? .white : .primary)
        .background(fill, in: RoundedRectangle(cornerRadius: 4))
        .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(Color.accentColor, lineWidth: selected ? 2 : 0))
        .contentShape(Rectangle())
    }

    private var fill: Color {
        if block.flagged == true { return Verdict.generative.color }
        if block.role == "image" { return Color(light: 0x2B2D30, dark: 0x4A4F4A) }
        if block.role == "metadata" { return Color(light: 0xC9CAC6, dark: 0x55555A) }
        return Color(light: 0xDDDDD9, dark: 0x38383B)
    }
}

private struct BlockDetail: View {
    let block: Block
    let report: AuditReport
    let mode: CleanMode

    var body: some View {
        let fate = block.fate(in: report, mode: mode)
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(block.title ?? block.label).font(.headline)
                Spacer()
                Text(formatSize(block.size)).foregroundStyle(.secondary).monospacedDigit()
            }
            if let about = block.about { Text(about) }
            ForEach(block.causes(in: report)) { cause in
                Label(cause.title, systemImage: cause.level.symbol)
                    .foregroundStyle(cause.level.color)
                    .font(.callout.weight(.medium))
            }
            Label("\(fate.label) dans la copie (mode « \(mode.label) »)", systemImage: fate.symbol)
                .font(.callout.weight(.semibold))
                .foregroundStyle(fate == .kept ? Verdict.clean.color : Verdict.provenance.color)
        }
        .padding(14)
        .frame(width: 320, alignment: .leading)
    }
}

private struct Legend: View {
    var body: some View {
        HStack(spacing: 14) {
            item(Verdict.generative.color, "Mention retirée")
            item(Color(light: 0xC9CAC6, dark: 0x55555A), "Autres infos")
            item(Color(light: 0xDDDDD9, dark: 0x38383B), "Structure")
            item(Color(light: 0x2B2D30, dark: 0x4A4F4A), "Photo, jamais modifiée")
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }

    private func item(_ color: Color, _ text: String) -> some View {
        HStack(spacing: 5) {
            RoundedRectangle(cornerRadius: 2).fill(color).frame(width: 10, height: 10)
            Text(text)
        }
    }
}
