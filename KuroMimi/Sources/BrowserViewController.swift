import UIKit
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

private final class BrowserTab {
    let id: UInt64
    let webView: WKWebView
    var title: String
    var url: String
    var loading: Bool = true
    var pinned: Bool = false
    var canGoBack: Bool = false
    var canGoForward: Bool = false
    var zoomPercent: Int = 100
    var observations: [NSKeyValueObservation] = []

    init(id: UInt64, webView: WKWebView, title: String, url: String) {
        self.id = id
        self.webView = webView
        self.title = title
        self.url = url
    }

    deinit {
        observations.forEach { $0.invalidate() }
    }
}

final class BrowserViewController: UIViewController {
    private let server: LocalAssetServer
    private let store: StateStore
    private let shortcutNonce = UUID().uuidString

    private var chromeWebView: WKWebView!
    private var petWebView: WKWebView?
    private var petFrameOrigin: CGPoint?

    private var tabs: [BrowserTab] = []
    private var activeTabId: UInt64 = 0
    private var nextTabId: UInt64 = 1
    private var closedTabUrls: [String] = []

    private var drawerOpen = false
    private var drawerTab = "bookmarks"
    private var isFullscreen = false
    private var petOpen = false
    private var chromeReady = false

    private var musicStatus = MusicStatus()
    private var adShieldRuleList: WKContentRuleList?

    init(server: LocalAssetServer, store: StateStore) {
        self.server = server
        self.store = store
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        store.state.settings.theme == "shiro-neko" ? .darkContent : .lightContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        applyThemeChromeBackground()
        setupChromeWebView()
        compileAdShieldRules()
        restoreOrCreateInitialTabs()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        layoutAllViews()
        if chromeReady {
            pushChromeSnapshot()
        }
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        layoutAllViews()
        if chromeReady {
            pushChromeSnapshot()
        }
    }

    func saveSessionNow() {
        let urls = tabs.map { store.displayURL(for: $0.url, localBaseURL: server.baseURL).display }
        store.updateSessionUrls(urls)
    }

    // MARK: - Setup

    private func applyThemeChromeBackground() {
        switch store.state.settings.theme {
        case "shiro-neko":
            view.backgroundColor = UIColor(red: 0.961, green: 0.961, blue: 0.973, alpha: 1.0) // #f5f5f8
        case "striped-plush":
            view.backgroundColor = UIColor(red: 0.024, green: 0.024, blue: 0.031, alpha: 1.0) // #060608
        default:
            view.backgroundColor = UIColor(red: 0.043, green: 0.043, blue: 0.055, alpha: 1.0) // #0b0b0e
        }
        setNeedsStatusBarAppearanceUpdate()
    }

