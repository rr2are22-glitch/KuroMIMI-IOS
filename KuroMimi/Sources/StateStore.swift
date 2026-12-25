import Foundation

final class StateStore {
    static let adShieldDomains: [String] = [
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "an.yandex.ru",
        "mc.yandex.ru",
        "ads.yahoo.com",
        "adnxs.com",
        "taboola.com",
        "outbrain.com",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "exoclick.com",
        "juicyads.com",
        "trafficjunky.com",
        "mgid.com",
        "revcontent.com",
        "criteo.com",
        "zedo.com",
        "adroll.com",
        "amazon-adsystem.com",
        "scorecardresearch.com",
        "quantserve.com",
        "hotjar.com",
        "adsterra.com",
        "clickadu.com"
    ]

    static let adShieldCSSScript: String = """
    (function() {
      try {
        if (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost' && location.hostname !== 'kuromimi.localhost') {
          if (document.getElementById('kuromimi-ad-shield')) return;
          const st = document.createElement('style');
          st.id = 'kuromimi-ad-shield';
          st.textContent = `
            ins.adsbygoogle,
            iframe[src*="doubleclick.net"],
            iframe[src*="googlesyndication.com"],
            iframe[src*="adnxs.com"],
            [id^="google_ads_iframe"],
            .ytd-ad-slot-renderer,
            #player-ads,
            .ad-showing .ytp-ad-overlay-container,
            [data-testid="placementTracking"] {
              display: none !important;
              visibility: hidden !important;
            }
          `;
          (document.head || document.documentElement).appendChild(st);
        }
      } catch (_) {}
    })();
    """

    static func contentBlockerJSON() -> String {
        let rules: [[String: Any]] = adShieldDomains.map { domain in
            let escaped = domain.replacingOccurrences(of: ".", with: "\\.")
            return [
                "trigger": [
                    "url-filter": "^https?://([a-z0-9-]+\\.)*\(escaped)/",
                    "load-type": ["third-party"]
                ],
                "action": [
                    "type": "block"
                ]
            ]
        }
        guard let data = try? JSONSerialization.data(withJSONObject: rules, options: []),
              let json = String(data: data, encoding: .utf8) else {
            return "[]"
        }
        return json
    }

    private let fileURL: URL
    private(set) var state: AppState

