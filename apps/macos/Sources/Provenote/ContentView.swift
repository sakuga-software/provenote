import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @Environment(AppModel.self) private var model
    @State private var targeted = false
    @State private var showInspector = true

    var body: some View {
        @Bindable var model = model
        NavigationSplitView {
            Sidebar()
                .navigationSplitViewColumnWidth(min: 220, ideal: 250)
        } detail: {
            Group {
                if let item = model.selected {
                    PreviewPane(item: item)
                } else {
                    EmptyState()
                }
            }
            .inspector(isPresented: $showInspector) {
                if let item = model.selected {
                    Inspector(item: item)
                        .inspectorColumnWidth(min: 300, ideal: 340, max: 460)
                } else {
                    Text("Aucune image").foregroundStyle(.secondary)
                }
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
                      ? "Retire les marqueurs de provenance et d'IA. Garde ICC, orientation, copyright et EXIF de l'appareil."
                      : "Retire toutes les métadonnées. Garde ICC et orientation.")
            }
            ToolbarItem(placement: .primaryAction) {
                Button {
                    model.cleanEligible()
                } label: {
                    Label("Nettoyer les copies (\(model.eligible.count))", systemImage: "doc.badge.gearshape")
                        .labelStyle(.titleAndIcon)
                }
                .buttonStyle(.borderedProminent)
                .disabled(model.eligible.isEmpty || model.busy)
            }
            ToolbarItem(placement: .primaryAction) {
                Button {
                    showInspector.toggle()
                } label: {
                    Label("Inspecteur", systemImage: "sidebar.right")
                }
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
        .alert("Nettoyage terminé", isPresented: Binding(get: { model.lastMessage != nil }, set: { if !$0 { model.lastMessage = nil } })) {
            Button("OK") { model.lastMessage = nil }
        } message: {
            Text(model.lastMessage ?? "")
        }
    }

    private var subtitle: String {
        let n = model.items.count
        guard n > 0 else { return "" }
        return "\(n) image\(n > 1 ? "s" : "") · \(model.eligible.count) à nettoyer"
    }
}

struct Sidebar: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        List(selection: $model.selection) {
            Section("Images") {
                ForEach(model.items) { item in
                    FileRow(item: item)
                        .tag(item.id)
                        .contextMenu {
                            Button("Afficher dans le Finder") { NSWorkspace.shared.activateFileViewerSelecting([item.url]) }
                            Button("Retirer de la liste", role: .destructive) { model.remove(item) }
                        }
                }
            }
            if !model.items.isEmpty {
                Section("Verdicts") {
                    VerdictCount(verdict: .generative, count: model.count(.generative) + model.count(.aiLabel))
                    VerdictCount(verdict: .provenance, count: model.count(.provenance))
                    VerdictCount(verdict: .clean, count: model.count(.clean))
                }
            }
        }
        .listStyle(.sidebar)
        .safeAreaInset(edge: .bottom) {
            Label("Aucun accès réseau", systemImage: "lock")
                .font(.caption)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
        }
    }
}

struct VerdictCount: View {
    let verdict: Verdict
    let count: Int

    var body: some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 2).fill(verdict.color).frame(width: 10, height: 10)
            Text(verdict.label)
            Spacer()
            Text("\(count)").foregroundStyle(.secondary).monospacedDigit()
        }
        .selectionDisabled()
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
                .disabled(item.report == nil || !(model.mode == .all || item.report!.needsTargetedClean))
                .help("Inclure dans le nettoyage")
            Thumbnail(url: item.url, size: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).lineLimit(1).truncationMode(.middle)
                if let report = item.report {
                    Text(report.verdict.label).font(.caption).foregroundStyle(report.verdict.color)
                } else if item.error != nil {
                    Text("Illisible").font(.caption).foregroundStyle(.secondary)
                } else {
                    Text("Analyse…").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }
}

struct Thumbnail: View {
    let url: URL
    let size: CGFloat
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
            image = await Task.detached(priority: .utility) { Thumbnails.image(for: url, maxPixels: 120) }.value
        }
        .frame(width: size * 1.5, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 3))
    }
}

struct EmptyState: View {
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "photo.on.rectangle.angled")
                .font(.system(size: 44, weight: .light))
                .foregroundStyle(.secondary)
            Text("Glissez des photos ou un dossier ici")
                .font(.title2.weight(.semibold))
            Text("JPEG, PNG, WebP, HEIC · Tout reste sur ce Mac")
                .foregroundStyle(.secondary)
            Text(Explain.watermark)
                .font(.callout)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 460)
                .padding(.top, 10)
        }
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