    private func makeInternalIPCScript() -> WKUserScript {
        let js = """
        (function() {
          if (window.ipc) return;
          Object.defineProperty(window, 'ipc', {
            value: Object.freeze({
              postMessage: function(s) {
                try {
                  window.webkit.messageHandlers.kuromimi.postMessage(String(s));
                } catch (_) {}
              }
            })
          });
        })();
        """
        return WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    private func makeContentTabInitScript() -> WKUserScript {
        let base = server.baseURL
        let nonce = shortcutNonce
        let js = """
        (function() {
          const LOCAL_ORIGIN = "\(base)";
          if (window.location.origin === LOCAL_ORIGIN && !window.ipc) {
            Object.defineProperty(window, 'ipc', {
              value: Object.freeze({
                postMessage: function(s) {
                  try {
                    window.webkit.messageHandlers.kuromimi.postMessage(String(s));
                  } catch (_) {}
                }
              })
            });
          }
          const NONCE = "\(nonce)";
          function sendShortcut(action) {
            try {
              window.webkit.messageHandlers.kuromimi.postMessage(JSON.stringify({ kind: "shortcut", nonce: NONCE, action: action }));
            } catch (_) {}
          }
          window.addEventListener("keydown", function(e) {
            const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
            const key = (e.key || "").toLowerCase();
            if (mod && !e.shiftKey && key === "t") { e.preventDefault(); sendShortcut("new_tab"); return; }
            if (mod && !e.shiftKey && key === "w") { e.preventDefault(); sendShortcut("close_tab"); return; }
            if (mod && e.shiftKey && key === "t") { e.preventDefault(); sendShortcut("reopen_tab"); return; }
            if (mod && !e.shiftKey && key === "l") { e.preventDefault(); sendShortcut("focus_omnibox"); return; }
            if (mod && !e.shiftKey && key === "r") { e.preventDefault(); sendShortcut("reload"); return; }
            if (mod && !e.shiftKey && key === "b") { e.preventDefault(); sendShortcut("toggle_bookmarks"); return; }
            if (mod && !e.shiftKey && key === "h") { e.preventDefault(); sendShortcut("toggle_history"); return; }
            if (mod && !e.shiftKey && key === "m") { e.preventDefault(); sendShortcut("toggle_music"); return; }
            if (mod && !e.shiftKey && (e.key === "=" || e.key === "+")) { e.preventDefault(); sendShortcut("zoom_in"); return; }
            if (mod && !e.shiftKey && e.key === "-") { e.preventDefault(); sendShortcut("zoom_out"); return; }
            if (mod && !e.shiftKey && e.key === "0") { e.preventDefault(); sendShortcut("zoom_reset"); return; }
            if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); sendShortcut("back"); return; }
            if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); sendShortcut("forward"); return; }
            if (mod && !e.shiftKey && e.key >= "1" && e.key <= "9") {
              e.preventDefault();
              sendShortcut("tab_" + e.key);
              return;
            }
          }, true);
        })();
        """
        return WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    private func setupChromeWebView() {
        let ucc = WKUserContentController()
        ucc.add(WeakScriptMessageHandler(self), name: "kuromimi")
        ucc.addUserScript(makeInternalIPCScript())

        let cfg = WKWebViewConfiguration()
        cfg.userContentController = ucc
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []

        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.backgroundColor = .clear
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.bounces = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.navigationDelegate = self
        wv.uiDelegate = self
        view.addSubview(wv)
        chromeWebView = wv

        if let url = URL(string: "\(server.baseURL)/chrome") {
            wv.load(URLRequest(url: url))
        }
    }

    private func compileAdShieldRules() {
        let json = StateStore.contentBlockerJSON()
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "KuroMimiAdShield",
            encodedContentRuleList: json
        ) { [weak self] ruleList, _ in
            guard let self = self, let ruleList = ruleList else { return }
            DispatchQueue.main.async {
                self.adShieldRuleList = ruleList
                self.syncAdShieldAcrossTabs()
            }
        }
    }

    private func syncAdShieldAcrossTabs() {
        let enabled = store.state.settings.adShield
        for tab in tabs {
            let ucc = tab.webView.configuration.userContentController
            if let rule = adShieldRuleList {
                if enabled {
                    ucc.add(rule)
                } else {
                    ucc.remove(rule)
                }
            }
        }
    }

    private func restoreOrCreateInitialTabs() {
        if store.state.settings.restoreSession && !store.state.sessionUrls.isEmpty {
            let saved = Array(store.state.sessionUrls.prefix(12))
            for u in saved {
                let resolved = store.resolveInput(u, localBaseURL: server.baseURL)
                _ = createTab(urlString: resolved, activate: false)
            }
            if let first = tabs.first {
                activateTab(id: first.id)
            }
        }
        if tabs.isEmpty {
            _ = createTab(urlString: "\(server.baseURL)/newtab", activate: true)
        }
    }

    // MARK: - Layout Math

    private func currentLayout() -> LayoutSnapshot {
        let safe = view.safeAreaInsets
        let usableWidth = max(320, view.bounds.width - safe.left - safe.right)
        let isCompact = usableWidth < 640

        let earH: Int
        if isFullscreen || store.state.settings.earStyle == "none" {
            earH = 0
        } else {
            earH = isCompact ? 40 : 52
        }

        let tabbarH = isFullscreen ? 0 : 38
        let toolbarH = isFullscreen ? 0 : (isCompact ? 80 : 44)
        let bmH = (!isFullscreen && store.state.settings.showBookmarksBar) ? 30 : 0
        let statusH = isFullscreen ? 0 : 28
        let drawerW = drawerOpen ? (isCompact ? Int(usableWidth) : 336) : 0

        return LayoutSnapshot(
            border: 0,
            earHeight: earH,
            tabbarHeight: tabbarH,
            toolbarHeight: toolbarH,
            bookmarksHeight: bmH,
            statusHeight: statusH,
            drawerOpen: drawerOpen,
            drawerTab: drawerTab,
            drawerWidth: drawerW,
            isMaximized: true,
            isFullscreen: isFullscreen
        )
    }

    private func layoutAllViews() {
        let safe = view.safeAreaInsets
        let safeFrame = CGRect(
            x: safe.left,
            y: safe.top,
            width: max(0, view.bounds.width - safe.left - safe.right),
            height: max(0, view.bounds.height - safe.top - safe.bottom)
        )
        chromeWebView.frame = safeFrame

        let layout = currentLayout()
        let topChrome = CGFloat(layout.earHeight + layout.tabbarHeight + layout.toolbarHeight + layout.bookmarksHeight)
        let bottomChrome = CGFloat(layout.statusHeight)
        let contentWidth = max(0, safeFrame.width - CGFloat(layout.drawerWidth))
        let contentHeight = max(0, safeFrame.height - topChrome - bottomChrome)

        let contentFrame = CGRect(
            x: safeFrame.minX,
            y: safeFrame.minY + topChrome,
            width: contentWidth,
            height: contentHeight
        )

        let hideContentForSheet = contentWidth < 40

        for tab in tabs {
            let isActive = tab.id == activeTabId
            let isMusic = isMusicURL(tab.url)

            if isActive && !hideContentForSheet {
                tab.webView.isHidden = false
                tab.webView.alpha = 1.0
                tab.webView.isUserInteractionEnabled = true
                tab.webView.frame = contentFrame
                view.bringSubviewToFront(tab.webView)
            } else if isMusic {
                // Keep KuroMimi Music alive behind Chrome so audio keeps playing seamlessly
                tab.webView.isHidden = false
                tab.webView.alpha = 0.001
                tab.webView.isUserInteractionEnabled = false
                tab.webView.frame = CGRect(x: safeFrame.minX, y: safeFrame.minY + topChrome, width: 320, height: 240)
                view.sendSubviewToBack(tab.webView)
            } else {
                tab.webView.isHidden = true
                tab.webView.isUserInteractionEnabled = false
            }
        }

        if let pet = petWebView, petOpen {
            let petSize: CGFloat = safeFrame.width < 640 ? 220 : 260
            let defaultOrigin = CGPoint(
                x: max(safeFrame.minX + 8, safeFrame.maxX - petSize - 12),
                y: max(safeFrame.minY + topChrome + 8, safeFrame.maxY - bottomChrome - petSize - 12)
            )
            let origin = petFrameOrigin ?? defaultOrigin
            let clampedX = min(max(safeFrame.minX, origin.x), max(safeFrame.minX, safeFrame.maxX - petSize))
            let clampedY = min(max(safeFrame.minY, origin.y), max(safeFrame.minY, safeFrame.maxY - petSize))
            petFrameOrigin = CGPoint(x: clampedX, y: clampedY)
            pet.frame = CGRect(x: clampedX, y: clampedY, width: petSize, height: petSize)
            pet.isHidden = false
            view.bringSubviewToFront(pet)
        }
    }

    // MARK: - Tab Management

    private func defaultTitle(for urlString: String) -> String {
        let isEn = store.state.settings.language == "en"
        if isNewTabURL(urlString) {
            return isEn ? "New Tab" : "Новая вкладка"
        }
        if isMusicURL(urlString) {
            return "KuroMimi Music"
        }
        return URL(string: urlString)?.host ?? urlString
    }

    private func isNewTabURL(_ urlString: String) -> Bool {
        urlString.hasPrefix("\(server.baseURL)/newtab")
    }

    private func isMusicURL(_ urlString: String) -> Bool {
        urlString.hasPrefix("\(server.baseURL)/music")
    }

    private func isLocalInternalURL(_ urlString: String) -> Bool {
        urlString.hasPrefix(server.baseURL)
    }

    @discardableResult
    private func createTab(urlString: String, activate: Bool) -> BrowserTab {
        let ucc = WKUserContentController()
        ucc.add(WeakScriptMessageHandler(self), name: "kuromimi")
        ucc.addUserScript(makeContentTabInitScript())
        if store.state.settings.adShield, let rule = adShieldRuleList {
            ucc.add(rule)
        }

        let cfg = WKWebViewConfiguration()
        cfg.userContentController = ucc
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsPictureInPictureMediaPlayback = true
        cfg.allowsAirPlayForMediaPlayback = true

        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.allowsBackForwardNavigationGestures = true
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.scrollView.contentInsetAdjustmentBehavior = .automatic
        wv.isHidden = true
        view.addSubview(wv)

        let id = nextTabId
        nextTabId += 1

        let tab = BrowserTab(
            id: id,
            webView: wv,
            title: defaultTitle(for: urlString),
            url: urlString
        )

        tab.observations = [
            wv.observe(\.title, options: [.new]) { [weak self, weak tab] webView, _ in
                guard let self = self, let tab = tab else { return }
                let t = (webView.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !t.isEmpty {
                    tab.title = t
                    if !self.isLocalInternalURL(tab.url) {
                        self.store.recordHistory(title: t, url: tab.url)
                    }
                    self.pushChromeSnapshot()
                }
            },
            wv.observe(\.url, options: [.new]) { [weak self, weak tab] webView, _ in
                guard let self = self, let tab = tab, let u = webView.url?.absoluteString else { return }
                tab.url = u
                if self.isNewTabURL(u) || self.isMusicURL(u) {
                    tab.title = self.defaultTitle(for: u)
                }
                self.saveSessionNow()
                self.pushChromeSnapshot()
            },
            wv.observe(\.isLoading, options: [.new]) { [weak self, weak tab] webView, _ in
                guard let self = self, let tab = tab else { return }
                tab.loading = webView.isLoading
                self.pushChromeSnapshot()
            },
            wv.observe(\.canGoBack, options: [.new]) { [weak self, weak tab] webView, _ in
                guard let self = self, let tab = tab else { return }
                tab.canGoBack = webView.canGoBack
                self.pushChromeSnapshot()
            },
            wv.observe(\.canGoForward, options: [.new]) { [weak self, weak tab] webView, _ in
                guard let self = self, let tab = tab else { return }
                tab.canGoForward = webView.canGoForward
                self.pushChromeSnapshot()
            }
        ]

        tabs.append(tab)

        if let url = URL(string: urlString) {
            wv.load(URLRequest(url: url))
        }

        if activate {
            activeTabId = id
        }
        saveSessionNow()
        layoutAllViews()
        pushChromeSnapshot()
        return tab
    }

    private func activateTab(id: UInt64) {
        guard tabs.contains(where: { $0.id == id }) else { return }
        activeTabId = id
        layoutAllViews()
        pushChromeSnapshot()
    }

    private func closeTab(id: UInt64) {
        guard let idx = tabs.firstIndex(where: { $0.id == id }) else { return }
        let removed = tabs.remove(at: idx)
        let disp = store.displayURL(for: removed.url, localBaseURL: server.baseURL).display
        if !disp.isEmpty {
            closedTabUrls.append(disp)
            if closedTabUrls.count > 20 { closedTabUrls.removeFirst() }
        }
        if isMusicURL(removed.url) {
            musicStatus = MusicStatus()
        }
        removed.webView.stopLoading()
        removed.webView.configuration.userContentController.removeScriptMessageHandler(forName: "kuromimi")
        removed.webView.removeFromSuperview()

        if tabs.isEmpty {
            _ = createTab(urlString: "\(server.baseURL)/newtab", activate: true)
            return
        }

        if activeTabId == id {
            let nextIdx = min(idx, tabs.count - 1)
            activeTabId = tabs[nextIdx].id
        }
        saveSessionNow()
        layoutAllViews()
        pushChromeSnapshot()
    }

    private func activeTab() -> BrowserTab? {
        tabs.first(where: { $0.id == activeTabId }) ?? tabs.first
    }

    private func navigateActiveTab(input: String) {
        let resolved = store.resolveInput(input, localBaseURL: server.baseURL)
        guard let tab = activeTab() else {
            _ = createTab(urlString: resolved, activate: true)
            return
        }
        tab.url = resolved
        if let url = URL(string: resolved) {
            tab.webView.load(URLRequest(url: url))
        }
        if drawerOpen && view.bounds.width < 640 {
            drawerOpen = false
        }
        layoutAllViews()
        pushChromeSnapshot()
    }

    private func openOrFocusMusicTab() {
        if let existing = tabs.first(where: { isMusicURL($0.url) }) {
            if drawerOpen && view.bounds.width < 640 {
                drawerOpen = false
            }
            activateTab(id: existing.id)
            return
        }
        if drawerOpen && view.bounds.width < 640 {
            drawerOpen = false
        }
        _ = createTab(urlString: "\(server.baseURL)/music", activate: true)
    }

    // MARK: - Floating Neko Pet

    private func toggleFloatingPet() {
        petOpen.toggle()
        if petOpen {
            if petWebView == nil {
                let ucc = WKUserContentController()
                ucc.add(WeakScriptMessageHandler(self), name: "kuromimi")
                ucc.addUserScript(makeInternalIPCScript())

                let cfg = WKWebViewConfiguration()
                cfg.userContentController = ucc
                cfg.allowsInlineMediaPlayback = true
                cfg.mediaTypesRequiringUserActionForPlayback = []

                let pw = WKWebView(frame: .zero, configuration: cfg)
                pw.isOpaque = false
                pw.backgroundColor = .clear
                pw.scrollView.backgroundColor = .clear
                pw.scrollView.isScrollEnabled = false
                pw.scrollView.bounces = false
                pw.navigationDelegate = self
                view.addSubview(pw)
                petWebView = pw

                if let url = URL(string: "\(server.baseURL)/pet") {
                    pw.load(URLRequest(url: url))
                }
            }
        } else {
            petWebView?.isHidden = true
        }
        layoutAllViews()
        pushChromeSnapshot()
    }

    // MARK: - Pushing State Snapshots to WebViews

    private func encodeJSON<T: Encodable>(_ value: T) -> String? {
        guard let data = try? JSONEncoder().encode(value),
              let str = String(data: data, encoding: .utf8) else {
            return nil
        }
        return str
    }

    private func pushChromeSnapshot() {
        guard chromeReady else { return }
        let tabSnaps: [TabSnapshot] = tabs.map { tab in
            let disp = store.displayURL(for: tab.url, localBaseURL: server.baseURL)
            let host = URL(string: tab.url)?.host ?? ""
            let favicon: String
            if disp.isInternal || host.isEmpty {
                favicon = ""
            } else {
                let encodedHost = host.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? host
                favicon = "https://www.google.com/s2/favicons?domain=\(encodedHost)&sz=32"
            }
            return TabSnapshot(
                id: tab.id,
                title: tab.title,
                url: tab.url,
                displayUrl: disp.display,
                favicon: favicon,
                loading: tab.loading,
                isInternal: disp.isInternal,
                isSecure: tab.url.lowercased().hasPrefix("https://"),
                isBookmarked: !disp.isInternal && store.isBookmarked(tab.url),
                pinned: tab.pinned,
                canGoBack: tab.canGoBack,
                canGoForward: tab.canGoForward,
                zoomPercent: tab.zoomPercent
            )
        }

        let snap = ChromeSnapshot(
            settings: store.state.settings,
            bookmarks: store.state.bookmarks,
            history: store.state.history,
            likedTracks: store.state.likedTracks,
            playlists: store.state.playlists,
            tabs: tabSnaps,
            activeTabId: activeTabId,
            musicStatus: musicStatus,
            layout: currentLayout(),
            canReopenTab: !closedTabUrls.isEmpty,
            petOpen: petOpen
        )

        if let json = encodeJSON(snap) {
            chromeWebView.evaluateJavaScript("window.__kuromimiUpdate && window.__kuromimiUpdate(\(json));", completionHandler: nil)
        }
    }

    private func pushNewTabSnapshots() {
        let snap = NewTabSnapshot(
            settings: store.state.settings,
            speedDials: store.state.speedDials,
            recentHistory: Array(store.state.history.prefix(12))
        )
        guard let json = encodeJSON(snap) else { return }
        for tab in tabs where isNewTabURL(tab.url) {
            tab.webView.evaluateJavaScript("window.__newtabUpdate && window.__newtabUpdate(\(json));", completionHandler: nil)
        }
    }

    private func pushMusicSnapshots() {
        let snap = MusicSnapshot(
            settings: store.state.settings,
            likedTracks: store.state.likedTracks,
            playlists: store.state.playlists
        )
        guard let json = encodeJSON(snap) else { return }
        for tab in tabs where isMusicURL(tab.url) {
            tab.webView.evaluateJavaScript("window.__kmMusicUpdate && window.__kmMusicUpdate(\(json));", completionHandler: nil)
        }
    }

    private func pushPetSettings() {
        guard let pet = petWebView, petOpen,
              let json = encodeJSON(store.state.settings) else { return }
        pet.evaluateJavaScript("window.__petUpdate && window.__petUpdate(\(json));", completionHandler: nil)
    }

    private func pushAllSnapshots() {
        pushChromeSnapshot()
        pushNewTabSnapshots()
        pushMusicSnapshots()
        pushPetSettings()
    }

    private func showToast(_ text: String, path: String? = nil) {
        guard chromeReady, let json = encodeJSON(ToastPayload(text: text, path: path)) else { return }
        chromeWebView.evaluateJavaScript("window.__kuromimiToast && window.__kuromimiToast(\(json));", completionHandler: nil)
    }

    private func forwardMusicControl(_ action: String) {
        guard ["toggle", "prev", "next"].contains(action) else { return }
        for tab in tabs where isMusicURL(tab.url) {
            tab.webView.evaluateJavaScript("window.__kmMusicCmd && window.__kmMusicCmd('\(action)');", completionHandler: nil)
        }
    }

    // MARK: - IPC Command Routing

    private func parseTrack(from raw: Any?) -> MusicTrack? {
        guard let obj = raw,
              JSONSerialization.isValidJSONObject(obj),
              let data = try? JSONSerialization.data(withJSONObject: obj),
              let track = try? JSONDecoder().decode(MusicTrack.self, from: data) else {
            return nil
        }
        return track
    }

    private func uint64Value(_ raw: Any?) -> UInt64? {
        if let n = raw as? NSNumber { return n.uint64Value }
        if let s = raw as? String { return UInt64(s) }
        return nil
    }

    private func handleChromeCommand(_ dict: [String: Any]) {
        guard let cmd = dict["cmd"] as? String else { return }
        let isEn = store.state.settings.language == "en"

        switch cmd {
        case "chrome_ready":
            chromeReady = true
            layoutAllViews()
            pushChromeSnapshot()

        case "new_tab":
            let rawUrl = dict["url"] as? String
            let target = (rawUrl?.isEmpty == false)
                ? store.resolveInput(rawUrl!, localBaseURL: server.baseURL)
                : "\(server.baseURL)/newtab"
            if drawerOpen && view.bounds.width < 640 {
                drawerOpen = false
            }
            _ = createTab(urlString: target, activate: true)

        case "close_tab":
            if let id = uint64Value(dict["id"]) {
                closeTab(id: id)
            } else if let cur = activeTab() {
                closeTab(id: cur.id)
            }

        case "activate_tab":
            if let id = uint64Value(dict["id"]) {
                if drawerOpen && view.bounds.width < 640 {
                    drawerOpen = false
                }
                activateTab(id: id)
            }

        case "pin_tab":
            if let id = uint64Value(dict["id"]), let tab = tabs.first(where: { $0.id == id }) {
                tab.pinned.toggle()
                pushChromeSnapshot()
            }

        case "duplicate_tab":
            if let cur = activeTab() {
                _ = createTab(urlString: cur.url, activate: true)
            }

        case "reopen_tab":
            if let last = closedTabUrls.popLast() {
                let resolved = store.resolveInput(last, localBaseURL: server.baseURL)
                _ = createTab(urlString: resolved, activate: true)
            }

        case "navigate":
            if let input = dict["input"] as? String {
                navigateActiveTab(input: input)
            }

        case "back":
            activeTab()?.webView.goBack()

        case "forward":
            activeTab()?.webView.goForward()

        case "reload":
            if let tab = activeTab() {
                if tab.loading {
                    tab.webView.stopLoading()
                } else {
                    tab.webView.reload()
                }
            }

        case "home":
            navigateActiveTab(input: "kuromimi://newtab")

        case "toggle_bookmark":
            guard let tab = activeTab(), !isLocalInternalURL(tab.url) else { return }
            let added = store.toggleBookmark(title: tab.title, url: tab.url)
            showToast(added
                ? (isEn ? "Saved to bookmarks ♡" : "Добавлено в закладки ♡")
                : (isEn ? "Removed from bookmarks" : "Удалено из закладок"))
            pushChromeSnapshot()

        case "remove_bookmark":
            if let id = uint64Value(dict["id"]) {
                store.removeBookmark(id: id)
                pushChromeSnapshot()
            }

        case "remove_history":
            if let id = uint64Value(dict["id"]) {
                store.removeHistory(id: id)
                pushChromeSnapshot()
            }

        case "clear_history":
            store.clearHistory()
            showToast(isEn ? "Browsing history cleared" : "История очищена (=^･ω･^=)")
            pushChromeSnapshot()

        case "toggle_like_track":
            if let track = parseTrack(from: dict["track"]) {
                let added = store.toggleLikeTrack(track)
                showToast(added
                    ? (isEn ? "Added to liked tracks ♡" : "Добавлено в любимые треки ♡")
                    : (isEn ? "Removed from liked tracks" : "Удалено из любимых треков"))
                pushAllSnapshots()
            }

        case "remove_liked_track":
            if let id = dict["id"] as? String {
                store.removeLikedTrack(id: id)
                pushAllSnapshots()
            }

        case "open_music":
            openOrFocusMusicTab()

        case "music_control":
            if let action = dict["action"] as? String {
                forwardMusicControl(action)
            }

        case "toggle_drawer":
            let requested = (dict["tab"] as? String) ?? "bookmarks"
            if drawerOpen && drawerTab == requested {
                drawerOpen = false
            } else {
                drawerOpen = true
                drawerTab = requested
            }
            layoutAllViews()
            pushChromeSnapshot()

        case "close_drawer":
            drawerOpen = false
            layoutAllViews()
            pushChromeSnapshot()

        case "update_settings":
            if let patch = dict["patch"] as? [String: Any] {
                store.applySettingsPatch(patch)
                applyThemeChromeBackground()
                syncAdShieldAcrossTabs()
                layoutAllViews()
                pushAllSnapshots()
            }

        case "pet_ears":
            store.incrementHeadpats()
            pushAllSnapshots()

        case "toggle_floating_pet":
            toggleFloatingPet()

        case "zoom_in":
            adjustActiveTabZoom(delta: 10)

        case "zoom_out":
            adjustActiveTabZoom(delta: -10)

        case "zoom_reset":
            setActiveTabZoom(100)

        case "toggle_fullscreen":
            isFullscreen.toggle()
            layoutAllViews()
            pushChromeSnapshot()

        default:
            // Desktop-only commands (minimize, toggle_maximize, close_window, drag_window, drag_resize, toggle_devtools, open_path)
            break
        }
    }

    private func handleContentMessage(_ dict: [String: Any], from webView: WKWebView) {
        guard let kind = dict["kind"] as? String else { return }
        let isEn = store.state.settings.language == "en"

        if kind == "shortcut" {
            guard (dict["nonce"] as? String) == shortcutNonce,
                  let action = dict["action"] as? String else { return }
            handleShortcut(action)
            return
        }

        // Only allow internal pages (127.0.0.1:<port>) to send state-mutating commands
        let currentUrl = webView.url?.absoluteString ?? ""
        guard isLocalInternalURL(currentUrl) else { return }

        switch kind {
        // New Tab IPC
        case "newtab_ready":
            pushNewTabSnapshots()

        case "newtab_navigate":
            if let url = dict["url"] as? String, !url.isEmpty {
                navigateActiveTab(input: url)
            } else if let query = dict["query"] as? String, !query.isEmpty {
                navigateActiveTab(input: query)
            }

        case "newtab_set_engine":
            if let engine = dict["engine"] as? String {
                store.applySettingsPatch(["search_engine": engine])
                pushAllSnapshots()
            }

        case "newtab_add_dial":
            let title = (dict["title"] as? String) ?? ""
            let url = (dict["url"] as? String) ?? ""
            let tag = (dict["tag"] as? String) ?? ""
            if !title.isEmpty && !url.isEmpty {
                store.addSpeedDial(title: title, url: url, tag: tag)
                pushNewTabSnapshots()
            }

        case "newtab_remove_dial":
            if let id = uint64Value(dict["id"]) {
                store.removeSpeedDial(id: id)
                pushNewTabSnapshots()
            }

        case "newtab_open_settings":
            drawerOpen = true
            drawerTab = "settings"
            layoutAllViews()
            pushChromeSnapshot()

        case "newtab_open_music":
            openOrFocusMusicTab()

        case "newtab_toggle_pet":
            toggleFloatingPet()

        case "newtab_pet":
            store.incrementHeadpats()
            pushAllSnapshots()

        // Music Page IPC
        case "music_ready":
            pushMusicSnapshots()

        case "music_status":
            musicStatus.playing = (dict["playing"] as? Bool) ?? false
            musicStatus.title = (dict["title"] as? String) ?? ""
            musicStatus.artist = (dict["artist"] as? String) ?? ""
            musicStatus.artwork = (dict["artwork"] as? String) ?? ""
            pushChromeSnapshot()

        case "music_toggle_like":
            if let track = parseTrack(from: dict["track"]) {
                let added = store.toggleLikeTrack(track)
                showToast(added
                    ? (isEn ? "Saved to Liked Songs ♡" : "Добавлено в Любимые треки ♡")
                    : (isEn ? "Removed from Liked Songs" : "Удалено из Любимых треков"))
                pushAllSnapshots()
            }

        case "music_create_playlist":
            let name = (dict["name"] as? String) ?? ""
            let pl = store.createPlaylist(name: name)
            showToast(isEn ? "Playlist created: \(pl.name)" : "Плейлист создан: \(pl.name)")
            pushAllSnapshots()

        case "music_delete_playlist":
            if let id = uint64Value(dict["playlist_id"]) {
                store.deletePlaylist(id: id)
                pushAllSnapshots()
            }

        case "music_add_to_playlist":
            if let pid = uint64Value(dict["playlist_id"]),
               let track = parseTrack(from: dict["track"]),
               let name = store.addTrackToPlaylist(playlistId: pid, track: track) {
                showToast(isEn ? "Added to playlist \(name)" : "Трек добавлен в плейлист \(name)")
                pushAllSnapshots()
            }

        case "music_remove_from_playlist":
            if let pid = uint64Value(dict["playlist_id"]),
               let tid = dict["track_id"] as? String {
                store.removeTrackFromPlaylist(playlistId: pid, trackId: tid)
                pushAllSnapshots()
            }

        case "music_open_spotify_web":
            _ = createTab(urlString: "https://open.spotify.com", activate: true)

        default:
            break
        }
    }

    private func handlePetCommand(_ dict: [String: Any]) {
        guard let cmd = dict["cmd"] as? String else { return }
        switch cmd {
        case "pet_ready":
            pushPetSettings()
        case "pet_pat":
            store.incrementHeadpats()
            pushAllSnapshots()
        case "pet_close":
            petOpen = false
            petWebView?.isHidden = true
            pushChromeSnapshot()
        case "pet_drag_delta":
            guard let pet = petWebView, petOpen else { return }
            let dx = CGFloat((dict["dx"] as? NSNumber)?.doubleValue ?? 0)
            let dy = CGFloat((dict["dy"] as? NSNumber)?.doubleValue ?? 0)
            let current = petFrameOrigin ?? pet.frame.origin
            petFrameOrigin = CGPoint(x: current.x + dx, y: current.y + dy)
            layoutAllViews()
        default:
            break
        }
    }

    private func handleShortcut(_ action: String) {
        switch action {
        case "new_tab":
            _ = createTab(urlString: "\(server.baseURL)/newtab", activate: true)
        case "close_tab":
            if let cur = activeTab() { closeTab(id: cur.id) }
        case "reopen_tab":
            if let last = closedTabUrls.popLast() {
                _ = createTab(urlString: store.resolveInput(last, localBaseURL: server.baseURL), activate: true)
            }
        case "focus_omnibox":
            chromeWebView.evaluateJavaScript("window.__kuromimiFocusOmnibox && window.__kuromimiFocusOmnibox();", completionHandler: nil)
        case "reload":
            activeTab()?.webView.reload()
        case "toggle_fullscreen":
            isFullscreen.toggle()
            layoutAllViews()
            pushChromeSnapshot()
        case "toggle_bookmarks":
            handleChromeCommand(["cmd": "toggle_drawer", "tab": "bookmarks"])
        case "toggle_history":
            handleChromeCommand(["cmd": "toggle_drawer", "tab": "history"])
        case "toggle_music":
            openOrFocusMusicTab()
        case "prev_tab":
            stepActiveTab(delta: -1)
        case "next_tab":
            stepActiveTab(delta: 1)
        case "zoom_in":
            adjustActiveTabZoom(delta: 10)
        case "zoom_out":
            adjustActiveTabZoom(delta: -10)
        case "zoom_reset":
            setActiveTabZoom(100)
        case "back":
            activeTab()?.webView.goBack()
        case "forward":
            activeTab()?.webView.goForward()
        default:
            if action.hasPrefix("tab_"), let n = Int(action.dropFirst(4)), n >= 1, n <= tabs.count {
                activateTab(id: tabs[n - 1].id)
            }
        }
    }

    private func stepActiveTab(delta: Int) {
        guard tabs.count > 1, let idx = tabs.firstIndex(where: { $0.id == activeTabId }) else { return }
        let next = (idx + delta + tabs.count) % tabs.count
        activateTab(id: tabs[next].id)
    }

    private func adjustActiveTabZoom(delta: Int) {
        guard let tab = activeTab() else { return }
        setActiveTabZoom(min(200, max(50, tab.zoomPercent + delta)))
    }

    private func setActiveTabZoom(_ percent: Int) {
        guard let tab = activeTab() else { return }
        tab.zoomPercent = percent
        tab.webView.pageZoom = CGFloat(percent) / 100.0
        pushChromeSnapshot()
    }
}

// MARK: - WKScriptMessageHandler

extension BrowserViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "kuromimi",
              let raw = message.body as? String,
              let data = raw.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return
        }

