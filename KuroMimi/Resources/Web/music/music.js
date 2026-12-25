(function () {
  const send = (p) => {
    try { window.ipc.postMessage(JSON.stringify(p)); } catch (_) {}
  };
  const $ = (id) => document.getElementById(id);

  let appState = { settings: { theme: "kuro-maid", language: "ru" }, liked_tracks: [], playlists: [] };
  let activeView = "home";
  let activePlaylistMeta = { kind: "liked", id: 0, title: "Любимые треки", tracks: [] };

  // Hybrid Playback Engine: YouTube IFrame Player API (100M+ full songs) + HTML5 Audio (Radio / Audius / Local MP3)
  let ytPlayer = null;
  let ytReady = false;
  let pendingYtId = null;
  let ytCandidates = [];
  let ytCandIdx = 0;

  const htmlAudio = new Audio();
  htmlAudio.preload = "auto";

  const savedVol = Number(localStorage.getItem("km_music_vol"));
  const state = {
    mode: "none", // "yt" | "audio" | "none"
    queue: [],
    current: null,
    playing: false,
    shuffle: false,
    repeat: "off", // "off" | "all" | "one"
    volume: Number.isFinite(savedVol) ? Math.max(0, Math.min(100, savedVol)) : 80,
    muted: false,
    seeking: false,
    videoOpen: false,
    locals: [],
    radios: [],
  };

  htmlAudio.volume = state.volume / 100;
  $("pb-vol").value = String(state.volume);

  // Load Official YouTube IFrame Player API
  window.onYouTubeIframeAPIReady = function () {
    ytPlayer = new window.YT.Player("yt-player-mount", {
      width: "300",
      height: "169",
      playerVars: {
        autoplay: 1,
        controls: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          ytReady = true;
          try { ytPlayer.setVolume(state.muted ? 0 : state.volume); } catch (_) {}
          // Ensure strict referrer policy on the iframe
          const ifr = document.querySelector("#yt-player-mount iframe");
          if (ifr) ifr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
          if (pendingYtId) {
            const vid = pendingYtId;
            pendingYtId = null;
            ytPlayer.loadVideoById(vid);
          }
        },
        onStateChange: (ev) => {
          const YT = window.YT;
          if (!YT) return;
          if (ev.data === YT.PlayerState.PLAYING) {
            state.playing = true;
            syncPlayerUi();
            broadcastStatus();
          } else if (ev.data === YT.PlayerState.PAUSED) {
            state.playing = false;
            syncPlayerUi();
            broadcastStatus();
          } else if (ev.data === YT.PlayerState.ENDED) {
            onTrackEnded();
          }
        },
        onError: () => {
          // Automatic fallback to next embeddable YouTube upload (e.g. audio/lyrics)
          if (ytCandIdx + 1 < ytCandidates.length) {
            ytCandIdx++;
            const nextId = ytCandidates[ytCandIdx];
            if (ytReady && ytPlayer) ytPlayer.loadVideoById(nextId);
            return;
          }
          // Try resolving fresh alternate audio/lyrics video IDs once
          if (state.current && !state.current._retried) {
            state.current._retried = true;
            resolveAndPlay(state.current, true);
            return;
          }
          state.playing = false;
          syncPlayerUi();
          broadcastStatus();
        },
      },
    });
  };

  (function injectYtApi() {
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  })();

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return "0:00";
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function isLiked(id) {
    return (appState.liked_tracks || []).some((t) => t.id === id);
  }

  function broadcastStatus() {
    send({
      kind: "music_status",
      playing: state.playing,
      title: state.current ? state.current.title : "",
      artist: state.current ? state.current.artist : "",
      artwork: state.current ? state.current.artwork || "" : "",
    });
  }

  async function resolveAndPlay(track, forceSearch = false) {
    if (!forceSearch && track.video_id && track.video_id.length === 11) {
      ytCandidates = [track.video_id];
      ytCandIdx = 0;
      startYtVideo(track.video_id);
      return;
    }
    try {
      const q = `${track.title} ${track.artist}`;
      const res = await fetch(`/api/music/resolve?q=${encodeURIComponent(q)}`);
      const ids = await res.json();
      const filtered = (ids || []).filter((id) => id && id !== track.video_id);
      if (filtered.length) {
        ytCandidates = filtered;
        ytCandIdx = 0;
        track.video_id = filtered[0];
        startYtVideo(filtered[0]);
        return;
      }
    } catch (_) {}
    state.playing = false;
    syncPlayerUi();
    broadcastStatus();
  }

  function startYtVideo(videoId) {
    htmlAudio.pause();
    state.mode = "yt";
    if (ytReady && ytPlayer && ytPlayer.loadVideoById) {
      ytPlayer.loadVideoById(videoId);
      ytPlayer.setVolume(state.muted ? 0 : state.volume);
    } else {
      pendingYtId = videoId;
    }
  }

  function playTrack(track, queueList) {
    if (queueList && queueList.length) state.queue = queueList.slice();
    state.current = Object.assign({}, track);
    state.playing = true;
    syncPlayerUi();
    broadcastStatus();
    refreshActiveTrackHighlight();

    if (track.source === "radio" || track.source === "local" || track.source === "audius") {
      if (ytReady && ytPlayer && ytPlayer.pauseVideo) {
        try { ytPlayer.pauseVideo(); } catch (_) {}
      }
      state.mode = "audio";
      htmlAudio.src = track.stream_url;
      htmlAudio.currentTime = 0;
      htmlAudio.volume = state.muted ? 0 : state.volume / 100;
      htmlAudio.play().catch(() => {
        state.playing = false;
        syncPlayerUi();
        broadcastStatus();
      });
    } else {
      resolveAndPlay(state.current, false);
    }
  }

  function togglePlay() {
    if (!state.current) {
      if (state.queue.length) playTrack(state.queue[0], state.queue);
      return;
    }
    if (state.mode === "yt" && ytReady && ytPlayer) {
      if (state.playing) ytPlayer.pauseVideo();
      else ytPlayer.playVideo();
    } else if (state.mode === "audio") {
      if (htmlAudio.paused) htmlAudio.play().catch(() => {});
      else htmlAudio.pause();
    }
  }

  function stepTrack(delta) {
    if (!state.queue.length) return;
    if (state.shuffle && state.queue.length > 1) {
      const next = state.queue[Math.floor(Math.random() * state.queue.length)];
      playTrack(next);
      return;
    }
    const idx = state.current ? state.queue.findIndex((t) => t.id === state.current.id) : -1;
    const nextIdx = idx < 0 ? 0 : (idx + delta + state.queue.length) % state.queue.length;
    playTrack(state.queue[nextIdx]);
  }

  function onTrackEnded() {
    if (state.repeat === "one" && state.current) {
      if (state.mode === "yt" && ytPlayer) {
        ytPlayer.seekTo(0, true);
        ytPlayer.playVideo();
      } else {
        htmlAudio.currentTime = 0;
        htmlAudio.play().catch(() => {});
      }
      return;
    }
    stepTrack(1);
  }

  // HTML5 Audio events
  htmlAudio.addEventListener("play", () => { state.playing = true; syncPlayerUi(); broadcastStatus(); });
  htmlAudio.addEventListener("pause", () => { state.playing = false; syncPlayerUi(); broadcastStatus(); });
  htmlAudio.addEventListener("ended", onTrackEnded);

  // Smooth 500ms progress timer (lightweight — zero 60fps DOM thrash!)
  setInterval(() => {
    if (state.seeking || !state.current || !state.playing) return;
    if (state.mode === "yt" && ytReady && ytPlayer && ytPlayer.getCurrentTime) {
      const cur = ytPlayer.getCurrentTime() || 0;
      const dur = ytPlayer.getDuration() || state.current.duration || 0;
      $("pb-cur").textContent = fmtTime(cur);
      $("pb-dur").textContent = fmtTime(dur);
      if (dur > 0) $("pb-seek").value = String(Math.round((cur / dur) * 1000));
    } else if (state.mode === "audio") {
      const isRadio = state.current.source === "radio" || !Number.isFinite(htmlAudio.duration);
      $("pb-cur").textContent = fmtTime(htmlAudio.currentTime);
      if (isRadio) {
        $("pb-dur").textContent = "LIVE";
        $("pb-seek").value = "1000";
      } else if (htmlAudio.duration > 0) {
        $("pb-dur").textContent = fmtTime(htmlAudio.duration);
        $("pb-seek").value = String(Math.round((htmlAudio.currentTime / htmlAudio.duration) * 1000));
      }
    }
  }, 500);

  function syncPlayerUi() {
    const tr = state.current;
    $("pb-ic-play").classList.toggle("hidden", state.playing);
    $("pb-ic-pause").classList.toggle("hidden", !state.playing);
    $("pb-shuffle").classList.toggle("active", state.shuffle);
    $("pb-repeat").classList.toggle("active", state.repeat !== "off");
    if (tr) {
      $("pb-title").textContent = tr.title;
      $("pb-artist").textContent = tr.artist;
      const art = $("pb-art");
      art.innerHTML = tr.artwork ? `<img src="${tr.artwork.replace(/"/g, "&quot;")}" alt="" />` : "♪";
      $("pb-like").classList.toggle("liked", isLiked(tr.id));
      $("pb-dur").textContent = tr.source === "radio" ? "LIVE" : fmtTime(tr.duration);
    }
    if (!$("queue-drawer").classList.contains("hidden")) renderQueue();
  }

  function refreshActiveTrackHighlight() {
    document.querySelectorAll(".trow").forEach((el) => {
      el.classList.toggle("active", !!state.current && el.dataset.tid === state.current.id);
    });
  }

  // ================= VIEWS & RENDERING =================
  function switchView(name) {
    activeView = name;
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    ["home", "search", "playlist", "radio", "local"].forEach((v) => {
      $("view-" + v).classList.toggle("hidden", v !== name);
    });
    $("main-scroll").scrollTop = 0;
  }

  function renderTrackTable(container, tracks, opts = {}) {
    container.innerHTML = "";
    if (!tracks.length) {
      container.innerHTML = `<div class="loading-box">${opts.empty || "Список пуст (=^-ω-^=)"}</div>`;
      return;
    }
    tracks.forEach((tr, i) => {
      const row = document.createElement("div");
      row.className = "trow" + (state.current && state.current.id === tr.id ? " active" : "");
      row.dataset.tid = tr.id;

      const num = document.createElement("div");
      num.className = "trow-num";
      num.textContent = String(i + 1);

      const main = document.createElement("div");
      main.className = "trow-main";
      const art = document.createElement("div");
      art.className = "trow-art";
      if (tr.artwork) {
        const img = document.createElement("img");
        img.src = tr.artwork;
        img.loading = "lazy";
        img.onerror = () => { img.remove(); art.textContent = "♪"; };
        art.appendChild(img);
      } else {
        art.textContent = "♪";
      }
      const meta = document.createElement("div");
      meta.className = "trow-meta";
      const title = document.createElement("div");
      title.className = "trow-title";
      title.textContent = tr.title;
      const artist = document.createElement("div");
      artist.className = "trow-artist";
      artist.textContent = tr.artist;
      meta.appendChild(title);
      meta.appendChild(artist);
      main.appendChild(art);
      main.appendChild(meta);

      const acts = document.createElement("div");
      acts.className = "trow-acts";

      if (tr.source !== "local") {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "trow-btn";
        addBtn.title = "Добавить в плейлист";
        addBtn.textContent = "+";
        addBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          openPlaylistPicker(e.clientX, e.clientY, tr);
        });
        acts.appendChild(addBtn);

        const likeBtn = document.createElement("button");
        likeBtn.type = "button";
        likeBtn.className = "trow-btn" + (isLiked(tr.id) ? " liked" : "");
        likeBtn.title = "В любимые";
        likeBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" width="14" height="14"><path d="M8 13.2S2.8 9.9 2.8 6.1A3 3 0 0 1 8 4.2A3 3 0 0 1 13.2 6.1C13.2 9.9 8 13.2 8 13.2Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>`;
        likeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          send({ kind: "music_toggle_like", track: tr });
        });
        acts.appendChild(likeBtn);
      }

      if (opts.customPlaylistId) {
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "trow-btn";
        rmBtn.title = "Убрать из плейлиста";
        rmBtn.textContent = "×";
        rmBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          send({ kind: "music_remove_from_playlist", playlist_id: opts.customPlaylistId, track_id: tr.id });
        });
        acts.appendChild(rmBtn);
      }

      const dur = document.createElement("div");
      dur.className = "trow-dur";
      dur.textContent = tr.source === "radio" ? "LIVE" : fmtTime(tr.duration);

      row.appendChild(num);
      row.appendChild(main);
      row.appendChild(acts);
      row.appendChild(dur);
      row.addEventListener("click", () => playTrack(tr, tracks));
      container.appendChild(row);
    });
  }

  function openPlaylistPicker(x, y, track) {
    const pop = $("pl-picker");
    pop.innerHTML = "";
    const pls = appState.playlists || [];
    if (!pls.length) {
      const btn = document.createElement("button");
      btn.className = "pl-pick-item";
      btn.textContent = "+ Создать первый плейлист";
      btn.addEventListener("click", () => {
        pop.classList.add("hidden");
        $("new-pl-form").classList.remove("hidden");
        $("new-pl-input").focus();
      });
      pop.appendChild(btn);
    } else {
      for (const pl of pls) {
        const btn = document.createElement("button");
        btn.className = "pl-pick-item";
        btn.textContent = `+ ${pl.name}`;
        btn.addEventListener("click", () => {
          send({ kind: "music_add_to_playlist", playlist_id: pl.id, track });
          pop.classList.add("hidden");
        });
        pop.appendChild(btn);
      }
    }
    pop.style.left = Math.min(window.innerWidth - 210, Math.max(10, x - 90)) + "px";
    pop.style.top = Math.min(window.innerHeight - 180, Math.max(10, y + 8)) + "px";
    pop.classList.remove("hidden");
  }

  document.addEventListener("click", () => $("pl-picker").classList.add("hidden"));

  async function loadHomeChart() {
    const row = $("home-chart-row");
    row.innerHTML = `<div class="loading-box">Загружаем мировые хиты...</div>`;
    try {
      const res = await fetch("/api/music/charts?cat=top");
      const tracks = await res.json();
      row.innerHTML = "";
      for (const tr of (tracks || []).slice(0, 10)) {
        const card = document.createElement("div");
        card.className = "acard";
        card.innerHTML = `
          <div class="acard-img-wrap">
            <img src="${(tr.artwork || "").replace(/"/g, "&quot;")}" loading="lazy" alt="" />
            <button class="acard-play" type="button">▶</button>
          </div>
          <div class="acard-title"></div>
          <div class="acard-sub"></div>
        `;
        card.querySelector(".acard-title").textContent = tr.title;
        card.querySelector(".acard-sub").textContent = tr.artist;
        card.addEventListener("click", () => playTrack(tr, tracks));
        row.appendChild(card);
      }
    } catch (_) {
      row.innerHTML = `<div class="loading-box">Не удалось загрузить чарт. Попробуй поиск выше!</div>`;
    }
  }

  async function openChartPlaylist(cat, title) {
    switchView("playlist");
    activePlaylistMeta = { kind: "chart", id: 0, title, tracks: [] };
    $("pl-hero-type").textContent = "ПОДБОРКА · 0 РЕКЛАМЫ";
    $("pl-hero-title").textContent = title;
    $("pl-hero-sub").textContent = "Загрузка треков...";
    $("pl-hero-art").textContent = "★";
    $("pl-track-table").innerHTML = `<div class="loading-box">Ищем лучшие треки...</div>`;

    try {
      const res = await fetch(`/api/music/charts?cat=${encodeURIComponent(cat)}`);
      const tracks = await res.json();
      activePlaylistMeta.tracks = tracks || [];
      $("pl-hero-sub").textContent = `${activePlaylistMeta.tracks.length} треков`;
      if (activePlaylistMeta.tracks[0]?.artwork) {
        $("pl-hero-art").innerHTML = `<img src="${activePlaylistMeta.tracks[0].artwork.replace(/"/g, "&quot;")}" alt="" />`;
      }
      renderTrackTable($("pl-track-table"), activePlaylistMeta.tracks);
    } catch (_) {
      $("pl-track-table").innerHTML = `<div class="loading-box">Ошибка загрузки</div>`;
    }
  }

  function openLikedView() {
    switchView("playlist");
    const tracks = appState.liked_tracks || [];
    activePlaylistMeta = { kind: "liked", id: 0, title: "Любимые треки", tracks };
    $("pl-hero-type").textContent = "ПЛЕЙЛИСТ";
    $("pl-hero-title").textContent = "Любимые треки";
    $("pl-hero-sub").textContent = `${tracks.length} треков`;
    $("pl-hero-art").textContent = "♡";
    renderTrackTable($("pl-track-table"), tracks, { empty: "Нажми ♡ на любом треке, чтобы сохранить его сюда!" });
  }

  function openCustomPlaylist(pl) {
    switchView("playlist");
    activePlaylistMeta = { kind: "custom", id: pl.id, title: pl.name, tracks: pl.tracks || [] };
    $("pl-hero-type").textContent = "ТВОЙ ПЛЕЙЛИСТ";
    $("pl-hero-title").textContent = pl.name;
    $("pl-hero-sub").textContent = `${(pl.tracks || []).length} треков`;
    if (pl.tracks && pl.tracks[0]?.artwork) {
      $("pl-hero-art").innerHTML = `<img src="${pl.tracks[0].artwork.replace(/"/g, "&quot;")}" alt="" />`;
    } else {
      $("pl-hero-art").textContent = "♪";
    }
    renderTrackTable($("pl-track-table"), pl.tracks || [], {
      customPlaylistId: pl.id,
      empty: "Плейлист пуст. Нажми «+» у любого трека в поиске или чартах!",
    });
  }

  async function runSearch(query) {
    const q = query.trim();
    switchView("search");
    $("search-clear").classList.toggle("hidden", !q);
    if (!q) {
      $("search-empty-browse").classList.remove("hidden");
      $("search-results-wrap").classList.add("hidden");
      return;
    }
    $("search-empty-browse").classList.add("hidden");
    $("search-results-wrap").classList.remove("hidden");
    $("top-result-card").innerHTML = `<div class="loading-box">Ищем «${q.replace(/</g, "&lt;")}»...</div>`;
    $("search-top-songs").innerHTML = "";
    $("search-all-table").innerHTML = "";

    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`);
      const tracks = await res.json();
      if (!tracks || !tracks.length) {
        $("top-result-card").innerHTML = `<div class="loading-box">Ничего не найдено</div>`;
        return;
      }
      const top = tracks[0];
      $("top-result-card").innerHTML = `
        <img class="top-result-art" src="${(top.artwork || "").replace(/"/g, "&quot;")}" alt="" />
        <div class="top-result-title"></div>
        <div class="top-result-artist"></div>
        <button class="top-result-play" type="button">▶</button>
      `;
      $("top-result-card").querySelector(".top-result-title").textContent = top.title;
      $("top-result-card").querySelector(".top-result-artist").textContent = `${top.artist} · ${fmtTime(top.duration)}`;
      $("top-result-card").onclick = () => playTrack(top, tracks);

      renderTrackTable($("search-top-songs"), tracks.slice(0, 4));
      renderTrackTable($("search-all-table"), tracks);
    } catch (_) {
      $("top-result-card").innerHTML = `<div class="loading-box">Ошибка поиска</div>`;
    }
  }

  async function loadRadio(tag) {
    $("radio-table").innerHTML = `<div class="loading-box">Подключаемся к станциям...</div>`;
    try {
      const res = await fetch(`https://de1.api.radio-browser.info/json/stations/bytag/${encodeURIComponent(tag)}?limit=25&order=clickcount&reverse=true&hidebroken=true`);
      const arr = await res.json();
      state.radios = (arr || []).filter((s) => s.url_resolved).map((s) => ({
        id: "rad_" + s.stationuuid,
        video_id: "",
        title: (s.name || "Radio").trim(),
        artist: [s.countrycode || "LIVE", s.bitrate ? s.bitrate + "k" : ""].filter(Boolean).join(" · "),
        stream_url: s.url_resolved,
        artwork: s.favicon || "",
        duration: 0,
        source: "radio",
      }));
      renderTrackTable($("radio-table"), state.radios);
    } catch (_) {
      $("radio-table").innerHTML = `<div class="loading-box">Радио временно недоступно</div>`;
    }
  }

  function renderLibrarySidebar() {
    const liked = appState.liked_tracks || [];
    $("lib-liked-count").textContent = `${liked.length} треков`;
    const box = $("custom-playlists");
    box.innerHTML = "";
    for (const pl of appState.playlists || []) {
      const item = document.createElement("div");
      item.className = "lib-item";
      item.innerHTML = `
        <div class="lib-art">♪</div>
        <div class="lib-meta">
          <div class="lib-name"></div>
          <div class="lib-sub"></div>
        </div>
        <button class="lib-del" type="button" title="Удалить плейлист">×</button>
      `;
      item.querySelector(".lib-name").textContent = pl.name;
      item.querySelector(".lib-sub").textContent = `${(pl.tracks || []).length} треков`;
      item.addEventListener("click", () => openCustomPlaylist(pl));
      item.querySelector(".lib-del").addEventListener("click", (e) => {
        e.stopPropagation();
        send({ kind: "music_delete_playlist", playlist_id: pl.id });
      });
      box.appendChild(item);
    }
  }

  function renderQueue() {
    const ql = $("queue-list");
    ql.innerHTML = "";
    if (!state.queue.length) {
      ql.innerHTML = `<div class="loading-box">Очередь пуста</div>`;
      return;
    }
    state.queue.forEach((tr) => {
      const row = document.createElement("div");
      row.className = "lib-item" + (state.current && state.current.id === tr.id ? " active" : "");
      row.innerHTML = `
        <div class="lib-art">${tr.artwork ? `<img src="${tr.artwork.replace(/"/g, "&quot;")}" style="width:100%;height:100%;object-fit:cover;border-radius:6px"/>` : "♪"}</div>
        <div class="lib-meta"><div class="lib-name"></div><div class="lib-sub"></div></div>
      `;
      row.querySelector(".lib-name").textContent = tr.title;
      row.querySelector(".lib-sub").textContent = tr.artist;
      row.addEventListener("click", () => playTrack(tr));
      ql.appendChild(row);
    });
  }

  // ================= EVENT BINDINGS =================
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.addEventListener("click", () => {
      const v = b.dataset.view;
      switchView(v);
      if (v === "radio" && !state.radios.length) loadRadio("lofi");
      if (v === "search") $("search-input").focus();
    });
  });

  $("lib-liked-btn").addEventListener("click", openLikedView);
  $("btn-open-spotify").addEventListener("click", () => send({ kind: "music_open_spotify_web" }));

  $("btn-new-pl").addEventListener("click", () => {
    $("new-pl-form").classList.toggle("hidden");
    if (!$("new-pl-form").classList.contains("hidden")) $("new-pl-input").focus();
  });
  $("new-pl-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("new-pl-input").value.trim();
    if (!name) return;
    send({ kind: "music_create_playlist", name });
    $("new-pl-input").value = "";
    $("new-pl-form").classList.add("hidden");
  });

  $("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch($("search-input").value);
  });
  $("search-input").addEventListener("input", () => {
    $("search-clear").classList.toggle("hidden", !$("search-input").value);
  });
  $("search-clear").addEventListener("click", () => {
    $("search-input").value = "";
    runSearch("");
    $("search-input").focus();
  });

  document.querySelectorAll("[data-open-liked]").forEach((b) => b.addEventListener("click", openLikedView));
  document.querySelectorAll("[data-chart]").forEach((b) => {
    b.addEventListener("click", () => openChartPlaylist(b.dataset.chart, b.dataset.title || b.dataset.chart));
  });
  document.querySelectorAll(".qtag[data-q]").forEach((b) => {
    b.addEventListener("click", () => {
      $("search-input").value = b.dataset.q;
      runSearch(b.dataset.q);
    });
  });
  document.querySelectorAll(".qtag[data-rtag]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".qtag[data-rtag]").forEach((x) => x.classList.toggle("active", x === b));
      loadRadio(b.dataset.rtag);
    });
  });

  $("pl-play-all").addEventListener("click", () => {
    if (activePlaylistMeta.tracks.length) playTrack(activePlaylistMeta.tracks[0], activePlaylistMeta.tracks);
  });
  $("pl-shuffle-all").addEventListener("click", () => {
    if (!activePlaylistMeta.tracks.length) return;
    state.shuffle = true;
    const pick = activePlaylistMeta.tracks[Math.floor(Math.random() * activePlaylistMeta.tracks.length)];
    playTrack(pick, activePlaylistMeta.tracks);
  });

  $("local-files-input").addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      const clean = f.name.replace(/\.[^.]+$/, "");
      const parts = clean.split(" - ");
      state.locals.unshift({
        id: "loc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        video_id: "",
        title: parts.length > 1 ? parts.slice(1).join(" - ") : clean,
        artist: parts.length > 1 ? parts[0] : "Локальный файл",
        stream_url: URL.createObjectURL(f),
        artwork: "",
        duration: 0,
        source: "local",
      });
    }
    e.target.value = "";
    renderTrackTable($("local-table"), state.locals);
    if (state.locals.length && !state.playing) playTrack(state.locals[0], state.locals);
  });

  // Player bar controls
  $("pb-play").addEventListener("click", togglePlay);
  $("pb-prev").addEventListener("click", () => stepTrack(-1));
  $("pb-next").addEventListener("click", () => stepTrack(1));
  $("pb-shuffle").addEventListener("click", () => { state.shuffle = !state.shuffle; syncPlayerUi(); });
  $("pb-repeat").addEventListener("click", () => {
    const order = ["off", "all", "one"];
    state.repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
    syncPlayerUi();
  });
  $("pb-like").addEventListener("click", () => {
    if (state.current && state.current.source !== "local") {
      send({ kind: "music_toggle_like", track: state.current });
    }
  });
  $("pb-seek").addEventListener("input", () => { state.seeking = true; });
  $("pb-seek").addEventListener("change", () => {
    const ratio = Number($("pb-seek").value) / 1000;
    if (state.mode === "yt" && ytReady && ytPlayer) {
      const dur = ytPlayer.getDuration() || 0;
      if (dur > 0) ytPlayer.seekTo(dur * ratio, true);
    } else if (state.mode === "audio" && htmlAudio.duration > 0) {
      htmlAudio.currentTime = htmlAudio.duration * ratio;
    }
    state.seeking = false;
  });
  $("pb-vol").addEventListener("input", () => {
    state.volume = Number($("pb-vol").value);
    state.muted = false;
    localStorage.setItem("km_music_vol", String(state.volume));
    htmlAudio.volume = state.volume / 100;
    if (ytReady && ytPlayer) try { ytPlayer.setVolume(state.volume); } catch (_) {}
    $("pb-vol-waves").style.opacity = state.volume === 0 ? "0.2" : "1";
  });
  $("pb-mute").addEventListener("click", () => {
    state.muted = !state.muted;
    htmlAudio.volume = state.muted ? 0 : state.volume / 100;
    if (ytReady && ytPlayer) try { ytPlayer.setVolume(state.muted ? 0 : state.volume); } catch (_) {}
    $("pb-vol-waves").style.opacity = state.muted ? "0.2" : "1";
  });
  $("pb-video-btn").addEventListener("click", () => {
    state.videoOpen = !state.videoOpen;
    $("yt-stage").classList.toggle("collapsed", !state.videoOpen);
    $("pb-video-btn").classList.toggle("active", state.videoOpen);
  });
  $("yt-stage-hide").addEventListener("click", () => {
    state.videoOpen = false;
    $("yt-stage").classList.add("collapsed");
    $("pb-video-btn").classList.remove("active");
  });
  $("pb-queue-btn").addEventListener("click", () => {
    $("queue-drawer").classList.toggle("hidden");
    if (!$("queue-drawer").classList.contains("hidden")) renderQueue();
  });
  $("btn-close-queue").addEventListener("click", () => $("queue-drawer").classList.add("hidden"));

  // Host callbacks from Rust (status bar mini-player bridge + live settings/playlist sync)
  window.__kmMusicCmd = function (action) {
    if (action === "toggle") togglePlay();
    else if (action === "prev") stepTrack(-1);
    else if (action === "next") stepTrack(1);
  };

  window.__kmMusicUpdate = function (snap) {
    appState = snap;
    const s = snap.settings || {};
    document.documentElement.dataset.theme = s.theme || "kuro-maid";
    renderLibrarySidebar();
    syncPlayerUi();
    if (activeView === "playlist") {
      if (activePlaylistMeta.kind === "liked") {
        openLikedView();
      } else if (activePlaylistMeta.kind === "custom") {
        const updated = (appState.playlists || []).find((p) => p.id === activePlaylistMeta.id);
        if (updated) openCustomPlaylist(updated);
        else switchView("home");
      } else {
        renderTrackTable($("pl-track-table"), activePlaylistMeta.tracks);
      }
    }
  };

  // Greeting
  const hr = new Date().getHours();
  $("home-greeting").textContent =
    hr < 6 ? "Полуночный плейлист ♡" : hr < 12 ? "Доброе утро ♡" : hr < 18 ? "Добрый день (=^･ω･^=)" : "Добрый вечер ♡";

  loadHomeChart();
  send({ kind: "music_ready" });
})();