    init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSTemporaryDirectory())
        self.fileURL = docs.appendingPathComponent("state.json")
        if let data = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode(AppState.self, from: data) {
            self.state = decoded
        } else {
            self.state = AppState.defaultState()
        }
    }

    func save() {
        do {
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.prettyPrinted]
            let data = try encoder.encode(state)
            try data.write(to: fileURL, options: .atomic)
        } catch {
            // Non-fatal persistence error
        }
    }

    private func allocId() -> UInt64 {
        let id = state.nextId
        state.nextId += 1
        return id
    }

    private func nowSeconds() -> UInt64 {
        UInt64(max(0, Date().timeIntervalSince1970))
    }

    // MARK: - Settings

    func applySettingsPatch(_ patch: [String: Any]) {
        if let v = patch["theme"] as? String, ["kuro-maid", "shiro-neko", "striped-plush"].contains(v) {
            state.settings.theme = v
        }
        if let v = patch["ear_style"] as? String, ["cat", "bunny", "fox", "none"].contains(v) {
            state.settings.earStyle = v
        }
        if let v = patch["show_bows"] as? Bool { state.settings.showBows = v }
        if let v = patch["show_piercings"] as? Bool { state.settings.showPiercings = v }
        if let v = patch["show_lace"] as? Bool { state.settings.showLace = v }
        if let v = patch["show_stripes"] as? Bool { state.settings.showStripes = v }
        if let v = patch["show_bookmarks_bar"] as? Bool { state.settings.showBookmarksBar = v }
        if let v = patch["ad_shield"] as? Bool { state.settings.adShield = v }
        if let v = patch["pet_sounds"] as? Bool { state.settings.petSounds = v }
        if let v = patch["restore_session"] as? Bool { state.settings.restoreSession = v }
        if let v = patch["search_engine"] as? String, ["google", "duckduckgo", "yandex", "bing"].contains(v) {
            state.settings.searchEngine = v
        }
        if let v = patch["language"] as? String, ["ru", "en"].contains(v) {
            state.settings.language = v
        }
        save()
    }

    func incrementHeadpats() {
        state.settings.headpats += 1
        save()
    }

    func incrementBlockedAds() {
        state.settings.blockedAds += 1
        save()
    }

    // MARK: - Bookmarks

    func isBookmarked(_ url: String) -> Bool {
        state.bookmarks.contains { $0.url == url }
    }

    @discardableResult
    func toggleBookmark(title: String, url: String) -> Bool {
        if let idx = state.bookmarks.firstIndex(where: { $0.url == url }) {
            state.bookmarks.remove(at: idx)
            save()
            return false
        }
        let bm = Bookmark(
            id: allocId(),
            title: title.isEmpty ? url : title,
            url: url,
            createdAt: nowSeconds()
        )
        state.bookmarks.insert(bm, at: 0)
        save()
        return true
    }

    func removeBookmark(id: UInt64) {
        state.bookmarks.removeAll { $0.id == id }
        save()
    }

    // MARK: - History

    func recordHistory(title: String, url: String) {
        guard !url.isEmpty else { return }
        if let first = state.history.first, first.url == url {
            if !title.isEmpty {
                state.history[0].title = title
                state.history[0].visitedAt = nowSeconds()
                save()
            }
            return
        }
        state.history.removeAll { $0.url == url }
        let entry = HistoryEntry(
            id: allocId(),
            title: title.isEmpty ? url : title,
            url: url,
            visitedAt: nowSeconds()
        )
        state.history.insert(entry, at: 0)
        if state.history.count > 300 {
            state.history.removeLast(state.history.count - 300)
        }
        save()
    }

    func removeHistory(id: UInt64) {
        state.history.removeAll { $0.id == id }
        save()
    }

    func clearHistory() {
        state.history.removeAll()
        save()
    }

    // MARK: - Speed Dials

    func addSpeedDial(title: String, url: String, tag: String) {
        var cleanUrl = url.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanUrl.contains("://") {
            cleanUrl = "https://\(cleanUrl)"
        }
        let dial = SpeedDial(
            id: allocId(),
            title: title.trimmingCharacters(in: .whitespacesAndNewlines),
            url: cleanUrl,
            tag: tag.trimmingCharacters(in: .whitespacesAndNewlines)
        )
        state.speedDials.append(dial)
        save()
    }

    func removeSpeedDial(id: UInt64) {
        state.speedDials.removeAll { $0.id == id }
        save()
    }

    // MARK: - Liked Tracks & Playlists

    @discardableResult
    func toggleLikeTrack(_ track: MusicTrack) -> Bool {
        if let idx = state.likedTracks.firstIndex(where: { $0.id == track.id }) {
            state.likedTracks.remove(at: idx)
            save()
            return false
        }
        state.likedTracks.insert(track, at: 0)
        save()
        return true
    }

    func removeLikedTrack(id: String) {
        state.likedTracks.removeAll { $0.id == id }
        save()
    }

    func createPlaylist(name: String) -> Playlist {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalName = trimmed.isEmpty ? (state.settings.language == "en" ? "My Playlist" : "Мой плейлист") : trimmed
        let pl = Playlist(id: allocId(), name: finalName, tracks: [], createdAt: nowSeconds())
        state.playlists.insert(pl, at: 0)
        save()
        return pl
    }

    func deletePlaylist(id: UInt64) {
        state.playlists.removeAll { $0.id == id }
        save()
    }

    func addTrackToPlaylist(playlistId: UInt64, track: MusicTrack) -> String? {
        guard let idx = state.playlists.firstIndex(where: { $0.id == playlistId }) else { return nil }
        if !state.playlists[idx].tracks.contains(where: { $0.id == track.id }) {
            state.playlists[idx].tracks.append(track)
            save()
        }
        return state.playlists[idx].name
    }

    func removeTrackFromPlaylist(playlistId: UInt64, trackId: String) {
        guard let idx = state.playlists.firstIndex(where: { $0.id == playlistId }) else { return }
        state.playlists[idx].tracks.removeAll { $0.id == trackId }
        save()
    }

    func updateSessionUrls(_ urls: [String]) {
        state.sessionUrls = urls
        save()
    }

    // MARK: - URL Resolution & Search Bangs

    func resolveInput(_ raw: String, localBaseURL: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty {
            return "\(localBaseURL)/newtab"
        }

        let lower = trimmed.lowercased()
        if lower == "kuromimi://newtab" || lower == "kuromimi://home" {
            return "\(localBaseURL)/newtab"
        }
        if lower == "kuromimi://music" {
            return "\(localBaseURL)/music"
        }
        if lower == "kuromimi://spotify" {
            return "https://open.spotify.com"
        }
        if lower.hasPrefix("kuromimi://") {
            let path = String(trimmed.dropFirst("kuromimi://".count))
            return "\(localBaseURL)/\(path)"
        }

        // Search bangs (!yt, !gh, !r, !w, !sp, !g, !ddg, !y, !b)
        if trimmed.hasPrefix("!") {
            let parts = trimmed.split(separator: " ", maxSplits: 1, omittingEmptySubsequences: true)
            if parts.count == 2 {
                let bang = parts[0].lowercased()
                let query = encodeQuery(String(parts[1]))
                switch bang {
                case "!g": return "https://www.google.com/search?q=\(query)"
                case "!ddg", "!d": return "https://duckduckgo.com/?q=\(query)"
                case "!y", "!ya": return "https://yandex.ru/search/?text=\(query)"
                case "!b": return "https://www.bing.com/search?q=\(query)"
                case "!r": return "https://www.reddit.com/search/?q=\(query)"
                case "!w": return "https://ru.wikipedia.org/w/index.php?search=\(query)"
                case "!gh": return "https://github.com/search?q=\(query)"
                case "!yt": return "https://www.youtube.com/results?search_query=\(query)"
                case "!sp": return "https://open.spotify.com/search/\(query)"
                default: break
                }
            }
        }

        if lower.hasPrefix("http://") || lower.hasPrefix("https://") {
            return trimmed
        }

        // Domain heuristic: no spaces, contains a dot or localhost
        if !trimmed.contains(" ") {
            if lower.hasPrefix("localhost") || lower.hasPrefix("127.0.0.1") {
                return "http://\(trimmed)"
            }
            if trimmed.contains(".") {
                let hostPart = trimmed.split(separator: "/").first.map(String.init) ?? trimmed
                let labels = hostPart.split(separator: ".")
                if labels.count >= 2, let tld = labels.last, tld.count >= 2 {
                    return "https://\(trimmed)"
                }
            }
        }

        let q = encodeQuery(trimmed)
        switch state.settings.searchEngine {
        case "duckduckgo": return "https://duckduckgo.com/?q=\(q)"
        case "yandex": return "https://yandex.ru/search/?text=\(q)"
        case "bing": return "https://www.bing.com/search?q=\(q)"
        default: return "https://www.google.com/search?q=\(q)"
        }
    }

    func displayURL(for urlString: String, localBaseURL: String) -> (display: String, isInternal: Bool) {
        if urlString.hasPrefix(localBaseURL) {
            let suffix = String(urlString.dropFirst(localBaseURL.count))
            if suffix.hasPrefix("/newtab") || suffix.isEmpty || suffix == "/" {
                return ("kuromimi://newtab", true)
            }
            if suffix.hasPrefix("/music") {
                return ("kuromimi://music", true)
            }
            if suffix.hasPrefix("/pet") {
                return ("kuromimi://pet", true)
            }
            let clean = suffix.hasPrefix("/") ? String(suffix.dropFirst()) : suffix
            return ("kuromimi://\(clean)", true)
        }
        return (urlString, false)
    }

    static func matchesAdDomain(_ host: String) -> Bool {
        let h = host.lowercased()
        for d in adShieldDomains {
            if h == d || h.hasSuffix(".\(d)") {
                return true
            }
        }
        return false
    }

    private func encodeQuery(_ value: String) -> String {
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: "&+=?#")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}
