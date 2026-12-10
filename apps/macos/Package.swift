// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Provenote",
    defaultLocalization: "fr",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "Provenote",
            path: "Sources/Provenote",
            swiftSettings: [.swiftLanguageMode(.v5)]
        ),
    ]
)
