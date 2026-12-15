/* ВЕЩЬ 1.76 — plus.js: графика (передний слой, туман, живой средний план, свет героя),
   стабильность на слабых телефонах (выгрузка тем, запоминание качества, динамическое
   разрешение), вибро-отклик, адаптивная музыка, праздничное оформление.
   Подключается после ui.js и до main.js. Всё в try/catch: сбой эффекта не ломает игру. */
(function () {
'use strict';
var R = window.Render, G = window.Game, S = window.Sound, U = window.Utils;
if (!R || !G || !S || !U) return;
window.PlusErr = [];
function err(e) { if (window.PlusErr.length < 20) window.PlusErr.push(String(e && e.stack || e)); }
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } return null; }
function en() { return !!(window.I18n && I18n.lang === 'en'); }
function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function mixA(h1, h2, t, a) { var x = U.hexToRgb(h1), y = U.hexToRgb(h2); return 'rgba(' + Math.round(x[0] + (y[0] - x[0]) * t) + ',' + Math.round(x[1] + (y[1] - x[1]) * t) + ',' + Math.round(x[2] + (y[2] - x[2]) * t) + ',' + a + ')'; }
function isDark(lv) { var c = U.hexToRgb(lv.pal.top || '#000000'); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 75; }
function mk(w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

/* ---------- 1. стабильность: выгрузка тем фона (держим не больше 3) ---------- */
var order = [], olt = R.loadTheme;
R.loadTheme = function (bg) {
    var self = this;
    return olt.call(this, bg).then(function (t) {
        var i = order.indexOf(bg); if (i >= 0) order.splice(i, 1); order.push(bg);
        for (var guard = 0; order.length > 3 && guard < 6; guard++) {
            var k = -1;
            for (var j = 0; j < order.length; j++) if (order[j] !== bg && self.themeCache[order[j]] !== self.theme) { k = j; break; }
            if (k < 0) break;
            delete self.themeCache[order[k]]; order.splice(k, 1);
        }
        return t;
    });
};

/* ---------- 2. качество: запоминание, ручной выбор, динамическое разрешение ---------- */
var LV = { hi: 0, mid: 1, low: 2 };
/* Динамическое разрешение в APK выключено: здесь своя схема dprCap + прогрев 8 с,
   а смена canvas.width прямо в момент просадки добавляет ещё один стоп-кадр.
   Для веб-сборки (Яндекс Игры, ВК) флаг можно поднять в true. */
var DYN = false;
function gfx() { return ls('vsh_gfx') || 'auto'; }
var ogq = G.guessQuality;
G.guessQuality = function () {
    var m = gfx(); if (LV[m] !== undefined) return LV[m];
    var s = parseInt(ls('vsh_gq'), 10); if (s >= 0 && s <= 2) return s;
    var base = ogq.call(this);
    if (!navigator.deviceMemory && (window.devicePixelRatio || 1) >= 2.5 && /Android/i.test(navigator.userAgent || '')) base = Math.max(base, 1);
    return base;
};
var oaq = G.applyQuality;
G.applyQuality = function () {
    if (DYN) { this.dynRes = 1; this._dynCool = 3; }
    oaq.call(this);
    if (gfx() === 'auto' && this.perf) ls('vsh_gq', String(this.perf.level));
};
var dyn = { acc: 0, n: 0, up: 0 }, opw = G.perfWatch;
G.perfWatch = function (dt) {
    if (gfx() !== 'auto') return;
    opw.call(this, dt);
    if (!DYN) return;
    dyn.acc += dt; dyn.n++;
    if (dyn.acc < 1) return;
    var fps = dyn.n / dyn.acc; dyn.acc = 0; dyn.n = 0;
    if (this._dynCool > 0) { this._dynCool--; return; }
    if (this.state !== 'playing') return;
    var d = this.dynRes || 1;
    if (fps < 50 && d > 0.7) { this.dynRes = Math.max(0.7, d - 0.08); dyn.up = 0; this._dynCool = 1; this.resize(); }
    else if (fps >= 58 && d < 1) { if (++dyn.up >= 4) { this.dynRes = Math.min(1, d + 0.04); dyn.up = 0; this._dynCool = 1; this.resize(); } }
    else dyn.up = 0;
};
var ors = G.resize;
G.resize = function () {
    ors.call(this);
    if (!DYN) return;
    var k = this.dynRes, c = this.canvas;
    if (k && k < 1 && c) {
        var nw = Math.max(2, Math.round(c.width * k)), nh = Math.max(2, Math.round(c.height * k));
        if (nw !== c.width) { c.width = nw; c.height = nh; }
        this.viewScale = c.width / this.W;
    }
};

/* ---------- 3. графика: передний слой, туман, живой средний план ---------- */
var cache = {};
var FGK = { meadow: 'meadow', forest: 'forest', swamp: 'swamp', mangrove: 'mangrove', candy: 'candy', rainbow: 'rainbow', palace: 'palace', desert: 'desert', ruins: 'ruins', mountain: 'mountain', ice: 'ice', night: 'night',
    cave: 'cave', lava: 'lava', factory: 'factory', cyber: 'cyber', city: 'city', space: 'space', reef: 'reef', deep: 'deep', ship: 'ship', fortress: 'fortress' };
var GOLD = ['#ffd34a', '#ff7ac8', '#ffffff', '#ff6a5a', '#7fd8ff'];
function poly(c, pts, col) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
function dot(c, x, y, rad, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, rad, 0, 6.283); c.fill(); }
function blade(c, x, h, w, ln, H) { c.beginPath(); c.moveTo(x - w, H); c.quadraticCurveTo(x - w * 0.3 + ln * 0.4, H - h * 0.6, x + ln, H - h); c.quadraticCurveTo(x + w * 0.3 + ln * 0.4, H - h * 0.6, x + w, H); c.fill(); }
function stem(c, x, h, ln, H, col, wd) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + ln * 0.3, H - h * 0.55, x + ln, H - h); c.stroke(); }
var DRAW = {
    meadow: function (c, r, W, H, P, body, A) { var i, x, h; c.fillStyle = body; for (i = 0; i < 55; i++) blade(c, r() * W, 20 + r() * 50, 3 + r() * 3, (r() - 0.5) * 24, H);
        for (i = 0; i < 20; i++) { x = r() * W; h = 40 + r() * 45; stem(c, x, h, (r() - 0.5) * 14, H, body, 2); var col = GOLD[i % 5]; for (var q = 0; q < 5; q++) dot(c, x + (r() - 0.5) * 14 + Math.cos(q * 1.256) * 6, H - h + Math.sin(q * 1.256) * 6, 4, col); dot(c, x, H - h, 3, '#5a3a10'); } },
    forest: function (c, r, W, H, P, body, A) { var i, x, h, j; for (i = 0; i < 16; i++) { x = r() * W; h = 50 + r() * 40; c.strokeStyle = body; c.lineWidth = 3; c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + 10, H - h, x + 36, H - h * 0.8); c.stroke();
            for (j = 1; j < 7; j++) { var t = j / 7, px = x + 36 * t * t + 10 * t * (1 - t) * 2, py = H - h * (t * 0.95); c.lineWidth = 2; c.beginPath(); c.moveTo(px, py); c.lineTo(px - 9, py + 8 - t * 6); c.moveTo(px, py); c.lineTo(px + 9, py + 8 - t * 6); c.stroke(); } }
        for (i = 0; i < 7; i++) { x = r() * W; h = 16 + r() * 16; c.fillStyle = body; c.fillRect(x - 3, H - h, 6, h); c.fillStyle = A; c.beginPath(); c.ellipse(x, H - h, 15, 10, 0, Math.PI, 0); c.fill(); dot(c, x - 5, H - h - 4, 2, '#fff'); dot(c, x + 5, H - h - 6, 2, '#fff'); } },
    swamp: function (c, r, W, H, P, body, A) { var i, x, h; for (i = 0; i < 50; i++) { x = r() * W; h = 45 + r() * 55; stem(c, x, h, (r() - 0.5) * 16, H, body, 2.5); if (i % 3 === 0) { c.fillStyle = '#4a3220'; c.beginPath(); c.ellipse(x + (r() - 0.5) * 6, H - h + 6, 4, 11, 0, 0, 6.283); c.fill(); } }
        c.fillStyle = body; for (i = 0; i < 6; i++) { x = r() * W; c.beginPath(); c.ellipse(x, H - 3, 20, 5, 0, 0, 6.283); c.fill(); } },
    mangrove: function (c, r, W, H, P, body, A) { var i, x, w, h; c.strokeStyle = body; c.lineCap = 'round'; for (i = 0; i < 20; i++) { x = r() * W; w = 25 + r() * 40; h = 40 + r() * 55; c.lineWidth = 3 + r() * 4; c.beginPath(); c.moveTo(x - w, H); c.bezierCurveTo(x - w, H - h * 1.4, x + w, H - h * 1.4, x + w, H); c.stroke(); if (i % 2) { c.lineWidth = 2; c.beginPath(); c.moveTo(x, H - h * 1.05); c.lineTo(x + (r() - 0.5) * 10, H); c.stroke(); } } },
    candy: function (c, r, W, H, P, body, A) { var i, x, h, col; for (i = 0; i < 14; i++) { x = r() * W; h = 45 + r() * 45; col = GOLD[i % 5];
            if (i % 2) { c.strokeStyle = '#f4ecff'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, H); c.lineTo(x, H - h); c.stroke(); dot(c, x, H - h - 12, 13, col); dot(c, x, H - h - 12, 8, '#ffffff'); dot(c, x, H - h - 12, 4, col); }
            else { c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.beginPath(); c.moveTo(x, H); c.lineTo(x, H - h); c.arc(x + 12, H - h, 12, Math.PI, 0); c.stroke(); c.strokeStyle = '#ff4a5a'; c.setLineDash([6, 8]); c.stroke(); c.setLineDash([]); } } },
    rainbow: function (c, r, W, H, P, body, A) { var i, x, h, cl = ['#ff5a7a', '#ffb04a', '#ffe14a', '#5fe08a', '#58b4ff', '#b08aff']; for (i = 0; i < 28; i++) { x = r() * W; h = 14 + r() * 40; poly(c, [[x - 9, H], [x, H - h], [x + 9, H]], cl[i % 6]); dot(c, x, H - h, 3, '#fff'); } },
    palace: function (c, r, W, H, P, body, A) { var i, x, h, w; for (i = 0; i < 24; i++) { x = r() * W; h = 30 + r() * 65; w = 6 + r() * 9; poly(c, [[x - w, H], [x - w * 0.5, H - h * 0.7], [x, H - h], [x + w * 0.5, H - h * 0.7], [x + w, H]], i % 3 ? body : mixA(A, '#ffffff', 0.2, 0.8)); } },
    desert: function (c, r, W, H, P, body, A) { var i, x, h; c.fillStyle = body; for (i = 0; i < 7; i++) { x = r() * W; h = 50 + r() * 45; c.fillRect(x - 6, H - h, 12, h); c.beginPath(); c.arc(x, H - h, 6, Math.PI, 0); c.fill(); c.fillRect(x - 20, H - h * 0.6, 8, 5); c.fillRect(x - 20, H - h * 0.6 - 22, 6, 27); c.fillRect(x + 12, H - h * 0.45, 8, 5); c.fillRect(x + 14, H - h * 0.45 - 18, 6, 23); }
        for (i = 0; i < 18; i++) { x = r() * W; for (var j = 0; j < 4; j++) { stem(c, x, 18 + r() * 14, (j - 1.5) * 8, H, body, 2); } } },
    ruins: function (c, r, W, H, P, body, A) { var i, x, h; c.fillStyle = body; for (i = 0; i < 7; i++) { x = r() * W; h = 40 + r() * 55; c.fillRect(x - 9, H - h, 18, h); poly(c, [[x - 11, H - h], [x - 4, H - h - 9], [x + 2, H - h - 3], [x + 11, H - h - 11], [x + 11, H - h]], body); c.fillRect(x - 13, H - 7, 26, 7); }
        for (i = 0; i < 30; i++) blade(c, r() * W, 14 + r() * 24, 3, (r() - 0.5) * 12, H); },
    mountain: function (c, r, W, H, P, body, A) { var i, x, h; for (i = 0; i < 12; i++) { x = r() * W; h = 40 + r() * 55; for (var j = 0; j < 3; j++) poly(c, [[x - 18 + j * 4, H - h * (0.18 + j * 0.28)], [x, H - h * (0.5 + j * 0.28)], [x + 18 - j * 4, H - h * (0.18 + j * 0.28)]], body); c.fillStyle = body; c.fillRect(x - 3, H - h * 0.2, 6, h * 0.2); }
        for (i = 0; i < 12; i++) { x = r() * W; poly(c, [[x - 16, H], [x - 8, H - 18], [x + 6, H - 22], [x + 18, H]], body); } },
    ice: function (c, r, W, H, P, body, A) { var i, x, h, w; for (i = 0; i < 20; i++) { x = r() * W; h = 25 + r() * 70; w = 6 + r() * 9; poly(c, [[x - w, H], [x - 2, H - h], [x + 3, H - h * 0.8], [x + w, H]], 'rgba(170,225,255,0.85)'); poly(c, [[x - w * 0.3, H], [x - 2, H - h], [x + 1, H]], 'rgba(255,255,255,0.7)'); }
        c.fillStyle = 'rgba(240,248,255,0.95)'; for (i = 0; i < 14; i++) { c.beginPath(); c.ellipse(r() * W, H, 26 + r() * 30, 9 + r() * 7, 0, Math.PI, 0); c.fill(); } },
    night: function (c, r, W, H, P, body, A) { var i, x, h, j; c.strokeStyle = body; c.lineCap = 'round'; for (i = 0; i < 11; i++) { x = r() * W; h = 55 + r() * 50; c.lineWidth = 3; c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + 8, H - h * 0.5, x + (r() - 0.5) * 20, H - h); c.stroke(); c.lineWidth = 1.8; for (j = 0; j < 3; j++) { var by = H - h * (0.35 + j * 0.2); c.beginPath(); c.moveTo(x + 3, by); c.lineTo(x + 20 + r() * 14, by - 12 - r() * 8); c.stroke(); } }
        for (i = 0; i < 14; i++) dot(c, r() * W, H - 10 - r() * 80, 2.5, mixA(P.glow || '#fff7a0', '#ffffff', 0.5, 0.9)); },
    cave: function (c, r, W, H, P, body, A) { var i, x, h, w; c.fillStyle = body; for (i = 0; i < 26; i++) { x = r() * W; h = 14 + r() * 62; w = 8 + r() * 14; poly(c, [[x - w, H], [x + (r() - 0.5) * 6, H - h], [x + w, H]], body); }
        for (i = 0; i < 10; i++) { x = r() * W; h = 10 + r() * 12; c.fillStyle = body; c.fillRect(x - 2, H - h, 4, h); dot(c, x, H - h, 9, mixA(A, '#ffffff', 0.1, 0.25)); dot(c, x, H - h, 5, mixA(A, '#ffffff', 0.4, 0.95)); } },
    lava: function (c, r, W, H, P, body, A) { var i, x, h, w, g; for (i = 0; i < 22; i++) { x = r() * W; h = 25 + r() * 70; w = 8 + r() * 12; poly(c, [[x - w, H], [x + (r() - 0.5) * 8, H - h], [x + w, H]], body); g = c.createRadialGradient(x, H - h, 0, x, H - h, 14); g.addColorStop(0, 'rgba(255,170,60,0.9)'); g.addColorStop(1, 'rgba(255,90,20,0)'); c.fillStyle = g; c.fillRect(x - 14, H - h - 14, 28, 28); }
        for (i = 0; i < 24; i++) dot(c, r() * W, H - 8 - r() * 90, 1.8, 'rgba(255,190,90,0.85)'); },
    factory: function (c, r, W, H, P, body, A) { var i, x, h, j; c.fillStyle = body; for (i = 0; i < 9; i++) { x = r() * W; h = 40 + r() * 60; c.fillRect(x - 6, H - h, 12, h); for (j = 1; j < 4; j++) c.fillRect(x - 9, H - h * j / 4, 18, 5); c.fillRect(x - 6, H - h - 6, 28, 8); }
        for (i = 0; i < 6; i++) { x = r() * W; var rd = 14 + r() * 12; dot(c, x, H - 4, rd, body); for (j = 0; j < 8; j++) { var an = j * 0.785; c.fillRect(x + Math.cos(an) * rd - 3, H - 4 + Math.sin(an) * rd - 3, 6, 6); } c.fillStyle = body; } },
    cyber: function (c, r, W, H, P, body, A) { var i, x, h; for (i = 0; i < 18; i++) { x = r() * W; h = 30 + r() * 70; c.fillStyle = body; c.fillRect(x - 2, H - h, 4, h); c.fillRect(x - 9, H - h * 0.6, 18, 3); dot(c, x, H - h, 7, mixA(A, '#ffffff', 0.2, 0.3)); dot(c, x, H - h, 3, mixA(A, '#ffffff', 0.5, 1)); c.fillStyle = mixA(P.glow || A, '#ffffff', 0.2, 0.6); c.fillRect(x - 1, H - 6, 2, 6); } },
    city: function (c, r, W, H, P, body, A) { var i, x, h, w, j, k; for (i = 0; i < 14; i++) { x = r() * W; h = 30 + r() * 65; w = 22 + r() * 26; c.fillStyle = body; c.fillRect(x, H - h, w, h); c.fillRect(x + w * 0.4, H - h - 8, 3, 8); c.fillStyle = 'rgba(255,214,120,0.9)'; for (j = 0; j < 4; j++) for (k = 0; k < 3; k++) if (r() > 0.45) c.fillRect(x + 4 + k * (w - 8) / 3, H - h + 6 + j * 14, 5, 6); } },
    space: function (c, r, W, H, P, body, A) { var i, x, rd, j; for (i = 0; i < 12; i++) { x = r() * W; rd = 10 + r() * 24; c.fillStyle = body; c.beginPath(); for (j = 0; j < 9; j++) { var an = j * 0.698, rr = rd * (0.75 + r() * 0.3); c[j ? 'lineTo' : 'moveTo'](x + Math.cos(an) * rr, H - 6 + Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); dot(c, x - rd * 0.3, H - 8, rd * 0.18, 'rgba(255,255,255,0.12)'); }
        for (i = 0; i < 18; i++) { x = r() * W; poly(c, [[x, H - 40 - r() * 50], [x + 2, H - 44 - r() * 50], [x, H - 48 - r() * 50], [x - 2, H - 44 - r() * 50]], 'rgba(255,255,255,0.8)'); } },
    reef: function (c, r, W, H, P, body, A) { var i, x, h, j, col = ['#ff6a8a', '#ffb04a', '#ff8ad8', '#7fe0c0']; for (i = 0; i < 12; i++) { x = r() * W; h = 35 + r() * 55; c.strokeStyle = col[i % 4]; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, H); c.lineTo(x, H - h * 0.5); c.stroke(); for (j = -1; j <= 1; j += 2) { c.beginPath(); c.moveTo(x, H - h * 0.5); c.lineTo(x + j * 14, H - h); c.stroke(); c.beginPath(); c.moveTo(x + j * 7, H - h * 0.72); c.lineTo(x + j * 22, H - h * 0.85); c.stroke(); } }
        for (i = 0; i < 10; i++) { x = r() * W; dot(c, x, H - 10, 11, col[(i + 2) % 4]); dot(c, x, H - 10, 5, 'rgba(255,255,255,0.7)'); } },
    deep: function (c, r, W, H, P, body, A) { var i, x, h, s; c.strokeStyle = body; c.lineCap = 'round'; for (i = 0; i < 22; i++) { x = r() * W; h = 45 + r() * 60; c.lineWidth = 3 + r() * 3; c.beginPath(); c.moveTo(x, H); for (s = 1; s <= 7; s++) c.lineTo(x + Math.sin(s * 0.9 + i) * 11, H - h * s / 7); c.stroke(); }
        for (i = 0; i < 6; i++) { x = r() * W; var gy = H - 50 - r() * 40, g = c.createRadialGradient(x, gy, 0, x, gy, 18); g.addColorStop(0, mixA(A, '#ffffff', 0.5, 0.8)); g.addColorStop(1, mixA(A, '#ffffff', 0.5, 0)); c.fillStyle = g; c.fillRect(x - 18, gy - 18, 36, 36); } },
    ship: function (c, r, W, H, P, body, A) { var i, x, h; for (i = 0; i < 9; i++) { x = r() * W; h = 26 + r() * 20; c.fillStyle = body; c.beginPath(); c.ellipse(x, H - h / 2, 15, h / 2, 0, 0, 6.283); c.fill(); c.strokeStyle = 'rgba(210,170,100,0.7)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 14, H - h * 0.75); c.lineTo(x + 14, H - h * 0.75); c.moveTo(x - 14, H - h * 0.25); c.lineTo(x + 14, H - h * 0.25); c.stroke(); }
        c.strokeStyle = body; c.lineWidth = 3; for (i = 0; i < 6; i++) { x = r() * W; c.beginPath(); c.moveTo(x, H); c.lineTo(x, H - 70 - r() * 30); c.stroke(); c.beginPath(); c.moveTo(x, H - 60); c.quadraticCurveTo(x + 30, H - 40, x + 60, H - 62); c.stroke(); } },
    fortress: function (c, r, W, H, P, body, A) { var i, x, w, h, j; c.fillStyle = body; for (i = 0; i < 8; i++) { x = r() * W; w = 50 + r() * 50; h = 30 + r() * 28; c.fillRect(x, H - h, w, h); for (j = 0; j < w / 14; j++) c.fillRect(x + j * 14, H - h - 9, 8, 9); }
        for (i = 0; i < 5; i++) { x = r() * W; c.fillRect(x, H - 95, 3, 95); poly(c, [[x + 3, H - 95], [x + 28, H - 86], [x + 3, H - 77]], GOLD[i % 3 === 0 ? 3 : 0]); } },
    ny: function (c, r, W, H, P, body, A) { var i, x, h, j, col = ['#ff4a4a', '#ffd34a', '#5fe36b', '#58b4ff'];
        for (i = 0; i < 9; i++) { x = r() * W; h = 70 + r() * 28; for (j = 0; j < 3; j++) { var ty = H - 12 - j * (h * 0.27), wd = 30 - j * 8; poly(c, [[x - wd, ty], [x, ty - h * 0.42], [x + wd, ty]], '#0f3a22'); poly(c, [[x - wd * 0.7, ty - 4], [x, ty - h * 0.42], [x - wd * 0.2, ty - h * 0.3]], 'rgba(255,255,255,0.9)'); dot(c, x + (r() - 0.5) * wd, ty - 6, 2.4, col[(i + j) % 4]); } c.fillStyle = '#4a2a14'; c.fillRect(x - 4, H - 12, 8, 12); poly(c, [[x, H - h - 6], [x + 4, H - h + 2], [x - 4, H - h + 2]], '#ffd34a'); }
        for (i = 0; i < 8; i++) { x = r() * W; var bw = 22 + r() * 12, bh = 18 + r() * 12; c.fillStyle = col[i % 4]; c.fillRect(x, H - bh, bw, bh); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(x + bw / 2 - 2, H - bh, 4, bh); c.fillRect(x, H - bh / 2 - 2, bw, 4); dot(c, x + bw / 2 - 5, H - bh - 3, 3, 'rgba(255,255,255,0.9)'); dot(c, x + bw / 2 + 5, H - bh - 3, 3, 'rgba(255,255,255,0.9)'); }
        c.fillStyle = 'rgba(245,250,255,0.97)'; for (i = 0; i < 16; i++) { c.beginPath(); c.ellipse(r() * W, H, 30 + r() * 34, 10 + r() * 8, 0, Math.PI, 0); c.fill(); } }
};
function build(lv) {
    var P = lv.pal, key = (lv.ny ? 'ny' : lv.theme) + '|' + P.top + '|' + P.soil + '|' + (P.acc || '');
    if (cache[key]) return cache[key];
    var k = lv.ny ? 'ny' : (FGK[lv.theme] || 'meadow'), r = rng(hash(key)), W = 1200, H = 110, cv = mk(W, H), c = cv.getContext('2d'), i, x, h, w, B = { fg: cv, top: null };
    var body = mixA(P.soil || '#222222', '#000000', 0.55, 1), A = P.acc || '#ffd34a';
    c.lineCap = 'round'; c.fillStyle = body; c.strokeStyle = body;
    DRAW[k](c, r, W, H, P, body, A);
    if (lv.ny || /ice|cave|ruins|factory|lava|fortress|mountain/.test(lv.theme)) {
        B.top = mk(W, 70); var t = B.top.getContext('2d'); t.fillStyle = lv.ny ? 'rgba(235,245,255,0.95)' : body;
        for (i = 0; i < 22; i++) { x = r() * W; h = 14 + r() * 46; w = 8 + r() * 14; t.beginPath(); t.moveTo(x - w, 0); t.lineTo(x + (r() - 0.5) * 6, h); t.lineTo(x + w, 0); t.closePath(); t.fill(); }
    }
    B.fog = mk(4, 128); var f = B.fog.getContext('2d'), fg = f.createLinearGradient(0, 0, 0, 128);
    fg.addColorStop(0, mixA(P.hor || '#88aacc', '#ffffff', 0.3, 0)); fg.addColorStop(1, mixA(P.hor || '#88aacc', '#ffffff', 0.3, 0.6));
    f.fillStyle = fg; f.fillRect(0, 0, 4, 128);
    return (cache[key] = B);
}

