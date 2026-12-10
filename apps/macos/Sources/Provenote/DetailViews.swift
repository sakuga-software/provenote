import SwiftUI

struct PreviewPane: View {
    @Bindable var item: FileItem
    @State private var preview: NSImage?

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                Color(light: 0xE2E2E0, dark: 0x161617)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                if let image = preview {
                    Image(nsImage: image)
                        .resizable()
                        .aspectRatio(contentMode: .fit)
                        .shadow(color: .black.opacity(0.22), radius: 9, y: 6)
                        .padding(28)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 10) {
                    if let report = item.report {
                        Label(report.verdict.label, systemImage: report.verdict.symbol)
                            .font(.callout.weight(.semibold))
                            .foregroundStyle(report.verdict.color)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(report.verdict.color.opacity(0.14), in: RoundedRectangle(cornerRadius: 6))
                            .fixedSize()
                    }
                    Text(item.name).font(.headline)
                    if let tool = item.report?.findings.compactMap(\.tool).first {
                        Text(tool).foregroundStyle(.secondary).lineLimit(1)
                    }
                    Spacer()
                }
                if let report = item.report {
                    FileMapView(layout: report.layout)
                }
                if item.isGenerative {
                    GenerativeNotice(item: item)
                }
                if let output = item.output, let url = item.outputURL {
                    ProofView(output: output, url: url)
                }
                if let error = item.error {
                    Text(error).foregroundStyle(.secondary)
                }
            }
            .padding(20)
            .background(.background)
        }
        .task(id: item.url) {
            preview = nil
            let url = item.url
            preview = await Task.detached(priority: .userInitiated) { Thumbnails.image(for: url, maxPixels: 2048) }.value
        }
    }
}

struct GenerativeNotice: View {
    @Bindable var item: FileItem

    private var isGenerator: Bool { item.report?.findings.contains { $0.kind == "ai-generator-text" } ?? false }

    private var advice: String? {
        item.report?.findings.lazy
            .flatMap { $0.detail.split(separator: "\n") }
            .first { $0.hasPrefix("Lightroom :") }
            .map(String.init)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let advice {
                Text(advice)
            }
            Text(isGenerator
                 ? "**Cette image vient d'un générateur.** provenote peut retirer les paramètres, mais l'image reste une création IA. Si vous la publiez, dites-le."
                 : "**Ce marqueur décrit une vraie retouche générative.** Retirer la déclaration ne retire pas la retouche. À vous de juger si elle change le sens de la photo.")
            Toggle("Je comprends, inclure quand même", isOn: $item.acknowledged)
                .toggleStyle(.checkbox)
        }
        .font(.callout)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(light: 0xF4F1EC, dark: 0x2A2A2D), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct ProofView: View {
    let output: CleanOutput
    let url: URL

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(output.imageDataIdentical ? "Pixels identiques : même empreinte des données image" : "Les données image ont changé",
                  systemImage: output.imageDataIdentical ? "checkmark.seal.fill" : "xmark.octagon")
                .foregroundStyle(output.imageDataIdentical ? Verdict.clean.color : Verdict.generative.color)
                .font(.callout.weight(.semibold))
            Text(output.after.imageDigest).font(.caption.monospaced()).foregroundStyle(.secondary).textSelection(.enabled)
            HStack {
                Text("\(output.removed.count) retiré\(output.removed.count > 1 ? "s" : "") · \(output.kept.count) gardé\(output.kept.count > 1 ? "s" : "")")
                    .font(.caption)
                Spacer()
                Button("Afficher la copie") { NSWorkspace.shared.activateFileViewerSelecting([url]) }
                    .controlSize(.small)
            }
        }
        .padding(12)
        .background(Verdict.clean.color.opacity(0.1), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct FileMapView: View {
    let layout: [Block]

    var body: some View {
        let total = max(1, layout.reduce(0) { $0 + $1.size })
        GeometryReader { geometry in
            let weights = layout.map { weight($0, total: total) }
            let sum = weights.reduce(0, +)
            HStack(spacing: 3) {
                ForEach(Array(layout.enumerated()), id: \.offset) { index, block in
                    VStack(alignment: .leading, spacing: 1) {
                        Text(block.label)
                        Text(formatSize(block.size)).opacity(0.7)
                    }
                    .font(.system(size: 10, design: .monospaced))
                    .lineLimit(1)
                    .padding(5)
                    .frame(width: (geometry.size.width - CGFloat(layout.count - 1) * 3) * weights[index] / sum, height: 40, alignment: .topLeading)
                    .foregroundStyle(block.flagged == true || block.role == "image" ? .white : .primary)
                    .background(fill(block), in: RoundedRectangle(cornerRadius: 3))
                    .help("\(block.label) · \(formatSize(block.size))")
                }
            }
        }
        .frame(height: 40)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Carte du fichier")
    }

    private func weight(_ block: Block, total: Int) -> CGFloat {
        let base = max(0.6, log10(Double(block.size) + 1))
        return CGFloat(block.role == "image" ? base + 2 + 6 * Double(block.size) / Double(total) : base)
    }

    private func fill(_ block: Block) -> Color {
        if block.flagged == true { return Verdict.generative.color }
        if block.role == "image" { return Color(light: 0x2B2D30, dark: 0x4A4F4A) }
        if block.role == "metadata" { return Color(light: 0xC9CAC6, dark: 0x45454A) }
        return Color(light: 0xDDDDD9, dark: 0x38383B)
    }
}

struct Inspector: View {
    @Bindable var item: FileItem
    @Environment(AppModel.self) private var model

    var body: some View {
        List {
            if let report = item.report {
                Section {
                    ForEach(Array(report.findings.enumerated()), id: \.offset) { _, finding in
                        FindingRow(finding: finding, mode: model.mode)
                    }
                } header: {
                    let triggers = report.findings.filter { $0.severity == .aiLabel }.count
                    Text("Constat · \(report.findings.count) élément\(report.findings.count > 1 ? "s" : "")\(triggers > 0 ? " · \(triggers) déclenche\(triggers > 1 ? "nt" : "") l'étiquette" : "")")
                }
                ForEach(report.warnings, id: \.self) { warning in
                    Label(warning, systemImage: "info.circle").font(.callout)
                }
                Section {
                    Text(Explain.watermark).font(.callout).foregroundStyle(.secondary)
                }
            } else if let error = item.error {
                Text(error)
            } else {
                ProgressView()
            }
        }
    }
}

struct FindingRow: View {
    let finding: Finding
    let mode: CleanMode

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(finding.title).font(.headline)
                Spacer()
                Text(finding.severity.label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(finding.severity.color)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 1)
                    .background(finding.severity.color.opacity(0.14), in: RoundedRectangle(cornerRadius: 4))
            }
            Text(finding.location).font(.caption.monospaced()).foregroundStyle(.secondary)
            if !finding.detail.isEmpty {
                Text(finding.detail).font(.caption.monospaced()).lineLimit(14).textSelection(.enabled)
            }
            Text(Explain.byKind[finding.kind] ?? "").font(.callout)
            Text(finding.removedBy.contains(mode) ? "Retiré en mode \(mode.label)" : "Gardé en mode \(mode.label)")
                .font(.caption.weight(.medium))
                .foregroundStyle(finding.removedBy.contains(mode) ? .primary : .secondary)
        }
        .padding(.vertical, 4)
    }
}
