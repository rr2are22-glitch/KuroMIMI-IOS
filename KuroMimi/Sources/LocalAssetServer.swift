import Foundation
import Darwin

/// Lightweight loopback-only HTTP/1.1 server on 127.0.0.1 serving KuroMimi's
/// embedded web UI assets and /api/music/* endpoints inside the iOS app.
/// Using real loopback HTTP guarantees full compatibility with YouTube IFrame API,
/// localStorage persistence, @font-face WOFF2, and fetch('/api/music/*').
final class LocalAssetServer {
    private let preferredPort: UInt16 = 18923
    private let webRootURL: URL
    private let acceptQueue = DispatchQueue(label: "dev.kuromimi.server.accept", qos: .userInitiated)
    private let stateLock = NSLock()

    private var listenFD: Int32 = -1
    private var running = false
    private(set) var port: UInt16 = 18923

    var baseURL: String {
        "http://127.0.0.1:\(port)"
    }

    init() {
        if let resURL = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true) {
            self.webRootURL = resURL
        } else {
            self.webRootURL = Bundle.main.bundleURL.appendingPathComponent("Web", isDirectory: true)
        }
    }

    deinit {
        stop()
    }

    @discardableResult
    func start() -> Bool {
        stateLock.lock()
        defer { stateLock.unlock() }

        if running && listenFD >= 0 {
            return true
        }

        if let (fd, boundPort) = openListeningSocket(port: preferredPort)
            ?? openListeningSocket(port: 0) {
            listenFD = fd
            port = boundPort
            running = true
            let capturedFD = fd
            acceptQueue.async { [weak self] in
                self?.acceptLoop(serverFD: capturedFD)
            }
            return true
        }
        return false
    }

    func ensureRunning() {
        stateLock.lock()
        let alive = running && listenFD >= 0
        stateLock.unlock()
        if !alive {
            _ = start()
        }
    }

    func stop() {
        stateLock.lock()
        running = false
        let fd = listenFD
        listenFD = -1
        stateLock.unlock()
        if fd >= 0 {
            Darwin.shutdown(fd, SHUT_RDWR)
            Darwin.close(fd)
        }
    }

    // MARK: - Socket Lifecycle

    private func openListeningSocket(port targetPort: UInt16) -> (Int32, UInt16)? {
        let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { return nil }

        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = targetPort.bigEndian
        addr.sin_addr = in_addr(s_addr: UInt32(0x7F000001).bigEndian)

        let bindResult = withUnsafePointer(to: &addr) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                Darwin.bind(fd, sa, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        guard bindResult == 0 else {
            Darwin.close(fd)
            return nil
        }

        guard Darwin.listen(fd, 64) == 0 else {
            Darwin.close(fd)
            return nil
        }

        var actualAddr = sockaddr_in()
        var actualLen = socklen_t(MemoryLayout<sockaddr_in>.size)
        let nameResult = withUnsafeMutablePointer(to: &actualAddr) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                Darwin.getsockname(fd, sa, &actualLen)
            }
        }
        guard nameResult == 0 else {
            Darwin.close(fd)
            return nil
        }

        let boundPort = UInt16(bigEndian: actualAddr.sin_port)
        return (fd, boundPort)
    }

    private func acceptLoop(serverFD: Int32) {
        while true {
            var clientAddr = sockaddr_in()
            var addrLen = socklen_t(MemoryLayout<sockaddr_in>.size)
            let clientFD = withUnsafeMutablePointer(to: &clientAddr) { ptr in
                ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                    Darwin.accept(serverFD, sa, &addrLen)
                }
            }
            if clientFD < 0 {
                if errno == EINTR { continue }
                stateLock.lock()
                let stillRunning = running && listenFD == serverFD
                if stillRunning {
                    running = false
                    listenFD = -1
                }
                stateLock.unlock()
                break
            }

            var yes: Int32 = 1
            setsockopt(clientFD, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
            var tv = timeval(tv_sec: 5, tv_usec: 0)
            setsockopt(clientFD, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))

            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                self?.handleClient(fd: clientFD)
            }
        }
    }

    // MARK: - HTTP Handling

    private func handleClient(fd: Int32) {
        var buffer = [UInt8](repeating: 0, count: 8192)
        let n = Darwin.recv(fd, &buffer, buffer.count, 0)
        guard n > 0 else {
            Darwin.close(fd)
            return
        }

        let requestText = String(decoding: buffer[0..<n], as: UTF8.self)
        guard let firstLine = requestText.split(separator: "\r\n", maxSplits: 1).first
                ?? requestText.split(separator: "\n", maxSplits: 1).first else {
            Darwin.close(fd)
            return
        }

        let parts = firstLine.split(separator: " ")
        guard parts.count >= 2 else {
            Darwin.close(fd)
            return
        }

        let method = String(parts[0]).uppercased()
        let rawTarget = String(parts[1])

        if method == "OPTIONS" {
            sendResponse(
                fd: fd,
                status: "204 No Content",
                contentType: "text/plain; charset=utf-8",
                cacheControl: "no-store",
                body: Data()
            )
            Darwin.close(fd)
            return
        }

        let components = URLComponents(string: "http://127.0.0.1\(rawTarget)")
        let path = components?.path ?? "/"
        let queryItems = components?.queryItems ?? []

        // Async /api/music/* routes
        if path == "/api/music/charts" || path == "/api/music/search" || path == "/api/music/resolve" {
            Task {
                let jsonData: Data
                if path == "/api/music/charts" {
                    let cat = queryItems.first(where: { $0.name == "cat" })?.value ?? "top"
                    let tracks = await MusicAPI.charts(category: cat)
                    jsonData = (try? JSONEncoder().encode(tracks)) ?? Data("[]".utf8)
                } else if path == "/api/music/search" {
                    let q = queryItems.first(where: { $0.name == "q" })?.value ?? ""
                    let tracks = await MusicAPI.search(query: q)
                    jsonData = (try? JSONEncoder().encode(tracks)) ?? Data("[]".utf8)
                } else {
                    let q = queryItems.first(where: { $0.name == "q" })?.value ?? ""
                    let ids = await MusicAPI.resolve(query: q)
                    jsonData = (try? JSONEncoder().encode(ids)) ?? Data("[]".utf8)
                }
                self.sendResponse(
                    fd: fd,
                    status: "200 OK",
                    contentType: "application/json; charset=utf-8",
                    cacheControl: "no-store",
                    body: jsonData
                )
                Darwin.close(fd)
            }
            return
        }

        // Static bundled web routes
        if let (fileRel, mime, cache) = resolveStaticRoute(path) {
            let fileURL = webRootURL.appendingPathComponent(fileRel)
            if let data = try? Data(contentsOf: fileURL) {
                sendResponse(fd: fd, status: "200 OK", contentType: mime, cacheControl: cache, body: data)
                Darwin.close(fd)
                return
            }
        }

        let notFound = Data("KuroMimi: route not found (\(path))".utf8)
        sendResponse(
            fd: fd,
            status: "404 Not Found",
            contentType: "text/plain; charset=utf-8",
            cacheControl: "no-store",
            body: notFound
        )
        Darwin.close(fd)
    }

    private func resolveStaticRoute(_ rawPath: String) -> (String, String, String)? {
        var clean = rawPath
        while clean.hasPrefix("/") { clean.removeFirst() }
        while clean.hasSuffix("/") { clean.removeLast() }

        switch clean {
        case "", "chrome", "chrome/index.html":
            return ("chrome/index.html", "text/html; charset=utf-8", "no-store")
        case "chrome/chrome.css":
            return ("chrome/chrome.css", "text/css; charset=utf-8", "public, max-age=3600")
        case "chrome/chrome.js":
            return ("chrome/chrome.js", "application/javascript; charset=utf-8", "public, max-age=3600")
        case "newtab", "newtab/index.html":
            return ("newtab/index.html", "text/html; charset=utf-8", "no-store")
        case "newtab/newtab.css":
            return ("newtab/newtab.css", "text/css; charset=utf-8", "public, max-age=3600")
        case "newtab/newtab.js":
            return ("newtab/newtab.js", "application/javascript; charset=utf-8", "public, max-age=3600")
        case "music", "music/index.html":
            return ("music/index.html", "text/html; charset=utf-8", "no-store")
        case "music/music.css":
            return ("music/music.css", "text/css; charset=utf-8", "public, max-age=3600")
        case "music/music.js":
            return ("music/music.js", "application/javascript; charset=utf-8", "public, max-age=3600")
        case "pet", "pet/index.html":
            return ("pet/index.html", "text/html; charset=utf-8", "no-store")
        case "assets/neko_ragdoll.js":
            return ("assets/neko_ragdoll.js", "application/javascript; charset=utf-8", "public, max-age=3600")
        case "assets/ios-mobile.css":
            return ("assets/ios-mobile.css", "text/css; charset=utf-8", "public, max-age=3600")
        case "assets/icon.png", "favicon.ico":
            return ("assets/icon.png", "image/png", "public, max-age=3600")
        case "assets/fonts/nunito-cyr.woff2":
            return ("assets/fonts/nunito-cyr.woff2", "font/woff2", "public, max-age=86400")
        case "assets/fonts/nunito-lat.woff2":
            return ("assets/fonts/nunito-lat.woff2", "font/woff2", "public, max-age=86400")
        case "assets/fonts/cormorant-cyr.woff2":
            return ("assets/fonts/cormorant-cyr.woff2", "font/woff2", "public, max-age=86400")
        case "assets/fonts/cormorant-lat.woff2":
            return ("assets/fonts/cormorant-lat.woff2", "font/woff2", "public, max-age=86400")
        case "assets/fonts/cormorant-italic-cyr.woff2":
            return ("assets/fonts/cormorant-italic-cyr.woff2", "font/woff2", "public, max-age=86400")
        case "assets/fonts/cormorant-italic-lat.woff2":
            return ("assets/fonts/cormorant-italic-lat.woff2", "font/woff2", "public, max-age=86400")
        default:
            return nil
        }
    }

    private func sendResponse(
        fd: Int32,
        status: String,
        contentType: String,
        cacheControl: String,
        body: Data
    ) {
        let header =
            "HTTP/1.1 \(status)\r\n" +
            "Content-Type: \(contentType)\r\n" +
            "Content-Length: \(body.count)\r\n" +
            "Cache-Control: \(cacheControl)\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n"

        var payload = Data(header.utf8)
        payload.append(body)

        payload.withUnsafeBytes { rawBuf in
            guard let base = rawBuf.baseAddress else { return }
            var totalSent = 0
            let total = payload.count
            while totalSent < total {
                let sent = Darwin.send(fd, base.advanced(by: totalSent), total - totalSent, 0)
                if sent <= 0 { break }
                totalSent += sent
            }
        }
    }
}