/* живой средний план: птицы, рыбы, дроны, метеоры — позиция считается от времени, без состояния */
function lifeKind(th) { return /reef|deep|ship|city|mangrove/.test(th) ? 'fish' : th === 'space' ? 'meteor' : th === 'cyber' ? 'drone' : /meadow|forest|mountain|desert|ruins|palace|fortress|candy|rainbow|ice/.test(th) ? 'bird' : null; }
function life(c, g, lv, rn) {
    var kd = lifeKind(lv.theme); if (!kd || rn.lowFx2) return;
    var n = kd === 'meteor' ? 2 : kd === 'drone' ? 3 : (rn.lowFx ? 3 : 5), t = g.clock, sx = g.scrollX || 0, dk = isDark(lv), i, r, x, y, a, ph;
    c.save(); c.lineCap = 'round';
    for (i = 0; i < n; i++) {
        r = rng(i * 7919 + 13); ph = r() * 6.28; var sp = 14 + r() * 22, y0 = 50 + r() * 140, sz = 0.7 + r() * 0.6;
        x = (((r() * 1100 + t * sp - sx * 0.18) % 1100) + 1100) % 1100 - 150;
        if (kd === 'bird') {
            y = y0 + Math.sin(t * 0.8 + ph) * 12; a = Math.sin(t * 7 + ph) * 7 * sz;
            c.strokeStyle = dk ? 'rgba(190,205,255,0.5)' : 'rgba(30,40,70,0.55)'; c.lineWidth = 2;
            c.beginPath(); c.moveTo(x - 9 * sz, y + a); c.quadraticCurveTo(x - 4 * sz, y - 3 * sz, x, y); c.quadraticCurveTo(x + 4 * sz, y - 3 * sz, x + 9 * sz, y + a); c.stroke();
        } else if (kd === 'fish') {
            y = 100 + r() * 190 + Math.sin(t * 1.2 + ph) * 8; x = ((((r() * 1100 - t * sp * 1.4 - sx * 0.22) % 1100) + 1100) % 1100) - 150;
            c.fillStyle = 'rgba(255,205,140,0.42)'; c.beginPath(); c.ellipse(x, y, 11 * sz, 5 * sz, 0, 0, 6.283); c.fill();
            c.beginPath(); c.moveTo(x + 9 * sz, y); c.lineTo(x + 17 * sz, y - 5 * sz + Math.sin(t * 9 + ph) * 2); c.lineTo(x + 17 * sz, y + 5 * sz); c.closePath(); c.fill();
        } else if (kd === 'drone') {
            y = 70 + r() * 110 + Math.sin(t + ph) * 6; c.fillStyle = 'rgba(10,15,40,0.7)'; c.fillRect(x - 6, y - 2, 12, 4);
            if (!rn.lowFx && Math.floor(t * 2 + ph) % 2) { c.globalCompositeOperation = 'lighter'; c.drawImage(rn.glowSprite('#ff4060'), x - 8, y - 8, 16, 16); c.globalCompositeOperation = 'source-over'; }
        } else {
            var p = (t * 0.17 + r()) % 1; if (p > 0.14) continue;
            var mx = 120 + r() * 600 - p * 260, my = 30 + r() * 120 + p * 130;
            c.strokeStyle = 'rgba(255,255,255,' + (0.8 - p * 5) + ')'; c.lineWidth = 2; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + 56, my - 28); c.stroke();
        }
    }
    c.restore();
}

