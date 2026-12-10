import SwiftUI

struct OverviewView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                if let batch = model.lastBatch { BatchBanner(batch: batch) }
                ForEach(model.causeGroups) { group in
                    CauseGroupCard(group: group)
                }
                if !model.withoutCause.isEmpty {
                    CleanGroupCard(items: model.withoutCause)
                }
                Text(Explain.watermark)
                    .font(.callout)
                    .foregroundStyle(.secondary)
                    .padding(.top, 4)
            }
            .padding(24)
            .frame(maxWidth: 820, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) { ExportBar() }
    }

    private var header: some View {
        let n = model.items.count
        let flagged = model.items.filter { ($0.report?.causes.contains { $0.level != .provenance }) ?? false }.count
        return VStack(alignment: .leading, spacing: 4) {
            Text(model.analyzing > 0 ? "Analyse de \(n) photo\(n > 1 ? "s" : "")…" : "\(n) photo\(n > 1 ? "s" : "") analysée\(n > 1 ? "s" : "")")
                .font(.largeTitle.weight(.semibold))
            if model.analyzing == 0 {
                Text(flagged == 0
                     ? "Aucune ne contient de mention d'IA."
                     : "\(flagged) contien\(flagged > 1 ? "nent" : "t") une mention qui peut déclencher l'étiquette « Info IA » d'Instagram. Voici pourquoi.")
                    .font(.title3)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

struct CauseGroupCard: View {
    let group: CauseGroup
    @Environment(AppModel.self) private var model

    var body: some View {
        let cause = group.cause
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: cause.level.symbol).foregroundStyle(cause.level.color)
                VStack(alignment: .leading, spacing: 2) {
                    Text(cause.title).font(.title3.weight(.semibold))
                    Text("\(group.items.count) photo\(group.items.count > 1 ? "s" : "") · \(cause.level.label)")
                        .font(.callout)
                        .foregroundStyle(cause.level.color)
                }
            }
            ThumbnailStrip(items: group.items)
            Text(cause.explanation)
            if let fix = cause.fix {
                Label {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("La vraie solution").font(.callout.weight(.semibold))
                        Text(fix).font(.callout)
                    }
                } icon: {
                    Image(systemName: "lightbulb")
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.accentColor.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            }
            if !cause.evidence.isEmpty {
                FlowChips(texts: cause.evidence)
            }
            if cause.level == .generative {
                Text("provenote peut retirer la mention, mais pas la retouche. Vous choisirez au moment de nettoyer.")
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(16)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 12))
        .overlay(alignment: .leading) {
            UnevenRoundedRectangle(topLeadingRadius: 12, bottomLeadingRadius: 12)
                .fill(cause.level.color)
                .frame(width: 4)
        }
    }
}

struct CleanGroupCard: View {
    let items: [FileItem]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "checkmark.seal.fill").foregroundStyle(Verdict.clean.color)
                Text("\(items.count) photo\(items.count > 1 ? "s" : "") sans mention d'IA").font(.title3.weight(.semibold))
            }
            ThumbnailStrip(items: items)
            Text("Rien à retirer pour l'étiquette. Si Instagram les étiquette quand même, la cause n'est pas dans le fichier : la plateforme a pu analyser l'image elle-même.")
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 12))
    }
}

struct ThumbnailStrip: View {
    let items: [FileItem]
    @Environment(AppModel.self) private var model

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(items) { item in
                    Button {
                        model.selection = item.id
                    } label: {
                        Thumbnail(url: item.url, size: 56, aspect: 1)
                            .overlay(alignment: .bottomTrailing) {
                                if item.output != nil {
                                    Image(systemName: "checkmark.circle.fill")
                                        .foregroundStyle(.white, Verdict.clean.color)
                                        .padding(3)
                                }
                            }
                    }
                    .buttonStyle(.plain)
                    .help(item.name)
                }
            }
        }
    }
}

struct FlowChips: View {
    let texts: [String]

    var body: some View {
        HStack(spacing: 6) {
            ForEach(texts, id: \.self) { text in
                Text(text)
                    .font(.caption)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(.quaternary, in: Capsule())
            }
        }
    }
}

struct BatchBanner: View {
    let batch: BatchResult

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: batch.failures.isEmpty ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                .font(.title2)
                .foregroundStyle(batch.failures.isEmpty ? Verdict.clean.color : Verdict.provenance.color)
            VStack(alignment: .leading, spacing: 2) {
                Text("\(batch.copies.count) copie\(batch.copies.count > 1 ? "s" : "") nettoyée\(batch.copies.count > 1 ? "s" : "") · pixels identiques aux originaux")
                    .font(.headline)
                Text(batch.destination == .beside ? "À côté des originaux, avec le suffixe « -provenote »" : "Dans \(batch.destination.label.lowercased().hasPrefix("dossier") ? "le " + batch.destination.label.lowercased() : "« \(batch.destination.label) »")")
                    .font(.callout)
                    .foregroundStyle(.secondary)
                ForEach(batch.failures, id: \.self) { Text($0).font(.caption).foregroundStyle(.secondary) }
            }
            Spacer()
            if !batch.copies.isEmpty {
                Button("Afficher dans le Finder") { NSWorkspace.shared.activateFileViewerSelecting(batch.copies) }
            }
        }
        .padding(14)
        .background(Verdict.clean.color.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
    }
}

struct ExportBar: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "folder").foregroundStyle(.secondary)
            Text("Copies :").foregroundStyle(.secondary)
            ExportFolderMenu()
            Spacer()
            CleanButton().controlSize(.large)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 12)
        .background(.bar)
    }
}

struct ExportFolderMenu: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Menu {
            option(.subfolder, "Dans un dossier « provenote » à côté des photos")
            option(.beside, "À côté des originaux, avec le suffixe -provenote")
            if case .folder(let url) = model.destination {
                option(.folder(url), url.path(percentEncoded: false))
            }
            Divider()
            Button("Choisir un dossier…") { model.chooseExportFolder() }
        } label: {
            Text(model.destination.label)
        }
        .fixedSize()
    }

    private func option(_ value: ExportDestination, _ title: String) -> some View {
        Button {
            model.destination = value
        } label: {
            if model.destination == value { Label(title, systemImage: "checkmark") } else { Text(title) }
        }
    }
}
