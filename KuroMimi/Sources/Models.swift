import Foundation

struct Settings: Codable {
    var theme: String
    var earStyle: String
    var showBows: Bool
    var showPiercings: Bool
    var showLace: Bool
    var showStripes: Bool
    var showBookmarksBar: Bool
    var adShield: Bool
    var petSounds: Bool
    var restoreSession: Bool
    var searchEngine: String
    var language: String
    var headpats: UInt64
    var blockedAds: UInt64

    enum CodingKeys: String, CodingKey {
        case theme
        case earStyle = "ear_style"
        case showBows = "show_bows"
        case showPiercings = "show_piercings"
        case showLace = "show_lace"
        case showStripes = "show_stripes"
        case showBookmarksBar = "show_bookmarks_bar"
        case adShield = "ad_shield"
        case petSounds = "pet_sounds"
        case restoreSession = "restore_session"
        case searchEngine = "search_engine"
        case language
        case headpats
        case blockedAds = "blocked_ads"
    }

    static func defaultSettings() -> Settings {
        Settings(
            theme: "kuro-maid",
            earStyle: "cat",
            showBows: true,
            showPiercings: true,
            showLace: true,
            showStripes: true,
            showBookmarksBar: false,
            adShield: true,
            petSounds: true,
            restoreSession: true,
            searchEngine: "google",
            language: "ru",
            headpats: 0,
            blockedAds: 0
        )
    }

    init(
        theme: String,
        earStyle: String,
        showBows: Bool,
        showPiercings: Bool,
        showLace: Bool,
        showStripes: Bool,
        showBookmarksBar: Bool,
        adShield: Bool,
        petSounds: Bool,
        restoreSession: Bool,
        searchEngine: String,
        language: String,
        headpats: UInt64,
        blockedAds: UInt64
    ) {
        self.theme = theme
        self.earStyle = earStyle
        self.showBows = showBows
        self.showPiercings = showPiercings
        self.showLace = showLace
        self.showStripes = showStripes
        self.showBookmarksBar = showBookmarksBar
        self.adShield = adShield
        self.petSounds = petSounds
        self.restoreSession = restoreSession
        self.searchEngine = searchEngine
        self.language = language
        self.headpats = headpats
        self.blockedAds = blockedAds
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = Settings.defaultSettings()
        theme = try c.decodeIfPresent(String.self, forKey: .theme) ?? d.theme
        earStyle = try c.decodeIfPresent(String.self, forKey: .earStyle) ?? d.earStyle
        showBows = try c.decodeIfPresent(Bool.self, forKey: .showBows) ?? d.showBows
        showPiercings = try c.decodeIfPresent(Bool.self, forKey: .showPiercings) ?? d.showPiercings
        showLace = try c.decodeIfPresent(Bool.self, forKey: .showLace) ?? d.showLace
        showStripes = try c.decodeIfPresent(Bool.self, forKey: .showStripes) ?? d.showStripes
        showBookmarksBar = try c.decodeIfPresent(Bool.self, forKey: .showBookmarksBar) ?? d.showBookmarksBar
        adShield = try c.decodeIfPresent(Bool.self, forKey: .adShield) ?? d.adShield
        petSounds = try c.decodeIfPresent(Bool.self, forKey: .petSounds) ?? d.petSounds
        restoreSession = try c.decodeIfPresent(Bool.self, forKey: .restoreSession) ?? d.restoreSession
        searchEngine = try c.decodeIfPresent(String.self, forKey: .searchEngine) ?? d.searchEngine
        language = try c.decodeIfPresent(String.self, forKey: .language) ?? d.language
        headpats = try c.decodeIfPresent(UInt64.self, forKey: .headpats) ?? d.headpats
        blockedAds = try c.decodeIfPresent(UInt64.self, forKey: .blockedAds) ?? d.blockedAds
    }
}

struct Bookmark: Codable {
    var id: UInt64
    var title: String
    var url: String
    var createdAt: UInt64

    enum CodingKeys: String, CodingKey {
        case id, title, url
        case createdAt = "created_at"
    }
}

struct HistoryEntry: Codable {
    var id: UInt64
    var title: String
    var url: String
    var visitedAt: UInt64

    enum CodingKeys: String, CodingKey {
        case id, title, url
        case visitedAt = "visited_at"
    }
}