var odb = R.drawBackground;
R.drawBackground = function (c, g, lv) {
    odb.call(this, c, g, lv);
    try {
        if (!lv || !lv.pal) return;
        var B = build(lv);
        c.save(); c.globalAlpha = this.lowFx2 ? 0.25 : 0.45; c.drawImage(B.fog, 0, GD.GROUND_Y - 150, g.W, 162); c.restore();
        life(c, g, lv, this);
    } catch (e) { err(e); }
};

/* праздник: 1 декабря – 14 января (ls vsh_fest=1 включает принудительно); на новогодних уровнях — всегда */
var dtn = new Date(), FEST = dtn.getMonth() === 11 || (dtn.getMonth() === 0 && dtn.getDate() <= 14) || ls('vsh_fest') === '1';
var GARL = null, BULB = ['#ff4a4a', '#ffd34a', '#5fe36b', '#58b4ff'];
function bulb(k, j) { var u = (j + 0.5) / 9; return { x: k * 270 + u * 270, y: 8 + 20 * Math.sin(Math.PI * u), c: BULB[(k + j) % 4] }; }
function snow(c, g, rn) {
    if (g.level.pal.fx === 'snow' || rn.lowFx2) return;
    var t = g.clock, i, j; c.fillStyle = 'rgba(255,255,255,0.8)';
    for (i = 0, j = rn.lowFx ? 8 : 16; i < j; i++) { var fx = (((i * 137 + t * 14 * (0.5 + (i % 3) * 0.3) - (g.scrollX || 0) * 0.25) % 840) + 840) % 840 - 20, fy = ((i * 53 + t * (28 + (i % 4) * 12)) % 470) - 10; c.fillRect(fx, fy, 2 + i % 2, 2 + i % 2); }
}
/* гирлянда: после HUD, чтобы не пряталась под панелями; без HUD (превью) — у самого края */
function garland(c, g, rn) {
    var t = g.clock, i, j, oy = g.noHud ? 2 : 60;
    if (!GARL) {
        GARL = mk(800, 40); var q = GARL.getContext('2d'); q.strokeStyle = '#17301d'; q.lineWidth = 2.5;
        for (i = 0; i < 3; i++) { q.beginPath(); for (j = 0; j <= 18; j++) { var u = j / 18; q[j ? 'lineTo' : 'moveTo'](i * 270 + u * 270, 8 + 20 * Math.sin(Math.PI * u)); } q.stroke(); }
        for (i = 0; i < 3; i++) for (j = 0; j < 9; j++) { var b = bulb(i, j); q.fillStyle = b.c; q.globalAlpha = 0.55; q.beginPath(); q.arc(b.x, b.y + 4, 4, 0, 6.283); q.fill(); }
    }
    c.drawImage(GARL, 0, oy, 800, 40);
    if (!rn.lowFx) {
        c.save(); c.globalCompositeOperation = 'lighter';
        for (i = 0; i < 3; i++) for (j = 0; j < 9; j++) if ((i + j + Math.floor(t * 1.6)) % 3) { var b2 = bulb(i, j); c.drawImage(rn.glowSprite(b2.c), b2.x - 10, oy + b2.y - 6, 20, 20); }
        c.restore();
    }
}
var ohd = R.drawHUD;
R.drawHUD = function (c, g, lv) {
    ohd.call(this, c, g, lv);
    try { if ((FEST || (lv && lv.ny)) && !g.endless) garland(c, g, this); } catch (e) { err(e); }
};

