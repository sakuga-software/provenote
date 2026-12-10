import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @Environment(AppModel.self) private var model
    @State private var targeted = false
    @State private var showInspector = false

    var body: some View {
        @Bindable var model = model
        NavigationSplitView {
            Sidebar()
                .navigationSplitViewColumnWidth(min: 240, ideal: 270)
        } detail: {
            Group {
                if model.items.isEmpty {
                    EmptyState()
                } else if let item = model.selected {
                    PreviewPane(item: item)
                } else {
                    OverviewView()
                }
            }
            .inspector(isPresented: $showInspector) {
                Group {
                    if let item = model.selected {
                        Inspector(item: item)
                    } else {
                        Text("Choisissez une photo pour voir ses détails techniques.")
                            .foregroundStyle(.secondary)
                            .padding()
                    }
                }
                .inspectorColumnWidth(min: 300, ideal: 340, max: 460)
            }
        }
        .navigationTitle(model.selected?.name ?? "provenote")
        .navigationSubtitle(subtitle)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Picker("Mode", selection: $model.mode) {
                    ForEach(CleanMode.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .help(model.mode == .targeted
                      ? "Retire seulement les mentions d'IA et de provenance. Garde le copyright, l'appareil et les couleurs."
                      : "Retire toutes les métadonnées. Garde les couleurs et l'orientation.")
            }
            ToolbarItem(placement: .primaryAction) {
                CleanButton()
            }
            ToolbarItem(placement: .primaryAction) {
                Button {
                    showInspector.toggle()
                } label: {
                    Label("Détails techniques", systemImage: "sidebar.right")
                }
                .help("Détails techniques")
            }
        }
        .dropDestination(for: URL.self) { urls, _ in
            model.add(urls)
            return true
        } isTargeted: { targeted = $0 }
        .overlay {
            if targeted {
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(Color.accentColor, style: StrokeStyle(lineWidth: 3, dash: [8]))
                    .padding(8)
                    .allowsHitTesting(false)
            }
        }
        .confirmationDialog(confirmTitle, isPresented: $model.confirmingGenerative, titleVisibility: .visible) {
            Button("Tout accepter et nettoyer \(model.wanted.count) photo\(model.wanted.count > 1 ? "s" : "")") {
                model.acknowledgeAll()
                model.cleanEligible()
            }
            let others = model.eligible.count
            if others > 0 {
                Button("Nettoyer seulement les \(others) autre\(others > 1 ? "s" : "")") { model.cleanEligible() }
            }
            Button("Annuler", role: .cancel) {}
        } message: {
            Text("Ces photos contiennent une vraie retouche faite par IA. provenote retire la mention, pas la retouche. Pour un fichier sans mention, vous pouvez aussi refaire la retouche sans IA et réexporter.")
        }
    }

    private var confirmTitle: String {
        let n = model.needsAcknowledgement.count
        return n > 1 ? "\(n) photos déclarent une retouche par IA générative" : "1 photo déclare une retouche par IA générative"
    }

    private var subtitle: String {
        let n = model.items.count
        guard n > 0 else { return "" }
        if model.analyzing > 0 { return "Analyse de \(n) photo\(n > 1 ? "s" : "")…" }
        let toClean = model.wanted.count
        return "\(n) photo\(n > 1 ? "s" : "") · \(toClean) à nettoyer"
    }
}

struct CleanButton: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let n = model.wanted.count
        Button {
            model.requestClean()
        } label: {
            if model.busy {
                Label("Nettoyage \(model.progress)/\(model.eligible.count + model.progress)…", systemImage: "hourglass")
            } else {
                Label(n == 0 ? "Rien à nettoyer" : "Nettoyer \(n) photo\(n > 1 ? "s" : "")", systemImage: "wand.and.sparkles")
            }
        }
        .labelStyle(.titleAndIcon)
        .buttonStyle(.borderedProminent)
        .disabled(n == 0 || model.busy || model.analyzing > 0)
        .keyboardShortcut(.return, modifiers: .command)
    }
}

