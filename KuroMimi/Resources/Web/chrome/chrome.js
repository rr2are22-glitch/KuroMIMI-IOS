(function () {
  const send = (payload) => {
    try {
      window.ipc.postMessage(JSON.stringify(payload));
    } catch (e) {
      console.error("IPC error:", e);
    }
  };

  let state = null;
  let toastTimer = null;
  let toastPath = null;
  let omniboxFocused = false;
  let lastTabsSig = "";
  let lastBookmarksSig = "";

  const WHISPERS_RU = ["ня~", "мурр ♡", "хехе~", "(=^･ω･^=)", ">ω<", "ещё~ ♡", "мяу ♡"];
  const WHISPERS_EN = ["nya~", "purr ♡", "hehe~", "(=^･ω･^=)", ">ω<", "more~ ♡", "meow ♡"];
  const MOODS = ["(=^･ω･^=)", "(=^･ｪ･^=)", "(≡^∇^≡)", "(=｀ω´=)", "(*^ω^*)", "(=^-ω-^=)"];

  const I18N = {
    ru: {
      placeholder: "Введите адрес или поисковый запрос...",
      tab_music: "Музыка",
      tab_bookmarks: "Закладки",
      tab_history: "История",
      tab_settings: "Стиль",
      search_bm: "Поиск закладок...",
      search_hist: "Поиск по истории...",
      search_music: "Поиск треков, артистов, жанров...",
      music_find: "Найти",
      music_free: "0 рекламы",
      music_sub_tracks: "Треки",
      music_sub_radio: "Радио",
      music_local_pick: "Добавить MP3 / FLAC / WAV с ПК",
      music_idle_title: "Выберите трек",
      music_idle_artist: "Без рекламы и подписок ♡",
      music_mini_idle: "♪ Музыка",
      clear: "Очистить",
      empty_bm: "Закладок пока нет.\nНажмите ♡ в адресной строке!",
      empty_hist: "История посещений пока пуста.",
      theme_title: "Монохромная тема",
      ears_title: "Ушки на окне",
      decor_title: "Декор и аксессуары",
      opt_bows: "Бантики на ушках",
      opt_piercings: "Серебряный пирсинг",
      opt_lace: "Кружевная кайма",
      opt_stripes: "Полоски (гольфы)",
      opt_bmbar: "Панель закладок",
      opt_adshield: "Щит от рекламы",
      opt_petsounds: "Звуки котика и ушек",
      opt_session: "Восстанавливать вкладки",
      search_title: "Поисковая система",
      lang_title: "Язык интерфейса",
      keys_title: "Горячие клавиши",
      ear_cat: "Неко",
      ear_bunny: "Зайка",
      ear_fox: "Кицунэ",
      ear_none: "Скрыть",
      open: "Открыть",
    },
    en: {
      placeholder: "Enter address or search...",
      tab_music: "Music",
      tab_bookmarks: "Bookmarks",
      tab_history: "History",
      tab_settings: "Style",
      search_bm: "Search bookmarks...",
      search_hist: "Search history...",
      search_music: "Search tracks, artists, genres...",
      music_find: "Find",
      music_free: "Ad-free",
      music_sub_tracks: "Tracks",
      music_sub_radio: "Radio",
      music_local_pick: "Add local MP3 / FLAC / WAV files",
      music_idle_title: "Pick a track",
      music_idle_artist: "Zero ads & no subscriptions ♡",
      music_mini_idle: "♪ Music",
      clear: "Clear",
      empty_bm: "No bookmarks yet.\nClick ♡ in the address bar!",
      empty_hist: "Browsing history is empty.",
      theme_title: "Monochrome Theme",
      ears_title: "Window Ears",
      decor_title: "Decor & Accessories",
      opt_bows: "Satin Ear Bows",
      opt_piercings: "Silver Ear Piercings",
      opt_lace: "Maid Lace Trim",
      opt_stripes: "Thigh-High Stripes",
      opt_bmbar: "Bookmarks Ribbon Bar",
      opt_adshield: "Ad & Tracker Shield",
      opt_petsounds: "Cat & Ear Sound Chimes",
      opt_session: "Restore Open Tabs",
      search_title: "Search Engine",
      lang_title: "Interface Language",
      keys_title: "Shortcuts",
      ear_cat: "Neko",
      ear_bunny: "Bunny",
      ear_fox: "Kitsune",
      ear_none: "Stealth",
      open: "Open",
    },
  };

  const $ = (id) => document.getElementById(id);

  // Window Drag & Resize
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const rh = e.target.closest(".resize-handle");
    if (rh) {
      e.preventDefault();
      send({ cmd: "drag_resize", dir: rh.dataset.dir });
      return;
    }
    const dragZone = e.target.closest("[data-drag='true']");
    if (dragZone && !e.target.closest("button, input, .tab-item")) {
      send({ cmd: "drag_window" });
    }
  });

  document.addEventListener("dblclick", (e) => {
    if (e.target.closest("[data-drag='true']") && !e.target.closest("button, input, .tab-item")) {
      send({ cmd: "toggle_maximize" });
    }
  });

  // Subtle cozy chime for ear petting
  let earAudioCtx = null;
  function playEarChime() {
    if (!state?.settings?.pet_sounds) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!earAudioCtx) earAudioCtx = new AC();
      if (earAudioCtx.state === "suspended") earAudioCtx.resume();
      const now = earAudioCtx.currentTime;
      const osc = earAudioCtx.createOscillator();
      const gain = earAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(810, now + 0.11);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      osc.connect(gain);
      gain.connect(earAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } catch (_) {}
  }

  // Ear Petting
  function patEar(side) {
    const el = side === "left" ? $("ear-left") : $("ear-right");
    const wh = side === "left" ? $("whisper-left") : $("whisper-right");
    const cls = side === "left" ? "pat-bounce-l" : "pat-bounce-r";
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);

    const lang = state?.settings?.language === "en" ? "en" : "ru";
    const pool = lang === "en" ? WHISPERS_EN : WHISPERS_RU;
    wh.textContent = pool[Math.floor(Math.random() * pool.length)];
    wh.classList.remove("pop");
    void wh.offsetWidth;
    wh.classList.add("pop");

    const mood = MOODS[Math.floor(Math.random() * MOODS.length)];
    $("status-kaomoji").textContent = mood;
    playEarChime();
    send({ cmd: "pet_ears" });
  }

  $("ear-left").addEventListener("click", () => patEar("left"));
  $("ear-right").addEventListener("click", () => patEar("right"));
  $("btn-status-pat").addEventListener("click", () => patEar(Math.random() > 0.5 ? "left" : "right"));

  // Window Buttons
  $("win-min").addEventListener("click", () => send({ cmd: "minimize" }));
  $("win-max").addEventListener("click", () => send({ cmd: "toggle_maximize" }));
  $("win-close").addEventListener("click", () => send({ cmd: "close_window" }));

  // Tab & Navigation Controls
  $("btn-new-tab").addEventListener("click", () => send({ cmd: "new_tab", url: null }));
  $("btn-reopen-tab").addEventListener("click", () => send({ cmd: "reopen_tab" }));
  $("btn-back").addEventListener("click", () => send({ cmd: "back" }));
  $("btn-forward").addEventListener("click", () => send({ cmd: "forward" }));
  $("btn-reload").addEventListener("click", () => send({ cmd: "reload" }));
  $("btn-home").addEventListener("click", () => send({ cmd: "home" }));
  $("btn-bookmark-star").addEventListener("click", () => send({ cmd: "toggle_bookmark" }));
  $("btn-copy-url").addEventListener("click", () => {
    const active = state?.tabs?.find((t) => t.id === state.active_tab_id);
    if (!active) return;
    const text = active.display_url || active.url || "";
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      window.__kuromimiToast({
        text: state?.settings?.language === "en" ? "URL copied ♡" : "Ссылка скопирована ♡",
      });
    }).catch(() => {});
  });
  $("btn-floating-pet").addEventListener("click", () => send({ cmd: "toggle_floating_pet" }));
  $("btn-devtools").addEventListener("click", () => send({ cmd: "toggle_devtools" }));
  $("btn-zoom-pill").addEventListener("click", () => send({ cmd: "zoom_reset" }));
  $("btn-zoom-out").addEventListener("click", () => send({ cmd: "zoom_out" }));
  $("btn-zoom-reset").addEventListener("click", () => send({ cmd: "zoom_reset" }));
  $("btn-zoom-in").addEventListener("click", () => send({ cmd: "zoom_in" }));

  $("btn-shield").addEventListener("click", () => {
    if (!state) return;
    send({ cmd: "update_settings", patch: { ad_shield: !state.settings.ad_shield } });
  });

  $("btn-drawer-music").addEventListener("click", () => send({ cmd: "open_music" }));
  $("btn-drawer-bookmarks").addEventListener("click", () => send({ cmd: "toggle_drawer", tab: "bookmarks" }));
  $("btn-drawer-history").addEventListener("click", () => send({ cmd: "toggle_drawer", tab: "history" }));
  $("btn-drawer-settings").addEventListener("click", () => send({ cmd: "toggle_drawer", tab: "settings" }));
  $("btn-close-drawer").addEventListener("click", () => send({ cmd: "close_drawer" }));

  document.querySelectorAll(".dtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ cmd: "toggle_drawer", tab: btn.dataset.dtab });
    });
  });

  // Quick theme cycle from status bar
  $("btn-quick-theme").addEventListener("click", () => {
    if (!state) return;
    const order = ["kuro-maid", "shiro-neko", "striped-plush"];
    const next = order[(order.indexOf(state.settings.theme) + 1) % order.length];
    send({ cmd: "update_settings", patch: { theme: next } });
  });

  // Omnibox
  const omnibox = $("omnibox-input");
  omnibox.addEventListener("focus", () => {
    omniboxFocused = true;
    setTimeout(() => omnibox.select(), 10);
  });
  omnibox.addEventListener("blur", () => {
    omniboxFocused = false;
    if (state) syncActiveTabToolbar();
  });
  $("omnibox-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = omnibox.value.trim();
    omnibox.blur();
    if (val) send({ cmd: "navigate", input: val });
  });

  // Drawer Filters & Clear
  $("bookmark-filter").addEventListener("input", () => renderBookmarksPanel());
  $("history-filter").addEventListener("input", () => renderHistoryPanel());
  $("btn-clear-history").addEventListener("click", () => send({ cmd: "clear_history" }));

  // Settings Pickers
  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ cmd: "update_settings", patch: { theme: btn.dataset.themePick } });
    });
  });
  document.querySelectorAll("[data-ear-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ cmd: "update_settings", patch: { ear_style: btn.dataset.earPick } });
    });
  });
  document.querySelectorAll("[data-engine-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ cmd: "update_settings", patch: { search_engine: btn.dataset.enginePick } });
    });
  });
  document.querySelectorAll("[data-lang-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ cmd: "update_settings", patch: { language: btn.dataset.langPick } });
    });
  });

  const toggleBindings = [
    ["opt-bows", "show_bows"],
    ["opt-piercings", "show_piercings"],
    ["opt-lace", "show_lace"],
    ["opt-stripes", "show_stripes"],
    ["opt-bmbar", "show_bookmarks_bar"],
    ["opt-adshield", "ad_shield"],
    ["opt-petsounds", "pet_sounds"],
    ["opt-session", "restore_session"],
  ];
  toggleBindings.forEach(([id, key]) => {
    $(id).addEventListener("change", (e) => {
      send({ cmd: "update_settings", patch: { [key]: e.target.checked } });
    });
  });

  $("toast-action").addEventListener("click", () => {
    if (toastPath) send({ cmd: "open_path", path: toastPath });
  });

  // Keyboard shortcuts when Chrome has focus
  window.addEventListener("keydown", (e) => {
    const ctrl = e.ctrlKey && !e.altKey;
    const key = (e.key || "").toLowerCase();
    if (ctrl && !e.shiftKey && key === "t") { e.preventDefault(); send({ cmd: "new_tab", url: null }); }
    else if (ctrl && !e.shiftKey && key === "w" && state) { e.preventDefault(); send({ cmd: "close_tab", id: state.active_tab_id }); }
    else if (ctrl && e.shiftKey && key === "t") { e.preventDefault(); send({ cmd: "reopen_tab" }); }
    else if (ctrl && !e.shiftKey && key === "l") { e.preventDefault(); omnibox.focus(); omnibox.select(); }
    else if (ctrl && !e.shiftKey && key === "b") { e.preventDefault(); send({ cmd: "toggle_drawer", tab: "bookmarks" }); }
    else if (ctrl && !e.shiftKey && key === "h") { e.preventDefault(); send({ cmd: "toggle_drawer", tab: "history" }); }
    else if (ctrl && !e.shiftKey && key === "m") { e.preventDefault(); send({ cmd: "open_music" }); }
    else if (e.key === "F5" || (ctrl && key === "r")) { e.preventDefault(); send({ cmd: "reload" }); }
    else if (e.key === "F11") { e.preventDefault(); send({ cmd: "toggle_fullscreen" }); }
    else if (e.key === "F12") { e.preventDefault(); send({ cmd: "toggle_devtools" }); }
    else if (e.key === "Escape" && state?.layout?.drawer_open) { send({ cmd: "close_drawer" }); }
  });

  function applyLayoutAndTheme() {
    const root = document.documentElement;
    const s = state.settings;
    const l = state.layout;

    root.dataset.theme = s.theme;
    root.dataset.ears = s.ear_style;
    root.dataset.bows = String(s.show_bows);
    root.dataset.piercings = String(s.show_piercings);
    root.dataset.lace = String(s.show_lace);
    root.dataset.stripes = String(s.show_stripes);

    root.classList.toggle("is-maximized", !!l.is_maximized);
    root.classList.toggle("is-fullscreen", !!l.is_fullscreen);

    root.style.setProperty("--border-w", l.border + "px");
    root.style.setProperty("--ear-h", l.ear_height + "px");
    root.style.setProperty("--tabbar-h", l.tabbar_height + "px");
    root.style.setProperty("--toolbar-h", l.toolbar_height + "px");
    root.style.setProperty("--bm-h", l.bookmarks_height + "px");
    root.style.setProperty("--status-h", l.status_height + "px");
    root.style.setProperty("--drawer-w", l.drawer_width + "px");

    $("bookmarks-bar").classList.toggle("collapsed", l.bookmarks_height <= 0);
    $("side-drawer").classList.toggle("hidden", !l.drawer_open);

    // Drawer tab highlight
    document.querySelectorAll(".dtab").forEach((el) => {
      el.classList.toggle("active", el.dataset.dtab === l.drawer_tab);
    });
    $("panel-music").classList.toggle("hidden", l.drawer_tab !== "music");
    $("panel-bookmarks").classList.toggle("hidden", l.drawer_tab !== "bookmarks");
    $("panel-history").classList.toggle("hidden", l.drawer_tab !== "history");
    $("panel-settings").classList.toggle("hidden", l.drawer_tab !== "settings");

    $("btn-drawer-music").classList.toggle("active", l.drawer_open && l.drawer_tab === "music");
    $("btn-drawer-bookmarks").classList.toggle("active", l.drawer_open && l.drawer_tab === "bookmarks");
    $("btn-drawer-history").classList.toggle("active", l.drawer_open && l.drawer_tab === "history");
    $("btn-drawer-settings").classList.toggle("active", l.drawer_open && l.drawer_tab === "settings");

    // Language strings
    const t = I18N[s.language === "en" ? "en" : "ru"];
    omnibox.placeholder = t.placeholder;
    document.querySelector("[data-dtab='music']").textContent = t.tab_music;
    document.querySelector("[data-dtab='bookmarks']").textContent = t.tab_bookmarks;
    document.querySelector("[data-dtab='history']").textContent = t.tab_history;
    document.querySelector("[data-dtab='settings']").textContent = t.tab_settings;
    $("bookmark-filter").placeholder = t.search_bm;
    $("history-filter").placeholder = t.search_hist;
    $("music-search-input").placeholder = t.search_music;
    $("btn-music-search").textContent = t.music_find;
    $("music-free-tag").textContent = t.music_free;
    document.querySelector("[data-msub='tracks']").textContent = t.music_sub_tracks;
    document.querySelector("[data-msub='radio']").textContent = t.music_sub_radio;
    $("local-pick-label").textContent = t.music_local_pick;
    if (!music.current) {
      $("np-title").textContent = t.music_idle_title;
      $("np-artist").textContent = t.music_idle_artist;
      $("mini-track-label").textContent = t.music_mini_idle;
    }
    $("liked-count").textContent = String((state.liked_tracks || []).length);
    $("btn-clear-history").textContent = t.clear;
    $("toast-action").textContent = t.open;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.dataset.i18n;
      if (t[k]) el.textContent = t[k];
    });
    document.querySelector("[data-ear-pick='cat']").textContent = t.ear_cat;
    document.querySelector("[data-ear-pick='bunny']").textContent = t.ear_bunny;
    document.querySelector("[data-ear-pick='fox']").textContent = t.ear_fox;
    document.querySelector("[data-ear-pick='none']").textContent = t.ear_none;

    // Settings controls sync
    document.querySelectorAll("[data-theme-pick]").forEach((b) => b.classList.toggle("active", b.dataset.themePick === s.theme));
    document.querySelectorAll("[data-ear-pick]").forEach((b) => b.classList.toggle("active", b.dataset.earPick === s.ear_style));
    document.querySelectorAll("[data-engine-pick]").forEach((b) => b.classList.toggle("active", b.dataset.enginePick === s.search_engine));
    document.querySelectorAll("[data-lang-pick]").forEach((b) => b.classList.toggle("active", b.dataset.langPick === s.language));

    $("opt-bows").checked = !!s.show_bows;
    $("opt-piercings").checked = !!s.show_piercings;
    $("opt-lace").checked = !!s.show_lace;
    $("opt-stripes").checked = !!s.show_stripes;
    $("opt-bmbar").checked = !!s.show_bookmarks_bar;
    $("opt-adshield").checked = !!s.ad_shield;
    $("opt-petsounds").checked = s.pet_sounds !== false;
    $("opt-session").checked = s.restore_session !== false;
    $("btn-floating-pet").classList.toggle("active", !!state.pet_open);

    $("shield-count").textContent = String(s.blocked_ads || 0);
    $("btn-shield").classList.toggle("off", !s.ad_shield);
    $("status-pats").textContent = String(s.headpats || 0);

    const themeNames = { "kuro-maid": "Kuro", "shiro-neko": "Shiro", "striped-plush": "Striped" };
    $("status-theme-label").textContent = themeNames[s.theme] || "Kuro";
    $("btn-reopen-tab").classList.toggle("hidden", !state.can_reopen_tab);
  }

  function renderTabs() {
    const sig = state.active_tab_id + "|" + state.tabs.map((t) => `${t.id}:${t.title}:${t.loading ? 1 : 0}:${t.pinned ? 1 : 0}:${t.favicon}`).join(";");
    if (sig === lastTabsSig) return;
    lastTabsSig = sig;
    const strip = $("tabs-strip");
    strip.innerHTML = "";
    for (const tab of state.tabs) {
      const el = document.createElement("div");
      el.className = "tab-item" + (tab.id === state.active_tab_id ? " active" : "") + (tab.pinned ? " pinned" : "");
      el.title = tab.title + (tab.pinned ? " (закреплено)" : "");

      const iconWrap = document.createElement("div");
      iconWrap.className = "tab-favicon-wrap";
      if (tab.loading) {
        const sp = document.createElement("div");
        sp.className = "tab-spinner";
        iconWrap.appendChild(sp);
      } else if (tab.favicon) {
        const img = document.createElement("img");
        img.className = "tab-favicon";
        img.src = tab.favicon;
        img.onerror = () => { img.remove(); iconWrap.innerHTML = nekoMiniSvg(); };
        iconWrap.appendChild(img);
      } else {
        iconWrap.innerHTML = nekoMiniSvg();
      }
      el.appendChild(iconWrap);

      const title = document.createElement("span");
      title.className = "tab-title";
      title.textContent = tab.title || "Новая вкладка";
      el.appendChild(title);

      const closeBtn = document.createElement("button");
      closeBtn.className = "tab-close";
      closeBtn.type = "button";
      closeBtn.innerHTML = `<svg viewBox="0 0 12 12" fill="none"><path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        send({ cmd: "close_tab", id: tab.id });
      });
      el.appendChild(closeBtn);

      el.addEventListener("click", () => send({ cmd: "activate_tab", id: tab.id }));
      el.addEventListener("auxclick", (e) => {
        if (e.button === 1) {
          e.preventDefault();
          send({ cmd: "close_tab", id: tab.id });
        }
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        send({ cmd: "pin_tab", id: tab.id });
      });

      strip.appendChild(el);
    }
  }

  function nekoMiniSvg() {
    return `<svg viewBox="0 0 16 16" fill="none" style="width:14px;height:14px"><path d="M3 7.5L4.3 3L7 5.8H9L11.7 3L13 7.5V11C13 12.5 11.8 13.5 10.2 13.5H5.8C4.2 13.5 3 12.5 3 11Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><circle cx="6.3" cy="9.2" r="0.9" fill="currentColor"/><circle cx="9.7" cy="9.2" r="0.9" fill="currentColor"/></svg>`;
  }

  function syncActiveTabToolbar() {
    const active = state.tabs.find((t) => t.id === state.active_tab_id);
    if (!active) return;

    $("btn-back").disabled = !active.can_go_back;
    $("btn-forward").disabled = !active.can_go_forward;
    $("btn-reload").classList.toggle("is-loading", !!active.loading);
    $("load-progress").classList.toggle("loading", !!active.loading);

    if (!omniboxFocused) {
      omnibox.value = active.is_internal ? "" : active.display_url;
    }

    const secLock = document.querySelector(".sec-icon-lock");
    const secNeko = document.querySelector(".sec-icon-neko");
    const secWarn = document.querySelector(".sec-icon-warn");
    secLock.classList.toggle("hidden", active.is_internal || !active.is_secure);
    secNeko.classList.toggle("hidden", !active.is_internal);
    secWarn.classList.toggle("hidden", active.is_internal || active.is_secure);

    $("btn-bookmark-star").classList.toggle("bookmarked", !!active.is_bookmarked);
    $("btn-bookmark-star").disabled = !!active.is_internal;

    const zp = active.zoom_percent || 100;
    $("btn-zoom-reset").textContent = zp + "%";
    $("btn-zoom-pill").textContent = zp + "%";
    $("btn-zoom-pill").classList.toggle("hidden", zp === 100);

    $("status-host").textContent = active.display_url || "kuromimi://newtab";
  }

  function renderBookmarksBar() {
    const sig = state.bookmarks.map((b) => `${b.id}:${b.title}:${b.url}`).join(";");
    if (sig === lastBookmarksSig) return;
    lastBookmarksSig = sig;
    const bar = $("bookmarks-bar");
    bar.innerHTML = "";
    for (const bm of state.bookmarks) {
      const btn = document.createElement("button");
      btn.className = "bm-chip";
      btn.type = "button";
      btn.title = bm.url;
      let host = "";
      try { host = new URL(bm.url).hostname; } catch (_) {}
      if (host) {
        const img = document.createElement("img");
        img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
        img.onerror = () => img.remove();
        btn.appendChild(img);
      }
      const sp = document.createElement("span");
      sp.textContent = bm.title;
      btn.appendChild(sp);
      btn.addEventListener("click", () => send({ cmd: "navigate", input: bm.url }));
      btn.addEventListener("auxclick", (e) => {
        if (e.button === 1) { e.preventDefault(); send({ cmd: "new_tab", url: bm.url }); }
      });
      bar.appendChild(btn);
    }
  }

  function renderBookmarksPanel() {
    if (!state) return;
    const list = $("bookmarks-list");
    const q = ($("bookmark-filter").value || "").trim().toLowerCase();
    const items = state.bookmarks.filter(
      (b) => !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q)
    );
    list.innerHTML = "";
    if (!items.length) {
      const t = I18N[state.settings.language === "en" ? "en" : "ru"];
      list.innerHTML = `<div class="empty-state"><span class="empty-kaomoji">(=；ω；=)</span>${t.empty_bm.replace("\n", "<br/>")}</div>`;
      return;
    }
    for (const bm of items) {
      list.appendChild(createLinkRow(bm.title, bm.url, () => send({ cmd: "remove_bookmark", id: bm.id })));
    }
  }

  function renderHistoryPanel() {
    if (!state) return;
    const list = $("history-list");
    const q = ($("history-filter").value || "").trim().toLowerCase();
    const items = state.history.filter(
      (h) => !q || h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q)
    );
    list.innerHTML = "";
    if (!items.length) {
      const t = I18N[state.settings.language === "en" ? "en" : "ru"];
      list.innerHTML = `<div class="empty-state"><span class="empty-kaomoji">(=^-ω-^=)</span>${t.empty_hist}</div>`;
      return;
    }
    for (const h of items) {
      list.appendChild(createLinkRow(h.title, h.url, () => send({ cmd: "remove_history", id: h.id })));
    }
  }

  function createLinkRow(title, url, onDelete) {
    const row = document.createElement("div");
    row.className = "list-row";
    let host = "";
    try { host = new URL(url).hostname; } catch (_) {}
    if (host) {
      const img = document.createElement("img");
      img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
      img.onerror = () => img.remove();
      row.appendChild(img);
    }
    const text = document.createElement("div");
    text.className = "list-row-text";
    const tEl = document.createElement("div");
    tEl.className = "list-row-title";
    tEl.textContent = title || url;
    const uEl = document.createElement("div");
    uEl.className = "list-row-url";
    uEl.textContent = url;
    text.appendChild(tEl);
    text.appendChild(uEl);
    row.appendChild(text);

    const del = document.createElement("button");
    del.className = "list-del";
    del.type = "button";
    del.innerHTML = `<svg viewBox="0 0 12 12" fill="none" width="10" height="10"><path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      onDelete();
    });
    row.appendChild(del);

    row.addEventListener("click", () => send({ cmd: "navigate", input: url }));
    row.addEventListener("auxclick", (e) => {
      if (e.button === 1) { e.preventDefault(); send({ cmd: "new_tab", url }); }
    });
    return row;
  }

  // ================= KUROMIMI SOUND (BUILT-IN AD-FREE MUSIC ENGINE) =================
  const AUDIUS_API = "https://api.audius.co/v1";
  const RADIO_API = "https://de1.api.radio-browser.info/json/stations";

  const TRACK_GENRES = [
    { key: "trending", label: "Тренды" },
    { key: "phonk", label: "Phonk" },
    { key: "breakcore", label: "Breakcore" },
    { key: "nightcore", label: "Nightcore" },
    { key: "lofi", label: "Lofi" },
    { key: "hyperpop", label: "Hyperpop" },
    { key: "anime", label: "Anime" },
    { key: "synthwave", label: "Synthwave" },
  ];

  const RADIO_TAGS = [
    { key: "lofi", label: "Lofi 24/7" },
    { key: "phonk", label: "Phonk" },
    { key: "anime", label: "Anime" },
    { key: "nightcore", label: "Nightcore" },
    { key: "synthwave", label: "Synthwave" },
    { key: "chill", label: "Chill" },
    { key: "electronic", label: "Electronic" },
    { key: "pop", label: "Pop" },
  ];

  const audio = new Audio();
  audio.preload = "auto";
  const savedVol = Number(localStorage.getItem("km_vol"));
  audio.volume = Number.isFinite(savedVol) ? Math.min(1, Math.max(0, savedVol)) : 0.8;

  const music = {
    subtab: "tracks", // "tracks" | "radio" | "liked" | "local"
    activeGenre: "trending",
    activeRadioTag: "lofi",
    tracks: [],
    radios: [],
    locals: [],
    queue: [],
    current: null,
    playing: false,
    loadingList: false,
    loadedOnce: false,
    shuffle: false,
    repeat: "off", // "off" | "all" | "one"
    seeking: false,
  };

  $("np-vol").value = String(Math.round(audio.volume * 100));
  $("np-vol-pct").textContent = Math.round(audio.volume * 100) + "%";

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return "0:00";
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function isTrackLiked(id) {
    return (state?.liked_tracks || []).some((t) => t.id === id);
  }

  function renderGenreChips() {
    const row = $("music-genre-row");
    row.innerHTML = "";
    if (music.subtab !== "tracks" && music.subtab !== "radio") {
      row.classList.add("hidden");
      return;
    }
    row.classList.remove("hidden");
    const list = music.subtab === "tracks" ? TRACK_GENRES : RADIO_TAGS;
    const currentKey = music.subtab === "tracks" ? music.activeGenre : music.activeRadioTag;
    for (const item of list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "genre-chip" + (item.key === currentKey ? " active" : "");
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        if (music.subtab === "tracks") {
          music.activeGenre = item.key;
          $("music-search-input").value = "";
          renderGenreChips();
          if (item.key === "trending") loadTrendingTracks();
          else searchAudiusTracks(item.key);
        } else {
          music.activeRadioTag = item.key;
          $("music-search-input").value = "";
          renderGenreChips();
          loadRadioByTag(item.key);
        }
      });
      row.appendChild(btn);
    }
  }

  function mapAudiusTrack(item) {
    const art = (item.artwork && (item.artwork["150x150"] || item.artwork["480x480"])) || "";
    return {
      id: "aud_" + item.id,
      title: item.title || "Untitled",
      artist: (item.user && (item.user.name || item.user.handle)) || "Artist",
      stream_url: `${AUDIUS_API}/tracks/${encodeURIComponent(item.id)}/stream?app_name=KuroMimi`,
      artwork: art,
      duration: Math.round(item.duration || 0),
      source: "audius",
    };
  }

  async function loadTrendingTracks() {
    music.loadingList = true;
    renderMusicList();
    try {
      const res = await fetch(`${AUDIUS_API}/tracks/trending?limit=25&app_name=KuroMimi`);
      const json = await res.json();
      music.tracks = (json.data || []).map(mapAudiusTrack);
    } catch (_) {
      music.tracks = [];
    }
    music.loadingList = false;
    renderMusicList();
  }

  async function searchAudiusTracks(query) {
    const q = query.trim();
    if (!q) {
      loadTrendingTracks();
      return;
    }
    music.loadingList = true;
    renderMusicList();
    try {
      const res = await fetch(`${AUDIUS_API}/tracks/search?query=${encodeURIComponent(q)}&limit=25&app_name=KuroMimi`);
      const json = await res.json();
      music.tracks = (json.data || []).map(mapAudiusTrack);
    } catch (_) {
      music.tracks = [];
    }
    music.loadingList = false;
    renderMusicList();
  }

  async function loadRadioByTag(tag) {
    music.loadingList = true;
    renderMusicList();
    try {
      const res = await fetch(`${RADIO_API}/bytag/${encodeURIComponent(tag)}?limit=20&order=clickcount&reverse=true&hidebroken=true`);
      const arr = await res.json();
      music.radios = (arr || [])
        .filter((s) => s.url_resolved)
        .map((s) => ({
          id: "rad_" + s.stationuuid,
          title: (s.name || "Radio").trim(),
          artist: [s.countrycode || "LIVE", s.bitrate ? s.bitrate + "k" : ""].filter(Boolean).join(" · "),
          stream_url: s.url_resolved,
          artwork: s.favicon || "",
          duration: 0,
          source: "radio",
        }));
    } catch (_) {
      music.radios = [];
    }
    music.loadingList = false;
    renderMusicList();
  }

  async function searchRadio(query) {
    const q = query.trim();
    if (!q) {
      loadRadioByTag(music.activeRadioTag);
      return;
    }
    music.loadingList = true;
    renderMusicList();
    try {
      const res = await fetch(`${RADIO_API}/search?name=${encodeURIComponent(q)}&limit=20&order=clickcount&reverse=true&hidebroken=true`);
      const arr = await res.json();
      music.radios = (arr || [])
        .filter((s) => s.url_resolved)
        .map((s) => ({
          id: "rad_" + s.stationuuid,
          title: (s.name || "Radio").trim(),
          artist: [s.countrycode || "LIVE", s.bitrate ? s.bitrate + "k" : ""].filter(Boolean).join(" · "),
          stream_url: s.url_resolved,
          artwork: s.favicon || "",
          duration: 0,
          source: "radio",
        }));
    } catch (_) {
      music.radios = [];
    }
    music.loadingList = false;
    renderMusicList();
  }

  function currentViewList() {
    if (music.subtab === "tracks") return music.tracks;
    if (music.subtab === "radio") return music.radios;
    if (music.subtab === "liked") return state?.liked_tracks || [];
    return music.locals;
  }

  function renderMusicList() {
    const listEl = $("music-list");
    listEl.innerHTML = "";

    const isEn = state?.settings?.language === "en";
    if (music.loadingList) {
      listEl.innerHTML = `<div class="empty-state"><span class="empty-kaomoji">(=^･ω･^=)</span>${isEn ? "Loading music..." : "Загружаем треки..."}</div>`;
      return;
    }

    const items = currentViewList();
    if (!items.length) {
      let msg = isEn ? "Nothing found. Try another search!" : "Ничего не найдено. Попробуй другой запрос!";
      if (music.subtab === "liked") {
        msg = isEn ? "No liked tracks yet.\nTap ♡ on any song!" : "Любимых треков пока нет.\nНажми ♡ на любом треке!";
      } else if (music.subtab === "local") {
        msg = isEn ? "Pick local MP3, FLAC or WAV files above to listen offline." : "Выбери локальные MP3, FLAC или WAV файлы выше для офлайн-прослушивания.";
      }
      listEl.innerHTML = `<div class="empty-state"><span class="empty-kaomoji">(=^-ω-^=)</span>${msg.replace("\n", "<br/>")}</div>`;
      return;
    }

    for (const tr of items) {
      const isActive = music.current && music.current.id === tr.id;
      const row = document.createElement("div");
      row.className = "track-row" + (isActive ? " active" : "") + (isActive && music.playing ? " playing" : "");

      const artBox = document.createElement("div");
      artBox.className = "track-art";
      if (tr.artwork) {
        const img = document.createElement("img");
        img.src = tr.artwork;
        img.loading = "lazy";
        img.onerror = () => {
          img.remove();
          artBox.insertAdjacentHTML("afterbegin", noteGlyphSvg());
        };
        artBox.appendChild(img);
      } else {
        artBox.innerHTML = noteGlyphSvg();
      }
      const eq = document.createElement("div");
      eq.className = "track-art-eq";
      eq.innerHTML = `<span class="eq-bars"><i></i><i></i><i></i></span>`;
      artBox.appendChild(eq);
      row.appendChild(artBox);

      const meta = document.createElement("div");
      meta.className = "track-meta";
      const tEl = document.createElement("div");
      tEl.className = "track-title";
      tEl.textContent = tr.title;
      const aEl = document.createElement("div");
      aEl.className = "track-sub";
      aEl.textContent = tr.artist;
      meta.appendChild(tEl);
      meta.appendChild(aEl);
      row.appendChild(meta);

      const dur = document.createElement("span");
      dur.className = "track-dur";
      dur.textContent = tr.source === "radio" ? "LIVE" : tr.duration > 0 ? formatTime(tr.duration) : "";
      row.appendChild(dur);

      if (tr.source !== "local") {
        const likeBtn = document.createElement("button");
        likeBtn.type = "button";
        likeBtn.className = "track-like" + (isTrackLiked(tr.id) ? " liked" : "");
        likeBtn.title = isEn ? "Like" : "В любимые";
        likeBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" width="13" height="13"><path d="M8 13.2S2.8 9.9 2.8 6.1A3 3 0 0 1 8 4.2A3 3 0 0 1 13.2 6.1C13.2 9.9 8 13.2 8 13.2Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>`;
        likeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          send({ cmd: "toggle_like_track", track: tr });
        });
        row.appendChild(likeBtn);
      }

      row.addEventListener("click", () => {
        if (isActive) {
          togglePlayPause();
        } else {
          music.queue = items.slice();
          playTrack(tr);
        }
      });
      listEl.appendChild(row);
    }
  }

  function noteGlyphSvg() {
    return `<svg viewBox="0 0 16 16" fill="none" width="15" height="15"><path d="M6.2 12.2V4.3L12.8 3V10.8" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4.6" cy="12.2" r="1.6" stroke="currentColor" stroke-width="1.35"/><circle cx="11.2" cy="10.8" r="1.6" stroke="currentColor" stroke-width="1.35"/></svg>`;
  }

  function playTrack(track) {
    music.current = track;
    audio.src = track.stream_url;
    audio.currentTime = 0;
    const p = audio.play();
    if (p && p.catch) {
      p.catch(() => {
        music.playing = false;
        updateNowPlayingUi();
      });
    }
    updateNowPlayingUi();
    renderMusicList();
  }

  function togglePlayPause() {
    if (!music.current) {
      const list = currentViewList();
      if (list.length) {
        music.queue = list.slice();
        playTrack(list[0]);
      }
      return;
    }
    if (audio.paused) {
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
    } else {
      audio.pause();
    }
  }

  function playStep(delta) {
    const q = music.queue.length ? music.queue : currentViewList();
    if (!q.length) return;
    if (music.shuffle && q.length > 1) {
      const next = q[Math.floor(Math.random() * q.length)];
      playTrack(next);
      return;
    }
    const idx = music.current ? q.findIndex((t) => t.id === music.current.id) : -1;
    const nextIdx = idx < 0 ? 0 : (idx + delta + q.length) % q.length;
    playTrack(q[nextIdx]);
  }

  function updateNowPlayingUi() {
    const tr = music.current;
    const isPlaying = music.playing;

    $("btn-drawer-music").classList.toggle("playing", isPlaying);
    $("mini-player").classList.toggle("is-playing", isPlaying);
    $("mini-controls").classList.toggle("hidden", !tr);
    $("mini-play").textContent = isPlaying ? "❚❚" : "▶";
    $("np-icon-play").classList.toggle("hidden", isPlaying);
    $("np-icon-pause").classList.toggle("hidden", !isPlaying);

    if (tr) {
      $("np-title").textContent = tr.title;
      $("np-artist").textContent = tr.artist;
      $("mini-track-label").textContent = tr.title;
      const cover = $("np-cover");
      if (tr.artwork) {
        cover.innerHTML = `<img src="${tr.artwork.replace(/"/g, "&quot;")}" alt="" />`;
      } else {
        cover.innerHTML = noteGlyphSvg();
      }
      const liked = tr.source !== "local" && isTrackLiked(tr.id);
      $("np-like-btn").classList.toggle("liked", liked);
      $("np-like-btn").disabled = tr.source === "local";
      $("np-dur").textContent = tr.source === "radio" ? "LIVE" : formatTime(audio.duration || tr.duration);
    }

    $("np-shuffle").classList.toggle("active", music.shuffle);
    $("np-repeat").classList.toggle("active", music.repeat !== "off");
    $("np-repeat").title =
      music.repeat === "one" ? "Повтор одного трека" : music.repeat === "all" ? "Повтор плейлиста" : "Повтор выкл";
  }

  function onMusicDrawerVisible() {
    renderGenreChips();
    $("music-local-bar").classList.toggle("hidden", music.subtab !== "local");
    $("music-search-form").classList.toggle("hidden", music.subtab === "liked" || music.subtab === "local");
    if (!music.loadedOnce) {
      music.loadedOnce = true;
      loadTrendingTracks();
    } else {
      renderMusicList();
    }
  }

  // Audio events
  audio.addEventListener("play", () => {
    music.playing = true;
    updateNowPlayingUi();
    renderMusicList();
  });
  audio.addEventListener("pause", () => {
    music.playing = false;
    updateNowPlayingUi();
    renderMusicList();
  });
  audio.addEventListener("timeupdate", () => {
    if (music.seeking || !music.current) return;
    const isRadio = music.current.source === "radio" || !Number.isFinite(audio.duration);
    $("np-cur").textContent = formatTime(audio.currentTime);
    if (isRadio) {
      $("np-dur").textContent = "LIVE";
      $("np-seek").value = "1000";
    } else if (audio.duration > 0) {
      $("np-dur").textContent = formatTime(audio.duration);
      $("np-seek").value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
  });
  audio.addEventListener("ended", () => {
    if (!music.current) return;
    if (music.repeat === "one") {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } else {
      playStep(1);
    }
  });
  audio.addEventListener("error", () => {
    if (!music.current) return;
    window.__kuromimiToast({
      text: state?.settings?.language === "en" ? "Stream unavailable, trying next..." : "Поток недоступен, переключаю...",
    });
    music.playing = false;
    updateNowPlayingUi();
  });

  // Music UI Event Listeners
  document.querySelectorAll(".msub").forEach((btn) => {
    btn.addEventListener("click", () => {
      music.subtab = btn.dataset.msub;
      document.querySelectorAll(".msub").forEach((b) => b.classList.toggle("active", b === btn));
      $("music-local-bar").classList.toggle("hidden", music.subtab !== "local");
      $("music-search-form").classList.toggle("hidden", music.subtab === "liked" || music.subtab === "local");
      renderGenreChips();
      if (music.subtab === "tracks" && !music.tracks.length) loadTrendingTracks();
      else if (music.subtab === "radio" && !music.radios.length) loadRadioByTag(music.activeRadioTag);
      else renderMusicList();
    });
  });

  $("music-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("music-search-input").value.trim();
    if (music.subtab === "radio") searchRadio(q);
    else searchAudiusTracks(q);
  });

  $("btn-open-spotify-web").addEventListener("click", () => {
    send({ cmd: "new_tab", url: "https://open.spotify.com" });
  });

  $("local-audio-input").addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      const parts = cleanName.split(" - ");
      const track = {
        id: "loc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        title: parts.length > 1 ? parts.slice(1).join(" - ") : cleanName,
        artist: parts.length > 1 ? parts[0] : "Локальный файл",
        stream_url: URL.createObjectURL(file),
        artwork: "",
        duration: 0,
        source: "local",
      };
      music.locals.unshift(track);
    }
    e.target.value = "";
    renderMusicList();
    if (music.locals.length && !music.playing) {
      music.queue = music.locals.slice();
      playTrack(music.locals[0]);
    }
  });

  $("np-play").addEventListener("click", togglePlayPause);
  $("np-prev").addEventListener("click", () => playStep(-1));
  $("np-next").addEventListener("click", () => playStep(1));
  $("np-shuffle").addEventListener("click", () => {
    music.shuffle = !music.shuffle;
    updateNowPlayingUi();
  });
  $("np-repeat").addEventListener("click", () => {
    const order = ["off", "all", "one"];
    music.repeat = order[(order.indexOf(music.repeat) + 1) % order.length];
    updateNowPlayingUi();
  });
  $("np-like-btn").addEventListener("click", () => {
    if (music.current && music.current.source !== "local") {
      send({ cmd: "toggle_like_track", track: music.current });
    }
  });

  $("np-seek").addEventListener("input", () => {
    music.seeking = true;
    if (audio.duration > 0) {
      const target = (Number($("np-seek").value) / 1000) * audio.duration;
      $("np-cur").textContent = formatTime(target);
    }
  });
  $("np-seek").addEventListener("change", () => {
    if (audio.duration > 0) {
      audio.currentTime = (Number($("np-seek").value) / 1000) * audio.duration;
    }
    music.seeking = false;
  });

  $("np-vol").addEventListener("input", () => {
    const v = Number($("np-vol").value) / 100;
    audio.muted = false;
    audio.volume = v;
    localStorage.setItem("km_vol", String(v));
    $("np-vol-pct").textContent = Math.round(v * 100) + "%";
    $("vol-waves").style.opacity = v === 0 ? "0.2" : "1";
  });
  $("np-mute").addEventListener("click", () => {
    audio.muted = !audio.muted;
    $("vol-waves").style.opacity = audio.muted ? "0.2" : "1";
  });

  function syncExternalMusicStatus() {
    const ms = state?.music_status;
    if (!ms || !ms.title) return;
    if (music.playing) return; // local drawer player has priority only if actively playing
    $("btn-drawer-music").classList.toggle("playing", !!ms.playing);
    $("mini-player").classList.toggle("is-playing", !!ms.playing);
    $("mini-controls").classList.remove("hidden");
    $("mini-play").textContent = ms.playing ? "❚❚" : "▶";
    $("mini-track-label").textContent = ms.title;
  }

  $("mini-open").addEventListener("click", () => send({ cmd: "open_music" }));
  $("mini-play").addEventListener("click", () => {
    if (music.current) togglePlayPause();
    else send({ cmd: "music_control", action: "toggle" });
  });
  $("mini-prev").addEventListener("click", () => {
    if (music.current) playStep(-1);
    else send({ cmd: "music_control", action: "prev" });
  });
  $("mini-next").addEventListener("click", () => {
    if (music.current) playStep(1);
    else send({ cmd: "music_control", action: "next" });
  });

  // Host callbacks from Rust (registered after all modules are initialized)
  window.__kuromimiUpdate = function (snapshot) {
    state = snapshot;
    applyLayoutAndTheme();
    renderTabs();
    syncActiveTabToolbar();
    renderBookmarksBar();
    updateNowPlayingUi();
    syncExternalMusicStatus();
    if (state.layout.drawer_open) {
      if (state.layout.drawer_tab === "bookmarks") renderBookmarksPanel();
      if (state.layout.drawer_tab === "history") renderHistoryPanel();
      if (state.layout.drawer_tab === "music") onMusicDrawerVisible();
    }
  };

  window.__kuromimiFocusOmnibox = function () {
    omnibox.focus();
    omnibox.select();
  };

  window.__kuromimiToast = function (payload) {
    const slot = $("toast-slot");
    $("toast-text").textContent = payload.text || "";
    toastPath = payload.path || null;
    $("toast-action").classList.toggle("hidden", !toastPath);
    slot.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      slot.classList.add("hidden");
      toastPath = null;
    }, 5200);
  };

  send({ cmd: "chrome_ready" });
})();