var oda = R.drawAmbient;
R.drawAmbient = function (c, g) {
    oda.call(this, c, g);
    try {
        var lv = g.level; if (!lv || !lv.pal) return;
        var B = build(lv), H = g.H, sx = g.scrollX || 0, off, p = g.player;
        off = -((sx * 1.45) % 1200); c.drawImage(B.fg, off, H - 110, 1200, 110); if (off + 1200 < g.W) c.drawImage(B.fg, off + 1200, H - 110, 1200, 110);
        if (B.top) { off = -((sx * 1.2) % 1200); c.drawImage(B.top, off, 0, 1200, 70); if (off + 1200 < g.W) c.drawImage(B.top, off + 1200, 0, 1200, 70); }
        if (!this.lowFx && p && !p.dead && isDark(lv)) {
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.2 + 0.05 * Math.sin(g.clock * 3);
            c.drawImage(this.glowSprite(lv.pal.glow || '#ffffff'), p.x - 115, p.y - (g.camY || 0) - 135, 230, 230); c.restore();
        }
        if (FEST || lv.ny) snow(c, g, this);
    } catch (e) { err(e); }
};

/* ---------- 4. вибро-отклик (Android) ---------- */
/* В APK вибратор доступен только через AndroidBridge (navigator.vibrate в WebView
   есть не всегда), в браузере — обычный navigator.vibrate. Настройка живёт в сейве. */
