import Foundation

/// App-owned campaign progress and player settings.
struct GameSave {
    static let keys: Set<String> = ["skies.progress.v1", "skies.settings.v1", "skies.replay.v1"]
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    func load(_ key: String) -> String? {
        guard Self.keys.contains(key) else { return nil }
        return defaults.string(forKey: "Scarlet.native." + key)
    }

    var hapticsEnabled: Bool {
        guard let raw = load("skies.settings.v1"), let bytes = raw.data(using: .utf8),
              let settings = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any] else { return true }
        return settings["haptics"] as? Bool ?? true
    }

    @discardableResult
    func save(_ raw: String, for key: String) -> Bool {
        guard Self.keys.contains(key),
              let bytes = raw.data(using: .utf8), bytes.count <= 262_144,
              let value = try? JSONSerialization.jsonObject(with: bytes), value is [String: Any] else { return false }
        defaults.set(raw, forKey: "Scarlet.native." + key)
        return true
    }

    var initialJSON: String {
        let values = Dictionary(uniqueKeysWithValues: Self.keys.compactMap { key in load(key).map { (key, $0) } })
        guard let bytes = try? JSONSerialization.data(withJSONObject: values),
              let json = String(data: bytes, encoding: .utf8) else { return "{}" }
        return json.replacingOccurrences(of: "\u{2028}", with: "\\u2028")
                   .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }
}