struct Sidebar: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        List(selection: $model.selection) {
            if !model.items.isEmpty {
                Label("Vue d'ensemble", systemImage: "square.grid.2x2")
                    .tag(AppModel.overviewID)
                Section {
                    ForEach(model.items) { item in
                        FileRow(item: item)
                            .tag(item.id)
                            .contextMenu {
                                Button("Afficher dans le Finder") { NSWorkspace.shared.activateFileViewerSelecting([item.url]) }
                                if let copy = item.outputURL {
                                    Button("Afficher la copie nettoyée") { NSWorkspace.shared.activateFileViewerSelecting([copy]) }
                                }
                                Divider()
                                Button("Retirer de la liste", role: .destructive) { model.remove(item) }
                            }
                    }
                } header: {
                    HStack {
                        Text("Photos")
                        Spacer()
                        Menu {
                            Button("Tout cocher") { model.setAllIncluded(true) }
                            Button("Tout décocher") { model.setAllIncluded(false) }
                            Divider()
                            Button("Vider la liste", role: .destructive) { model.clear() }
                        } label: {
                            Image(systemName: "ellipsis.circle")
                        }
                        .menuStyle(.borderlessButton)
                        .menuIndicator(.hidden)
                        .fixedSize()
                    }
                }
            }
        }
        .listStyle(.sidebar)
        .safeAreaInset(edge: .bottom) {
            Label("Tout reste sur ce Mac", systemImage: "lock")
                .font(.caption)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
        }
    }
}

struct FileRow: View {
    @Bindable var item: FileItem
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(spacing: 8) {
            Toggle("", isOn: $item.include)
                .toggleStyle(.checkbox)
                .labelsHidden()
                .disabled(item.report == nil || item.output != nil || !(model.mode == .all || item.report!.needsTargetedClean))
                .help("Inclure dans le nettoyage")
            Thumbnail(url: item.url, size: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).lineLimit(1).truncationMode(.middle)
                status.font(.caption).lineLimit(1)
            }
        }
    }

    @ViewBuilder private var status: some View {
        if item.output != nil {
            Label("Copie nettoyée", systemImage: "checkmark.circle.fill").foregroundStyle(Verdict.clean.color)
        } else if let cause = item.mainCause {
            Text(cause.short).foregroundStyle(cause.level.color)
        } else if item.report != nil {
            Text("Aucune mention d'IA").foregroundStyle(Verdict.clean.color)
        } else if item.error != nil {
            Text("Illisible").foregroundStyle(.secondary)
        } else {
            Text("Analyse…").foregroundStyle(.secondary)
        }
    }
}

struct Thumbnail: View {
    let url: URL
    let size: CGFloat
    var aspect: CGFloat = 1.5
    @State private var image: NSImage?

    var body: some View {
        Group {
            if let image {
                Image(nsImage: image).resizable().aspectRatio(contentMode: .fill)
            } else {
                Color.secondary.opacity(0.2)
            }
        }
        .task(id: url) {
            image = await Task.detached(priority: .utility) { Thumbnails.image(for: url, maxPixels: 240) }.value
        }
        .frame(width: size * aspect, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 3))
    }
}

struct EmptyState: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "photo.on.rectangle.angled")
                .font(.system(size: 44, weight: .light))
                .foregroundStyle(.secondary)
            Text("Glissez vos photos ou un dossier ici")
                .font(.title2.weight(.semibold))
            Text("provenote cherche pourquoi Instagram peut les étiqueter « Info IA », puis écrit des copies sans cette mention. Vos originaux ne changent pas.")
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
                .frame(maxWidth: 460)
            Button("Choisir des photos…") { model.openPanel() }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .padding(.top, 6)
            Text("JPEG, PNG, WebP, HEIC · Rien ne quitte ce Mac")
                .font(.callout)
                .foregroundStyle(.tertiary)
        }
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
