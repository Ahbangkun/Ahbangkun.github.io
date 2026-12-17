/* Ahbangkun overlay: tint the layout with the colours of the Spotify song that is playing.
   Key comes from ?sp=... (made on spotify.html) and is kept in this browser's storage.
   Only one open scene talks to Spotify at a time; the others follow it through localStorage. */
(function () {
  var KEY = 'ahb_sp', PAL = 'ahb_sp_pal';
  var q = new URLSearchParams(location.search);
  if (q.get('spcolor') === '0') return;

  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function readPal() { try { return JSON.parse(localStorage.getItem(PAL) || 'null'); } catch (e) { return null; } }

  // seed from the link (a newly pasted link replaces an older key)
  var k = q.get('sp');
  if (k) { try { var o = JSON.parse(b64d(k)); var cur = load(); if (o.c && o.r && (!cur || cur.r0 !== o.r)) save({ c: o.c, r: o.r, r0: o.r }); } catch (e) {} }

  // ---------- colour maths ----------
  function hsl2hex(h, s, l) {
    h = ((h % 360) + 360) % 360; var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r, g, b;
    if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; } else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; } else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    var t = function (v) { return ('0' + Math.round((v + m) * 255).toString(16)).slice(-2); };
    return '#' + t(r) + t(g) + t(b);
  }
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4); h *= 60; }
    return [h, s, l];
  }
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  // night-mode friendly palette from a cover: c1 main accent, c2 second accent, c3 soft highlight
  function extract(url) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = function () {
        try {
          var N = 48, cv = document.createElement('canvas'); cv.width = cv.height = N; var g = cv.getContext('2d');
          g.drawImage(im, 0, 0, N, N); var px = g.getImageData(0, 0, N, N).data, bins = [];
          for (var i = 0; i < 24; i++) bins.push({ w: 0, s: 0, l: 0, x: 0, y: 0 });
          for (var p = 0; p < px.length; p += 4) {
            var hsl = rgb2hsl(px[p], px[p + 1], px[p + 2]); if (hsl[1] < .22 || hsl[2] < .12 || hsl[2] > .9) continue;
            var w = hsl[1] * (1 - Math.abs(hsl[2] - .5)), bn = bins[Math.floor(hsl[0] / 15) % 24], a = hsl[0] * Math.PI / 180;
            bn.w += w; bn.s += hsl[1] * w; bn.l += hsl[2] * w; bn.x += Math.cos(a) * w; bn.y += Math.sin(a) * w;
          }
          var tot = bins.reduce(function (t, b) { return t + b.w; }, 0);
          if (tot < 6) { res(null); return; }                       // black & white / grey cover: keep default colours
          var hue = function (b) { return (Math.atan2(b.y, b.x) * 180 / Math.PI + 360) % 360; };
          var sorted = bins.map(function (b, i) { return { b: b, i: i }; }).sort(function (a, c) { return c.b.w - a.b.w; });
          var top = sorted[0].b, h1 = hue(top), s1 = top.s / top.w;
          var dist = function (a, c) { var d = Math.abs(a - c) % 360; return d > 180 ? 360 - d : d; };
          var sec = null; for (var j = 1; j < sorted.length; j++) { var b2 = sorted[j].b; if (b2.w > tot * .06 && dist(hue(b2), h1) >= 40) { sec = b2; break; } }
          var h2 = sec ? hue(sec) : h1 + 38, s2 = sec ? sec.s / sec.w : s1;
          res({ c1: hsl2hex(h1, clamp(s1, .45, .72), .6), c2: hsl2hex(h2, clamp(s2, .45, .72), .62), c3: hsl2hex(h1 + 18, clamp(s1 * .8, .38, .6), .58), h1: Math.round(h1), h2: Math.round(h2), s1: +s1.toFixed(2), s2: +s2.toFixed(2) });
        } catch (e) { rej(e); }
      };
      im.onerror = rej; im.src = url;
    });
  }
  window.ahbSpExtract = extract;

  // ---------- recolouring the layout ----------
  var root = document.querySelector('.root');
  // which colours each scene recolours, and what each becomes (P = palette from the cover)
  var page = (location.pathname.split('/').pop() || '').replace('.html', '').replace('preview-', '');
  var H = function (P, k) { return P[k] == null ? null : P[k]; };
  var dk = function (src, s, l) { return function (P) { return P.h1 == null ? src : hsl2hex(P.h1, s, l); }; };
  var night = { '#d9894a': function (P) { return P.c1; }, '#e0566a': function (P) { return P.c2; }, '#c9a94e': function (P) { return P.c3; },
    // background paper, boxes and panels: a dark tint of the cover's main colour (stays night-mode dark)
    '#1b1c21': dk('#1b1c21', .26, .085), '#202127': dk('#202127', .22, .105), '#25262d': dk('#25262d', .2, .125),
    '#26272e': dk('#26272e', .2, .13), '#2c2d35': dk('#2c2d35', .18, .155) };
  var MAPS = {
    'live': night, 'just-chatting': night,
    'starting': { '#e6decf': function (P) { return hsl2hex(P.h1, .32, .87); }, '#d8cdb8': function (P) { return hsl2hex(P.h1, .3, .79); },
                  '#c9a97a': function (P) { return hsl2hex(P.h1, .38, .58); }, '#f28a1a': function (P) { return hsl2hex(P.h1, clamp(P.s1 + .2, .7, .9), .5); },
                  '#e8283e': function (P) { return hsl2hex(P.h2, clamp(P.s2 + .2, .7, .9), .5); } },
    'brb':      { '#1fa45a': function (P) { return hsl2hex(P.h1, clamp(P.s1, .5, .7), .38); }, '#178a4a': function (P) { return hsl2hex(P.h1, clamp(P.s1, .5, .7), .31); },
                  '#0e5e33': function (P) { return hsl2hex(P.h1, .65, .2); }, '#f2ff6b': function (P) { return hsl2hex(P.h2, .95, .72); },
                  '#ff2a48': function (P) { return hsl2hex(P.h2 + 150, .9, .58); },
                  '#0e281a': function (P) { return hsl2hex(P.h1, .5, .1); } },
    'ending':   { '#e8283e': function (P) { return hsl2hex(P.h1, clamp(P.s1 + .1, .6, .8), .48); }, '#c81d33': function (P) { return hsl2hex(P.h1, clamp(P.s1 + .1, .6, .8), .4); },
                  '#9e1022': function (P) { return hsl2hex(P.h1, .75, .28); }, '#ffe14d': function (P) { return hsl2hex(P.h2, .95, .68); },
                  '#28080e': function (P) { return hsl2hex(P.h1, .65, .09); } }
  };
  var MAP = MAPS[page] || night;
  var HEXES = Object.keys(MAP), RGBS = HEXES.map(function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
  var RX = new RegExp(HEXES.map(function (h) { return h; }).concat(RGBS.map(function (c) { return '(?:rgba?)\\(\\s*' + c[0] + ',\\s*' + c[1] + ',\\s*' + c[2] + '\\b'; })).join('|'), 'gi');
  var SKIP = '[data-chat],[data-np],.chatbox,#ahbAlert,#ahbGreet,#ahbLogo,#fxLane,#ahbSpChip';
  var SKIPSEL = /\.cm\b|chatbox|ahbAlert|ahbGreet|ahbLogo|fxLane|\.cbk|\.sk\b|ahbSp/;
  var recs = [], scanned = false;
  function rgbOf(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
  function srcHex(m) { var l = m.toLowerCase(); if (l[0] === '#') return l; var n = l.replace(/^rgba?\(/, '').split(',').map(function (x) { return parseInt(x, 10); });
    for (var i = 0; i < RGBS.length; i++) if (RGBS[i][0] === n[0] && RGBS[i][1] === n[1] && RGBS[i][2] === n[2]) return HEXES[i]; return null; }
  function fill(tpl, P) {
    return tpl.replace(RX, function (m) {
      var src = srcHex(m), hex = P ? MAP[src](P) : src; if (!hex) return m;
      if (m[0] === '#') return hex; var c = rgbOf(hex); return m.replace(/^(rgba?)\(.*$/i, '$1(') + c[0] + ', ' + c[1] + ', ' + c[2];
    });
  }
  var TR = 'color 1.2s ease, background-color 1.2s ease, border-color 1.2s ease, fill 1.2s ease, stroke 1.2s ease, stop-color 1.2s ease';
  function scanStyle(st, owner) {
    for (var i = 0; i < st.length; i++) { var pr = st[i], v = st.getPropertyValue(pr); RX.lastIndex = 0; if (v && RX.test(v)) recs.push({ st: st, p: pr, t: v, pri: st.getPropertyPriority(pr) }); }
    if (owner && !st.transition) st.transition = TR;
  }
  function scan() {
    if (!root || scanned) return; scanned = true;
    root.querySelectorAll('*').forEach(function (el) {
      if (el.closest(SKIP)) return;
      var had = recs.length; if (el.style && el.style.length) scanStyle(el.style, false);
      ['fill', 'stroke', 'stop-color'].forEach(function (a) { var v = el.getAttribute && el.getAttribute(a); RX.lastIndex = 0; if (v && RX.test(v)) recs.push({ st: el.style, p: a, t: v, pri: '' }); });
      if (recs.length > had && !el.style.transition) el.style.transition = TR;
    });
    for (var s = 0; s < document.styleSheets.length; s++) {
      var rules; try { rules = document.styleSheets[s].cssRules; } catch (e) { continue; }
      for (var r = 0; r < rules.length; r++) { var ru = rules[r]; if (!ru.selectorText || SKIPSEL.test(ru.selectorText)) continue;
        var had2 = recs.length; scanStyle(ru.style, false); if (recs.length > had2 && !ru.style.transition) ru.style.transition = TR; }
    }
  }
  var lastKey = '';
  function apply(P) {
    if (!root) return; scan(); if (P && P.h1 == null && MAP !== night) P = null; var key = P ? JSON.stringify(P) : 'def'; if (key === lastKey) return; lastKey = key;
    recs.forEach(function (r) { r.st.setProperty(r.p, fill(r.t, P), r.pri); });
  }
  function applyFrom(o) { apply(o && !o.idle && !o.err && o.pal ? o.pal : null); chip(o && o.err); }
  window.ahbSpApply = apply;

  // tiny reminder chip when the Spotify login has expired (shows 15s after the scene loads)
  var chipShown = false;
  function chip(err) {
    if (!root || !err || chipShown) return; chipShown = true;
    var c = document.createElement('div'); c.id = 'ahbSpChip';
    c.style.cssText = 'position:absolute;left:50%;bottom:6px;transform:translateX(-50%);z-index:60;font:600 15px system-ui,sans-serif;color:#ddd;background:rgba(20,20,24,.85);border:1px solid #444;border-radius:12px;padding:3px 12px;pointer-events:none';
    c.textContent = '♪ Spotify colours paused: reconnect on spotify.html'; root.appendChild(c); setTimeout(function () { c.remove(); }, 15000);
  }

  addEventListener('storage', function (e) { if (e.key === PAL) { try { applyFrom(JSON.parse(e.newValue)); } catch (x) {} } });

  // ---------- talking to Spotify (one scene at a time) ----------
  function publish(o) { o.t = Date.now(); try { localStorage.setItem(PAL, JSON.stringify(o)); } catch (e) {} applyFrom(o); if (window.ahbSpOnUpdate) try { window.ahbSpOnUpdate(o); } catch (e) {} }
  async function token(force) {
    var s = load(); if (!s || !s.r) return null;
    if (!force && s.a && s.x > Date.now() + 30000) return s.a;
    if (window.AHB_SP_CONNECT) return null;               // the connect page never refreshes: that would retire the key in your LIVE Studio links
    var r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.r, client_id: s.c }) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { if (j.error === 'invalid_grant' || j.error === 'invalid_client') { var n = load() || s; n.dead = 1; save(n); publish({ err: 'reconnect' }); } return null; }
    var n2 = load() || s; n2.a = j.access_token; n2.x = Date.now() + (j.expires_in || 3600) * 1000; if (j.refresh_token) n2.r = j.refresh_token; n2.dead = 0; save(n2);
    return n2.a;
  }
  async function poll() {
    var s = load(); if (!s || s.dead) return 60000;
    var t = await token(false); if (!t) return 60000;
    var r = await fetch('https://api.spotify.com/v1/me/player/currently-playing?additional_types=episode', { headers: { Authorization: 'Bearer ' + t } });
    if (r.status === 401) { await token(true); return 1500; }
    if (r.status === 429) { return (+r.headers.get('Retry-After') || 30) * 1000; }
    if (r.status === 204) { var p0 = readPal(); if (!p0 || !p0.idle) publish({ idle: 1 }); return 8000; }
    if (!r.ok) return 15000;
    var j = await r.json(), it = j && j.item;
    if (!it || !j.is_playing) { var p1 = readPal(); if (!p1 || !p1.idle) publish({ idle: 1 }); return 8000; }
    var cur = readPal(); if (cur && cur.id === it.id && !cur.idle) return 5000;
    var imgs = (it.album && it.album.images) || it.images || [], pick = imgs.filter(function (i) { return (i.width || 300) <= 320; })[0] || imgs[imgs.length - 1];
    var pal = null; if (pick && pick.url) { try { pal = await extract(pick.url); } catch (e) {} }
    publish({ id: it.id, name: it.name, artist: (it.artists || []).map(function (a) { return a.name; }).join(', '), img: pick && pick.url, pal: pal });
    return 5000;
  }
  async function loop() { for (;;) { var wait = 15000; try { wait = await poll(); } catch (e) {} await new Promise(function (r) { setTimeout(r, wait); }); } }
  function start() {
    applyFrom(readPal());
    if (navigator.locks && navigator.locks.request) navigator.locks.request('ahb-spotify-leader', function () { return loop(); });
    else { // fallback: a lease in localStorage
      var me = Math.random().toString(36).slice(2);
      setInterval(function () { var l = {}; try { l = JSON.parse(localStorage.getItem('ahb_sp_lease') || '{}'); } catch (e) {}
        if (!l.id || l.id === me || Date.now() - l.t > 20000) { localStorage.setItem('ahb_sp_lease', JSON.stringify({ id: me, t: Date.now() })); if (!window.__ahbSpRun) { window.__ahbSpRun = 1; loop(); } } }, 5000);
    }
  }
  if (document.readyState === 'complete') setTimeout(start, 800); else addEventListener('load', function () { setTimeout(start, 800); });
  window.ahbSpPollNow = poll;
})();
