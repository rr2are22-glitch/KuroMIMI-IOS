(function (global) {
  "use strict";

  // Soft WebAudio synth sounds (zero external files, cozy & subtle)
  let audioCtx = null;
  function playChime(kind, enabled) {
    if (!enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === "pat") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.11);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.05, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.21);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (kind === "tail") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(940, now + 0.07);
        osc.frequency.exponentialRampToValueAtTime(720, now + 0.15);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.18);
      } else if (kind === "grab") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(530, now + 0.14);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.038, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (kind === "eat" || kind === "perch") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(587, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    } catch (_) {}
  }

  const LINES_RU = {
    ear: ["Ай, ушко! >ω<", "Осторожно с ушками~", "Мяу! Не тяни за ушко ♡"],
    tail: ["Эй! Не за хвост!! >///<", "Хвостик чувствительный!", "Мяуу!! Отпусти хвостик!"],
    paw: ["Куда тащишь, ня~?", "Держусь за лапку ♡", "Хихи, покатай меня~"],
    leg: ["Я вверх ногами!! @_@", "Гольфы не помни~ >///<", "Уааа, кружится голова!"],
    head: ["Хехе, погладь лучше ♡", "Болтаюсь~ (=^･ω･^=)", "Мурр~ ня!"],
    belly: ["Мурр~ щекотно ♡", "Плюшевый котик!", "Обнимашки~ (=^･ｪ･^=)"],
    pat: ["Муррр~ ♡", "Ня~ ещё!", "(=^･ω･^=) ♡", "Хехе, приятно~"],
    eat: ["Ням-ням, вкусно! ♡", "Рыбка!! (=^∇^=)", "Спасибо за угощение ♡"],
    yarn: ["Клубок!! *тык*", "Поймаю его! ฅ^•ﻌ•^ฅ"],
    throw: ["Уииии~!", "Я лечууу! >ω<", "Мяу-полёт!"],
    perch: ["Удобно на поиске сидеть ♡", "Слежу за запросами (=^･ω･^=)", "Мурр~ тут тепло!"],
  };

  const LINES_EN = {
    ear: ["Hey, my ear! >ω<", "Careful with the ears~", "Mew! Gentle pls ♡"],
    tail: ["Hey! Not the tail!! >///<", "Tail is sensitive!!", "Myaa!! Let go!"],
    paw: ["Where we going, nya~?", "Holding paws ♡", "Hehe, swing me~"],
    leg: ["I'm upside down!! @_@", "Watch the striped socks~", "Whoa, dizzy!!"],
    head: ["Hehe, headpats pls ♡", "Dangling~ (=^･ω･^=)", "Purr~ nya!"],
    belly: ["Purr~ tickles ♡", "Plushie mode!", "Squishy hugs~ ♡"],
    pat: ["Purrrr~ ♡", "Nya~ more!", "(=^･ω･^=) ♡", "Comfy~"],
    eat: ["Nom nom, yummy! ♡", "Fishy!! (=^∇^=)", "Thanks for the treat ♡"],
    yarn: ["Yarn ball!! *bap*", "Gotcha! ฅ^•ﻌ•^ฅ"],
    throw: ["Wheeee~!", "I'm flying! >ω<", "Neko launch!"],
    perch: ["Cozy search bar seat ♡", "Watching your searches (=^･ω･^=)", "Comfy perch~"],
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  class NekoRagdoll {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.opts = Object.assign(
        {
          scale: 1.0,
          passThrough: true,
          floorOffset: 10,
          startXRatio: 0.84,
          startYRatio: 0.78,
          roam: true,
          onPat: null,
          getPerchRect: null, // () => { left, right, top } for sitting on the search bar!
          onPerchChange: null,
        },
        opts
      );

      this.settings = {
        theme: "kuro-maid",
        ear_style: "cat",
        show_bows: true,
        show_piercings: true,
        show_lace: true,
        show_stripes: true,
        pet_sounds: true,
        language: "ru",
      };

      this.w = 600;
      this.h = 400;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.roam = !!this.opts.roam;

      this.mouse = {
        x: 300,
        y: 200,
        prevX: 300,
        prevY: 200,
        vx: 0,
        vy: 0,
        down: false,
        moved: 0,
      };
      this.grabbed = null; // { kind: "node" | "yarn", ref, part, ox, oy }
      this.hoverPart = null;
      this.onPerch = false; // true when sitting/standing on the search bar!
      this.perchHighlight = false;
      this.lookOverride = null; // { x, y, until }

      this.mood = "normal";
      this.moodUntil = 0;
      this.blinkTimer = 2.8;
      this.blinking = 0;
      this.time = 0;
      this.facing = 1;

      this.bubble = { text: "", until: 0 };
      this.particles = [];
      this.yarn = null;
      this.fish = null;

      this.roamTargetX = null;
      this.roamWait = 3.2;
      this._dirty = null;
      this._paused = false;

      this._initNodes();
      this.resize();
      this._placeAt(this.w * this.opts.startXRatio, this.h - this.opts.floorOffset);
      this._bindEvents();

      document.addEventListener("visibilitychange", () => {
        this._paused = document.hidden;
        if (!this._paused && !this._raf) {
          this._lastTs = performance.now();
          this._raf = requestAnimationFrame((ts) => this._loop(ts));
        }
      });

      this._lastTs = performance.now();
      this._raf = requestAnimationFrame((ts) => this._loop(ts));
    }

    _s(v) {
      return v * this.opts.scale;
    }

    _initNodes() {
      // Explicit velocity nodes (x, y, vx, vy) — eliminates Verlet energy-injection thrashing!
      const mk = (name, part, x, y, r, mass = 1.0) => ({
        name,
        part,
        x,
        y,
        prevX: x,
        prevY: y,
        vx: 0,
        vy: 0,
        r: this._s(r),
        mass,
        _hitFloor: false,
      });

      this.n = {
        head: mk("head", "head", 0, -96, 26, 1.4),
        earL: mk("earL", "ear", -19, -131, 12, 0.35),
        earR: mk("earR", "ear", 19, -131, 12, 0.35),
        chest: mk("chest", "belly", 0, -62, 18, 1.4),
        hip: mk("hip", "belly", 0, -32, 18, 1.6),
        pawL: mk("pawL", "paw", -22, -43, 10.5, 0.45),
        pawR: mk("pawR", "paw", 22, -43, 10.5, 0.45),
        legL: mk("legL", "leg", -13, -10, 10.5, 0.7),
        legR: mk("legR", "leg", 13, -10, 10.5, 0.7),
        tail1: mk("tail1", "tail", 18, -28, 8.5, 0.25),
        tail2: mk("tail2", "tail", 35, -35, 8.5, 0.22),
        tail3: mk("tail3", "tail", 49, -46, 8.5, 0.2),
        tail4: mk("tail4", "tail", 58, -60, 9.5, 0.18),
      };
      this.nodeList = Object.values(this.n);

      const s = (v) => this._s(v);
      const link = (a, b, len, stiff = 0.85, minOnly = false) => ({
        a: this.n[a],
        b: this.n[b],
        len: s(len),
        stiff,
        minOnly,
      });

      this.links = [
        // Spine
        link("head", "chest", 34, 0.92),
        link("chest", "hip", 30, 0.92),
        link("head", "hip", 58, 0.35, true),
        // Ears (soft bouncy ears attached cleanly to head)
        link("head", "earL", 37, 0.78),
        link("head", "earR", 37, 0.78),
        link("earL", "earR", 38, 0.48),
        // Front Paws
        link("chest", "pawL", 29, 0.74),
        link("chest", "pawR", 29, 0.74),
        // Hind Legs
        link("hip", "legL", 28, 0.8),
        link("hip", "legR", 28, 0.8),
        link("legL", "legR", 20, 0.2, true),
        // 4-segment articulated tail
        link("hip", "tail1", 19, 0.82),
        link("tail1", "tail2", 18, 0.78),
        link("tail2", "tail3", 17, 0.75),
        link("tail3", "tail4", 16, 0.72),
      ];
    }

    _placeAt(cx, supportY, sitting = false) {
      const hipY = sitting ? -22 : -35;
      const legY = sitting ? 2 : -10.5;
      const base = {
        head: [0, hipY - 64],
        earL: [-19, hipY - 99],
        earR: [19, hipY - 99],
        chest: [0, hipY - 30],
        hip: [0, hipY],
        pawL: [-22, hipY - 12],
        pawR: [22, hipY - 12],
        legL: [-12, legY],
        legR: [12, legY],
        tail1: [18, hipY + 3],
        tail2: [35, hipY - 4],
        tail3: [49, hipY - 15],
        tail4: [58, hipY - 29],
      };
      for (const [k, [dx, dy]] of Object.entries(base)) {
        const node = this.n[k];
        node.x = cx + this._s(dx);
        node.y = supportY + this._s(dy);
        node.prevX = node.x;
        node.prevY = node.y;
        node.vx = 0;
        node.vy = 0;
      }
    }

    _setOnPerch(val) {
      const next = !!val;
      if (this.onPerch !== next) {
        this.onPerch = next;
        if (typeof this.opts.onPerchChange === "function") {
          this.opts.onPerchChange(next);
        }
      }
    }

    lookAt(x, y, sec = 1.4) {
      this.lookOverride = { x, y, until: this.time + sec };
    }

    _getPerch() {
      if (typeof this.opts.getPerchRect !== "function") return null;
      const r = this.opts.getPerchRect();
      if (!r || r.right - r.left < 60) return null;
      return r;
    }

    placeOnSearchBar() {
      const perch = this._getPerch();
      if (!perch) return;
      const cx = perch.left + (perch.right - perch.left) * 0.72;
      this._setOnPerch(true);
      this.roamTargetX = null;
      this.roamWait = 5.5;
      this._placeAt(cx, perch.top, true);
      this.setMood("happy", 2.0);
      this.say(pick(this._lines().perch), 2.3);
      this.spawnParticles(cx, perch.top - this._s(96), ["♡", "✦"], 5);
      playChime("perch", this.settings.pet_sounds);
    }

    hopOffSearchBar() {
      if (!this.onPerch) return;
      this._setOnPerch(false);
      this.roamTargetX = null;
      for (const nd of this.nodeList) {
        nd.vx = this.facing * this._s(55);
        nd.vy = -this._s(120);
      }
      playChime("grab", this.settings.pet_sounds);
    }

    toggleSearchBarPerch() {
      if (this.onPerch) {
        this.hopOffSearchBar();
      } else {
        this.placeOnSearchBar();
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(160, rect.width || window.innerWidth);
      this.h = Math.max(160, rect.height || window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this._dirty = null;
      // Keep cat cleanly inside viewport (or perched on search bar!) if resized
      const perch = this._getPerch();
      if (this.onPerch && perch) {
        const cx = clamp(this.n.hip.x, perch.left + this._s(26), perch.right - this._s(26));
        this._placeAt(cx, perch.top, true);
        return;
      }
      const floorY = this.h - this.opts.floorOffset;
      for (const node of this.nodeList) {
        node.x = clamp(node.x, node.r + 4, this.w - node.r - 4);
        node.y = clamp(node.y, node.r + 4, floorY - node.r);
        node.prevX = node.x;
        node.prevY = node.y;
      }
    }

    updateSettings(s) {
      if (!s) return;
      Object.assign(this.settings, s);
    }

    setRoam(enabled) {
      this.roam = !!enabled;
      if (this.roam) {
        this.roamWait = 0.8;
      } else {
        this.roamTargetX = null;
      }
    }

    spawnYarn() {
      const r = this._s(15);
      const x = clamp(this.w * 0.35 + (Math.random() - 0.5) * 120, r + 20, this.w - r - 20);
      this.yarn = {
        x,
        y: r + 24,
        vx: (Math.random() - 0.5) * 220,
        vy: -30,
        r,
        rot: 0,
      };
      if (this.onPerch) this._setOnPerch(false);
      this.say(pick(this._lines().yarn), 2.0);
      this.setMood("happy", 1.6);
      playChime("grab", this.settings.pet_sounds);
    }

    spawnFish() {
      const x = clamp(this.n.hip.x + (this.n.hip.x > this.w * 0.5 ? -130 : 130), 40, this.w - 40);
      this.fish = { x, y: 34, vy: 0, r: this._s(14) };
      if (this.onPerch) this._setOnPerch(false);
      this.setMood("happy", 2.0);
      playChime("grab", this.settings.pet_sounds);
    }

    _lines() {
      return this.settings.language === "en" ? LINES_EN : LINES_RU;
    }

    say(text, sec = 2.1) {
      this.bubble.text = text;
      this.bubble.until = this.time + sec;
    }

    setMood(mood, sec = 1.6) {
      this.mood = mood;
      this.moodUntil = this.time + sec;
    }

    spawnParticles(x, y, glyphs, count = 4) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 44,
          vy: -38 - Math.random() * 40,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.4,
          glyph: pick(glyphs),
          size: this._s(12 + Math.random() * 5),
        });
      }
    }

    hitTest(mx, my) {
      if (this.yarn) {
        if (Math.hypot(mx - this.yarn.x, my - this.yarn.y) <= this.yarn.r + 10) {
          return { kind: "yarn", ref: this.yarn, part: "yarn" };
        }
      }
      const order = [
        "earL",
        "earR",
        "tail4",
        "tail3",
        "tail2",
        "pawL",
        "pawR",
        "legL",
        "legR",
        "tail1",
        "head",
        "chest",
        "hip",
      ];
      for (const key of order) {
        const node = this.n[key];
        const pad = key === "head" ? 7 : 9;
        if (Math.hypot(mx - node.x, my - node.y) <= node.r + this._s(pad)) {
          return { kind: "node", ref: node, part: node.part };
        }
      }
      return null;
    }

    _toLocal(e) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    _bindEvents() {
      window.addEventListener("resize", () => this.resize());

      const onMove = (e) => {
        const pt = this._toLocal(e);
        const rawVx = (pt.x - this.mouse.x) * 60;
        const rawVy = (pt.y - this.mouse.y) * 60;
        this.mouse.vx = this.mouse.vx * 0.55 + rawVx * 0.45;
        this.mouse.vy = this.mouse.vy * 0.55 + rawVy * 0.45;
        this.mouse.prevX = this.mouse.x;
        this.mouse.prevY = this.mouse.y;
        this.mouse.x = pt.x;
        this.mouse.y = pt.y;

        if (this.grabbed) {
          this.mouse.moved += Math.hypot(pt.x - this.mouse.prevX, pt.y - this.mouse.prevY);
          this.canvas.style.cursor = "grabbing";
          if (this.grabbed.kind === "node") {
            const perch = this._getPerch();
            if (perch) {
              const hip = this.n.hip;
              this.perchHighlight =
                hip.x >= perch.left - 18 &&
                hip.x <= perch.right + 18 &&
                hip.y <= perch.top + 68 &&
                hip.y >= perch.top - 145;
            } else {
              this.perchHighlight = false;
            }
          }
          return;
        }

        const hit = this.hitTest(pt.x, pt.y);
        this.hoverPart = hit ? hit.part : null;
        if (this.opts.passThrough) {
          this.canvas.style.pointerEvents = hit ? "auto" : "none";
        }
        this.canvas.style.cursor = hit ? "grab" : "default";
      };

      const onDown = (e) => {
        if (e.button !== 0) return;
        const pt = this._toLocal(e);
        const hit = this.hitTest(pt.x, pt.y);
        if (!hit) return;

        e.preventDefault();
        this.mouse.down = true;
        this.mouse.x = pt.x;
        this.mouse.y = pt.y;
        this.mouse.prevX = pt.x;
        this.mouse.prevY = pt.y;
        this.mouse.vx = 0;
        this.mouse.vy = 0;
        this.mouse.moved = 0;

        this.grabbed = {
          kind: hit.kind,
          ref: hit.ref,
          part: hit.part,
          ox: hit.ref.x - pt.x,
          oy: hit.ref.y - pt.y,
        };
        if (this.opts.passThrough) this.canvas.style.pointerEvents = "auto";
        this.canvas.style.cursor = "grabbing";

        if (hit.kind === "node") {
          this._setOnPerch(false);
          const L = this._lines();
          if (hit.part === "tail") {
            this.setMood("shocked", 2.2);
            this.say(pick(L.tail), 2.2);
            playChime("tail", this.settings.pet_sounds);
          } else if (hit.part === "ear") {
            this.setMood("squint", 2.0);
            this.say(pick(L.ear), 2.0);
            playChime("grab", this.settings.pet_sounds);
          } else if (hit.part === "leg") {
            this.setMood("dizzy", 2.2);
            this.say(pick(L.leg), 2.2);
            playChime("grab", this.settings.pet_sounds);
          } else if (hit.part === "paw") {
            this.setMood("happy", 1.8);
            this.say(pick(L.paw), 1.9);
            playChime("grab", this.settings.pet_sounds);
          } else if (hit.part === "belly") {
            this.setMood("happy", 1.8);
            this.say(pick(L.belly), 1.9);
            playChime("grab", this.settings.pet_sounds);
          } else {
            this.setMood("squint", 1.6);
            this.say(pick(L.head), 1.8);
            playChime("grab", this.settings.pet_sounds);
          }
        }
      };

      const onUp = () => {
        if (!this.grabbed) return;
        const g = this.grabbed;
        this.grabbed = null;
        this.mouse.down = false;
        this.perchHighlight = false;

        const throwVx = clamp(this.mouse.vx * 0.55, -620, 620);
        const throwVy = clamp(this.mouse.vy * 0.55, -620, 520);
        const speed = Math.hypot(throwVx, throwVy);

        if (g.kind === "yarn") {
          g.ref.vx = clamp(this.mouse.vx * 0.8, -820, 820);
          g.ref.vy = clamp(this.mouse.vy * 0.8, -820, 720);
        } else if (g.kind === "node") {
          if (this.mouse.moved < 8) {
            // Gentle click = Headpat!
            this.setMood("happy", 1.5);
            this.say(pick(this._lines().pat), 1.8);
            this.spawnParticles(this.n.head.x, this.n.head.y - this._s(24), ["♡", "✦", "♪"], 5);
            playChime("pat", this.settings.pet_sounds);
            if (typeof this.opts.onPat === "function") this.opts.onPat();
            // Zero any tiny residual jiggle
            for (const nd of this.nodeList) {
              nd.vx *= 0.2;
              nd.vy *= 0.2;
            }
          } else {
            // Check if user placed him neatly above the search bar!
            const perch = this._getPerch();
            const hip = this.n.hip;
            if (
              perch &&
              speed < 420 &&
              hip.x >= perch.left - 18 &&
              hip.x <= perch.right + 18 &&
              hip.y <= perch.top + 68 &&
              hip.y >= perch.top - 145
            ) {
              this._setOnPerch(true);
              this.roamTargetX = null;
              this.roamWait = 5.5;
              const targetX = clamp(hip.x, perch.left + this._s(26), perch.right - this._s(26));
              if (this.n.head.y > hip.y - this._s(10)) {
                // Dropped upside down -> seat cleanly upright on the search bar
                this._placeAt(targetX, perch.top, true);
              } else {
                const shiftX = targetX - hip.x;
                const targetMaxHipY = perch.top - this._s(22);
                const shiftY = hip.y > targetMaxHipY ? targetMaxHipY - hip.y : 0;
                for (const nd of this.nodeList) {
                  nd.x += shiftX;
                  nd.y += shiftY;
                  nd.prevX = nd.x;
                  nd.prevY = nd.y;
                  nd.vx = 0;
                  nd.vy = 0;
                }
              }
              this.setMood("happy", 2.0);
              this.say(pick(this._lines().perch), 2.2);
              this.spawnParticles(this.n.head.x, this.n.head.y - this._s(24), ["♡", "✦"], 4);
              playChime("perch", this.settings.pet_sounds);
            } else {
              // Smooth controlled throw!
              for (const node of this.nodeList) {
                const factor = node === g.ref ? 1.0 : 0.62;
                node.vx = throwVx * factor;
                node.vy = throwVy * factor;
              }
              if (speed > 260) {
                this.setMood("shocked", 1.2);
                this.say(pick(this._lines().throw), 1.4);
                this.spawnParticles(this.n.head.x, this.n.head.y, ["✦"], 3);
              }
            }
          }
        }

        const hit = this.hitTest(this.mouse.x, this.mouse.y);
        if (this.opts.passThrough) {
          this.canvas.style.pointerEvents = hit ? "auto" : "none";
        }
        this.canvas.style.cursor = hit ? "grab" : "default";
      };

      window.addEventListener("pointermove", onMove);
      this.canvas.addEventListener("pointerdown", onDown);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    }

    // Critically-damped PD spring helper (NEVER oscillates or explodes!)
    _springToward(node, tx, ty, k, c, dt) {
      const ax = (tx - node.x) * k - node.vx * c;
      const ay = (ty - node.y) * k - node.vy * c;
      node.vx += ax * dt;
      node.vy += ay * dt;
    }

    _stepPhysics(dt) {
      this.time += dt;
      if (this.time > this.moodUntil && !this.grabbed) {
        this.mood = "normal";
      }

      // Natural blinking
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinking = 0.14;
        this.blinkTimer = 2.6 + Math.random() * 3.4;
      }
      if (this.blinking > 0) this.blinking = Math.max(0, this.blinking - dt);

      const floorY = this.h - this.opts.floorOffset;
      const perch = this._getPerch();
      const isGrabbingCat = this.grabbed && this.grabbed.kind === "node";
      const gravity = this._s(1250);

      // Determine active support floor (either the Search Bar top OR the bottom floor!)
      const hip = this.n.hip;
      const chest = this.n.chest;
      const head = this.n.head;
      const legL = this.n.legL;
      const legR = this.n.legR;
      const pawL = this.n.pawL;
      const pawR = this.n.pawR;

      if (!isGrabbingCat && perch) {
        const withinX = hip.x >= perch.left + 8 && hip.x <= perch.right - 8;
        if (this.onPerch) {
          // If pushed/walked off edge of search bar, drop smoothly to floor
          if (!withinX || hip.y > perch.top + 48) {
            this._setOnPerch(false);
          }
        } else {
          // One-way platform landing: catch cat falling onto search bar top!
          const lowestFootY = Math.max(legL.y + legL.r, legR.y + legR.r);
          const prevLowestY = lowestFootY - Math.max(legL.vy, legR.vy) * dt;
          if (
            withinX &&
            hip.vy >= 0 &&
            prevLowestY <= perch.top + 14 &&
            lowestFootY >= perch.top - 4 &&
            lowestFootY <= perch.top + 24
          ) {
            this._setOnPerch(true);
            this.roamWait = 5.5;
            this.say(pick(this._lines().perch), 2.0);
            this.setMood("happy", 1.6);
            playChime("perch", this.settings.pet_sounds);
          }
        }
      } else if (!perch && this.onPerch) {
        this._setOnPerch(false);
      }

      const activeFloorY = this.onPerch && perch ? perch.top : floorY;
      const onGround =
        !isGrabbingCat &&
        hip.vy >= -80 &&
        (this.onPerch ||
          legL.y + legL.r >= activeFloorY - this._s(10) ||
          legR.y + legR.r >= activeFloorY - this._s(10) ||
          hip.y + hip.r >= activeFloorY - this._s(34));

      // 1. Apply forces (Gravity + Critically Damped Posture Springs)
      for (const node of this.nodeList) {
        if (isGrabbingCat && this.grabbed.ref === node) {
          const tx = clamp(this.mouse.x + this.grabbed.ox * 0.25, node.r + 4, this.w - node.r - 4);
          const ty = clamp(this.mouse.y + this.grabbed.oy * 0.25, node.r + 4, floorY - node.r);
          node.prevX = node.x;
          node.prevY = node.y;
          node.x += (tx - node.x) * 0.68;
          node.y += (ty - node.y) * 0.68;
          node.vx = (node.x - node.prevX) / Math.max(dt, 0.008);
          node.vy = (node.y - node.prevY) / Math.max(dt, 0.008);
          continue;
        }
        const gScale = onGround
          ? 0.12
          : node.part === "tail"
          ? 0.35
          : node.part === "ear"
          ? 0.22
          : 1.0;
        node.vy += gravity * gScale * dt;
      }

      if (!isGrabbingCat) {
        // Autonomous gentle walking / toys / cozy sitting
        let walking = false;
        if (onGround) {
          let walkX = null;
          let walkSpeed = this._s(76);
          if (this.fish && !this.onPerch) {
            walkX = this.fish.x;
            walkSpeed = this._s(135);
          } else if (this.yarn && !this.onPerch && !(this.grabbed && this.grabbed.kind === "yarn")) {
            walkX = this.yarn.x;
            walkSpeed = this._s(125);
          } else if (this.roam) {
            this.roamWait -= dt;
            if (this.roamWait <= 0 && this.roamTargetX === null) {
              if (this.onPerch && perch) {
                const pad = this._s(38);
                this.roamTargetX = perch.left + pad + Math.random() * Math.max(20, perch.right - perch.left - pad * 2);
              } else {
                const margin = this._s(74);
                this.roamTargetX = margin + Math.random() * Math.max(40, this.w - margin * 2);
              }
            }
            walkX = this.roamTargetX;
          }

          if (walkX !== null) {
            const dx = walkX - hip.x;
            if (Math.abs(dx) > this._s(24)) {
              walking = true;
              const dir = Math.sign(dx);
              this.facing = dir;
              hip.vx += (dir * walkSpeed - hip.vx) * Math.min(1, 8 * dt);
              const stride = Math.sin(this.time * 9.5) * this._s(9);
              this._springToward(legL, hip.x - this._s(12) + stride, activeFloorY - legL.r - Math.max(0, stride) * 0.45, 130, 22, dt);
              this._springToward(legR, hip.x + this._s(12) - stride, activeFloorY - legR.r - Math.max(0, -stride) * 0.45, 130, 22, dt);
            } else {
              if (this.fish && !this.onPerch && Math.abs(this.fish.y - (floorY - this.fish.r)) < this._s(45)) {
                this.spawnParticles(this.fish.x, this.fish.y - 10, ["♡", "✦", "★"], 7);
                this.fish = null;
                this.say(pick(this._lines().eat), 2.2);
                this.setMood("happy", 2.0);
                playChime("eat", this.settings.pet_sounds);
                // Soft tiny celebratory hop
                hip.vy = -this._s(155);
                chest.vy = -this._s(155);
                head.vy = -this._s(155);
              } else if (this.yarn && !this.onPerch && Math.hypot(this.yarn.x - hip.x, this.yarn.y - hip.y) < this._s(64)) {
                const dir = this.yarn.x >= hip.x ? 1 : -1;
                this.yarn.vx = dir * (210 + Math.random() * 130);
                this.yarn.vy = -(160 + Math.random() * 100);
                this.spawnParticles(this.yarn.x, this.yarn.y, ["✦", "♡"], 3);
                playChime("grab", this.settings.pet_sounds);
              } else if (this.roamTargetX !== null) {
                this.roamTargetX = null;
                this.roamWait = this.onPerch ? 5.5 + Math.random() * 5.0 : 3.5 + Math.random() * 4.5;
              }
            }
          } else if (Math.abs(this.mouse.x - head.x) > 30) {
            this.facing = this.mouse.x >= head.x ? 1 : -1;
          }

          if (!walking) {
            hip.vx *= Math.pow(0.05, dt);
            if (this.onPerch) {
              // Cute perched sit: dangle little striped legs gently over front edge of search bar!
              this._springToward(legL, hip.x - this._s(11), activeFloorY + this._s(2), 115, 22, dt);
              this._springToward(legR, hip.x + this._s(11), activeFloorY + this._s(2), 115, 22, dt);
            } else {
              this._springToward(legL, hip.x - this._s(13), activeFloorY - legL.r, 120, 22, dt);
              this._springToward(legR, hip.x + this._s(13), activeFloorY - legR.r, 120, 22, dt);
            }
          }

          // Cozy paws resting neatly in front
          this._springToward(pawL, chest.x - this._s(20), chest.y + this._s(18), 90, 19, dt);
          this._springToward(pawR, chest.x + this._s(20), chest.y + this._s(18), 90, 19, dt);
        }

        // Critically damped upright posture (ZERO bouncing/thrashing!)
        const kBody = onGround ? 110 : 20;
        const cBody = onGround ? 21 : 7;

        // Keep hip resting smoothly at standing height (or cozy sitting height on search bar)
        if (onGround) {
          const hipOffset = this.onPerch && !walking ? 22 : 35;
          const standHipY = activeFloorY - this._s(hipOffset);
          this._springToward(hip, hip.x, standHipY, 105, 21, dt);
        }
        this._springToward(chest, hip.x, hip.y - this._s(30), kBody, cBody, dt);
        this._springToward(head, chest.x + this.facing * this._s(1.5), chest.y - this._s(34), kBody * 1.05, cBody, dt);

        // Ears stay perky above head relative to head angle
        const headAngle = Math.atan2(head.y - chest.y, head.x - chest.x) + Math.PI / 2;
        const cosA = Math.cos(headAngle);
        const sinA = Math.sin(headAngle);
        const earOffsetH = this.settings.ear_style === "bunny" ? -44 : -35;
        const earSpread = this.settings.ear_style === "fox" ? 23 : 19;
        const eLx = head.x + (-earSpread * cosA - earOffsetH * sinA) * this.opts.scale;
        const eLy = head.y + (-earSpread * sinA + earOffsetH * cosA) * this.opts.scale;
        const eRx = head.x + (earSpread * cosA - earOffsetH * sinA) * this.opts.scale;
        const eRy = head.y + (earSpread * sinA + earOffsetH * cosA) * this.opts.scale;
        this._springToward(this.n.earL, eLx, eLy, 135, 23, dt);
        this._springToward(this.n.earR, eRx, eRy, 135, 23, dt);

        // Smooth sinusoidal tail wag (critically damped!)
        const wagFreq = this.mood === "happy" ? 5.0 : 2.2;
        const wagAmp = this.mood === "happy" ? 12 : 6.5;
        const side = -this.facing;
        const tailNodes = [this.n.tail1, this.n.tail2, this.n.tail3, this.n.tail4];
        tailNodes.forEach((tn, idx) => {
          const wave = Math.sin(this.time * wagFreq - idx * 0.65) * this._s(wagAmp);
          const tx = hip.x + side * this._s(17 + idx * 13) + wave * 0.3;
          const ty = hip.y - this._s(3 + idx * 9) + wave * 0.55;
          this._springToward(tn, tx, ty, 68, 16, dt);
        });
      } else {
        // Gentle dangling leg sway when held in air
        const kick = Math.sin(this.time * 8.5) * this._s(38);
        if (this.grabbed.ref !== legL) legL.vx += kick * dt;
        if (this.grabbed.ref !== legR) legR.vx -= kick * dt;
      }

      // 2. PBD Prediction: save prev positions, damp & integrate velocities
      const airDrag = Math.pow(onGround ? 0.14 : isGrabbingCat ? 0.25 : 0.62, dt);
      const yDrag = Math.pow(onGround ? 0.22 : isGrabbingCat ? 0.28 : 0.88, dt);
      const maxSpd = this._s(860);
      for (const node of this.nodeList) {
        node._hitFloor = false;
        if (isGrabbingCat && this.grabbed.ref === node) continue;
        node.prevX = node.x;
        node.prevY = node.y;
        node.vx = clamp(node.vx * airDrag, -maxSpd, maxSpd);
        node.vy = clamp(node.vy * yDrag, -maxSpd, maxSpd);
        node.x += node.vx * dt;
        node.y += node.vy * dt;
      }

      // 3. Distance Constraint Projection (PBD — position only)
      for (let it = 0; it < 5; it++) {
        for (const l of this.links) {
          const dx = l.b.x - l.a.x;
          const dy = l.b.y - l.a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          if (l.minOnly && dist >= l.len) continue;
          const diff = ((dist - l.len) / dist) * l.stiff;
          const aPinned = isGrabbingCat && this.grabbed.ref === l.a;
          const bPinned = isGrabbingCat && this.grabbed.ref === l.b;
          if (aPinned && bPinned) continue;
          const totalM = l.a.mass + l.b.mass;
          const wa = aPinned ? 0 : bPinned ? 1 : l.b.mass / totalM;
          const wb = bPinned ? 0 : aPinned ? 1 : l.a.mass / totalM;
          const cx = dx * diff;
          const cy = dy * diff;
          l.a.x += cx * wa;
          l.a.y += cy * wa;
          l.b.x -= cx * wb;
          l.b.y -= cy * wb;
        }
      }

      // 4. Clean Single-Pass Wall & Floor Clamp (NO multi-pass bounce oscillation!)
      for (const node of this.nodeList) {
        const minX = node.r + 4;
        const maxX = this.w - node.r - 4;
        const minY = node.r + 4;
        // When perched, hip & paws stay above search bar top, while legs can dangle slightly over its front edge!
        const allowPerchFloor =
          this.onPerch && perch && (node.part === "leg" || node.part === "belly" || node.part === "paw");
        const nodeFloor = allowPerchFloor
          ? activeFloorY + (node.part === "leg" ? this._s(13) : 0)
          : floorY;
        const maxY = nodeFloor - node.r;

        if (node.x < minX) node.x = minX;
        else if (node.x > maxX) node.x = maxX;

        if (node.y < minY) {
          node.y = minY;
        } else if (node.y > maxY) {
          node.y = maxY;
          node._hitFloor = true;
        }
      }

      // 5. PBD Velocity Sync from actual constrained motion (zero runaway velocity when held!)
      const invDt = 1 / dt;
      for (const node of this.nodeList) {
        if (isGrabbingCat && this.grabbed.ref === node) continue;
        let nvx = (node.x - node.prevX) * invDt;
        let nvy = (node.y - node.prevY) * invDt;
        if (Math.abs(nvx) < 4) nvx = 0;
        if (Math.abs(nvy) < 4) nvy = 0;
        if (node._hitFloor) {
          nvy = nvy > 190 ? -nvy * 0.12 : 0;
          nvx *= 0.8;
        }
        node.vx = clamp(nvx, -maxSpd, maxSpd);
        node.vy = clamp(nvy, -maxSpd, maxSpd);
      }

      // 5. Yarn ball physics (can also bounce on search bar!)
      if (this.yarn) {
        const y = this.yarn;
        if (this.grabbed && this.grabbed.kind === "yarn") {
          y.x = clamp(this.mouse.x, y.r + 4, this.w - y.r - 4);
          y.y = clamp(this.mouse.y, y.r + 4, floorY - y.r);
          y.vx = 0;
          y.vy = 0;
        } else {
          const prevY = y.y;
          y.vy += this._s(980) * dt;
          y.x += y.vx * dt;
          y.y += y.vy * dt;
          y.rot += (y.vx * dt) / Math.max(8, y.r);
          if (y.x < y.r + 4) { y.x = y.r + 4; y.vx = Math.abs(y.vx) * 0.72; }
          if (y.x > this.w - y.r - 4) { y.x = this.w - y.r - 4; y.vx = -Math.abs(y.vx) * 0.72; }
          if (y.y < y.r + 4) { y.y = y.r + 4; y.vy = Math.abs(y.vy) * 0.6; }
          // Bounce yarn off top of search bar too!
          if (perch && y.vy > 0 && y.x >= perch.left && y.x <= perch.right && prevY + y.r <= perch.top + 8 && y.y + y.r >= perch.top) {
            y.y = perch.top - y.r;
            y.vy = -Math.abs(y.vy) * 0.55;
            if (Math.abs(y.vy) < 35) y.vy = 0;
            y.vx *= 0.94;
          }
          if (y.y > floorY - y.r) {
            y.y = floorY - y.r;
            y.vy = -Math.abs(y.vy) * 0.58;
            if (Math.abs(y.vy) < 35) y.vy = 0;
            y.vx *= 0.95;
          }
        }
      }

      // 6. Fish treat gravity
      if (this.fish) {
        const f = this.fish;
        f.vy += this._s(820) * dt;
        f.y += f.vy * dt;
        if (f.y > floorY - f.r) {
          f.y = floorY - f.r;
          f.vy = 0;
        }
      }

      // 7. Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) this.particles.splice(i, 1);
      }
    }

    _palette() {
      if (this.settings.theme === "shiro-neko") {
        return {
          fur: "#fafafc",
          stroke: "#0e0e14",
          accent: "#0e0e14",
          accentText: "#fafafc",
          innerEar: "#15151d",
          sockA: "#0e0e14",
          eyeBg: "#0e0e14",
          pupil: "#fafafc",
          blush: "rgba(14, 14, 20, 0.55)",
          shadow: "rgba(0, 0, 0, 0.16)",
        };
      }
      return {
        fur: "#0e0e13",
        stroke: "#fafafc",
        accent: "#fafafc",
        accentText: "#0b0b0e",
        innerEar: "#fafafc",
        sockA: "#fafafc",
        eyeBg: "#fafafc",
        pupil: "#0b0b0e",
        blush: "rgba(250, 250, 252, 0.62)",
        shadow: "rgba(0, 0, 0, 0.42)",
      };
    }

    _drawLimb(ctx, ax, ay, bx, by, width, col, strokeCol, striped = false, pal = null) {
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.roundRect(-width * 0.35, -width * 0.5, len + width * 0.7, width, width * 0.5);
      ctx.fillStyle = col;
      ctx.fill();

      if (striped && pal) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = pal.sockA;
        const stripeStep = this._s(6.5);
        for (let sx = len * 0.22; sx < len + width; sx += stripeStep * 2) {
          ctx.fillRect(sx, -width, stripeStep, width * 2);
        }
        ctx.restore();
      }

      ctx.lineWidth = this._s(2.1);
      ctx.strokeStyle = strokeCol;
      ctx.stroke();
      ctx.restore();
    }

    _drawBow(ctx, x, y, ang, scale, pal) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.scale(scale, scale);
      ctx.fillStyle = pal.accent;
      ctx.strokeStyle = pal.fur;
      ctx.lineWidth = 1.6;

      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.bezierCurveTo(-11, -8, -17, -4, -15, 2);
      ctx.bezierCurveTo(-13, 8, -5, 5, -1, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.bezierCurveTo(11, -8, 17, -4, 15, 2);
      ctx.bezierCurveTo(13, 8, 5, 5, 1, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-2, 2);
      ctx.lineTo(-7, 10);
      ctx.moveTo(2, 2);
      ctx.lineTo(7, 10);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0.5, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = pal.fur;
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    _drawEar(ctx, head, earNode, isLeft, headAngle, pal) {
      const style = this.settings.ear_style === "none" ? "cat" : this.settings.ear_style;
      const baseAngle = headAngle + (isLeft ? -0.58 : 0.58);
      const bx = head.x + Math.sin(baseAngle) * this._s(20);
      const by = head.y - Math.cos(baseAngle) * this._s(18);
      const tx = earNode.x;
      const ty = earNode.y;
      const dx = tx - bx;
      const dy = ty - by;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const halfW = this._s(style === "fox" ? 15 : style === "bunny" ? 11 : 13);

      ctx.save();
      ctx.beginPath();
      if (style === "bunny") {
        ctx.moveTo(bx - nx * halfW * 0.75, by - ny * halfW * 0.75);
        ctx.quadraticCurveTo(tx - nx * halfW * 0.9, ty - ny * halfW * 0.9, tx, ty);
        ctx.quadraticCurveTo(tx + nx * halfW * 0.9, ty + ny * halfW * 0.9, bx + nx * halfW * 0.75, by + ny * halfW * 0.75);
      } else {
        ctx.moveTo(bx - nx * halfW, by - ny * halfW);
        ctx.quadraticCurveTo((bx + tx) * 0.5 - nx * halfW * 0.45, (by + ty) * 0.5 - ny * halfW * 0.45, tx, ty);
        ctx.quadraticCurveTo((bx + tx) * 0.5 + nx * halfW * 0.45, (by + ty) * 0.5 + ny * halfW * 0.45, bx + nx * halfW, by + ny * halfW);
      }
      ctx.closePath();
      ctx.fillStyle = pal.fur;
      ctx.fill();
      ctx.lineWidth = this._s(2.4);
      ctx.strokeStyle = pal.stroke;
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.beginPath();
      const ibx = bx + dx * 0.16;
      const iby = by + dy * 0.16;
      const itx = bx + dx * 0.78;
      const ity = by + dy * 0.78;
      ctx.moveTo(ibx - nx * halfW * 0.52, iby - ny * halfW * 0.52);
      ctx.lineTo(itx, ity);
      ctx.lineTo(ibx + nx * halfW * 0.52, iby + ny * halfW * 0.52);
      ctx.closePath();
      ctx.fillStyle = pal.innerEar;
      ctx.fill();

      if (isLeft && this.settings.show_piercings) {
        const ex = bx - nx * halfW * 0.8 + dx * 0.45;
        const ey = by - ny * halfW * 0.8 + dy * 0.45;
        const ex2 = bx - nx * halfW * 0.9 + dx * 0.25;
        const ey2 = by - ny * halfW * 0.9 + dy * 0.25;
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = this._s(1.9);
        ctx.beginPath();
        ctx.ellipse(ex, ey, this._s(4.2), this._s(2.1), Math.atan2(dy, dx), 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(ex2, ey2, this._s(4.2), this._s(2.1), Math.atan2(dy, dx), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _draw() {
      const ctx = this.ctx;
      const pal = this._palette();
      if (this._dirty) {
        ctx.clearRect(this._dirty.x, this._dirty.y, this._dirty.w, this._dirty.h);
      } else {
        ctx.clearRect(0, 0, this.w, this.h);
      }

      const perch = this._getPerch();
      const floorY = this.onPerch && perch ? perch.top : this.h - this.opts.floorOffset;
      const { head, earL, earR, chest, hip, pawL, pawR, legL, legR, tail1, tail2, tail3, tail4 } = this.n;
      const headAngle = Math.atan2(head.y - chest.y, head.x - chest.x) + Math.PI / 2;
      const torsoAngle = Math.atan2(chest.y - hip.y, chest.x - hip.x) + Math.PI / 2;

      // Compute tight dirty rect for next frame clear
      let minX = this.w, minY = this.h, maxX = 0, maxY = 0;
      const expand = (x, y, pad) => {
        if (x - pad < minX) minX = x - pad;
        if (y - pad < minY) minY = y - pad;
        if (x + pad > maxX) maxX = x + pad;
        if (y + pad > maxY) maxY = y + pad;
      };
      for (const nd of this.nodeList) expand(nd.x, nd.y, nd.r + this._s(44));
      if (this.yarn) expand(this.yarn.x, this.yarn.y, this.yarn.r + 16);
      if (this.fish) expand(this.fish.x, this.fish.y, this.fish.r + 22);
      if (this.bubble.text && this.time < this.bubble.until) {
        expand(head.x, head.y - this._s(66), this._s(165));
      }
      if (this.hoverPart) expand(this.mouse.x, this.mouse.y - 16, 95);
      if (this.perchHighlight && perch) {
        expand(perch.left, perch.top - 24, 34);
        expand(perch.right, perch.top - 24, 34);
      }
      for (const p of this.particles) expand(p.x, p.y, 24);
      const dx = Math.max(0, Math.floor(minX) - 4);
      const dy = Math.max(0, Math.floor(minY) - 4);
      const dw = Math.min(this.w - dx, Math.ceil(maxX - dx) + 8);
      const dh = Math.min(this.h - dy, Math.ceil(maxY - dy) + 8);
      this._dirty = dw > 0 && dh > 0 ? { x: dx, y: dy, w: dw, h: dh } : null;

      // Subtle dashed landing guide on top of search bar while dragging cat near it!
      if (this.perchHighlight && perch) {
        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(perch.left + 20, perch.top - 1);
        ctx.lineTo(perch.right - 20, perch.top - 1);
        ctx.stroke();
        ctx.setLineDash([]);
        const hint = this.settings.language === "en" ? "Drop to sit on search bar ♡" : "Отпусти — сядет на поиск ♡";
        ctx.font = `800 ${Math.round(this._s(11))}px Nunito, sans-serif`;
        const tw = ctx.measureText(hint).width + 16;
        const hx = clamp((perch.left + perch.right) * 0.5 - tw * 0.5, 10, this.w - tw - 10);
        const hy = perch.top - 28;
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.roundRect(hx, hy, tw, 20, 10);
        ctx.fill();
        ctx.fillStyle = pal.accentText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(hint, hx + tw * 0.5, hy + 10.5);
        ctx.restore();
      }

      // Soft shadow under cat on floor or search bar
      const groundDist = Math.max(0, floorY - hip.y);
      const shadowScale = Math.max(0.25, 1 - groundDist / this._s(260));
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(hip.x, floorY - this._s(1), this._s(30) * shadowScale, this._s(5.5) * shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.shadow;
      ctx.fill();
      ctx.restore();

      // Yarn ball
      if (this.yarn) {
        const y = this.yarn;
        ctx.save();
        ctx.translate(y.x, y.y);
        ctx.rotate(y.rot);
        ctx.beginPath();
        ctx.arc(0, 0, y.r, 0, Math.PI * 2);
        ctx.fillStyle = pal.fur;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = this._s(2.2);
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(i * this._s(6), 0, y.r * 0.9, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        ctx.lineWidth = this._s(2);
        ctx.strokeStyle = pal.stroke;
        ctx.stroke();
        ctx.restore();
      }

      // Fish treat
      if (this.fish) {
        const f = this.fish;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.fillStyle = pal.accent;
        ctx.strokeStyle = pal.fur;
        ctx.lineWidth = this._s(1.8);
        ctx.beginPath();
        ctx.ellipse(0, 0, this._s(12), this._s(7), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(this._s(10), 0);
        ctx.lineTo(this._s(18), -this._s(6));
        ctx.lineTo(this._s(18), this._s(6));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.fur;
        ctx.beginPath();
        ctx.arc(-this._s(5), -this._s(1.5), this._s(1.8), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 1. Articulated Tail
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.quadraticCurveTo(tail1.x, tail1.y, (tail1.x + tail2.x) * 0.5, (tail1.y + tail2.y) * 0.5);
      ctx.quadraticCurveTo(tail2.x, tail2.y, (tail2.x + tail3.x) * 0.5, (tail2.y + tail3.y) * 0.5);
      ctx.quadraticCurveTo(tail3.x, tail3.y, tail4.x, tail4.y);
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = this._s(13);
      ctx.stroke();
      ctx.strokeStyle = pal.fur;
      ctx.lineWidth = this._s(8.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tail4.x, tail4.y, this._s(4.4), 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
      ctx.restore();

      // 2. Hind Legs (Striped Thigh-High Socks!)
      this._drawLimb(ctx, hip.x - this._s(9), hip.y + this._s(4), legL.x, legL.y, this._s(12.5), pal.fur, pal.stroke, this.settings.show_stripes, pal);
      this._drawLimb(ctx, hip.x + this._s(9), hip.y + this._s(4), legR.x, legR.y, this._s(12.5), pal.fur, pal.stroke, this.settings.show_stripes, pal);

      // 3. Torso + Maid Apron Bib
      ctx.save();
      const midX = (chest.x + hip.x) * 0.5;
      const midY = (chest.y + hip.y) * 0.5;
      const torsoLen = Math.hypot(chest.x - hip.x, chest.y - hip.y);
      ctx.translate(midX, midY);
      ctx.rotate(torsoAngle);
      ctx.beginPath();
      ctx.ellipse(0, 0, this._s(19.5), Math.max(this._s(21), torsoLen * 0.65), 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.fur;
      ctx.fill();
      ctx.lineWidth = this._s(2.4);
      ctx.strokeStyle = pal.stroke;
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(-this._s(10), -this._s(13), this._s(20), this._s(21), this._s(7));
      ctx.fillStyle = pal.accent;
      ctx.fill();
      if (this.settings.show_lace) {
        ctx.fillStyle = pal.accent;
        for (let lx = -this._s(8); lx <= this._s(8); lx += this._s(5.3)) {
          ctx.beginPath();
          ctx.arc(lx, this._s(8), this._s(2.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 4. Front Paws
      this._drawLimb(ctx, chest.x - this._s(12), chest.y + this._s(2), pawL.x, pawL.y, this._s(11), pal.fur, pal.stroke, false, pal);
      this._drawLimb(ctx, chest.x + this._s(12), chest.y + this._s(2), pawR.x, pawR.y, this._s(11), pal.fur, pal.stroke, false, pal);
      for (const paw of [pawL, pawR]) {
        ctx.beginPath();
        ctx.arc(paw.x, paw.y, this._s(6), 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();
        ctx.lineWidth = this._s(1.6);
        ctx.strokeStyle = pal.fur;
        ctx.stroke();
      }

      // 5. Ears
      this._drawEar(ctx, head, earL, true, headAngle, pal);
      this._drawEar(ctx, head, earR, false, headAngle, pal);

      // 6. Head + Lace Headband + Expressive Face
      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.rotate(headAngle);

      if (this.settings.show_lace) {
        ctx.save();
        ctx.fillStyle = pal.accent;
        ctx.strokeStyle = pal.fur;
        ctx.lineWidth = this._s(1.5);
        for (let a = -0.95; a <= 0.95; a += 0.31) {
          ctx.beginPath();
          ctx.arc(Math.sin(a) * this._s(24.5), -Math.cos(a) * this._s(22.5) - this._s(2), this._s(4.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.beginPath();
      ctx.ellipse(0, 0, this._s(27), this._s(23.5), 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.fur;
      ctx.fill();
      ctx.lineWidth = this._s(2.4);
      ctx.strokeStyle = pal.stroke;
      ctx.stroke();

      // Whiskers
      ctx.strokeStyle = pal.stroke;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = this._s(1.4);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-this._s(23), this._s(3)); ctx.lineTo(-this._s(32), this._s(1));
      ctx.moveTo(-this._s(23), this._s(8)); ctx.lineTo(-this._s(32), this._s(9));
      ctx.moveTo(this._s(23), this._s(3)); ctx.lineTo(this._s(32), this._s(1));
      ctx.moveTo(this._s(23), this._s(8)); ctx.lineTo(this._s(32), this._s(9));
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Blush
      ctx.strokeStyle = pal.blush;
      ctx.lineWidth = this._s(1.5);
      ctx.globalAlpha = this.mood !== "normal" ? 1 : 0.42;
      for (const side of [-1, 1]) {
        const bx = side * this._s(15.5);
        ctx.beginPath();
        ctx.moveTo(bx - this._s(3), this._s(9)); ctx.lineTo(bx - this._s(1), this._s(5));
        ctx.moveTo(bx + this._s(1), this._s(9)); ctx.lineTo(bx + this._s(3), this._s(5));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      const eyeY = -this._s(1);
      const eyeX = this._s(11);
      const isBlink = this.blinking > 0 && this.mood === "normal";

      if (this.mood === "happy") {
        ctx.strokeStyle = pal.eyeBg;
        ctx.lineWidth = this._s(2.6);
        ctx.lineCap = "round";
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(s * eyeX, eyeY + this._s(3), this._s(5.3), Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      } else if (this.mood === "squint") {
        ctx.strokeStyle = pal.eyeBg;
        ctx.lineWidth = this._s(2.4);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(-eyeX - this._s(4), eyeY - this._s(4));
        ctx.lineTo(-eyeX + this._s(3), eyeY);
        ctx.lineTo(-eyeX - this._s(4), eyeY + this._s(4));
        ctx.moveTo(eyeX + this._s(4), eyeY - this._s(4));
        ctx.lineTo(eyeX - this._s(3), eyeY);
        ctx.lineTo(eyeX + this._s(4), eyeY + this._s(4));
        ctx.stroke();
      } else if (this.mood === "dizzy") {
        ctx.strokeStyle = pal.eyeBg;
        ctx.lineWidth = this._s(2.0);
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(s * eyeX, eyeY, this._s(5.3), 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s * eyeX, eyeY, this._s(2.1), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (isBlink) {
        ctx.strokeStyle = pal.eyeBg;
        ctx.lineWidth = this._s(2.4);
        ctx.lineCap = "round";
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * eyeX - this._s(5), eyeY + this._s(1));
          ctx.lineTo(s * eyeX + this._s(5), eyeY + this._s(1));
          ctx.stroke();
        }
      } else {
        const activeOverride = this.lookOverride && this.time < this.lookOverride.until ? this.lookOverride : null;
        const lookTarget = this.fish || this.yarn || activeOverride || this.mouse;
        const ldx = lookTarget.x - head.x;
        const ldy = lookTarget.y - head.y;
        const cosH = Math.cos(-headAngle);
        const sinH = Math.sin(-headAngle);
        const rdx = ldx * cosH - ldy * sinH;
        const rdy = ldx * sinH + ldy * cosH;
        const ldist = Math.hypot(rdx, rdy) || 1;
        const px = (rdx / ldist) * Math.min(this._s(2.3), ldist / 40);
        const py = (rdy / ldist) * Math.min(this._s(2.0), ldist / 40);

        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * eyeX, eyeY, this._s(5.6), this._s(6.6), 0, 0, Math.PI * 2);
          ctx.fillStyle = pal.eyeBg;
          ctx.fill();

          const pRad = this.mood === "shocked" ? this._s(1.9) : this._s(3.2);
          ctx.beginPath();
          ctx.ellipse(s * eyeX + px, eyeY + py, pRad, pRad * 1.15, 0, 0, Math.PI * 2);
          ctx.fillStyle = pal.pupil;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(s * eyeX + px + this._s(1.5), eyeY + py - this._s(2.1), this._s(1.4), 0, Math.PI * 2);
          ctx.fillStyle = pal.eyeBg;
          ctx.fill();
        }
      }

      // Nose + ":3" mouth
      ctx.fillStyle = pal.eyeBg;
      ctx.beginPath();
      ctx.moveTo(-this._s(2.1), this._s(5));
      ctx.lineTo(this._s(2.1), this._s(5));
      ctx.lineTo(0, this._s(7.3));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.eyeBg;
      ctx.lineWidth = this._s(1.85);
      ctx.lineCap = "round";
      if (this.mood === "shocked") {
        ctx.beginPath();
        ctx.ellipse(0, this._s(11.3), this._s(2.8), this._s(3.6), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-this._s(5.3), this._s(9.3));
        ctx.quadraticCurveTo(-this._s(2.6), this._s(13.2), 0, this._s(9.3));
        ctx.quadraticCurveTo(this._s(2.6), this._s(13.2), this._s(5.3), this._s(9.3));
        ctx.stroke();
      }

      ctx.restore();

      // 7. Satin Collar Bow
      if (this.settings.show_bows) {
        const nx = head.x * 0.42 + chest.x * 0.58;
        const ny = head.y * 0.42 + chest.y * 0.58;
        this._drawBow(ctx, nx, ny, torsoAngle, this.opts.scale * 0.88, pal);
      }

      // 8. Hover body-part hint pill
      if (this.hoverPart && !this.grabbed && this.hoverPart !== "yarn") {
        ctx.save();
        ctx.font = `700 ${Math.round(this._s(10.5))}px Nunito, sans-serif`;
        const partNamesRu = { ear: "ушко", head: "голова", paw: "лапка", belly: "животик", leg: "лапка в гольфе", tail: "хвостик" };
        const partNamesEn = { ear: "ear", head: "head", paw: "paw", belly: "belly", leg: "sock leg", tail: "tail" };
        const label = (this.settings.language === "en" ? partNamesEn : partNamesRu)[this.hoverPart] || "";
        if (label) {
          const tw = ctx.measureText(label).width + 12;
          const bx = clamp(this.mouse.x - tw * 0.5, 8, this.w - tw - 8);
          const by = Math.max(8, this.mouse.y - 26);
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.roundRect(bx, by, tw, 18, 9);
          ctx.fill();
          ctx.fillStyle = pal.accentText;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, bx + tw * 0.5, by + 9.5);
        }
        ctx.restore();
      }

      // 9. Speech Bubble
      if (this.bubble.text && this.time < this.bubble.until) {
        const remain = this.bubble.until - this.time;
        ctx.save();
        ctx.globalAlpha = Math.min(1, remain * 3);
        ctx.font = `800 ${Math.round(this._s(11.5))}px Nunito, sans-serif`;
        const tw = ctx.measureText(this.bubble.text).width + 18;
        const bh = 24;
        const bx = clamp(head.x - tw * 0.5, 10, this.w - tw - 10);
        const by = Math.max(10, head.y - this._s(64));
        ctx.fillStyle = pal.accent;
        ctx.strokeStyle = pal.fur;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw, bh, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.accentText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.bubble.text, bx + tw * 0.5, by + bh * 0.5 + 0.5);
        ctx.restore();
      }

      // 10. Floating Hearts / Sparkles
      for (const p of this.particles) {
        const t = p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = pal.accent;
        ctx.font = `800 ${Math.round(p.size)}px Nunito, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(p.glyph, p.x, p.y);
        ctx.restore();
      }
    }

    _loop(ts) {
      if (this._paused) {
        this._raf = 0;
        return;
      }
      const rawDt = (ts - this._lastTs) / 1000;
      const isActive =
        !!this.grabbed ||
        !!this.hoverPart ||
        !!this.yarn ||
        !!this.fish ||
        this.roamTargetX !== null ||
        this.particles.length > 0 ||
        this.mood !== "normal";
      if (!isActive && rawDt < 0.031) {
        this._raf = requestAnimationFrame((next) => this._loop(next));
        return;
      }
      const dt = Math.min(0.025, Math.max(0.004, rawDt));
      this._lastTs = ts;
      this._stepPhysics(dt);
      this._draw();
      this._raf = requestAnimationFrame((next) => this._loop(next));
    }
  }

  global.KuroMimiRagdoll = NekoRagdoll;
})(window);