function bridge() { try { return window.AndroidBridge || null; } catch (e) { return null; } }
function vibOn() {
    if (bridge()) { try { var sd = window.Save.get(); return !(sd.settings && sd.settings.vibro === 0); } catch (e) { } }
    return ls('vsh_vib') !== '0';
}
function vib(p) {
    if (!vibOn()) return;
    var b = bridge();
    if (b) { try { b.vibrate(Array.isArray(p) ? p.join(',') : String(p)); } catch (e) { } return; }
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { }
}
var od = G.die;
G.die = function () { var was = this.player && this.player.dead, r = od.apply(this, arguments); if (!was && this.player && this.player.dead) vib([40, 30, 80]); return r; };
var oac = G.addCombo;
G.addCombo = function () { var b = this.multiplier(), r = oac.apply(this, arguments); if (this.multiplier() > b) vib(18); return r; };
var olc = G.onLevelComplete;
G.onLevelComplete = function () { vib([25, 40, 25, 40, 110]); return olc.apply(this, arguments); };

/* ---------- 5. адаптивная музыка: слои добавляются по мере роста комбо ---------- */
function tier() {
    if (G.state !== 'playing' || !G.player || G.player.dead) return 0;
    var cb = G.combo || 0, t = cb >= 22 ? 3 : cb >= 10 ? 2 : cb >= 5 ? 1 : 0;
    return R.lowFx2 && t > 2 ? 2 : t;
}
var oss = S._scheduleStep;
S._scheduleStep = function (step, delay, sx) {
    oss.call(this, step, delay, sx);
    try {
        var T = tier(); if (!T) return;
        var st = this._style || {}, s = step % 16, bar = Math.floor(step / 16) % 4, bus = this.musicBus, hv = st.hatVol || 0.05;
        if (delay < 0) delay = 0;
        if (s % 2 === 1) this._noiseHit(0.03, hv * 0.7, delay, 9000, bus);
        if (T >= 2) { var sc = st.scale || [0, 2, 4, 5, 7, 9, 11], f = this._scaleNote(st.root || 220, [0, 2, 4, 2][s % 4] + (bar % 2 ? 1 : 0) + 7, sc); this._note(f, sx * 0.8, 'triangle', (st.melVol || 0.08) * 0.5, delay, bus, { lp: 4500 }); }
        if (T >= 3) {
            if (s % 4 === 2 && this._cfg && this._cfg.bass) this._note(this._cfg.bass[0] * 2, sx * 1.2, 'sawtooth', (st.bassVol || 0.2) * 0.35, delay, bus, { lp: 1200 });
            if (s === 0 || s === 8) this._noiseHit(0.25, hv * 1.2, delay, 5000, bus);
        }
    } catch (e) { err(e); }
};