        if message.webView === chromeWebView {
            handleChromeCommand(dict)
        } else if message.webView === petWebView {
            handlePetCommand(dict)
        } else if let wv = message.webView {
            handleContentMessage(dict, from: wv)
        }
    }
}

// MARK: - WKNavigationDelegate

extension BrowserViewController: WKNavigationDelegate {
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        let scheme = (url.scheme ?? "").lowercased()

        // Redirect kuromimi:// links into loopback server
        if scheme == "kuromimi" {
            let resolved = store.resolveInput(url.absoluteString, localBaseURL: server.baseURL)
            if let localURL = URL(string: resolved) {
                webView.load(URLRequest(url: localURL))
            }
            decisionHandler(.cancel)
            return
        }

        // Open external app links (mailto, tel, tg, etc.) via iOS
        if scheme != "http" && scheme != "https" && scheme != "about" && scheme != "blob" && scheme != "data" {
            if UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            decisionHandler(.cancel)
            return
        }

        // Ad & Tracker Shield navigation check
        if store.state.settings.adShield,
           webView !== chromeWebView,
           webView !== petWebView,
           let host = url.host,
           StateStore.matchesAdDomain(host) {
            store.incrementBlockedAds()
            pushAllSnapshots()
            decisionHandler(.cancel)
            return
        }

        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let urlString = webView.url?.absoluteString else { return }

