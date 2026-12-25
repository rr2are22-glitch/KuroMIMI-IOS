import Foundation

enum MusicAPI {
    private static let userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private static let session: URLSession = {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 12
        cfg.timeoutIntervalForResource = 16
        return URLSession(configuration: cfg)
    }()

    // MARK: - /api/music/charts?cat=...

    static func charts(category: String) async -> [MusicTrack] {
        let cat = category.lowercased()
        if cat == "top" || cat.isEmpty {
            let dz = await fetchDeezerChart()
            if !dz.isEmpty { return dz }
            return await search(query: "top global hits 2025 2026 official audio")
        }

        let query: String
        switch cat {
        case "ru":
            query = "русские хиты 2025 2026 музыка официальное аудио"
        case "phonk":
            query = "phonk drift brazilian phonk music audio"
        case "breakcore":
            query = "breakcore sewerslvt dnb atmospheric music"
        case "hyperpop":
            query = "hyperpop glitchcore cyberpop music audio"
        case "anime":
            query = "anime opening ost full version music"
        case "nightcore":
            query = "nightcore mix best songs lyrics"
        case "lofi":
            query = "lofi hip hop chill beats study music"
        case "rap":
            query = "playboi carti travis scott hip hop rap audio"
        case "synthwave":
            query = "synthwave darksynth retrowave music"
        case "rock":
            query = "alt rock indie post punk music audio"
        default:
            query = "top global hits 2025 2026 official audio"
        }
        return await search(query: query)
    }

    // MARK: - /api/music/search?q=...

