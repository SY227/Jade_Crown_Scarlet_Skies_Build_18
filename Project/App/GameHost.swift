import Foundation
import SwiftUI
import UIKit
import WebKit

@MainActor
final class GameHost: NSObject, ObservableObject, WKNavigationDelegate {
    private let save: GameSave
    private let websiteDataStore: WKWebsiteDataStore
    private let assets = BundledGameScheme()
    private let leaderboards = CircuitLeaderboard()
    private var active = true
    private var hasLoaded = false
    private var recoveryAttempts = 0
    private let feedbackClock = ContinuousClock()
    private var lastFeedback: ContinuousClock.Instant?
    private var lastCue: [String: ContinuousClock.Instant] = [:]
    private(set) lazy var webView: WKWebView = makeWebView()

    override convenience init() { self.init(save: GameSave()) }

    init(save: GameSave, websiteDataStore: WKWebsiteDataStore? = nil) {
        self.save = save
        self.websiteDataStore = websiteDataStore ?? .default()
        super.init()
    }

    private func makeWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = websiteDataStore
        config.applicationNameForUserAgent = "ScarletSkiesNative/1.0"
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(assets, forURLScheme: GameResource.scheme)
        config.userContentController.addScriptMessageHandler(BridgeHandler(self), contentWorld: .page, name: "skiesGame")
        updateBootstrap(in: config.userContentController)
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.055, green: 0.11, blue: 0.12, alpha: 1)
        view.accessibilityIdentifier = "scarlet.game.web"
        #if DEBUG
        if #available(iOS 16.4, *) { view.isInspectable = true }
        #endif
        view.load(URLRequest(url: GameResource.entry))
        return view
    }

    private func updateBootstrap(in controller: WKUserContentController) {
        let bridge = """
        (() => {
          const values = \(save.initialJSON);
          const pendingSaves = new Map();
          const allowed = new Set(['skies.progress.v1','skies.settings.v1','skies.replay.v1']);
          const send = (action, args={}) => window.webkit.messageHandlers.skiesGame.postMessage({action,...args});
          Object.defineProperty(window,'SkiesNative',{writable:false,configurable:false,value:Object.freeze({
            isNative:true, version:1, saved:Object.freeze({...values}),
            load:key=>allowed.has(key) && typeof values[key]==='string' ? values[key] : null,
            save:(key, raw)=>{
              if(!allowed.has(key) || typeof raw!=='string') return Promise.resolve(false);
              try { const v=JSON.parse(raw); if(!v||typeof v!=='object'||Array.isArray(v))return Promise.resolve(false); }
              catch (_) { return Promise.resolve(false); }
              if(new TextEncoder().encode(raw).length>262144) return Promise.resolve(false);
              values[key]=raw;
              // WKScriptMessageHandlerWithReply completes asynchronously. Keep successive
              // changes to one save key in order even if an earlier native write fails.
              const post = () => send('save',{key,raw});
              const previous = pendingSaves.get(key);
              const current = previous ? previous.then(post,post) : Promise.resolve(post());
              pendingSaves.set(key,current);
              const finished = () => { if(pendingSaves.get(key)===current) pendingSaves.delete(key); };
              current.then(finished,finished);
              return current;
            },
            leaderboard:(immortal, score=null)=>send('leaderboard',{immortal:immortal===true,score}),
            feedback:kind=>['hit','seal','equip'].includes(kind) ? send('feedback',{kind}) : Promise.resolve(false)
          })});
        })();
        """
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func setActive(_ isActive: Bool) {
        active = isActive
        emit("skies:lifecycle", ["active": isActive])
    }

    private func feedback(_ kind: String) -> Bool {
        guard active, save.hapticsEnabled else { return false }
        let style: UIImpactFeedbackGenerator.FeedbackStyle
        let interval: Duration
        switch kind {
        case "hit": style = .heavy; interval = .milliseconds(450)
        case "seal": style = .medium; interval = .milliseconds(250)
        case "equip": style = .light; interval = .milliseconds(300)
        default: return false
        }
        let now = feedbackClock.now
        if let lastFeedback, lastFeedback.duration(to: now) < .milliseconds(100) { return false }
        if let previous = lastCue[kind], previous.duration(to: now) < interval { return false }
        lastFeedback = now
        lastCue[kind] = now
        UIImpactFeedbackGenerator(style: style).impactOccurred()
        return true
    }

    private func emit(_ name: String, _ detail: [String: Any]) {
        guard hasLoaded else { return }
        webView.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent(eventName, {detail: payload}));",
            arguments: ["eventName": name, "payload": detail], in: nil, in: .page, completionHandler: nil)
    }

    fileprivate func handle(_ message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, GameResource.isLocal(url),
              let args = message.body as? [String: Any], let action = args["action"] as? String else {
            return (nil, "Unknown game request")
        }
        if action == "save" {
            guard let key = args["key"] as? String, let raw = args["raw"] as? String else { return (false, nil) }
            let ok = save.save(raw, for: key)
            if ok { updateBootstrap(in: webView.configuration.userContentController) }
            return (ok, nil)
        }
        if action == "leaderboard" {
            guard active, let presenter = webView.window?.rootViewController,
                  let immortal = args["immortal"] as? Bool else { return ("unavailable", nil) }
            let score: Int?
            if args["score"] is NSNull {
                score = nil
            } else {
                guard let points = args["score"] as? Int, (1...2_147_483_647).contains(points) else {
                    return ("unavailable", nil)
                }
                score = points
            }
            let status = await leaderboards.open(from: presenter, immortal: immortal, score: score)
            return (status, nil)
        }
        if action == "feedback" {
            return (feedback(args["kind"] as? String ?? ""), nil)
        }
        return (nil, "Unknown game action")
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if navigationAction.navigationType == .linkActivated,
           navigationAction.sourceFrame.request.url.map(GameResource.isLocal) == true,
           url.absoluteString == "mailto:support@foxforgestudio.ai" {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
            return .cancel
        }
        guard GameResource.isLocal(url), let frame = navigationAction.targetFrame else { return .cancel }
        return frame.isMainFrame || url.path == "/privacy.html" ? .allow : .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        hasLoaded = true
        recoveryAttempts = 0
        setActive(active)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        hasLoaded = false
        guard recoveryAttempts < 2 else { return }
        recoveryAttempts += 1
        webView.load(URLRequest(url: GameResource.entry))
    }
}

@MainActor
private final class BridgeHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var owner: GameHost?
    init(_ owner: GameHost) { self.owner = owner }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let owner else { return (nil, "Game session ended") }
        return await owner.handle(message)
    }
}
