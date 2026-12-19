/* BlenStudio — site JS. Vanilla, no dependencies, progressive enhancement only.
   Without JS every section is visible and every link works; with reduced motion the loader, wipe,
   smooth scrolling, cursor follower, scrubbing and canvas loop are all off.

   Modules: nav · header · smooth wheel · anchors · context cursor · loader · page wipe ·
            Graph Editor canvas · hero parallax · scrubbed statement · sticker scramble ·
            draggable strips · archive preview · filters · videos · reveal · year            */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.remove("no-js");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var raf = window.requestAnimationFrame.bind(window);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var store = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };

  /* ---------- shared scroll frame ---------- */
  var scrollFns = [], ticking = false;
  function onScrollFrame(fn) { scrollFns.push(fn); }
  function tick() { ticking = false; var y = window.scrollY; scrollFns.forEach(function (f) { f(y); }); }
  function requestTick() { if (!ticking) { ticking = true; raf(tick); } }
  window.addEventListener("scroll", requestTick, { passive: true });
  window.addEventListener("resize", requestTick);

  /* ---------- mobile nav ---------- */
  var toggle = $(".nav-toggle"), links = $("#nav-links"), navOpen = false;
  if (toggle && links) {
    var setOpen = function (open) {
      navOpen = open;
      links.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    toggle.addEventListener("click", function () { setOpen(!navOpen); });
    links.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && navOpen) { setOpen(false); toggle.focus(); } });
  }

  /* ---------- header: solid once scrolled, tucks away while scrolling down ---------- */
  var header = $(".site-header");
  if (header) {
    var lastY = window.scrollY;
    onScrollFrame(function (y) {
      header.classList.toggle("scrolled", y > 8);
      if (!reduce) {
        if (y > 160 && y > lastY + 2 && !navOpen && !header.contains(document.activeElement)) header.classList.add("tucked");
        else if (y < lastY - 2 || y <= 160) header.classList.remove("tucked");
      }
      lastY = y;
    });
    header.addEventListener("focusin", function () { header.classList.remove("tucked"); });
    tick();
  }

  /* ---------- smooth wheel scrolling (fine pointers, motion allowed) ---------- */
  var smooth = { on: false, target: 0, cur: 0, run: false };
  function maxY() { return doc.scrollHeight - window.innerHeight; }
  function smoothStep() {
    smooth.cur = lerp(smooth.cur, smooth.target, 0.115);
    if (Math.abs(smooth.target - smooth.cur) < 0.5) smooth.cur = smooth.target;
    window.scrollTo(0, smooth.cur);
    if (smooth.cur !== smooth.target) raf(smoothStep); else smooth.run = false;
  }
  function smoothTo(y) {
    if (!smooth.on) { window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" }); return; }
    if (!smooth.run) smooth.cur = window.scrollY;
    smooth.target = clamp(y, 0, maxY());
    if (!smooth.run) { smooth.run = true; raf(smoothStep); }
  }
  if (fine && !reduce) {
    smooth.on = true;
    doc.classList.add("has-smooth");
    smooth.target = smooth.cur = window.scrollY;
    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;                 // sideways gestures stay native
      if (e.target.closest && e.target.closest("textarea, select, [data-own-scroll]")) return;
      e.preventDefault();
      var d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (!smooth.run) smooth.cur = smooth.target = window.scrollY;
      smooth.target = clamp(smooth.target + d, 0, maxY());
      if (!smooth.run) { smooth.run = true; raf(smoothStep); }
    }, { passive: false });
    window.addEventListener("scroll", function () { if (!smooth.run) smooth.target = smooth.cur = window.scrollY; }, { passive: true });
  }

  /* ---------- in-page anchors (smooth, respecting the sticky header) ---------- */
  function scrollToEl(el) {
    var pad = parseInt(getComputedStyle(doc).scrollPaddingTop, 10) || 0;
    smoothTo(el.getBoundingClientRect().top + window.scrollY - pad);
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || a.hasAttribute("data-filter-link")) return;
    var id = decodeURIComponent(a.getAttribute("href").slice(1));
    var t = id && document.getElementById(id);
    if (!t) return;
    e.preventDefault();
    scrollToEl(t);
    if (history.pushState) history.pushState(null, "", "#" + id);
  });

  /* ---------- context cursor (decorative; the system cursor stays visible) ---------- */
  if (fine && !reduce) {
    var cur = document.createElement("div");
    cur.className = "cursor hidden";
    cur.setAttribute("aria-hidden", "true");
    cur.innerHTML = '<span class="cursor-dot"></span><span class="cursor-label"></span>';
    document.body.appendChild(cur);
    var label = cur.lastChild, mx = -100, my = -100, cx = -100, cy = -100, cRun = false, lastTarget = null;
    var cLoop = function () {
      cx = lerp(cx, mx, 0.24); cy = lerp(cy, my, 0.24);
      cur.style.transform = "translate3d(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px,0)";
      if (Math.abs(cx - mx) + Math.abs(cy - my) > 0.3) raf(cLoop); else cRun = false;
    };
    var setLabel = function (el) {
      var host = el && el.closest ? el.closest("[data-cursor]") : null;
      var text = host ? host.getAttribute("data-cursor") : "";
      if (label.textContent !== text) label.textContent = text;
      cur.classList.toggle("has-label", !!text);
    };
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      mx = e.clientX; my = e.clientY;
      if (cur.classList.contains("hidden")) { cx = mx; cy = my; cur.classList.remove("hidden"); }
      if (e.target !== lastTarget || (e.target && e.target.hasAttribute && e.target.hasAttribute("data-cursor"))) { lastTarget = e.target; setLabel(e.target); }
      if (!cRun) { cRun = true; raf(cLoop); }
    }, { passive: true });
    onScrollFrame(function () {
      if (!cur.classList.contains("hidden") && mx >= 0) setLabel(document.elementFromPoint(mx, my));
    });
    document.addEventListener("mouseleave", function () { cur.classList.add("hidden"); });
    window.addEventListener("blur", function () { cur.classList.add("hidden"); });
  }

  /* ---------- loader (home, once per session; CSS hides it on repeat visits / reduced motion) ---------- */
  var loader = $(".loader");
  function revealHome() { doc.classList.add("ready"); document.dispatchEvent(new Event("bs:ready")); }
  if (loader && !reduce && !doc.classList.contains("intro-seen")) {
    var t0 = performance.now();
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var minWait = new Promise(function (r) { setTimeout(r, 950); });
    var maxWait = new Promise(function (r) { setTimeout(r, 1800); });
    Promise.race([Promise.all([fontsReady, minWait]), maxWait]).then(function () {
      var card = $(".loader-card", loader);
      var s = Math.hypot(window.innerWidth, window.innerHeight) / (card ? card.offsetWidth || 120 : 120) * 1.08;
      loader.style.setProperty("--cover", s.toFixed(2));
      loader.classList.add("grow");
      setTimeout(function () { loader.classList.add("done"); revealHome(); }, 820);
      setTimeout(function () { loader.hidden = true; }, 1400);
      store.set("bs-intro", "1");
    });
  } else {
    if (loader) loader.hidden = true;
    revealHome();
  }

  /* ---------- page wipe between pages ---------- */
  var wipe = $(".wipe");
  if (wipe && !reduce) {
    if (doc.classList.contains("wiping")) {
      raf(function () { raf(function () { doc.classList.remove("wiping"); wipe.classList.add("away"); }); });
      setTimeout(function () { wipe.classList.remove("away"); }, 700);
    }
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download") || a.getAttribute("href").charAt(0) === "#") return;
      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.protocol !== location.protocol || url.host !== location.host) return;
      if (url.pathname === location.pathname && url.hash) return;            // same page anchor
      e.preventDefault();
      store.set("bs-wipe", "1");
      wipe.classList.remove("away");
      wipe.classList.add("cover");
      setTimeout(function () { location.href = url.href; }, 430);
    });
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) { wipe.className = "wipe"; doc.classList.remove("wiping"); }
    });
  }

  /* ---------- Graph Editor canvas: auto-clamped bezier keys, playhead, onion skin ---------- */
  var KEY = "#f5792a", PAST = "#4fa8ff", FUTURE = "#ff5757", INK = "#eef0f4", BG = "#17181c";
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }
  function GraphCurve(canvas) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var COL = canvas.getAttribute("data-color") || KEY;                 // product accent on product pages
    var LABEL_Y = parseFloat(canvas.getAttribute("data-label-y"));      // keep playhead label/line in the curve band
    var EXTRA = rgba(COL, 0.35), GLOW1 = rgba(COL, 0.12), GLOW2 = rgba(COL, 0.22);
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0;
    var preset = JSON.parse(canvas.getAttribute("data-keys") || "[[0.05,0.6],[0.5,0.4],[0.95,0.6]]");
    var keys = preset.map(function (k, i) { return { x: k[0], y: k[1], ph: i * 1.9, born: 0 }; });
    var order = 0, hover = -1, drag = -1, downAt = null, ripples = [], visible = false, running = false;
    var start = performance.now(), interactive = canvas.hasAttribute("data-interactive");

    function resize() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      draw(performance.now());
    }
    function points(now) {
      var t = (now - start) / 1000;
      return keys.map(function (k, i) {
        var bob = (reduce || i === drag) ? 0 : Math.sin(t * 0.8 + k.ph) * 0.014;
        return { x: k.x * W, y: (k.y + bob) * H };
      });
    }
    function slopes(P) {                                        // Blender's Auto Clamped handles
      return P.map(function (p, i) {
        if (i === 0 || i === P.length - 1) return 0;
        var a = P[i - 1], b = P[i + 1];
        if ((p.y - a.y) * (p.y - b.y) >= 0) return 0;          // local extreme: flat handles
        return (b.y - a.y) / (b.x - a.x);
      });
    }
    function segments(P, S) {
      var out = [];
      for (var i = 0; i < P.length - 1; i++) {
        var a = P[i], b = P[i + 1], h = (b.x - a.x) / 3;
        out.push([a, { x: a.x + h, y: a.y + S[i] * h }, { x: b.x - h, y: b.y - S[i + 1] * h }, b]);
      }
      return out;
    }
    function bez(s, u) {
      var v = 1 - u;
      return { x: v * v * v * s[0].x + 3 * v * v * u * s[1].x + 3 * v * u * u * s[2].x + u * u * u * s[3].x,
               y: v * v * v * s[0].y + 3 * v * v * u * s[1].y + 3 * v * u * u * s[2].y + u * u * u * s[3].y };
    }
    function yAt(SG, P, x) {
      if (x <= P[0].x) return P[0].y;
      if (x >= P[P.length - 1].x) return P[P.length - 1].y;
      for (var i = 0; i < SG.length; i++) {
        var s = SG[i];
        if (x >= s[0].x && x <= s[3].x) {
          var lo = 0, hi = 1, m = 0.5;
          for (var n = 0; n < 18; n++) { m = (lo + hi) / 2; if (bez(s, m).x < x) lo = m; else hi = m; }
          return bez(s, m).y;
        }
      }
      return P[0].y;
    }
    function diamond(x, y, r, fill, stroke) {
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
    }
    function draw(now) {
      if (!W) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var P = points(now), S = slopes(P), SG = segments(P, S);
      // constant extrapolation outside the first / last key (dashed, like the Graph Editor)
      ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.strokeStyle = EXTRA;
      ctx.beginPath(); ctx.moveTo(0, P[0].y); ctx.lineTo(P[0].x, P[0].y);
      ctx.moveTo(P[P.length - 1].x, P[P.length - 1].y); ctx.lineTo(W, P[P.length - 1].y); ctx.stroke();
      ctx.setLineDash([]);
      // the F-curve
      ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y);
      SG.forEach(function (s) { ctx.bezierCurveTo(s[1].x, s[1].y, s[2].x, s[2].y, s[3].x, s[3].y); });
      ctx.lineWidth = 12; ctx.strokeStyle = GLOW1; ctx.stroke();      // soft glow
      ctx.lineWidth = 6; ctx.strokeStyle = GLOW2; ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = COL; ctx.stroke();
      // playhead, onion ghosts and the rider
      var period = 8, ph = reduce ? 0.42 : (((now - start) / 1000) % period) / period;
      var px = P[0].x + (P[P.length - 1].x - P[0].x) * ph;
      var ry = yAt(SG, P, px), band = !isNaN(LABEL_Y);
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(79,168,255,.45)";
      var top = band ? ry - 26 : canvas.hasAttribute("data-under-header") ? 64 : 0;
      ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, H); ctx.stroke();
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      var frame = String(Math.round(ph * 240) + 1);
      while (frame.length < 3) frame = "0" + frame;
      var lw = ctx.measureText(frame).width + 14,
          ly = band ? ry - 48 : W < 760 ? Math.max(150, H * 0.19) : Math.max(110, H * 0.14);
      if (!canvas.hasAttribute("data-no-label")) {
        ctx.fillStyle = PAST; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px - lw / 2, ly, lw, 20, 4); else ctx.rect(px - lw / 2, ly, lw, 20);
        ctx.fill(); ctx.fillStyle = BG; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(frame, px, ly + 10);
      }
      [-0.06, -0.03, 0.03, 0.06].forEach(function (o) {
        var gx = px + o * W, gy = yAt(SG, P, gx), a = Math.abs(o) > 0.04 ? 0.28 : 0.5;
        ctx.globalAlpha = a; ctx.fillStyle = o < 0 ? PAST : FUTURE;
        ctx.beginPath(); ctx.arc(gx, gy, 6, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(px, ry, 8, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = COL; ctx.stroke();
      // keys (+ handles on the hovered / dragged key)
      P.forEach(function (p, i) {
        var hot = i === hover || i === drag;
        if (hot) {
          var hl = i > 0 ? (p.x - P[i - 1].x) / 3 : 50, hr = i < P.length - 1 ? (P[i + 1].x - p.x) / 3 : 50;
          var L = { x: p.x - hl, y: p.y - S[i] * hl }, R = { x: p.x + hr, y: p.y + S[i] * hr };
          ctx.lineWidth = 2;
          ctx.strokeStyle = PAST; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(L.x, L.y); ctx.stroke();
          ctx.strokeStyle = FUTURE; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(R.x, R.y); ctx.stroke();
          ctx.fillStyle = PAST; ctx.beginPath(); ctx.arc(L.x, L.y, 6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = FUTURE; ctx.beginPath(); ctx.arc(R.x, R.y, 6, 0, Math.PI * 2); ctx.fill();
        }
        diamond(p.x, p.y, hot ? 10 : 7, hot ? INK : COL, BG);
      });
      // "set a key" ripples
      ripples = ripples.filter(function (r) { return now - r.t < 700; });
      ripples.forEach(function (r) {
        var k = (now - r.t) / 700, rr = 10 + k * 34;
        ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; ctx.strokeStyle = COL;
        ctx.beginPath(); ctx.moveTo(r.x, r.y - rr); ctx.lineTo(r.x + rr, r.y); ctx.lineTo(r.x, r.y + rr); ctx.lineTo(r.x - rr, r.y); ctx.closePath(); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    function loop(now) {
      if (!running) return;
      draw(now);
      raf(loop);
    }
    function setRunning(on) {
      on = on && !reduce && document.visibilityState === "visible" && doc.classList.contains("ready");
      if (on && !running) { running = true; raf(loop); }
      if (!on) running = false;
    }
    function local(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function nearest(pt) {
      var P = points(performance.now()), best = -1, bd = 22 * 22;
      P.forEach(function (p, i) { var d = (p.x - pt.x) * (p.x - pt.x) + (p.y - pt.y) * (p.y - pt.y); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    if (interactive) {
      canvas.addEventListener("pointermove", function (e) {
        var pt = local(e);
        if (drag >= 0) {
          var lo = drag > 0 ? keys[drag - 1].x + 0.02 : 0.01, hi = drag < keys.length - 1 ? keys[drag + 1].x - 0.02 : 0.99;
          keys[drag].x = clamp(pt.x / W, lo, hi); keys[drag].y = clamp(pt.y / H, 0.08, 0.92);
          if (!running) draw(performance.now());
          return;
        }
        var h = nearest(pt);
        if (h !== hover) { hover = h; canvas.setAttribute("data-cursor", h >= 0 ? "Drag key" : canvas.getAttribute("data-cursor-idle") || "Set a key"); if (!running) draw(performance.now()); }
      });
      canvas.addEventListener("pointerleave", function () { if (drag < 0) { hover = -1; if (!running) draw(performance.now()); } });
      canvas.addEventListener("pointerdown", function (e) {
        var pt = local(e);
        downAt = { x: pt.x, y: pt.y, t: performance.now() };
        var h = nearest(pt);
        if (h >= 0 && e.pointerType === "mouse") { drag = h; canvas.setPointerCapture(e.pointerId); }
      });
      canvas.addEventListener("pointerup", function (e) {
        var pt = local(e), moved = downAt ? Math.hypot(pt.x - downAt.x, pt.y - downAt.y) : 99;
        if (drag >= 0) { drag = -1; downAt = null; if (!running) draw(performance.now()); return; }
        if (downAt && moved < 8) {
          // set a key on the curve at this frame (keeps keys sorted; caps the count)
          var nx = clamp(pt.x / W, 0.02, 0.98), ny = clamp(pt.y / H, 0.08, 0.92), idx = 0;
          while (idx < keys.length && keys[idx].x < nx) idx++;
          if ((idx > 0 && nx - keys[idx - 1].x < 0.02) || (idx < keys.length && keys[idx].x - nx < 0.02)) { downAt = null; return; }
          keys.splice(idx, 0, { x: nx, y: ny, ph: Math.random() * 6, born: ++order });
          if (keys.length > 14) {
            var oldest = -1, ob = Infinity;
            keys.forEach(function (k, i) { if (k.born && k.born < ob) { ob = k.born; oldest = i; } });
            if (oldest >= 0) keys.splice(oldest, 1);
          }
          ripples.push({ x: pt.x, y: pt.y, t: performance.now() });
          if (!running) { var r0 = performance.now(), rip = function (n) { draw(n); if (n - r0 < 720 && !running) raf(rip); }; raf(rip); }
        }
        downAt = null;
      });
      canvas.addEventListener("pointercancel", function () { drag = -1; downAt = null; });
    }
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener("resize", resize);
    resize();
    var covered = false;                                       // a sticky hero stays "visible" under the sheets
    canvas.addEventListener("graph:covered", function (e) { covered = !!e.detail; setRunning(visible && !covered); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; setRunning(visible && !covered); }).observe(canvas);
    } else { visible = true; setRunning(true); }
    document.addEventListener("visibilitychange", function () { setRunning(visible && !covered); });
    document.addEventListener("bs:ready", function () { setRunning(visible && !covered); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(performance.now()); });
  }
  $$("canvas[data-graph]").forEach(GraphCurve);

  /* ---------- sticky heroes: pause their canvas once the next sheet covers them ---------- */
  $$("[data-hero]").forEach(function (h) {
    var cv = h.querySelector("canvas[data-graph]"), next = h.nextElementSibling, was = false;
    if (!cv || !next) return;
    onScrollFrame(function () {
      var cov = next.getBoundingClientRect().top <= 1;
      if (cov !== was) { was = cov; cv.dispatchEvent(new CustomEvent("graph:covered", { detail: cov })); }
    });
  });
  tick();

  /* ---------- hero parallax: the title lines drift apart as the sheet slides over ---------- */
  var hero = $(".hx");
  if (hero && !reduce) {
    var lines = $$(".hx-title .ln", hero), bottom = $(".hx-bottom", hero), info = $(".hx-info", hero);
    var dirs = [-1, 1, -1, 1];
    onScrollFrame(function (y) {
      var p = clamp(y / (hero.offsetHeight || 1), 0, 1);
      if (p >= 1 && hero._done) return;
      hero._done = p >= 1;
      lines.forEach(function (ln, i) {
        ln.style.transform = "translate3d(" + (dirs[i] * p * 16).toFixed(2) + "vw," + (-p * 6).toFixed(2) + "vh,0)";
      });
      var f = (1 - p * 1.8).toFixed(3);
      if (bottom) bottom.style.opacity = f;
      if (info) info.style.opacity = f;
    });
    tick();
  }

  /* ---------- statement scrubbed word by word while pinned ---------- */
  $$(".stmt").forEach(function (sec) {
    if (reduce) return;
    var words = $$(".w", sec);
    onScrollFrame(function () {
      var r = sec.getBoundingClientRect(), span = r.height - window.innerHeight;
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      var p = clamp(-r.top / (span || 1), 0, 1), n = words.length;
      words.forEach(function (w, i) {
        var o = clamp(p * n * 1.25 - i, 0, 1);
        w.style.setProperty("--o", (0.12 + o * 0.88).toFixed(3));
      });
    });
    tick();
  });

  /* ---------- sticker: words scramble from one shelf to the next ---------- */
  $$("[data-scramble]").forEach(function (el) {
    var words = el.getAttribute("data-scramble").split("|"), i = 0, timer = null, onScreen = true;
    if (reduce || words.length < 2) return;
    var glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ◆/·+";
    function scrambleTo(word) {
      var from = el.textContent, len = Math.max(from.length, word.length), t0 = performance.now(), dur = 620;
      (function step(now) {
        var k = clamp((now - t0) / dur, 0, 1), out = "";
        for (var c = 0; c < len; c++) {
          var settle = c / len;
          if (k >= settle + 0.25 || word.charAt(c) === " ") out += word.charAt(c);
          else out += glyphs.charAt((Math.random() * glyphs.length) | 0);
        }
        el.textContent = out;
        if (k < 1) raf(step); else el.textContent = word;
      })(t0);
    }
    function next() { if (onScreen && document.visibilityState === "visible") { i = (i + 1) % words.length; scrambleTo(words[i]); } }
    timer = setInterval(next, 2400);
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { onScreen = en[0].isIntersecting; }).observe(el);
  });

  /* ---------- draggable strips (mouse drag with inertia; touch and keyboard stay native) ---------- */
  $$(".strip").forEach(function (strip) {
    var down = false, moved = 0, sx = 0, sl = 0, v = 0, lx = 0, lt = 0, glide = false;
    strip.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true; moved = 0; sx = lx = e.clientX; sl = strip.scrollLeft; v = 0; lt = performance.now(); glide = false;
    });
    window.addEventListener("pointermove", function (e) {
      if (!down) return;
      var dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) strip.classList.add("dragging");
      strip.scrollLeft = sl - dx;
      var now = performance.now(), dt = Math.max(1, now - lt);
      v = lerp(v, (e.clientX - lx) / dt, 0.35); lx = e.clientX; lt = now;
    });
    window.addEventListener("pointerup", function () {
      if (!down) return;
      down = false;
      setTimeout(function () { strip.classList.remove("dragging"); }, 0);
      if (reduce || Math.abs(v) < 0.05) return;
      glide = true;
      var vel = v * 16;
      (function coast() {
        if (!glide || Math.abs(vel) < 0.3) return;
        strip.scrollLeft -= vel; vel *= 0.93; raf(coast);
      })();
    });
    strip.addEventListener("click", function (e) { if (moved > 4) { e.preventDefault(); e.stopPropagation(); } }, true);
    strip.addEventListener("dragstart", function (e) { e.preventDefault(); });
    strip.addEventListener("wheel", function () { glide = false; }, { passive: true });
  });

  /* ---------- archive list: floating cover preview follows the pointer ---------- */
  if (fine && !reduce && $(".row[data-img]")) {
    var pv = document.createElement("div");
    pv.className = "preview"; pv.setAttribute("aria-hidden", "true");
    document.body.appendChild(pv);
    var pimg = null, tx = 0, ty = 0, px = 0, py = 0, pr = 0, pRun = false, active = null;
    var pLoop = function () {
      var nx = lerp(px, tx, 0.16), ny = lerp(py, ty, 0.16);
      pr = lerp(pr, clamp((nx - px) * 0.6, -8, 8), 0.2);
      px = nx; py = ny;
      pv.style.transform = "translate3d(" + px.toFixed(1) + "px," + py.toFixed(1) + "px,0) rotate(" + pr.toFixed(2) + "deg)";
      if (active || Math.abs(tx - px) > 0.5) raf(pLoop); else pRun = false;
    };
    $$(".row[data-img]").forEach(function (row) {
      row.addEventListener("pointerenter", function (e) {
        if (e.pointerType !== "mouse") return;
        active = row;
        if (!pimg) { pimg = new Image(); pimg.alt = ""; pimg.decoding = "async"; pv.appendChild(pimg); }
        if (pimg.getAttribute("src") !== row.getAttribute("data-img")) pimg.src = row.getAttribute("data-img");
        tx = e.clientX + 28; ty = e.clientY - pv.offsetHeight / 2;
        if (!pv.classList.contains("on")) { px = tx; py = ty; }
        pv.classList.add("on");
        if (!pRun) { pRun = true; raf(pLoop); }
      });
      row.addEventListener("pointermove", function (e) {
        var w = pv.offsetWidth;
        tx = e.clientX + 28 + w > window.innerWidth ? e.clientX - w - 28 : e.clientX + 28;
        ty = clamp(e.clientY - pv.offsetHeight / 2, 8, window.innerHeight - pv.offsetHeight - 8);
      });
      row.addEventListener("pointerleave", function () { if (active === row) { active = null; pv.classList.remove("on"); } });
    });
    window.addEventListener("scroll", function () { if (active) { active = null; pv.classList.remove("on"); } }, { passive: true });
  }

  /* ---------- catalog filters (chips + deep links like #cat-ai) ---------- */
  var filters = $(".filters");
  var groups = $$("[data-group]").filter(function (g) { return g.classList.contains("lgroup") || g.classList.contains("cat-block"); });
  if (filters && groups.length) {
    var apply = function (group) {
      groups.forEach(function (b) { b.hidden = group !== "all" && b.getAttribute("data-group") !== group; });
      $$("button[data-filter]", filters).forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-filter") === group ? "true" : "false");
      });
    };
    filters.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-filter]");
      if (btn) apply(btn.getAttribute("data-filter"));
    });
    $$("[data-filter-link]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var g = a.getAttribute("data-filter-link");
        apply(g);
        var target = document.getElementById("products");
        if (target) scrollToEl(target);
        if (history.replaceState) history.replaceState(null, "", "#cat-" + g);
      });
    });
    var m = location.hash.match(/^#cat-([a-z]+)$/);
    if (m && $('[data-group="' + m[1] + '"]')) apply(m[1]);
  }

  /* ---------- videos: respect reduced motion, play only while on screen ---------- */
  $$("video[data-autoplay]").forEach(function (v) {
    if (reduce) { v.removeAttribute("autoplay"); v.pause(); return; }
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) play(); else v.pause(); });
      }, { threshold: 0.15 }).observe(v);
    } else { play(); }
  });

  /* ---------- footer year ---------- */
  var y = String(new Date().getFullYear());
  $$("[data-year]").forEach(function (el) { el.textContent = y; });

  /* ---------- reveal on scroll ---------- */
  var reveals = $$(".reveal");
  if (reveals.length && "IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }
})();
