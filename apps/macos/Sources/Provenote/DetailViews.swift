import SwiftUI

struct PreviewPane: View {
    @Bindable var item: FileItem
    @State private var preview: NSImage?

    var body: some View {
        VSplitView {
            ZStack {
                Color(light: 0xE2E2E0, dark: 0x161617)
                if let image = preview {
                    Image(nsImage: image)
                        .resizable()
                        .aspectRatio(contentMode: .fit)
                        .shadow(color: .black.opacity(0.22), radius: 9, y: 6)
                        .padding(24)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 180, maxHeight: .infinity)
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header
                    if let output = item.output, let url = item.outputURL {
                        ProofView(output: output, url: url)
                    }
                    if let report = item.report {
                        if report.causes.isEmpty {
                            Label("Aucune mention d'IA dans ce fichier.", systemImage: "checkmark.seal.fill")
                                .foregroundStyle(Verdict.clean.color)
                        }
                        ForEach(report.causes) { cause in CauseCard(cause: cause) }
                        if item.isGenerative && item.output == nil {
                            Toggle("Retirer la mention quand même pour cette photo", isOn: $item.acknowledged)
                                .toggleStyle(.checkbox)
                        }
                        CreditsLine(report: report)
                        FileMapView(report: report)
                    }
                    if let error = item.error {
                        Text(error).foregroundStyle(.secondary)
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: 220)
            .background(.background)
        }
        .task(id: item.url) {
            preview = nil
            let url = item.url
            preview = await Task.detached(priority: .userInitiated) { Thumbnails.image(for: url, maxPixels: 2048) }.value
        }
    }

    private var header: some View {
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
            Text(item.name).font(.headline).lineLimit(1)
            Spacer()
        }
    }
}

struct CauseCard: View {
    let cause: Cause

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(cause.title, systemImage: cause.level.symbol)
                .font(.headline)
                .foregroundStyle(cause.level.color)
            Text(cause.explanation)
            if let fix = cause.fix {
                Text("**La vraie solution :** \(fix)").font(.callout)
            }
            if !cause.evidence.isEmpty { FlowChips(texts: cause.evidence) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(cause.level.color.opacity(0.07), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct CreditsLine: View {
    let report: AuditReport

    var body: some View {
        let credits = report.credits
        Label {
            if let copyright = credits.copyright ?? credits.author {
                Text("**Copyright gardé :** \(copyright)")
            } else {
                Text("**Aucun copyright dans ce fichier.** Vous pouvez l'ajouter dans Lightroom, panneau Métadonnées, avant l'export.")
            }
        } icon: {
            Image(systemName: "c.circle")
        }
        .font(.callout)
        .foregroundStyle(.secondary)
    }
}

struct ProofView: View {
    let output: CleanOutput
    let url: URL
    @State private var showHashes = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(output.imageDataIdentical
                  ? "Copie prête : la photo est identique à l'octet près, sans perte de qualité"
                  : "Attention : les données de l'image ont changé",
                  systemImage: output.imageDataIdentical ? "checkmark.seal.fill" : "xmark.octagon")
                .foregroundStyle(output.imageDataIdentical ? Verdict.clean.color : Verdict.generative.color)
                .font(.callout.weight(.semibold))
            HStack {
                Text(url.path(percentEncoded: false)).font(.caption).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
                Spacer()
                Button("Afficher dans le Finder") { NSWorkspace.shared.activateFileViewerSelecting([url]) }
                    .controlSize(.small)
            }
            DisclosureGroup("Preuve technique", isExpanded: $showHashes) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Empreinte SHA-256 des pixels, avant et après :").font(.caption)
                    Text(output.before.imageDigest).font(.caption2.monospaced()).textSelection(.enabled)
                    Text(output.after.imageDigest).font(.caption2.monospaced()).textSelection(.enabled)
                }
                .foregroundStyle(.secondary)
            }
            .font(.caption)
        }
        .padding(12)
        .background(Verdict.clean.color.opacity(0.1), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct Inspector: View {
    @Bindable var item: FileItem
    @Environment(AppModel.self) private var model

    var body: some View {
        List {
            if let report = item.report {
                Section("Détails techniques · \(report.findings.count) élément\(report.findings.count > 1 ? "s" : "")") {
                    ForEach(Array(report.findings.enumerated()), id: \.offset) { _, finding in
                        FindingRow(finding: finding, mode: model.mode)
                    }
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
            Text(finding.removedBy.contains(mode) ? "Retiré en mode « \(mode.label) »" : "Gardé en mode « \(mode.label) »")
                .font(.caption.weight(.medium))
                .foregroundStyle(finding.removedBy.contains(mode) ? .primary : .secondary)
        }
        .padding(.vertical, 4)
    }
}