struct SpeedDial: Codable {
    var id: UInt64
    var title: String
    var url: String
    var tag: String
}

struct MusicTrack: Codable {
    var id: String
    var videoId: String
    var title: String
    var artist: String
    var album: String
    var streamUrl: String
    var artwork: String
    var duration: UInt64
    var source: String

    enum CodingKeys: String, CodingKey {
        case id
        case videoId = "video_id"
        case title, artist, album
        case streamUrl = "stream_url"
        case artwork, duration, source
    }

    init(
        id: String,
        videoId: String = "",
        title: String,
        artist: String,
        album: String = "",
        streamUrl: String = "",
        artwork: String = "",
        duration: UInt64 = 0,
        source: String = "youtube"
    ) {
        self.id = id
        self.videoId = videoId
        self.title = title
        self.artist = artist
        self.album = album
        self.streamUrl = streamUrl
        self.artwork = artwork
        self.duration = duration
        self.source = source
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? UUID().uuidString
        videoId = try c.decodeIfPresent(String.self, forKey: .videoId) ?? ""
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? "Untitled"
        artist = try c.decodeIfPresent(String.self, forKey: .artist) ?? "Artist"
        album = try c.decodeIfPresent(String.self, forKey: .album) ?? ""
        streamUrl = try c.decodeIfPresent(String.self, forKey: .streamUrl) ?? ""
        artwork = try c.decodeIfPresent(String.self, forKey: .artwork) ?? ""
        if let d = try? c.decodeIfPresent(UInt64.self, forKey: .duration) {
            duration = d
        } else if let dDouble = try? c.decodeIfPresent(Double.self, forKey: .duration), dDouble.isFinite, dDouble >= 0 {
            duration = UInt64(dDouble)
        } else {
            duration = 0
        }
        source = try c.decodeIfPresent(String.self, forKey: .source) ?? "youtube"
    }
}

struct Playlist: Codable {
    var id: UInt64
    var name: String
    var tracks: [MusicTrack]
    var createdAt: UInt64

    enum CodingKeys: String, CodingKey {
        case id, name, tracks
        case createdAt = "created_at"
    }
}

struct AppState: Codable {
    var settings: Settings
    var bookmarks: [Bookmark]
    var history: [HistoryEntry]
    var speedDials: [SpeedDial]
    var likedTracks: [MusicTrack]
    var playlists: [Playlist]
    var sessionUrls: [String]
    var nextId: UInt64

    enum CodingKeys: String, CodingKey {
        case settings, bookmarks, history
        case speedDials = "speed_dials"
        case likedTracks = "liked_tracks"
        case playlists
        case sessionUrls = "session_urls"
        case nextId = "next_id"
    }

    static func defaultState() -> AppState {
        AppState(
            settings: .defaultSettings(),
            bookmarks: [],
            history: [],
            speedDials: [
                SpeedDial(id: 1, title: "YouTube", url: "https://www.youtube.com", tag: "видео"),
                SpeedDial(id: 2, title: "GitHub", url: "https://github.com", tag: "код"),
                SpeedDial(id: 3, title: "Twitch", url: "https://www.twitch.tv", tag: "стримы"),
                SpeedDial(id: 4, title: "Telegram Web", url: "https://web.telegram.org", tag: "чат"),
                SpeedDial(id: 5, title: "Discord", url: "https://discord.com/app", tag: "серверы"),
                SpeedDial(id: 6, title: "Reddit", url: "https://www.reddit.com", tag: "лента"),
                SpeedDial(id: 7, title: "DuckDuckGo", url: "https://duckduckgo.com", tag: "поиск"),
                SpeedDial(id: 8, title: "Wikipedia", url: "https://ru.wikipedia.org", tag: "вики")
            ],
            likedTracks: [],
            playlists: [],
            sessionUrls: [],
            nextId: 100
        )
    }

