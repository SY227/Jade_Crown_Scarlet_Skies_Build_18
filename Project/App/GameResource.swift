import Foundation
import UniformTypeIdentifiers
import WebKit

enum GameResource {
    static let scheme = "scarlet"
    static let host = "localhost"
    static let entry = URL(string: "scarlet://localhost/index.html")!

    static func isLocal(_ url: URL) -> Bool {
        url.scheme?.lowercased() == scheme && url.host?.lowercased() == host &&
            url.port == nil && url.user == nil && url.password == nil
    }

    static func file(for url: URL, in root: URL) -> URL? {
        guard isLocal(url), let raw = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedPath,
              let name = raw.removingPercentEncoding, !name.contains("\\"), !name.contains("\0") else { return nil }
        let components = name.split(separator: "/")
        guard !components.contains(".."), !components.contains(".") else { return nil }
        let directory = root.standardizedFileURL.resolvingSymlinksInPath()
        let relative = components.isEmpty ? "index.html" : components.joined(separator: "/")
        let file = directory.appendingPathComponent(relative).standardizedFileURL.resolvingSymlinksInPath()
        return file.path.hasPrefix(directory.path + "/") ? file : nil
    }

    enum RangeSelection: Equatable {
        case full
        case partial(Range<Int>)
        case invalid
    }

    static func requestedRange(_ header: String?, count: Int) -> RangeSelection {
        guard let header else { return .full }
        guard count > 0, header.lowercased().hasPrefix("bytes="), !header.contains(",") else { return .invalid }
        let pair = header.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard pair.count == 2 else { return .invalid }
        if pair[0].isEmpty {
            guard let n = Int(pair[1]), n > 0 else { return .invalid }
            return .partial((count - min(count, n))..<count)
        }
        guard let begin = Int(pair[0]), (0..<count).contains(begin) else { return .invalid }
        if pair[1].isEmpty { return .partial(begin..<count) }
        guard let last = Int(pair[1]), last >= begin else { return .invalid }
        return .partial(begin..<(min(last, count - 1) + 1))
    }

    static func mime(_ file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "woff": return "font/woff"
        case "png": return "image/png"
        case "webp": return "image/webp"
        case "wav": return "audio/wav"
        case "flac": return "audio/flac"
        case "m4a": return "audio/mp4"
        case "ogg": return "audio/ogg"
        case "wasm": return "application/wasm"
        default: return UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        }
    }

    struct ResourceResponse {
        let status: Int
        let headers: [String: String]
        let body: Data
    }

    static func response(url: URL, method: String, rangeHeader: String?, root: URL) -> ResourceResponse {
        func fail(_ code: Int, _ headers: [String: String] = [:]) -> ResourceResponse {
            ResourceResponse(status: code, headers: headers, body: Data())
        }
        guard method == "GET" || method == "HEAD" else { return fail(405, ["Allow": "GET, HEAD"]) }
        guard let file = file(for: url, in: root), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            return fail(404)
        }
        var headers = ["Content-Type": mime(file), "Accept-Ranges": "bytes",
                       "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "scarlet://localhost"]
        let result: Data
        let status: Int
        switch requestedRange(rangeHeader, count: data.count) {
        case .full:
            headers["Content-Length"] = String(data.count)
            result = method == "HEAD" ? Data() : data
            status = 200
        case .partial(let r):
            headers["Content-Range"] = "bytes \(r.lowerBound)-\(r.upperBound - 1)/\(data.count)"
            headers["Content-Length"] = String(r.count)
            result = method == "HEAD" ? Data() : data.subdata(in: r)
            status = 206
        case .invalid:
            return fail(416, ["Content-Range": "bytes */\(data.count)"])
        }
        return ResourceResponse(status: status, headers: headers, body: result)
    }
}

@MainActor
final class BundledGameScheme: NSObject, WKURLSchemeHandler {
    private var outstanding: [ObjectIdentifier: Task<Void, Never>] = [:]
    private let root = Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true)

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        let key = ObjectIdentifier(urlSchemeTask as AnyObject)
        let method = urlSchemeTask.request.httpMethod ?? "GET"
        let range = urlSchemeTask.request.value(forHTTPHeaderField: "Range")
        let folder = root
        outstanding[key] = Task { @MainActor [weak self] in
            let item = await Task.detached(priority: .userInitiated) {
                GameResource.response(url: url, method: method, rangeHeader: range, root: folder)
            }.value
            guard !Task.isCancelled, self?.outstanding.removeValue(forKey: key) != nil else { return }
            guard let response = HTTPURLResponse(url: url, statusCode: item.status, httpVersion: "HTTP/1.1",
                                                 headerFields: item.headers) else {
                urlSchemeTask.didFailWithError(URLError(.badServerResponse))
                return
            }
            urlSchemeTask.didReceive(response)
            if !item.body.isEmpty { urlSchemeTask.didReceive(item.body) }
            urlSchemeTask.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let key = ObjectIdentifier(urlSchemeTask as AnyObject)
        outstanding.removeValue(forKey: key)?.cancel()
    }
}
