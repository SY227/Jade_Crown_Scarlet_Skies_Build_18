import SwiftUI
import WebKit

@main
@MainActor
struct ScarletSkiesApp: App {
    var body: some Scene {
        WindowGroup {
            if Self.isHostedUnitTest {
                // Hosted tests attach their own visible game view to this scene.
                Color.clear
            } else {
                CampaignScene()
            }
        }
    }

    static var isHostedUnitTest: Bool {
        #if DEBUG
        let environment = ProcessInfo.processInfo.environment
        return environment["SCARLET_LAUNCH_GAME_UI"] != "1"
            && (environment["SCARLET_HOSTED_XCTEST"] == "1"
                || (NSClassFromString("XCTestCase") != nil
                    && environment["XCTestConfigurationFilePath"] != nil))
        #else
        return false
        #endif
    }
}

@MainActor
private struct CampaignScene: View {
    @Environment(\.scenePhase) private var phase
    @StateObject private var game = CampaignScene.makeGame()

    private static func makeGame() -> GameHost {
        #if DEBUG
        let environment = ProcessInfo.processInfo.environment
        if environment["SCARLET_LAUNCH_GAME_UI"] == "1",
           environment["SCARLET_UI_LEGACY_MOTION_SAVE"] == "1",
           let defaults = UserDefaults(suiteName: "Scarlet.UITest.LegacyMotion") {
            let save = GameSave(defaults: defaults)
            save.save(#"{"version":1,"locale":"en","reducedMotion":true}"#, for: "skies.settings.v1")
            save.save(#"{"version":1,"introSeen":true,"wins":{}}"#, for: "skies.progress.v1")
            return GameHost(save: save, websiteDataStore: .nonPersistent())
        }
        #endif
        return GameHost()
    }

    var body: some View {
        GameSurface(game: game)
            .ignoresSafeArea()
            .statusBarHidden()
            .persistentSystemOverlays(.hidden)
            .background(Color(red: 0.055, green: 0.11, blue: 0.12))
            .onChange(of: phase) { next in
                game.setActive(next == .active)
            }
    }
}

@MainActor
struct GameSurface: UIViewRepresentable {
    let game: GameHost

    func makeUIView(context: Context) -> WKWebView {
        game.webView
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}
