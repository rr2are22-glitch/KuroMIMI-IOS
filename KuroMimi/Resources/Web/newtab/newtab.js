(function () {
  const send = (payload) => {
    try {
      window.ipc.postMessage(JSON.stringify(payload));
    } catch (e) {
      console.error("NewTab IPC error:", e);
    }
  };

  let snap = null;
  let happyTimer = null;
  const $ = (id) => document.getElementById(id);

  // Live Clock + Greeting
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    $("clock-time").textContent = `${hh}:${mm}`;

    const lang = snap?.settings?.language === "en" ? "en" : "ru";
    const h = now.getHours();
    let greet = "";
    if (lang === "en") {
      if (h < 6) greet = "Midnight browsing, nya~";
      else if (h < 12) greet = "Good morning ♡";
      else if (h < 18) greet = "Welcome back (=^･ω･^=)";
      else greet = "Cozy evening, nya~";
    } else {
      if (h < 6) greet = "Полуночный сёрфинг, ня~";
      else if (h < 12) greet = "Доброе утро ♡";
      else if (h < 18) greet = "С возвращением (=^･ω･^=)";
      else greet = "Уютного вечера, ня~";
    }
    $("greeting").textContent = greet;

    try {
      const fmt = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "ru-RU", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      $("clock-date").textContent = fmt.format(now);
    } catch (_) {}
  }

  updateClock();
  setInterval(updateClock, 10000);

  // Smooth Eye Tracking on Mascot
  const pupilL = $("pupil-left");
  const pupilR = $("pupil-right");
  const mascotBtn = $("mascot-btn");

  document.addEventListener("mousemove", (e) => {
    const rect = mascotBtn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height * 0.62;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const maxShift = 4.2;
    const tx = (dx / dist) * Math.min(maxShift, dist / 45);
    const ty = (dy / dist) * Math.min(maxShift * 0.8, dist / 45);
    const transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`;
    pupilL.style.transform = transform;
    pupilR.style.transform = transform;
  });

  // Mascot Headpat
  const HEARTS = ["♡", "✦", "ня~", "мурр ♡"];
  mascotBtn.addEventListener("click", () => {
    mascotBtn.classList.add("happy");
    clearTimeout(happyTimer);
    happyTimer = setTimeout(() => mascotBtn.classList.remove("happy"), 900);

    const fl = $("mascot-float");
    fl.textContent = HEARTS[Math.floor(Math.random() * HEARTS.length)];
    fl.classList.remove("pop");
    void fl.offsetWidth;
    fl.classList.add("pop");

    send({ kind: "newtab_pet" });
  });

  // Search Submit
  $("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("search-input").value.trim();
    if (q) send({ kind: "newtab_navigate", query: q });
  });

  document.querySelectorAll(".eng-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ kind: "newtab_set_engine", engine: btn.dataset.eng });
    });
  });

  // Add Speed Dial toggle & submit
  $("btn-toggle-add").addEventListener("click", () => {
    $("add-dial-form").classList.toggle("hidden");
    if (!$("add-dial-form").classList.contains("hidden")) {
      $("dial-title").focus();
    }
  });

  $("add-dial-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = $("dial-title").value.trim();
    const url = $("dial-url").value.trim();
    const tag = $("dial-tag").value.trim();
    if (!title || !url) return;
    send({ kind: "newtab_add_dial", title, url, tag });
    $("dial-title").value = "";
    $("dial-url").value = "";
    $("dial-tag").value = "";
    $("add-dial-form").classList.add("hidden");
  });

  $("btn-open-style").addEventListener("click", () => {
    send({ kind: "newtab_open_settings" });
  });
  $("btn-open-music").addEventListener("click", () => {
    send({ kind: "newtab_open_music" });
  });
  $("btn-pet-float").addEventListener("click", () => {
    send({ kind: "newtab_toggle_pet" });
  });

  // Full-window Interactive Ragdoll Neko Mascot!
  const nekoCanvas = $("neko-canvas");
  const perchBtn = $("btn-pet-perch");
  let roamOn = true;
  const ragdoll = new window.KuroMimiRagdoll(nekoCanvas, {
    scale: 1.06,
    passThrough: true,
    floorOffset: 10,
    startXRatio: 0.85,
    startYRatio: 0.78,
    roam: true,
    onPat: () => send({ kind: "newtab_pet" }),
    getPerchRect: () => {
      const el = $("search-form");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top };
    },
    onPerchChange: (perched) => {
      if (perchBtn) perchBtn.classList.toggle("active", perched);
    },
  });

  if (perchBtn) {
    perchBtn.addEventListener("click", () => ragdoll.toggleSearchBarPerch());
  }
  $("search-input").addEventListener("input", () => {
    if (!ragdoll.onPerch) return;
    const r = $("search-input").getBoundingClientRect();
    const len = $("search-input").value.length;
    const caretX = Math.min(r.right - 20, r.left + 14 + len * 8.2);
    ragdoll.lookAt(caretX, r.top + r.height * 0.5, 1.5);
  });
  $("btn-pet-fish").addEventListener("click", () => ragdoll.spawnFish());
  $("btn-pet-yarn").addEventListener("click", () => ragdoll.spawnYarn());
  $("btn-pet-roam").addEventListener("click", () => {
    roamOn = !roamOn;
    $("btn-pet-roam").classList.toggle("active", roamOn);
    ragdoll.setRoam(roamOn);
  });

  function renderDials() {
    const grid = $("dials-grid");
    grid.innerHTML = "";
    for (const d of snap.speed_dials) {
      const tile = document.createElement("div");
      tile.className = "dial-tile";
      tile.tabIndex = 0;

      const box = document.createElement("div");
      box.className = "dial-icon-box";
      let host = "";
      try { host = new URL(d.url).hostname; } catch (_) {}
      if (host) {
        const img = document.createElement("img");
        img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
        img.onerror = () => {
          img.remove();
          box.textContent = (d.title || "?").slice(0, 1).toUpperCase();
        };
        box.appendChild(img);
      } else {
        box.textContent = (d.title || "?").slice(0, 1).toUpperCase();
      }
      tile.appendChild(box);

      const meta = document.createElement("div");
      meta.className = "dial-meta";
      const nm = document.createElement("div");
      nm.className = "dial-name";
      nm.textContent = d.title;
      const tg = document.createElement("div");
      tg.className = "dial-tag";
      tg.textContent = d.tag || host;
      meta.appendChild(nm);
      meta.appendChild(tg);
      tile.appendChild(meta);

      const del = document.createElement("button");
      del.className = "dial-del";
      del.type = "button";
      del.title = "Удалить";
      del.innerHTML = `<svg viewBox="0 0 12 12" fill="none" width="10" height="10"><path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        send({ kind: "newtab_remove_dial", id: d.id });
      });
      tile.appendChild(del);

      tile.addEventListener("click", () => send({ kind: "newtab_navigate", url: d.url }));
      tile.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          send({ kind: "newtab_navigate", url: d.url });
        }
      });

      grid.appendChild(tile);
    }
  }

  window.__newtabUpdate = function (data) {
    snap = data;
    const s = snap.settings;
    const root = document.documentElement;
    root.dataset.theme = s.theme;
    root.dataset.ears = s.ear_style;
    root.dataset.bows = String(s.show_bows);
    root.dataset.piercings = String(s.show_piercings);
    root.dataset.lace = String(s.show_lace);
    root.dataset.stripes = String(s.show_stripes);

    const isEn = s.language === "en";
    document.title = isEn ? "New Tab — KuroMimi" : "Новая вкладка — KuroMimi";
    $("search-input").placeholder = isEn ? "Search the web or enter URL..." : "Поиск в сети или адрес сайта...";
    $("btn-go").textContent = isEn ? "Search" : "Найти";
    $("dials-title").textContent = isEn ? "Quick Access" : "Быстрый доступ";
    $("btn-toggle-add").textContent = isEn ? "+ Add site" : "+ Добавить сайт";
    $("dial-title").placeholder = isEn ? "Title (e.g. YouTube)" : "Название (напр. YouTube)";
    $("dial-url").placeholder = isEn ? "Address (e.g. youtube.com)" : "Адрес (напр. youtube.com)";
    $("dial-tag").placeholder = isEn ? "Tag" : "Тег";
    $("btn-dial-save").textContent = isEn ? "Save" : "Сохранить";
    $("stat-pats").textContent = isEn ? `Headpats: ${s.headpats || 0}` : `Поглаживаний: ${s.headpats || 0}`;
    $("stat-ads").textContent = isEn ? `Trackers blocked: ${s.blocked_ads || 0}` : `Щит заблокировал: ${s.blocked_ads || 0}`;
    $("label-open-style").textContent = isEn ? "Style" : "Стиль";
    $("label-open-music").textContent = isEn ? "Music" : "Музыка";
    $("btn-pet-perch").textContent = isEn ? "On Search" : "На поиск";
    $("btn-pet-fish").textContent = isEn ? "Fish" : "Рыбка";
    $("btn-pet-yarn").textContent = isEn ? "Yarn" : "Клубок";
    $("btn-pet-roam").textContent = isEn ? "Roam" : "Гуляет";
    $("btn-pet-float").textContent = isEn ? "Float Cat" : "Поверх окон";

    ragdoll.updateSettings(s);

    document.querySelectorAll(".eng-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.eng === s.search_engine);
    });

    updateClock();
    renderDials();
  };

  send({ kind: "newtab_ready" });
})();