    static func search(query: String) async -> [MusicTrack] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }

        let yt = await searchYouTube(query: trimmed)
        if !yt.isEmpty { return yt }

        let piped = await searchPiped(query: trimmed)
        if !piped.isEmpty { return piped }

        return await searchAudius(query: trimmed)
    }

    // MARK: - /api/music/resolve?q=...

    static func resolve(query: String) async -> [String] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }

        var ids: [String] = []
        var seen = Set<String>()

        func appendIds(_ tracks: [MusicTrack]) {
            for t in tracks {
                let vid = t.videoId
                if vid.count == 11 && !seen.contains(vid) {
                    seen.insert(vid)
                    ids.append(vid)
                }
            }
        }

        let primary = await searchYouTube(query: "\(trimmed) audio")
        appendIds(primary)

        if ids.count < 3 {
            let secondary = await searchYouTube(query: "\(trimmed) lyrics")
            appendIds(secondary)
        }

        if ids.isEmpty {
            let piped = await searchPiped(query: trimmed)
            appendIds(piped)
        }

        return Array(ids.prefix(8))
    }

    // MARK: - Providers

    private static func fetchDeezerChart() async -> [MusicTrack] {
        guard let data = await fetchData(urlString: "https://api.deezer.com/chart/0/tracks?limit=25"),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let list = obj["data"] as? [[String: Any]] else {
            return []
        }
        var results: [MusicTrack] = []
        for item in list {
            let rawId: String
            if let num = item["id"] as? NSNumber {
                rawId = num.stringValue
            } else if let str = item["id"] as? String {
                rawId = str
            } else {
                continue
            }
            let title = (item["title"] as? String) ?? "Untitled"
            let artistDict = item["artist"] as? [String: Any]
            let artist = (artistDict?["name"] as? String) ?? "Artist"
            let albumDict = item["album"] as? [String: Any]
            let album = (albumDict?["title"] as? String) ?? ""
            let artwork = (albumDict?["cover_medium"] as? String)
                ?? (albumDict?["cover"] as? String) ?? ""
            let duration = UInt64((item["duration"] as? NSNumber)?.intValue ?? 0)
            results.append(MusicTrack(
                id: "dz_\(rawId)",
                videoId: "",
                title: title,
                artist: artist,
                album: album,
                streamUrl: "",
                artwork: artwork,
                duration: duration,
                source: "deezer"
            ))
        }
        return results
    }

    private static func searchYouTube(query: String) async -> [MusicTrack] {
        let encoded = percentEncode(query)
        let urlString = "https://www.youtube.com/results?search_query=\(encoded)&sp=EgIQAQ%253D%253D"
        guard let data = await fetchData(urlString: urlString),
              let html = String(data: data, encoding: .utf8),
              let jsonData = extractYtInitialData(from: html),
              let root = try? JSONSerialization.jsonObject(with: jsonData) else {
            return []
        }

        var tracks: [MusicTrack] = []
        var seen = Set<String>()
        collectVideoRenderers(from: root, into: &tracks, seen: &seen)
        return Array(tracks.prefix(25))
    }

    private static func searchPiped(query: String) async -> [MusicTrack] {
        let encoded = percentEncode(query)
        let urlString = "https://api.piped.private.coffee/search?q=\(encoded)&filter=music_songs"
        guard let data = await fetchData(urlString: urlString),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let items = obj["items"] as? [[String: Any]] else {
            return []
        }
        var results: [MusicTrack] = []
        var seen = Set<String>()
        for item in items {
            guard let urlPath = item["url"] as? String,
                  let range = urlPath.range(of: "v=") else { continue }
            let vid = String(urlPath[range.upperBound...].prefix(11))
            guard vid.count == 11, !seen.contains(vid) else { continue }
            seen.insert(vid)
            let title = (item["title"] as? String) ?? "Untitled"
            let artist = (item["uploaderName"] as? String) ?? "Artist"
            let dur = UInt64(max(0, (item["duration"] as? NSNumber)?.intValue ?? 0))
            let art = (item["thumbnail"] as? String) ?? "https://i.ytimg.com/vi/\(vid)/hqdefault.jpg"
            results.append(MusicTrack(
                id: "yt_\(vid)",
                videoId: vid,
                title: title,
                artist: artist,
                album: "",
                streamUrl: "",
                artwork: art,
                duration: dur,
                source: "youtube"
            ))
        }
        return Array(results.prefix(25))
    }

    private static func searchAudius(query: String) async -> [MusicTrack] {
        let encoded = percentEncode(query)
        let urlString = "https://api.audius.co/v1/tracks/search?query=\(encoded)&limit=20&app_name=KuroMimi"
        guard let data = await fetchData(urlString: urlString),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let list = obj["data"] as? [[String: Any]] else {
            return []
        }
        var results: [MusicTrack] = []
        for item in list {
            guard let rawId = item["id"] as? String else { continue }
            let title = (item["title"] as? String) ?? "Untitled"
            let user = item["user"] as? [String: Any]
            let artist = (user?["name"] as? String) ?? (user?["handle"] as? String) ?? "Artist"
            let artDict = item["artwork"] as? [String: Any]
            let artwork = (artDict?["480x480"] as? String) ?? (artDict?["150x150"] as? String) ?? ""
            let dur = UInt64(max(0, (item["duration"] as? NSNumber)?.intValue ?? 0))
            results.append(MusicTrack(
                id: "aud_\(rawId)",
                videoId: "",
                title: title,
                artist: artist,
                album: "",
                streamUrl: "https://api.audius.co/v1/tracks/\(percentEncode(rawId))/stream?app_name=KuroMimi",
                artwork: artwork,
                duration: dur,
                source: "audius"
            ))
        }
        return results
    }

    // MARK: - Helpers

    private static func fetchData(urlString: String) async -> Data? {
        guard let url = URL(string: urlString) else { return nil }
        var req = URLRequest(url: url)
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        req.setValue("ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7", forHTTPHeaderField: "Accept-Language")
        do {
            let (data, resp) = try await session.data(for: req)
            if let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) {
                return data
            }
            return nil
        } catch {
            return nil
        }
    }

    private static func extractYtInitialData(from html: String) -> Data? {
        let markers = [
            "var ytInitialData = ",
            "window[\"ytInitialData\"] = ",
            "ytInitialData = "
        ]
        for marker in markers {
            guard let range = html.range(of: marker) else { continue }
            let startIdx = range.upperBound
            guard startIdx < html.endIndex, html[startIdx] == "{" else { continue }
            if let slice = extractBalancedJSONObject(in: html, from: startIdx) {
                return slice.data(using: .utf8)
            }
        }
        return nil
    }

    private static func extractBalancedJSONObject(in text: String, from start: String.Index) -> String? {
        var depth = 0
        var inString = false
        var escaped = false
        var idx = start
        while idx < text.endIndex {
            let ch = text[idx]
            if inString {
                if escaped {
                    escaped = false
                } else if ch == "\\" {
                    escaped = true
                } else if ch == "\"" {
                    inString = false
                }
            } else {
                if ch == "\"" {
                    inString = true
                } else if ch == "{" {
                    depth += 1
                } else if ch == "}" {
                    depth -= 1
                    if depth == 0 {
                        let endIdx = text.index(after: idx)
                        return String(text[start..<endIdx])
                    }
                }
            }
            idx = text.index(after: idx)
        }
        return nil
    }

    private static func collectVideoRenderers(from node: Any, into tracks: inout [MusicTrack], seen: inout Set<String>) {
        if tracks.count >= 25 { return }
        if let dict = node as? [String: Any] {
            if let vr = dict["videoRenderer"] as? [String: Any],
               let vid = vr["videoId"] as? String,
               vid.count == 11,
               !seen.contains(vid) {
                seen.insert(vid)
                let title = extractYTText(vr["title"]) ?? "Untitled"
                let artist = extractYTText(vr["ownerText"])
                    ?? extractYTText(vr["longBylineText"])
                    ?? "YouTube Music"
                let durStr = extractYTText(vr["lengthText"]) ?? ""
                let duration = parseDuration(durStr)
                tracks.append(MusicTrack(
                    id: "yt_\(vid)",
                    videoId: vid,
                    title: title,
                    artist: artist,
                    album: "",
                    streamUrl: "",
                    artwork: "https://i.ytimg.com/vi/\(vid)/hqdefault.jpg",
                    duration: duration,
                    source: "youtube"
                ))
            }
            for (_, val) in dict {
                collectVideoRenderers(from: val, into: &tracks, seen: &seen)
            }
        } else if let arr = node as? [Any] {
            for item in arr {
                collectVideoRenderers(from: item, into: &tracks, seen: &seen)
            }
        }
    }

    private static func extractYTText(_ obj: Any?) -> String? {
        guard let dict = obj as? [String: Any] else { return nil }
        if let simple = dict["simpleText"] as? String, !simple.isEmpty {
            return simple
        }
        if let runs = dict["runs"] as? [[String: Any]] {
            let joined = runs.compactMap { $0["text"] as? String }.joined()
            if !joined.isEmpty { return joined }
        }
        return nil
    }

    private static func parseDuration(_ str: String) -> UInt64 {
        let parts = str.split(separator: ":").compactMap { UInt64($0.trimmingCharacters(in: .whitespaces)) }
        if parts.count == 2 {
            return parts[0] * 60 + parts[1]
        } else if parts.count == 3 {
            return parts[0] * 3600 + parts[1] * 60 + parts[2]
        }
        return 0
    }

    private static func percentEncode(_ value: String) -> String {
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: "&+=?#")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}
