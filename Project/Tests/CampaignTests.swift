import Foundation
import ImageIO
import JavaScriptCore
import UIKit
import WebKit
import XCTest
@testable import JadeCrownScarletSkies

final class CampaignTests: XCTestCase {
    private func webRoot() throws -> URL {
        try XCTUnwrap(Bundle.main.resourceURL).appendingPathComponent("Web", isDirectory: true)
    }

    func testShippedCampaignContainsEveryRouteAndActor() throws {
        let file = try webRoot().appendingPathComponent("data/content.js")
        let js = try String(contentsOf: file, encoding: .utf8)
        let context = try XCTUnwrap(JSContext())
        context.evaluateScript("var window=this;")
        context.evaluateScript(js)
        XCTAssertNil(context.exception)
        let valid = context.evaluateScript("""
        (() => {
          const d = window.SKIES_DATA;
          return d.stages.length === 48 && d.campaign.stages.length === 48 &&
            d.gear.items.length === 40 &&
            d.gear.items.every((item,i) => item.id === 'G'+String(i+1).padStart(2,'0')) &&
            new Set(d.campaign.stages.flatMap(s=>s.equipmentDrops.map(d=>d.gearId))).size === 40 &&
            d.roster.bosses.length === 48 &&
            d.roster.regularEnemies.length === 72 && d.roster.cast.length === 7 &&
            d.campaign.stages.every((s,i) => s.id === 'S'+String(i+1).padStart(2,'0')) &&
            new Set(d.campaign.stages.map(s=>s.bossId)).size === 48 &&
            new Set(d.campaign.stages.map(s=>s.leadEnemyId)).size === 48 &&
            d.campaign.stages.every(s=>s.events.some(e=>e.kind==='boss' && e.actor===s.bossId) &&
              s.events.some(e=>e.kind==='formation' && e.actor===s.leadEnemyId));
        })()
        """)
        XCTAssertEqual(valid?.toBool(), true)
        let html = try String(contentsOf: webRoot().appendingPathComponent("index.html"), encoding: .utf8)
        XCTAssertTrue(html.contains("data/content.js"))
        XCTAssertTrue(html.contains("engine.js"))
    }

    func testLocalOriginAndAudioRanges() throws {
        let folder = try webRoot()
        XCTAssertNotNil(GameResource.file(for: GameResource.entry, in: folder))
        let external = try XCTUnwrap(URL(string: "https://example.org/test.js"))
        XCTAssertNil(GameResource.file(for: external, in: folder))
        let escape = try XCTUnwrap(URL(string: "scarlet://localhost/%2e%2e/private"))
        XCTAssertNil(GameResource.file(for: escape, in: folder))
        XCTAssertEqual(GameResource.requestedRange("bytes=0-1", count: 10), .partial(0..<2))
        XCTAssertEqual(GameResource.requestedRange("bytes=-4", count: 10), .partial(6..<10))
        XCTAssertEqual(GameResource.requestedRange("bytes=2-", count: 10), .partial(2..<10))
        XCTAssertEqual(GameResource.requestedRange("bytes=30-", count: 10), .invalid)
        let r = GameResource.response(url: GameResource.entry, method: "GET", rangeHeader: "bytes=0-1", root: folder)
        XCTAssertEqual(r.status, 206)
        XCTAssertEqual(r.body.count, 2)
        let recordingURL = GameResource.entry.deletingLastPathComponent().appendingPathComponent("assets/score/R01_south_gate.m4a")
        let recording = GameResource.response(url: recordingURL, method: "GET", rangeHeader: "bytes=4-7", root: folder)
        XCTAssertEqual(recording.status, 206)
        XCTAssertEqual(recording.headers["Content-Type"], "audio/mp4")
        XCTAssertEqual(recording.body, Data("ftyp".utf8))
        let head = GameResource.response(url: GameResource.entry, method: "HEAD", rangeHeader: nil, root: folder)
        XCTAssertEqual(head.status, 200)
        XCTAssertTrue(head.body.isEmpty)
    }

    @MainActor
    func testWKScoreLoopsOnBundledOriginRegionsOneToFour() async throws {
        try await verifyScoreLoops(firstCue: 1, lastCue: 12)
    }

    @MainActor
    func testWKScoreLoopsOnBundledOriginRegionsFiveToEight() async throws {
        try await verifyScoreLoops(firstCue: 13, lastCue: 24)
    }

    @MainActor
    private func verifyScoreLoops(firstCue: Int, lastCue: Int) async throws {
        let name = "ScarletScoreTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        let host = GameHost(save: GameSave(defaults: defaults), websiteDataStore: .nonPersistent())
        try await waitForDocument(host)
        let report = try await bridgeCall("""
        const catalog = window.SCARLET_BATTLE_SCORE?.cues;
        if (!catalog || Object.keys(catalog).length !== 24) return "Expected 24 regional score slots";
        for (let id = \(firstCue); id <= \(lastCue); id++) {
          const cue = catalog[id];
          try {
            if (!cue || !cue.url || cue.id !== id || cue.region !== Math.ceil(id/3)) throw Error("bad cue map");
            const bytes = await new Promise((resolve, reject) => {
              const request = new XMLHttpRequest();
              request.open("GET", cue.url);
              request.responseType = "arraybuffer";
              request.timeout = 10000;
              request.onload = () => request.response?.byteLength > 44 ? resolve(request.response) : reject(Error("empty response"));
              request.onerror = request.ontimeout = () => reject(Error("failed to load local recording"));
              request.send();
            });
            const length = 4096, rate = 32000;
            const output = new OfflineAudioContext(2, length*2, rate);
            const recording = await output.decodeAudioData(bytes);
            const first = Math.round(cue.loopStart*rate), end = Math.round(cue.loopEnd*rate);
            if (recording.numberOfChannels !== 2 || first < 0 || end > recording.length || end-first < rate) throw Error("invalid PCM or loop bounds");
            const voice = output.createBufferSource();
            voice.buffer = recording;
            voice.loop = true;
            voice.loopStart = cue.loopStart;
            voice.loopEnd = cue.loopEnd;
            voice.connect(output.destination);
            voice.start(0, (end-length)/rate);
            const rendered = await output.startRendering();
            let maxError = 0, energy = 0;
            for (let channel=0; channel<2; channel++) {
              const actual = rendered.getChannelData(channel), reference = recording.getChannelData(channel);
              for (let i=0; i<length*2; i++) {
                const position = i<length ? end-length+i : first+i-length;
                maxError = Math.max(maxError, Math.abs(actual[i]-reference[position]));
                energy += actual[i]*actual[i];
              }
            }
            if (!(energy>0.001 && maxError<0.003)) throw Error("silent or incorrect rendered seam: " + maxError);
          } catch (error) { return "Score " + id + " (" + cue?.url + "): " + String(error); }
        }
        return "pass";
        """, in: host)
        XCTAssertEqual(report as? String, "pass", "Bundled Web Audio loop verification: \(report)")
    }

