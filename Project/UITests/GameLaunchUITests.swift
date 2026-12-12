import UIKit
import XCTest

final class GameLaunchUITests: XCTestCase {
    func testBundledGameOpensFirstRegion() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let game = XCUIApplication()
        game.launchEnvironment["SCARLET_LAUNCH_GAME_UI"] = "1"
        game.launchEnvironment["SCARLET_UI_LEGACY_MOTION_SAVE"] = "1"
        game.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        game.launch()
        let web = game.webViews.firstMatch
        require("Opening the game web view", in: game, timeout: 20) { web.exists }
        let route = flightControl(in: web, id: "title-campaign-map", labels: ["Campaign map", "航路圖"])
        require("Loading Campaign map on the title screen", in: game) { route.exists }
        for _ in 0..<3 {
            if canTap(route) { break }
            web.swipeUp()
        }
        require("Finding Campaign map on the title screen", in: game) { self.canTap(route) }
        route.tap()
        let southGate = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@", "Region 1 ·", "地域 1 ·")).firstMatch
        require("Finding Region 1 in the atlas", in: game) { self.canTap(southGate) }
        southGate.tap()
        let s01 = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "S01 ")).firstMatch
        require("Finding the unlocked S01 route", in: game) { s01.exists && s01.isEnabled }
        s01.tap()

        // The first regional arrival has a story leaf followed by the flight order.
        for label in ["Read the flight order", "Take flight"] {
            let button = web.buttons[label]
            require("Opening the S01 briefing action " + label, in: game) { button.exists }
            for _ in 0..<4 {
                let visible = button.frame.intersection(web.frame)
                if self.canTap(button) && visible.height >= min(40, button.frame.height) { break }
                web.swipeUp()
            }
            require("Reaching the S01 briefing action " + label, in: game) { self.canTap(button) }
            button.tap()
        }

        let pause = flightControl(in: web, id: "flight-pause", labels: ["Pause flight", "暫停御劍"])
        let resume = flightControl(in: web, id: "flight-resume", labels: ["Resume flight", "繼續御劍"])
        require("Launching S01 from the briefing and loading its flight controls", in: game, timeout: 25) {
            self.canTap(pause) || self.canTap(resume)
        }
        // A real system interruption may legitimately leave the game paused on entry.
        // Resume through the sheet first so the deliberate pause below is always exercised.
        if canTap(resume) {
            resume.tap()
        }
        require("Finding the ready Pause flight control in S01", in: game) {
            self.canTap(pause) && !self.canTap(resume)
        }
        pause.tap()
        require("Opening the Pause sheet with the flight control", in: game) { self.canTap(resume) }
        let terrainOn = ["Scrolling scenery · On", "場景捲動 · 開"]
        let terrain = flightControl(in: web, id: "flight-terrain", labels: terrainOn)
        require("Checking that the Build 11 save defaults to scrolling scenery", in: game) {
            terrain.exists && terrainOn.contains(terrain.label)
        }
        resume.tap()
        require("Returning from the Pause sheet to the playable field", in: game) {
            self.canTap(pause) && !self.canTap(resume)
        }

        // These are device compositor screenshots. CSS overlays, the view hierarchy and
        // WebKit presentation participate just as they do when a player resumes flight.
        Thread.sleep(forTimeInterval: 0.18)
        let first = game.screenshot()
        Thread.sleep(forTimeInterval: 0.60)
        let second = game.screenshot()
        for (label, shot) in [("A", first), ("B", second)] {
            let attachment = XCTAttachment(screenshot: shot)
            attachment.name = "S01 resumed terrain " + label
            attachment.lifetime = .keepAlways
            add(attachment)
        }
        let width = 96, height = 176
        let a = try terrainPixels(first, width: width, height: height)
        let b = try terrainPixels(second, width: width, height: height)
        for top in [34, 74, 115] {
            let still = bankError(a, b, width: width, top: top, dx: 0, dy: 0)
            var translated = Double.infinity, bestShift = 0
            for down in 2...43 {
                for side in -2...2 {
                    let cost = bankError(a, b, width: width, top: top, dx: side, dy: down)
                    if cost < translated { translated = cost; bestShift = down }
                }
            }
            let message = "Visible terrain at row \(top) requires a downward landmark shift. Stationary error \(still), translated error \(translated), shift \(bestShift)"
            XCTAssertGreaterThan(still, 1, message)
            XCTAssertLessThan(translated, still * 0.84, message)
        }
    }

    private func flightControl(in web: XCUIElement, id: String, labels: [String]) -> XCUIElement {
        // WebKit may publish a dialog trigger or pressed toggle as its own AX control type.
        // Match the actual HTML control's accessibility identifier or exact spoken name.
        let name = NSPredicate(format: "identifier == %@ OR label IN %@", id, labels as NSArray)
        return web.descendants(matching: .any).matching(name).firstMatch
    }

    private func canTap(_ element: XCUIElement) -> Bool {
        element.exists && element.isEnabled && element.isHittable
    }

    private func require(_ checkpoint: String, in game: XCUIApplication,
                         timeout: TimeInterval = 12, file: StaticString = #filePath, line: UInt = #line,
                         until condition: @escaping () -> Bool) {
        if condition() { return }
        let predicate = NSPredicate { _, _ in condition() }
        let expectation = XCTNSPredicateExpectation(predicate: predicate, object: nil)
        if XCTWaiter.wait(for: [expectation], timeout: timeout) == .completed { return }
        let screen = XCTAttachment(screenshot: game.screenshot())
        screen.name = checkpoint + " — screen"
        screen.lifetime = .keepAlways
        add(screen)
        let tree = XCTAttachment(string: game.debugDescription)
        tree.name = checkpoint + " — accessibility tree"
        tree.lifetime = .keepAlways
        add(tree)
        XCTFail("Timed out: " + checkpoint + ". See the attached screen and accessibility tree.",
                file: file, line: line)
    }

    private func terrainPixels(_ shot: XCUIScreenshot, width: Int, height: Int) throws -> [UInt8] {
        let image = try XCTUnwrap(shot.image.cgImage)
        var pixels = [UInt8](repeating: 0, count: width * height)
        let gray = CGColorSpaceCreateDeviceGray()
        try pixels.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
            let base = try XCTUnwrap(bytes.baseAddress)
            // CGImage cropping uses top-origin image coordinates. Keep that order
            // explicit so a downward-moving landmark always has a positive shift.
            for y in 0..<height {
                let top = y * image.height / height, bottom = (y + 1) * image.height / height
                let strip = try XCTUnwrap(image.cropping(to: CGRect(x: 0, y: CGFloat(top), width: CGFloat(image.width), height: CGFloat(max(1, bottom - top)))))
                let row = try XCTUnwrap(CGContext(data: base.advanced(by: y * width),
                                                 width: width, height: 1, bitsPerComponent: 8,
                                                 bytesPerRow: width, space: gray,
                                                 bitmapInfo: CGImageAlphaInfo.none.rawValue))
                row.interpolationQuality = .medium
                row.draw(strip, in: CGRect(x: 0, y: 0, width: CGFloat(width), height: 1))
            }
        }
        return pixels
    }

    private func bankError(_ a: [UInt8], _ b: [UInt8], width: Int, top: Int, dx: Int, dy: Int) -> Double {
        var sum = 0, count = 0
        // Pool both banks. Clipping limits the influence of a single passing spirit or projectile.
        for y in top..<(top + 12) {
            for start in [11, 67] {
                for x in start..<(start + 17) {
                    let before = Int(a[y * width + x]), after = Int(b[(y + dy) * width + x + dx])
                    sum += min(20, abs(before - after))
                    count += 1
                }
            }
        }
        return Double(sum) / Double(count)
    }
}
