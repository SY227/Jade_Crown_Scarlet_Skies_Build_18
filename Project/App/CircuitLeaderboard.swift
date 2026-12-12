import GameKit
import UIKit

/// The game asks Game Center to sign in only when the player opens a board or shares a score.
@MainActor
final class CircuitLeaderboard: NSObject, GKGameCenterControllerDelegate {
    private var requestID: UUID?
    private weak var signInSheet: UIViewController?
    private var authentication: CheckedContinuation<Bool, Never>?

    func open(from presenter: UIViewController, immortal: Bool, score: Int?) async -> String {
        guard requestID == nil, presenter.presentedViewController == nil else { return "busy" }
        let id = UUID()
        requestID = id
        defer {
            requestID = nil
            signInSheet = nil
        }

        let player = GKLocalPlayer.local
        if !player.isAuthenticated {
            let signedIn = await withCheckedContinuation { continuation in
                authentication = continuation
                player.authenticateHandler = { [weak self, weak presenter] controller, _ in
                    Task { @MainActor in
                        guard let self, self.requestID == id, self.authentication != nil else { return }
                        if let controller {
                            guard let presenter, presenter.viewIfLoaded?.window != nil,
                                  presenter.presentedViewController == nil else {
                                self.finishAuthentication(false)
                                return
                            }
                            self.signInSheet = controller
                            presenter.present(controller, animated: true)
                        } else {
                            self.finishAuthentication(GKLocalPlayer.local.isAuthenticated)
                        }
                    }
                }
            }
            guard signedIn else { return "unavailable" }
        }

        let board = immortal ? "scarlet.circuit.immortal" : "scarlet.circuit.normal"
        if let score {
            do {
                try await GKLeaderboard.submitScore(score, context: 0, player: player, leaderboardIDs: [board])
            } catch {
                return "unavailable"
            }
        }

        // Game Center can deliver authentication before its sign-in sheet finishes dismissing.
        if let sheet = signInSheet {
            let clock = ContinuousClock()
            let deadline = clock.now.advanced(by: .seconds(2))
            while presenter.presentedViewController === sheet && clock.now < deadline {
                try? await Task.sleep(for: .milliseconds(50))
            }
        }
        guard presenter.viewIfLoaded?.window != nil, presenter.presentedViewController == nil else {
            return score == nil ? "busy" : "posted"
        }
        let dashboard = GKGameCenterViewController(leaderboardID: board, playerScope: .global, timeScope: .allTime)
        dashboard.gameCenterDelegate = self
        presenter.present(dashboard, animated: true)
        return score == nil ? "shown" : "posted"
    }

    private func finishAuthentication(_ success: Bool) {
        let pending = authentication
        authentication = nil
        pending?.resume(returning: success)
    }

    func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