/* ---------- 6. настройки: вибро и графика ---------- */
function ui() {
    var ps = document.getElementById('premium-switch'); if (!ps || document.getElementById('gfx-btn')) return;
    var nat = !!bridge();
    var box = document.createElement('div');
    box.innerHTML = '<label class="switch" id="vib-switch"><input type="checkbox" id="vib-toggle"><i class="switch-knob"></i><span id="vib-label"></span></label>' +
        '<button class="btn btn-dark" id="gfx-btn" style="margin-top:8px;width:100%"></button>';
    ps.parentNode.insertBefore(box, ps.nextSibling);
    var vt = document.getElementById('vib-toggle'), gb = document.getElementById('gfx-btn');
    var NAMES = { auto: ['Авто', 'Auto'], hi: ['Высокая', 'High'], mid: ['Средняя', 'Medium'], low: ['Низкая', 'Low'] };
    /* В APK состояние вибрации живёт в сейве (его читает android.js при buzz),
       в браузере — в localStorage. Пишем в оба места, чтобы настройка не терялась. */
    function vibRead() {
        if (nat) { try { var sd = window.Save.get(); return !(sd.settings && sd.settings.vibro === 0); } catch (e) { return true; } }
        return ls('vsh_vib') !== '0';
    }
    function vibWrite(on) {
        ls('vsh_vib', on ? '1' : '0');
        if (!nat) return;
        try { var sd = window.Save.get(); if (!sd.settings) sd.settings = {}; sd.settings.vibro = on ? 1 : 0; window.Save.commit(); } catch (e) { err(e); }
    }
    function refresh() {
        vt.checked = vibRead();
        document.getElementById('vib-label').textContent = en() ? 'Vibration' : 'Вибро-отклик';
        gb.textContent = (en() ? 'Graphics: ' : 'Графика: ') + NAMES[gfx()][en() ? 1 : 0];
    }
    vt.addEventListener('change', function () { vibWrite(vt.checked); if (vt.checked) vib(30); });
    gb.addEventListener('click', function () {
        var seq = ['auto', 'hi', 'mid', 'low'], m = seq[(seq.indexOf(gfx()) + 1) % 4];
        ls('vsh_gfx', m === 'auto' ? null : m); if (m === 'auto') ls('vsh_gq', null);
        if (G.perf) { if (LV[m] !== undefined) G.perf.level = LV[m]; G.perf.cool = 2; G.applyQuality(); }
        refresh();
    });
    var sb = document.getElementById('settings-btn'); if (sb) sb.addEventListener('click', refresh);
    refresh();
}
try { ui(); } catch (e) { err(e); }
})();
