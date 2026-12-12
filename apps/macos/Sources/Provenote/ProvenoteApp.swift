import SwiftUI
import UniformTypeIdentifiers

final class AppDelegate: NSObject, NSApplicationDelegate {
    var model: AppModel?
    private var pending: [URL] = []

    func application(_ application: NSApplication, open urls: [URL]) {
        if let model { model.add(urls) } else { pending.append(contentsOf: urls) }
    }

    func attach(_ model: AppModel) {
        self.model = model
        if !pending.isEmpty {
            model.add(pending)
            pending.removeAll()
        }
    }
}

@main
struct ProvenoteApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var model = AppModel()

    var body: some Scene {
        Window("provenote", id: "main") {
            ContentView()
                .environment(model)
                .frame(minWidth: 980, minHeight: 620)
                .onAppear { delegate.attach(model) }
        }
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Ouvrir des photos…") { openPanel() }
                    .keyboardShortcut("o")
            }
            CommandGroup(replacing: .help) {
                Link("Politique de confidentialité", destination: URL(string: "https://provenote.fr/confidentialite")!)
            }
        }

        Settings {
            SettingsView()
                .environment(model)
        }
    }

    private func openPanel() { model.openPanel() }
}

struct SettingsView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        Form {
            Section("Mode « Mention IA seulement »") {
                Toggle("Effacer aussi le nom du logiciel d'export", isOn: $model.removeSoftware)
                Text("Un cas signalé associe le seul champ EXIF Software à l'étiquette IA d'Instagram. Ce n'est pas confirmé.")
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
            Section("Copies") {
                LabeledContent("Emplacement") { ExportFolderMenu() }
                Toggle("Afficher les copies dans le Finder à la fin", isOn: $model.revealAfterClean)
                Text("L'original ne change jamais.")
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
        }
        .formStyle(.grouped)
        .frame(width: 460)
        .padding(.vertical, 8)
    }
}