    @MainActor
    func testDiscoveredFinaleReplaysFromGalleryInBothLanguages() async throws {
        let suite = "ScarletFinaleTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        let progress = #"{"version":1,"wins":{"S48":{"clear":true,"score":5180}},"journey":{"endingsAt":{"crossedSeam":1}}}"#
        XCTAssertTrue(save.save(progress, for: "skies.progress.v1"))
        XCTAssertTrue(save.save(#"{"version":1,"locale":"en","sound":false}"#, for: "skies.settings.v1"))
        let host = GameHost(save: save, websiteDataStore: .nonPersistent())
        try await presentJourney(host)
        defer { host.webView.removeFromSuperview() }
        try await waitForDocument(host)
        let endingReplay = try await bridgeCall("""
        const action = (key, value) => document.querySelector('[data-action="'+key+'"]'+(value?'[data-key="'+value+'"]':''));
        action('archive').click();
        action('gallery').click();
        if (action('open-art','brokenCore')) return 'Unplayed ending is visible';
        action('open-art','crossedSeam').click();
        action('watch-ending','crossedSeam').click();
        const here = () => document.querySelector('.ending-keepsake b')?.textContent;
        const en = here();
        action('language').click();
        const zh = here();
        const passengers = [];
        for (let card = 2; card <= 6; card++) {
            action('advance').click();
            passengers.push(...Array.from(document.querySelectorAll('.passenger-roll b'), n => n.textContent));
        }
        const lastLine = document.querySelector('.spoken-line p').textContent;
        action('advance').click();
        if (!document.querySelector('.ending-rumor')) return 'Missing alternate ending hint';
        if (!document.querySelector('.credits-roll').textContent.includes('渡口燈影')) return 'Missing ferry theme credit';
        action('previous').click();
        if (document.querySelector('.spoken-line p')?.textContent !== lastLine) return 'Wrong previous card';
        action('advance').click();
        action('return-ending').click();
        if (!action('watch-ending','crossedSeam')) return 'Gallery lost the selected plate';
        return [en,zh,passengers.join('、'),lastLine,document.documentElement.lang].join('/');
        """, in: host)
        XCTAssertEqual(endingReplay as? String, "A place left empty/留下的空位/高春、何素雲、邱順、林雀、沈觀、陸茵、陶小石/也算上我們。/zh-Hant")
    }

    @MainActor
    func testFirstSortieShowsEarlyLocalizedFlightSignAndResumes() async throws {
        let suite = "ScarletSignTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        XCTAssertTrue(save.save(#"{"version":1,"introSeen":true,"lastStage":1,"wins":{}}"#, for: "skies.progress.v1"))
        XCTAssertTrue(save.save(#"{"version":1,"locale":"zh-Hant","sound":false,"assist":true}"#, for: "skies.settings.v1"))
        let host = GameHost(save: save, websiteDataStore: .nonPersistent())
        try await presentJourney(host)
        defer { host.webView.removeFromSuperview() }
        try await waitForDocument(host)
        let firstSign = try await bridgeCall("""
        const action = name => document.querySelector('[data-action="'+name+'"]');
        const waitFor = async (check,limit) => {
          const stop = Date.now()+limit;
          do { const value=check(); if(value)return value; await new Promise(resolve=>setTimeout(resolve,35)); } while(Date.now()<stop);
          throw Error('Timed out waiting for '+check.toString());
        };
        action('continue').click();
        action('start-stage').click();
        const active = () => window.SkiesFlight?.active;
        const snapshot = () => active()?.getSnapshot();
        // Complete the steering lesson before asking the HUD to show an optional route sign.
        // An uncollected ticket intentionally keeps the primary objective visible.
        await waitFor(()=>active()?.root.dataset.ready==='true' && snapshot()?.hero,20000);
        const field = document.querySelector('.sf-frame');
        const bounds = field.getBoundingClientRect();
        const hero = {...snapshot().hero};
        const origin = {x:bounds.x+bounds.width*.5,y:bounds.y+bounds.height*.7};
        const pointer = (type,x,y) => field.dispatchEvent(new PointerEvent(type,{
          bubbles:true,pointerId:29,pointerType:'touch',isPrimary:true,button:0,
          buttons:type==='pointerup'?0:1,clientX:x,clientY:y
        }));
        pointer('pointerdown',origin.x,origin.y);
        await waitFor(()=>{
          const s=snapshot(),ticket=s.markers.find(m=>m.active&&m.kind==='fare');
          if(ticket)pointer('pointermove',origin.x+(ticket.x-hero.x)*bounds.width/390,
                           origin.y+(ticket.y-hero.y)*bounds.height/720);
          return s.objective.done>0;
        },18000);
        pointer('pointerup',origin.x,origin.y);
        const sign = await waitFor(()=>{
          const activeSign=snapshot()?.routeAction;
          const hint=document.querySelector('.sf-objective[data-route-action] .sf-goaltext')?.textContent || '';
          return activeSign && hint.includes(activeSign.cue.zhHant) && activeSign;
        },38000);
        action('flight-pause').click();
        const paused = snapshot();
        await new Promise(resolve=>setTimeout(resolve,140));
        if (paused.mode!=='paused' || snapshot().t!==paused.t || snapshot().routeAction?.id!==sign.id) return 'Sign moved during pause';
        const cue = sign.cue?.zhHant || sign.cue?.zh_hant;
        if(!cue || !document.querySelector('.sf-view')) return 'Missing localized flight cue';
        action('flight-resume').click();
        await waitFor(()=>snapshot()?.mode==='playing' && snapshot().t>paused.t,6000);
        return [snapshot().stageId,document.documentElement.lang,sign.index].join('/');
        """, in: host)
        XCTAssertEqual(firstSign as? String, "S01/zh-Hant/1")
    }

    @MainActor
    func testOfflinePrivacyPolicyLoadsInBothLanguages() async throws {
        let suite = "ScarletPrivacyTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        XCTAssertTrue(save.save(#"{"version":1,"locale":"en","sound":false}"#, for: "skies.settings.v1"))
        let host = GameHost(save: save, websiteDataStore: .nonPersistent())
        try await presentJourney(host)
        defer { host.webView.removeFromSuperview() }
        try await waitForDocument(host)
        let privacyPage = try await bridgeCall("""
        const action = name => document.querySelector('[data-action="'+name+'"]');
        action('settings').click();
        document.querySelector('a[data-policy]').click();
        const policy = async lang => {
          const deadline=Date.now()+8000;
          while(Date.now()<deadline){
            const doc=document.querySelector('.privacy-document')?.contentDocument;
            const article=doc?.querySelector('article[lang="'+lang+'"]');
            if (doc?.documentElement.lang===lang && article && !article.hidden &&
                article.querySelector('a[href="mailto:support@foxforgestudio.ai"]')) return true;
            await new Promise(resolve=>setTimeout(resolve,55));
          }
          return false;
        };
        const english=await policy('en');
        action('language').click();
        const chinese=await policy('zh-Hant');
        action('privacy-back').click();
        return [english,chinese,document.querySelector('#app').dataset.screen].join('/');
        """, in: host)
        XCTAssertEqual(privacyPage as? String, "true/true/settings")
    }

    func testNativeSavePrehydratesCampaignSettingsAndReplayRecords() throws {
        let suite = "ScarletSaveTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        XCTAssertTrue(save.save(#"{"version":1,"wins":{"S01":{"clear":true}}}"#, for: "skies.progress.v1"))
        XCTAssertTrue(save.save(#"{"version":1,"locale":"zh-Hant"}"#, for: "skies.settings.v1"))
        XCTAssertTrue(save.save(#"{"version":1,"days":{}}"#, for: "skies.replay.v1"))
        XCTAssertFalse(save.save("{}", for: "skies.webPreview.v1"))
        XCTAssertFalse(save.save("invalid", for: "skies.progress.v1"))
        let fresh = GameSave(defaults: defaults)
        let snapshot = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(fresh.initialJSON.utf8)) as? [String: String])
        XCTAssertEqual(snapshot.count, 3)
        XCTAssertEqual(snapshot["skies.replay.v1"], save.load("skies.replay.v1"))
        XCTAssertEqual(snapshot["skies.progress.v1"], save.load("skies.progress.v1"))
        XCTAssertEqual(snapshot["skies.settings.v1"], #"{"version":1,"locale":"zh-Hant"}"#)
    }

    @MainActor
    private func presentJourney(_ host: GameHost) async throws {
        // The hosted test application's active scene supplies the display link.
        // A detached WKWebView can run script while its animation frames are suspended.
        let deadline = ContinuousClock.now.advanced(by: .seconds(10))
        repeat {
            let window = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
                .filter { $0.activationState == .foregroundActive }
                .flatMap { $0.windows }.first { $0.isKeyWindow && !$0.isHidden }
            if let window, let container = window.rootViewController?.viewIfLoaded,
               container.window === window, !container.bounds.isEmpty {
                let view = host.webView
                view.frame = container.bounds
                view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                container.addSubview(view)
                container.layoutIfNeeded()
                return
            }
            try await Task.sleep(for: .milliseconds(100))
        } while ContinuousClock.now < deadline
        throw NSError(domain: "ScarletSkiesTests", code: 2, userInfo: [
            NSLocalizedDescriptionKey: "Journey presentation failed. No visible foreground test window with a laid-out root view."
        ])
    }

    @MainActor
    private func waitForDocument(_ host: GameHost) async throws {
        let deadline = Date().addingTimeInterval(40)
        var observed = "No document response"
        while Date() < deadline {
            do {
                let snapshot = try await host.webView.evaluateJavaScript("""
                [document.readyState, !!window.SkiesNative,
                 document.querySelector('#app')?.dataset.screen || 'missing-app'].join('/')
                """)
                observed = snapshot as? String ?? "Unreadable document response"
                if observed == "complete/true/home" { return }
            } catch {
                observed = error.localizedDescription
            }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw NSError(domain: "ScarletSkiesTests", code: 1, userInfo: [NSLocalizedDescriptionKey:
            "Bundled game did not reach the title with the native bridge within 40s. Last readyState/bridge/screen: \(observed)"])
    }

    @MainActor
    private func bridgeCall(_ body: String, in host: GameHost) async throws -> Any {
        try await withCheckedThrowingContinuation { continuation in
            host.webView.callAsyncJavaScript(body, arguments: [:], in: nil, in: .page) { result in
                continuation.resume(with: result)
            }
        }
    }

    @MainActor
    func testWKBridgeWritesAndPrehydratesAfterRecreation() async throws {
        let name = "ScarletBridgeTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        let storage = GameSave(defaults: defaults)
        let host = GameHost(save: storage)
        try await waitForDocument(host)
        let written = try await bridgeCall(
            "return await SkiesNative.save('skies.settings.v1', JSON.stringify({version:1,locale:'zh-Hant',haptics:false}));", in: host)
        XCTAssertEqual((written as? NSNumber)?.boolValue, true)
        let blocked = try await bridgeCall("return await SkiesNative.save('skies.webPreview.v1','{}');", in: host)
        XCTAssertEqual((blocked as? NSNumber)?.boolValue, false)
        let muted = try await bridgeCall("return await SkiesNative.feedback('hit');", in: host)
        XCTAssertEqual((muted as? NSNumber)?.boolValue, false)
        let restored = GameHost(save: storage)
        try await waitForDocument(restored)
        let read = try await restored.webView.evaluateJavaScript("JSON.parse(SkiesNative.load('skies.settings.v1')).locale")
        XCTAssertEqual(read as? String, "zh-Hant")
        _ = try await restored.webView.evaluateJavaScript("""
        window.__sawInactive = new Promise(resolve => {
          window.addEventListener('skies:lifecycle', e => { if (e.detail.active === false) resolve(true); });
          setTimeout(() => resolve(false), 5000);
        }); true;
        """)
        restored.setActive(false)
        let observed = try await bridgeCall("return await window.__sawInactive;", in: restored)
        XCTAssertEqual((observed as? NSNumber)?.boolValue, true)
    }

    @MainActor
    func testArmoryWeaponPreviewsSurviveRapidSwitching() async throws {
        let suite = "ScarletRangeTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        XCTAssertTrue(save.save(#"{"version":1,"locale":"en","sound":false,"reducedMotion":false}"#, for: "skies.settings.v1"))
        let host = GameHost(save: save, websiteDataStore: .nonPersistent())
        try await presentJourney(host)
        defer { host.webView.removeFromSuperview() }
        try await waitForDocument(host)
        let result = try await bridgeCall("""
        const button = (action, id) => document.querySelector('[data-action="'+action+'"]'+(id?'[data-key="'+id+'"]':''));
        const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
        const errors = [];
        const record = e => errors.push(String(e.message));
        window.addEventListener('error', record);
        try {
          button('armory').click();
          const weapons = SKIES_DATA.gear.items.filter(item => item.slot==='weapon').map(item => item.id);
          if (weapons.length !== 8) return 'Expected eight weapon patterns';
          let preview = null;
          for (let index=0; index<24; index++) {
            if (preview) button('close-item').click();
            const id = weapons[index % weapons.length];
            button('item', id).click();
            preview = document.querySelector('.armory-range canvas');
            if (preview?.dataset.weapon !== id) return 'Missing weapon preview for '+id;
            await delay(16);
          }
          const ctx = preview.getContext('2d');
          const pixels = ctx.getImageData(0, 0, preview.width, preview.height).data;
          if (!pixels.some((value,index) => index%4===3 && value>0)) return 'Empty weapon preview';
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const first = preview.toDataURL(), deadline = performance.now()+6000;
            while (preview.toDataURL() === first) {
              if (performance.now() >= deadline) return 'The final weapon preview stopped animating';
              await delay(30);
            }
          }
          button('home').click();
          await delay(32);
          return errors.join(', ') || 'pass';
        } finally { window.removeEventListener('error', record); }
        """, in: host)
        XCTAssertEqual(result as? String, "pass")
    }

    @MainActor
    func testEarnedModifierSurvivesNativeRelaunchAndChangesFlight() async throws {
        let suite = "ScarletCarryTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let save = GameSave(defaults: defaults)
        let progressKey = "skies.progress.v1"
        let legacy = #"{"version":1,"introSeen":true,"lastStage":2,"wins":{"S01":{"clear":true,"score":608}}}"#
        XCTAssertTrue(save.save(legacy, for: progressKey))
        XCTAssertTrue(save.save(#"{"version":1,"locale":"en","sound":false,"reducedMotion":true}"#, for: "skies.settings.v1"))
        do {
            let armory = GameHost(save: save, websiteDataStore: .nonPersistent())
            try await presentJourney(armory)
            defer { armory.webView.removeFromSuperview() }
            try await waitForDocument(armory)
            let fitted = try await bridgeCall("""
            const button = (action, key) => document.querySelector('[data-action="'+action+'"]'+(key?'[data-key="'+key+'"]':''));
            button('armory').click();
            button('item','G07').click();
            if (!button('fit-gear','G07')) {
                const remove = button('unfit-gear');
                if (!remove) return 'Legacy S01 reward is unavailable in Armory';
                remove.click();
                if (!button('fit-gear','G07')) button('item','G07').click();
            }
            button('fit-gear','G07').click();
            return JSON.parse(SkiesNative.load('skies.progress.v1')).armory.slots.modifier;
            """, in: armory)
            XCTAssertEqual(fitted as? String, "G07")
            let deadline = Date().addingTimeInterval(5)
            var persistedModifier: String?
            repeat {
                if let raw = save.load(progressKey),
                   let state = try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any],
                   let inventory = state["armory"] as? [String: Any],
                   let slots = inventory["slots"] as? [String: Any] {
                    persistedModifier = slots["modifier"] as? String
                }
                if persistedModifier == "G07" { break }
                try await Task.sleep(nanoseconds: 50_000_000)
            } while Date() < deadline
            XCTAssertEqual(persistedModifier, "G07", "The Armory selection did not reach app-owned storage.")
        }
        let relaunched = GameHost(save: GameSave(defaults: defaults), websiteDataStore: .nonPersistent())
        try await presentJourney(relaunched)
        defer { relaunched.webView.removeFromSuperview() }
        try await waitForDocument(relaunched)
        let result = try await bridgeCall("""
        const action = key => document.querySelector('[data-action="'+key+'"]');
        action('continue').click();
        if (document.getElementById('app').dataset.screen === 'brief') action('start-stage').click();
        const deadline = Date.now()+12000;
        while (!document.querySelector('.sf-view[data-ready="true"]') && Date.now()<deadline) {
            await new Promise(resolve=>setTimeout(resolve,60));
        }
        const f=window.SkiesFlight?.active, state=f?.getSnapshot();
        const saved=JSON.parse(SkiesNative.load('skies.progress.v1'));
        return [state?.stageId,state?.slots.modifier,f?.game?.stats.pierce,state?.rank,saved.wins.S01.score].join('/');
        """, in: relaunched)
        XCTAssertEqual(result as? String, "S02/G07/3/1/608", "Expected one extra shot penetration in the next flight.")
    }

    @MainActor
    func testRestartFromLegacyCheckpointKeepsDiscoveriesThroughRelaunch() async throws {
        let name = "ScarletRestartTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        let save = GameSave(defaults: defaults)
        let progressKey = "skies.progress.v1"
        let legacy = #"{"version":1,"introSeen":true,"lastStage":2,"touched":10,"wins":{"S01":{"clear":true,"formations":true,"noHit":false,"score":3140}}}"#
        XCTAssertTrue(save.save(legacy, for: progressKey))
        XCTAssertTrue(save.save(#"{"version":1,"locale":"zh-Hant","haptics":false,"scrollTerrain":false}"#, for: "skies.settings.v1"))
        let host = GameHost(save: save, websiteDataStore: .nonPersistent())
        try await presentJourney(host)
        defer { host.webView.removeFromSuperview() }
        try await waitForDocument(host)
        let transition = try await bridgeCall("""
        const button = action => document.querySelector('[data-action="' + action + '"]');
        const tap = action => {
            const el = button(action);
            if (!el || el.disabled) throw Error('Unavailable restart action: ' + action);
            el.click();
        };
        const progress = () => JSON.parse(SkiesNative.load('skies.progress.v1'));
        tap('new-run');
        tap('cancel-modal');
        const retained = progress();
        if (retained.lastStage !== 2 || !retained.wins.S01?.clear || document.querySelector('#app').dataset.screen !== 'home')
            throw Error('Cancel altered the current journey');
        tap('new-run');
        tap('confirm-restart');
        if (document.querySelector('.prologue10')?.dataset.beat !== '1') throw Error('Restart missed opening card 1');
        tap('advance');
        return document.querySelector('.prologue10')?.dataset.beat;
        """, in: host)
        XCTAssertEqual(transition as? String, "2")
        // The JavaScript bridge acknowledges the UI change before UserDefaults is written.
        let deadline = Date().addingTimeInterval(25)
        var native: [String: Any] = [:]
        repeat {
            if let raw = save.load(progressKey) {
                native = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
            }
            if (native["runEpoch"] as? Int ?? 0) > 0, native["openingPage"] as? Int == 1 { break }
            try await Task.sleep(nanoseconds: 50_000_000)
        } while Date() < deadline
        XCTAssertGreaterThan(native["runEpoch"] as? Int ?? 0, 0)
        XCTAssertEqual(native["lastStage"] as? Int, 1)
        XCTAssertEqual(native["introSeen"] as? Bool, false)
        XCTAssertEqual(native["openingPage"] as? Int, 1)
        XCTAssertEqual(native["runClears"] as? [String], [])
        let wins = try XCTUnwrap(native["wins"] as? [String: [String: Any]])
        XCTAssertEqual(wins["S01"]?["score"] as? Int, 3140)
        XCTAssertEqual(wins["S01"]?["formations"] as? Bool, true)

        host.webView.removeFromSuperview()
        let reopened = GameHost(save: GameSave(defaults: defaults), websiteDataStore: .nonPersistent())
        try await presentJourney(reopened)
        defer { reopened.webView.removeFromSuperview() }
        try await waitForDocument(reopened)
        let readback = try await bridgeCall("""
        const p = JSON.parse(SkiesNative.load('skies.progress.v1'));
        const prefs = JSON.parse(SkiesNative.load('skies.settings.v1'));
        document.querySelector('[data-action="continue"]').click();
        const resumePage = document.querySelector('.prologue10')?.dataset.beat;
        document.querySelector('[data-action="skip-opening"]').click();
        return [p.lastStage, p.wins.S01.score, prefs.locale, prefs.haptics, prefs.scrollTerrain,
                resumePage, document.querySelector('#app').dataset.screen].join('/');
        """, in: reopened)
        XCTAssertEqual(readback as? String, "1/3140/zh-Hant/false/false/2/flight")
    }

    @MainActor
    func testFirstFlightShowsThreeIllustratedStoryPagesInBothLanguages() async throws {
        for locale in ["en", "zh-Hant"] {
            let suite = "ScarletTitleTest." + UUID().uuidString
            let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
            defer { defaults.removePersistentDomain(forName: suite) }
            let save = GameSave(defaults: defaults)
            XCTAssertTrue(save.save(#"{"version":1,"introSeen":false,"wins":{}}"#, for: "skies.progress.v1"))
            let initialLocale = locale == "en" ? "zh-Hant" : "en"
            let settings = try JSONSerialization.data(withJSONObject: ["version": 1, "locale": initialLocale, "reducedMotion": locale == "zh-Hant"] as [String: Any])
            XCTAssertTrue(save.save(try XCTUnwrap(String(data: settings, encoding: .utf8)), for: "skies.settings.v1"))
            do {
                let menu = GameHost(save: save, websiteDataStore: .nonPersistent())
                try await presentJourney(menu)
                defer { menu.webView.removeFromSuperview() }
                try await waitForDocument(menu)
                let switched = try await bridgeCall("""
                const before=document.documentElement.lang;
                document.querySelector('[data-action="language"]').click();
                return before+'/'+document.documentElement.lang;
                """, in: menu)
                XCTAssertEqual(switched as? String, "\(initialLocale)/\(locale)")

                // The in-page mirror is synchronous, but the native write is acknowledged asynchronously.
                let deadline = Date().addingTimeInterval(5)
                var persisted: [String: Any] = [:]
                repeat {
                    let raw = try XCTUnwrap(save.load("skies.settings.v1"))
                    persisted = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
                    if persisted["locale"] as? String == locale { break }
                    try await Task.sleep(nanoseconds: 50_000_000)
                } while Date() < deadline
                XCTAssertEqual(persisted["version"] as? Int, 1)
                XCTAssertEqual(persisted["locale"] as? String, locale, "Language selection did not reach the native save.")
            }
            let host = GameHost(save: GameSave(defaults: defaults), websiteDataStore: .nonPersistent())
            try await presentJourney(host)
            defer { host.webView.removeFromSuperview() }
            try await waitForDocument(host)
            let outcome = try await bridgeCall("""
            const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            const screen=()=>document.querySelector('#app')?.dataset.screen;
            let phase='visible title';
            const wait=async (label,predicate,budget=8000)=>{
                phase=label;
                const deadline=performance.now()+budget;
                while(!predicate()){
                    const error=window.SkiesFlight?.active?.error;
                    if(error)throw error;
                    if(performance.now()>=deadline)throw Error('deadline exceeded');
                    await delay(50);
                }
            };
            const tap=action=>{
                phase='tap '+action;
                const button=document.querySelector('[data-action="'+action+'"]');
                if(!button || button.disabled)throw Error('button unavailable');
                button.click();
            };
            try {
                await wait('visible title',()=>screen()==='home' && !document.hidden && innerWidth>0 && innerHeight>0);
                const plates=[];
                tap('continue');await wait('open first-run illustrated story',()=>screen()==='intro');
                for(let n=1;n<=3;n++){
                    phase='decode opening panel '+n;
                    const frame=document.querySelector('.prologue10');
                    if(frame?.dataset.beat!==String(n))throw Error('wrong opening panel');
                    const im=frame.querySelector('img');
                    await im.decode();
                    if(!im.naturalWidth || !im.getBoundingClientRect().height)throw Error('opening picture missing');
                    plates.push(im.currentSrc || im.src);
                    tap('advance');
                }
                if(screen()!=='flight')throw Error('Finishing the prologue failed to launch S01');
                await wait('mount stage S01',()=>screen()==='flight' && !!window.SkiesFlight?.active?.getSnapshot()?.hero);
                const flight=window.SkiesFlight.active;
                await wait('decode stage artwork',()=>flight.root.dataset.ready==='true',25000);
                if(flight.debug.assetsFailed.length)throw Error('stage artwork failed to load');
                await wait('first live animation frames',()=>flight.getSnapshot().t>.10);
                phase='lift steering finger';
                const field=document.querySelector('[data-testid="flight-field"]');
                const p=field.getBoundingClientRect();
                if(!p.width || !p.height)throw Error('empty playfield');
                for(const type of ['pointerdown','pointerup']){
                    field.dispatchEvent(new PointerEvent(type,{pointerId:27,pointerType:'touch',isPrimary:true,
                        clientX:p.x+p.width/2,clientY:p.y+p.height*.7,buttons:type==='pointerdown'?1:0,bubbles:true}));
                }
                const lift=flight.getSnapshot().mode;
                tap('flight-pause');await wait('deliberate pause',()=>flight.getSnapshot().mode==='paused');
                // Read the same canvas that presents the rider and terrain to the player.
                // A moving overscan surface or a changing HUD cannot satisfy this assertion.
                const width=100,height=184;
                const sample=document.createElement('canvas');
                sample.width=width;sample.height=height;
                const ctx=sample.getContext('2d',{willReadFrequently:true});
                function readFrame(){
                    ctx.clearRect(0,0,width,height);
                    ctx.drawImage(field,0,0,width,height);
                    const rgba=ctx.getImageData(0,0,width,height).data;
                    return Uint8Array.from({length:width*height},(_,i)=>
                        (77*rgba[i*4]+150*rgba[i*4+1]+29*rgba[i*4+2])>>8);
                }
                function checkBanks(before,after,shouldMove){
                    for(const top of [32,76,120]){
                        function cost(dx,dy){
                            let sum=0;
                            for(let y=top;y<top+14;y++)for(const start of [9,71]){
                                for(let x=start;x<start+19;x++){
                                    const original=before[y*width+x],moved=after[(y+dy)*width+x+dx];
                                    sum+=Math.min(20,Math.abs(original-moved));
                                }
                            }
                            return sum/(14*38);
                        }
                        const zero=cost(0,0);
                        let best=Infinity,shift=0;
                        for(let dy=2;dy<=28;dy++)for(let dx=-2;dx<=2;dx++){
                            const score=cost(dx,dy);
                            if(score<best){best=score;shift=dy;}
                        }
                        // Combat continues while the scenery is held. Compare registration of the same
                        // landmarks, so an entering spirit changing a patch cannot imply travel.
                        if(shouldMove ? zero<1 || best>=zero*.82 : best<1 || zero>=best*.82)
                            throw Error('Visible terrain row '+top+', requested scroll='+shouldMove+
                                ', zero='+zero.toFixed(2)+', translated='+best.toFixed(2)+', down='+shift);
                    }
                }
                const pausedFrame=readFrame(),pauseTime=flight.getSnapshot().t;
                await delay(180);
                const later=readFrame();
                if(flight.getSnapshot().t!==pauseTime || later.some((value,i)=>value!==pausedFrame[i]))
                    throw Error('paused foreground or clock advanced');
                const reduced=document.documentElement.lang==='zh-Hant';
                if(flight.prefs.reducedMotion!==reduced || flight.prefs.scrollTerrain!==true)
                    throw Error('previous-generation settings unexpectedly stopped forward travel');
                async function resumeAndMeasure(shouldMove){
                    tap('flight-resume');
                    await wait('resume control',()=>flight.getSnapshot().mode==='playing');
                    const t=flight.getSnapshot().t;
                    await wait('first presented frame after resume',()=>flight.getSnapshot().t>t+.07);
                    const at=flight.getSnapshot().t,before=readFrame();
                    await wait('advance visible flight',()=>flight.getSnapshot().t>=at+.52);
                    phase='measuring visible banks with scrolling '+shouldMove;
                    checkBanks(before,readFrame(),shouldMove);
                }
                await resumeAndMeasure(true);
                for(const enabled of [false,true]){
                    tap('flight-pause');await wait('pause to set scenery',()=>flight.getSnapshot().mode==='paused');
                    tap('flight-terrain');
                    const saved=JSON.parse(window.SkiesNative.load('skies.settings.v1'));
                    if(flight.getSnapshot().mode!=='paused' || flight.prefs.scrollTerrain!==enabled ||
                       saved.scrollTerrain!==enabled || saved.reducedMotion!==reduced)
                        throw Error('independent scenery choice did not persist while paused');
                    await resumeAndMeasure(enabled);
                }
                return [document.documentElement.lang,new Set(plates).size,lift,flight.getSnapshot().stageId].join('/');
            } catch(error) {
                const f=window.SkiesFlight?.active,s=f?.getSnapshot();
                return 'Journey checkpoint '+phase+' | '+String(error)+' | '+JSON.stringify({
                    locale:document.documentElement.lang, screen:screen(), visibility:document.visibilityState,
                    viewport:[innerWidth,innerHeight], ready:f?.root.dataset.ready, mode:s?.mode, time:s?.t,
                    frames:f?.debug.frames, missing:f?.debug.assetsFailed, renderError:String(f?.error||'')
                });
            }
            """, in: host)
            XCTAssertEqual(outcome as? String, "\(locale)/3/playing/S01")
        }
    }

    func testBundledArtworkDecodesEveryFrameWithImageIO() throws {
        let root = try webRoot().appendingPathComponent("assets", isDirectory: true)
        let enumerator = try XCTUnwrap(FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil))
        let files = enumerator.compactMap { $0 as? URL }
        let motionFolders: Set<String> = ["spirit-motion", "guardian-motion"]
        let motion = files.filter { motionFolders.contains($0.deletingLastPathComponent().lastPathComponent) }
        let motionIDs = (1...24).map { String(format: "spirit-motion/E%02d.webp", $0) }
            + (1...48).map { String(format: "spirit-motion/L%02d.webp", $0) }
            + (1...48).map { String(format: "guardian-motion/B%02d.webp", $0) }
        XCTAssertEqual(Set(motion.map { $0.path }), Set(motionIDs.map { root.appendingPathComponent($0).path }))
        let images = files.filter { ["png", "webp"].contains($0.pathExtension.lowercased()) }
        XCTAssertGreaterThanOrEqual(images.count, 335)
        let gearImages = images.filter { $0.deletingLastPathComponent().lastPathComponent == "gear" }
        let expectedGear = (1...40).map { String(format: "G%02d.webp", $0) }
        XCTAssertEqual(Set(gearImages.map(\.lastPathComponent)), Set(expectedGear))
        XCTAssertEqual(images.filter { $0.lastPathComponent.hasSuffix("_turntable.png") }.count, 7)
        for url in images {
            try autoreleasepool {
                let source = try XCTUnwrap(CGImageSourceCreateWithURL(url as CFURL, nil), url.lastPathComponent)
                let frames = CGImageSourceGetCount(source)
                let expectedCount = url.lastPathComponent.hasSuffix("_turntable.png") ? 24 : 1
                XCTAssertEqual(frames, expectedCount, url.lastPathComponent)
                for number in 0..<frames {
                    try autoreleasepool {
                        let options = [kCGImageSourceShouldCacheImmediately: true] as CFDictionary
                        let image = try XCTUnwrap(CGImageSourceCreateImageAtIndex(source, number, options),
                                                  "\(url.lastPathComponent), frame \(number)")
                        XCTAssertGreaterThan(image.width, 0)
                        XCTAssertGreaterThan(image.height, 0)
                    }
                }
            }
        }
    }

    @MainActor
    private func verifyLaunchPainting() throws {
        let controller = try XCTUnwrap(UIStoryboard(name: "FlightLaunch", bundle: .main).instantiateInitialViewController())
        let screen = try XCTUnwrap(controller.view)
        let painting = try XCTUnwrap(screen.subviews.compactMap { $0 as? UIImageView }.first)
        let image = try XCTUnwrap(painting.image)
        XCTAssertEqual(painting.contentMode, .scaleAspectFill)
        XCTAssertEqual(image.size.width / image.size.height, 852.0 / 1846.0, accuracy: 0.001)
        // Bounds of A-Ling's visible silhouette in the portrait master, including cape and sword.
        let figure = CGRect(x: 15.0 / 852, y: 410.0 / 1846, width: 811.0 / 852, height: 540.0 / 1846)
        for size in [CGSize(width: 320, height: 568), CGSize(width: 393, height: 852),
                     CGSize(width: 420, height: 912), CGSize(width: 941, height: 2048)] {
            screen.frame = CGRect(origin: .zero, size: size)
            screen.setNeedsLayout()
            screen.layoutIfNeeded()
            XCTAssertEqual(painting.frame, screen.bounds, "The launch painting must reach all four edges.")
            let scale = max(size.width / image.size.width, size.height / image.size.height)
            let w = image.size.width * scale, h = image.size.height * scale
            let projected = CGRect(x: (size.width - w) / 2 + figure.minX * w,
                                   y: (size.height - h) / 2 + figure.minY * h,
                                   width: figure.width * w, height: figure.height * h)
            XCTAssertTrue(screen.bounds.insetBy(dx: 4, dy: 4).contains(projected),
                          "Launch crop clips A-Ling at \(size). Projected figure is \(projected).")
        }
    }

    @MainActor
    func testWKGameAssetsDecodeAndDrawFromBundleOrigin() async throws {
        try verifyLaunchPainting()
        try await checkWebArtwork("presentation")
    }

    @MainActor
    func testWKStageSceneryInAllRegionsDecodesFromBundleOrigin() async throws {
        try await checkWebArtwork("scenery")
    }

    @MainActor
    func testWKSpiritsPaintEveryRegisteredPose() async throws {
        try await checkWebArtwork("spirits")
    }

    @MainActor
    func testWKGuardiansOneThroughTwentyFourPaintEveryPose() async throws {
        try await checkWebArtwork("guardians-first")
    }

    @MainActor
    func testWKGuardiansTwentyFiveThroughFortyEightPaintEveryPose() async throws {
        try await checkWebArtwork("guardians-last")
    }

    @MainActor
    private func checkWebArtwork(_ group: String) async throws {
        let defaultsName = "ScarletImageTests." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: defaultsName))
        defer { defaults.removePersistentDomain(forName: defaultsName) }
        let host = GameHost(save: GameSave(defaults: defaults), websiteDataStore: .nonPersistent())
        try await waitForDocument(host)
        let report = try await bridgeCall("""
        if (typeof window.SkiesFlyover?.create !== "function" ||
            typeof window.SkiesCombatPaint !== "function" ||
            typeof window.SkiesFlightSound?.FlightMix !== "function") return "Flight presentation modules failed to load";
        const art = window.SKIES_ASSETS;
        const spiritIDs = Object.keys(art.enemies);
        if (!window.SkiesSpiritMotion || spiritIDs.length !== 72 ||
            !window.SkiesGuardianAtlases || Object.keys(window.SkiesGuardianAtlases).length !== 48)
          return "Flight animation registry is incomplete";
        const motionSizes = new Map(spiritIDs.map(id => [window.SkiesSpiritMotion.source(id), [576,576]]));
        for (const guardian of Object.values(window.SkiesGuardianAtlases)) {
          motionSizes.set(guardian.url, [guardian.tile[0]*6, guardian.tile[1]*7]);
        }
        if (motionSizes.size !== 120) return "Expected 120 distinct registered motion textures";
        const presentation = [ 'assets/brand/title-landscape.jpg', art.title, art.titlePortrait, ...Object.values(art.hero).filter(p=>typeof p==='string' && p.endsWith('.png')),
          art.enemies.E01, art.bosses.B02, art.bossParts.B02.body, ...Object.values(art.gear), art.modelRenders.jade_flight_sword,
          "assets/blender/jade_flight_sword_turntable.png", ...Object.values(art.combatArt),
          ...Object.values(art.regions), ...Object.values(art.modelRenders), ...Object.values(art.cockpit),
          ...['title','prologue-1','prologue-2','prologue-3','epilogue'].map(name=>'assets/story10/'+name+'.jpg'), ...Object.values(window.SkiesCast10).flatMap(c=>[c.boss.art,c.minion.art])];
        const scenery = Array.from({length:48},(_,i)=>String(i+1).padStart(2,'0')).flatMap(n=>
            ['assets/campaign10/stage-'+n+'.webp','assets/campaign10/floor-'+n+'.webp','assets/campaign10/edge-'+n+'.webp','assets/overhead11/S'+n+'.webp','assets/story10/bridge-'+n+'.jpg','assets/quest10/S'+n+'.png']);
        const guardians = Object.entries(window.SkiesGuardianAtlases).sort(([a],[b]) => a.localeCompare(b))
          .map(([,entry]) => entry.url);
        const groups = {
          presentation, scenery, spirits:spiritIDs.map(id=>window.SkiesSpiritMotion.source(id)),
          "guardians-first":guardians.slice(0,24), "guardians-last":guardians.slice(24)
        };
        const group = "\(group)";
        const paths = [...new Set(groups[group])];
        const expected = {scenery:288, spirits:72, "guardians-first":24, "guardians-last":24};
        if (!paths.length || (expected[group] && paths.length !== expected[group])) return "Invalid artwork group "+group;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 32;
        const c = canvas.getContext("2d", {willReadFrequently:true});
        const failed = [];
        async function paint(path) {
          try {
            if (!path || new URL(path,location.href).protocol !== "scarlet:") throw Error("Invalid bundled URL");
            const image = new Image();
            image.src = path;
            await image.decode();
            if (!image.naturalWidth || !image.naturalHeight) throw Error("No decoded dimensions");
            const grid = motionSizes.get(path);
            if (grid && (image.naturalWidth !== grid[0] || image.naturalHeight !== grid[1]))
              throw Error("Decoded atlas does not match its registered pose grid");
            if (grid) {
              // Paint each registered pose and check its sampled alpha on the actual game origin.
              const cols = path.includes("/guardian-motion/") ? 6 : 4;
              const rows = cols === 6 ? 7 : 4;
              canvas.width = cols * 16;
              canvas.height = rows * 16;
              c.drawImage(image,0,0,canvas.width,canvas.height);
              const bytes = c.getImageData(0,0,canvas.width,canvas.height).data;
              for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
                let drawn = false;
                for (let y = row*16; y < (row+1)*16 && !drawn; y++)
                  for (let x = col*16; x < (col+1)*16; x++)
                    if (bytes[(y*canvas.width+x)*4+3] > 16) { drawn = true; break; }
                if (!drawn) throw Error("Empty painted pose "+(row*cols+col));
              }
            } else {
              c.clearRect(0,0,canvas.width,canvas.height);
              c.drawImage(image,0,0,32,32);
            }
          } catch(error) { failed.push(String(path) + " " + String(error)); }
        }
        // Two decoders allow IO to overlap without piling up full-size guardian surfaces.
        for (let i=0; i<paths.length; i+=2) await Promise.all(paths.slice(i,i+2).map(paint));
        return failed.join("\\n");
        """, in: host)
        XCTAssertEqual(report as? String, "", "WebKit failed to paint bundled game artwork: \(report)")
    }

    @MainActor
    func testFreeCampaignContinuesOfflineAcrossAllRegions() async throws {
        for (locale, nextStage) in [("en", 7), ("zh-Hant", 48)] {
            let suite = "ScarletFreeTests." + UUID().uuidString
            let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
            defer { defaults.removePersistentDomain(forName: suite) }
            let save = GameSave(defaults: defaults)
            let wins = Dictionary(uniqueKeysWithValues: (1..<nextStage).map {
                (String(format: "S%02d", $0), ["clear": true])
            })
            let legacy: [String: Any] = ["version": 1, "introSeen": true, "lastStage": nextStage, "wins": wins]
            let saved = try JSONSerialization.data(withJSONObject: legacy)
            XCTAssertTrue(save.save(try XCTUnwrap(String(data: saved, encoding: .utf8)), for: "skies.progress.v1"))
            XCTAssertTrue(save.save("{\"version\":1,\"sound\":false,\"locale\":\"\(locale)\"}", for: "skies.settings.v1"))
            let host = GameHost(save: save, websiteDataStore: .nonPersistent())
            try await presentJourney(host)
            defer { host.webView.removeFromSuperview() }
            try await waitForDocument(host)
            let response = try await bridgeCall("""
            const target = \(nextStage);
            const app = document.querySelector('#app');
            const tap = (name) => {
              const button = app.querySelector('[data-action="'+name+'"]');
              if (!button || button.disabled) throw Error('Missing action: '+name);
              button.click();
            };
            if (['purchase','restore','status'].some(key => key in window.SkiesNative))
              throw Error('Native commerce methods remain active.');
            if (app.querySelector('[data-action="store"]')) throw Error('Store button is visible.');
            tap('routes');
            const selected = app.querySelector('[data-action="select-stage"][data-stage="'+target+'"]');
            if (!selected || selected.classList.contains('locked')) throw Error('Earned route is locked: '+target);
            selected.click();
            if (app.dataset.screen !== 'brief') throw Error('Expected the stage briefing.');
            tap('start-stage');
            return [app.dataset.screen, document.documentElement.lang].join('/');
            """, in: host)
            XCTAssertEqual(response as? String, "flight/\(locale)")
        }
    }
}