    init(
        settings: Settings,
        bookmarks: [Bookmark],
        history: [HistoryEntry],
        speedDials: [SpeedDial],
        likedTracks: [MusicTrack],
        playlists: [Playlist],
        sessionUrls: [String],
        nextId: UInt64
    ) {
        self.settings = settings
        self.bookmarks = bookmarks
        self.history = history
        self.speedDials = speedDials
        self.likedTracks = likedTracks
        self.playlists = playlists
        self.sessionUrls = sessionUrls
        self.nextId = nextId
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = AppState.defaultState()
        settings = try c.decodeIfPresent(Settings.self, forKey: .settings) ?? d.settings
        bookmarks = try c.decodeIfPresent([Bookmark].self, forKey: .bookmarks) ?? d.bookmarks
        history = try c.decodeIfPresent([HistoryEntry].self, forKey: .history) ?? d.history
        speedDials = try c.decodeIfPresent([SpeedDial].self, forKey: .speedDials) ?? d.speedDials
        likedTracks = try c.decodeIfPresent([MusicTrack].self, forKey: .likedTracks) ?? d.likedTracks
        playlists = try c.decodeIfPresent([Playlist].self, forKey: .playlists) ?? d.playlists
        sessionUrls = try c.decodeIfPresent([String].self, forKey: .sessionUrls) ?? d.sessionUrls
        nextId = try c.decodeIfPresent(UInt64.self, forKey: .nextId) ?? d.nextId
    }
}

// MARK: - Snapshots pushed to WebViews

struct TabSnapshot: Encodable {
    let id: UInt64
    let title: String
    let url: String
    let displayUrl: String
    let favicon: String
    let loading: Bool
    let isInternal: Bool
    let isSecure: Bool
    let isBookmarked: Bool
    let pinned: Bool
    let canGoBack: Bool
    let canGoForward: Bool
    let zoomPercent: Int

    enum CodingKeys: String, CodingKey {
        case id, title, url
        case displayUrl = "display_url"
        case favicon, loading
        case isInternal = "is_internal"
        case isSecure = "is_secure"
        case isBookmarked = "is_bookmarked"
        case pinned
        case canGoBack = "can_go_back"
        case canGoForward = "can_go_forward"
        case zoomPercent = "zoom_percent"
    }
}

struct MusicStatus: Encodable {
    var playing: Bool = false
    var title: String = ""
    var artist: String = ""
    var artwork: String = ""
}

struct LayoutSnapshot: Encodable {
    let border: Int
    let earHeight: Int
    let tabbarHeight: Int
    let toolbarHeight: Int
    let bookmarksHeight: Int
    let statusHeight: Int
    let drawerOpen: Bool
    let drawerTab: String
    let drawerWidth: Int
    let isMaximized: Bool
    let isFullscreen: Bool

    enum CodingKeys: String, CodingKey {
        case border
        case earHeight = "ear_height"
        case tabbarHeight = "tabbar_height"
        case toolbarHeight = "toolbar_height"
        case bookmarksHeight = "bookmarks_height"
        case statusHeight = "status_height"
        case drawerOpen = "drawer_open"
        case drawerTab = "drawer_tab"
        case drawerWidth = "drawer_width"
        case isMaximized = "is_maximized"
        case isFullscreen = "is_fullscreen"
    }
}

struct ChromeSnapshot: Encodable {
    let settings: Settings
    let bookmarks: [Bookmark]
    let history: [HistoryEntry]
    let likedTracks: [MusicTrack]
    let playlists: [Playlist]
    let tabs: [TabSnapshot]
    let activeTabId: UInt64
    let musicStatus: MusicStatus
    let layout: LayoutSnapshot
    let canReopenTab: Bool
    let petOpen: Bool

    enum CodingKeys: String, CodingKey {
        case settings, bookmarks, history
        case likedTracks = "liked_tracks"
        case playlists, tabs
        case activeTabId = "active_tab_id"
        case musicStatus = "music_status"
        case layout
        case canReopenTab = "can_reopen_tab"
        case petOpen = "pet_open"
    }
}

struct NewTabSnapshot: Encodable {
    let settings: Settings
    let speedDials: [SpeedDial]
    let recentHistory: [HistoryEntry]

    enum CodingKeys: String, CodingKey {
        case settings
        case speedDials = "speed_dials"
        case recentHistory = "recent_history"
    }
}

struct MusicSnapshot: Encodable {
    let settings: Settings
    let likedTracks: [MusicTrack]
    let playlists: [Playlist]

    enum CodingKeys: String, CodingKey {
        case settings
        case likedTracks = "liked_tracks"
        case playlists
    }
}

struct ToastPayload: Encodable {
    let text: String
    let path: String?
}
