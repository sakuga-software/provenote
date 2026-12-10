import SwiftUI

extension Verdict {
    var label: String {
        switch self {
        case .clean: return "Aucune mention d'IA"
        case .provenance: return "Historique de retouche"
        case .aiLabel: return "Mention IA possible"
        case .generative: return "Mention IA, lue par Instagram"
        }
    }

    var color: Color {
        switch self {
        case .clean: return Color(light: 0x1E6A47, dark: 0x4FBF8A)
        case .provenance: return Color(light: 0xA66A00, dark: 0xD9A441)
        case .aiLabel, .generative: return Color(light: 0xB23A1F, dark: 0xE5674C)
        }
    }

    var symbol: String {
        switch self {
        case .clean: return "checkmark.seal"
        case .provenance: return "doc.badge.clock"
        case .aiLabel, .generative: return "exclamationmark.triangle"
        }
    }
}

extension Severity {
    var label: String {
        switch self {
        case .aiLabel: return "Déclenche l'étiquette"
        case .provenance: return "Provenance"
        case .info: return "Informatif"
        }
    }

    var color: Color {
        switch self {
        case .aiLabel: return Verdict.generative.color
        case .provenance: return Verdict.provenance.color
        case .info: return Color(light: 0x3F5A78, dark: 0xB4C8E0)
        }
    }
}

enum Explain {
    static let byKind: [String: String] = [
        "c2pa-manifest": "Registre signé des retouches (Content Credentials). Meta et d'autres plateformes le lisent pour étiqueter.",
        "iptc-digital-source-type": "Déclare comment l'image a été produite. Meta lit ce champ.",
        "iptc-ai-fields": "Champs IPTC qui nomment un système d'IA ou une invite.",
        "xmp-provenance-pointer": "Pointe vers un manifeste C2PA stocké en ligne.",
        "xmp-edit-history": "Chaque enregistrement et son logiciel.",
        "xmp-develop-settings": "Réglages Lightroom / Camera Raw, inutiles après l'export.",
        "xmp-credit": "Un crédit qui nomme un outil d'IA.",
        "software": "Nom du logiciel d'export. Un cas signalé l'associe à l'étiquette IA ; ce n'est pas confirmé.",
        "ai-generator-text": "Paramètres d'un générateur d'images : invite, modèle, graine.",
        "exif": "Réglages de prise de vue : appareil, objectif, exposition, date.",
        "xmp": "Métadonnées descriptives : titre, mots-clés, droits.",
        "iptc-iim": "Légende, auteur et droits au format IPTC ancien.",
        "comment": "Commentaire texte libre.",
        "other-metadata": "Autre bloc de métadonnées.",
    ]

    static let watermark = "Le nettoyage ne retire pas les filigranes invisibles inscrits dans les pixels (SynthID, TrustMark). Une plateforme peut aussi analyser l'image : la disparition de l'étiquette n'est pas garantie."
}

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(nsColor: NSColor(name: nil) { appearance in
            let hex = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light
            return NSColor(
                srgbRed: CGFloat((hex >> 16) & 0xff) / 255,
                green: CGFloat((hex >> 8) & 0xff) / 255,
                blue: CGFloat(hex & 0xff) / 255,
                alpha: 1
            )
        })
    }
}

func formatSize(_ bytes: Int) -> String {
    ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)
}

extension CauseLevel {
    var color: Color {
        switch self {
        case .generative, .label: return Verdict.generative.color
        case .provenance: return Verdict.provenance.color
        }
    }

    var label: String {
        switch self {
        case .generative: return "Déclenche l'étiquette"
        case .label: return "Peut déclencher l'étiquette"
        case .provenance: return "Ne devrait pas déclencher l'étiquette"
        }
    }

    var symbol: String {
        switch self {
        case .generative, .label: return "exclamationmark.triangle.fill"
        case .provenance: return "info.circle.fill"
        }
    }
}