        if webView === chromeWebView {
            chromeReady = true
            layoutAllViews()
            pushChromeSnapshot()
            return
        }

        if webView === petWebView {
            pushPetSettings()
            return
        }

        if isNewTabURL(urlString) {
            pushNewTabSnapshots()
            return
        }

        if isMusicURL(urlString) {
            pushMusicSnapshots()
            return
        }

        if store.state.settings.adShield && !isLocalInternalURL(urlString) {
            webView.evaluateJavaScript(StateStore.adShieldCSSScript, completionHandler: nil)
        }
    }
}

// MARK: - WKUIDelegate

extension BrowserViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            _ = createTab(urlString: url.absoluteString, activate: true)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let ac = UIAlertController(title: "KuroMimi", message: message, preferredStyle: .alert)
        ac.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(ac, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let isEn = store.state.settings.language == "en"
        let ac = UIAlertController(title: "KuroMimi", message: message, preferredStyle: .alert)
        ac.addAction(UIAlertAction(title: isEn ? "Cancel" : "Отмена", style: .cancel) { _ in completionHandler(false) })
        ac.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(ac, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let isEn = store.state.settings.language == "en"
        let ac = UIAlertController(title: "KuroMimi", message: prompt, preferredStyle: .alert)
        ac.addTextField { $0.text = defaultText }
        ac.addAction(UIAlertAction(title: isEn ? "Cancel" : "Отмена", style: .cancel) { _ in completionHandler(nil) })
        ac.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(ac.textFields?.first?.text) })
        present(ac, animated: true)
    }
}
