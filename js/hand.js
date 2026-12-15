/* ВЕЩЬ — герой: мультяшная кисть руки (в духе Вещи из «Семейки Аддамс»).
   Идёт на кончиках пальцев (двухзвенная IK-походка), 24 материала скинов, манжета, аксессуары.
   Единицы — «пиксели игры»: начало координат — точка касания земли под центром ладони. */
(function () {
'use strict';

var TAU = Math.PI * 2;
function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rngOf(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

/* shadowBlur — самая дорогая операция canvas на слабых GPU/софт-растеризации
   (а рука рисуется дважды за кадр). На «лёгком» качестве тень просто не включаем:
   остаётся плоская заливка тем же цветом. */
function glowShadow(c, color, blur) {
    if (window.Render && Render.lowFx) return;
    c.shadowColor = color; c.shadowBlur = blur;
}

/* --- анатомия: пальцы-ножки (спереди назад). Координаты — от центра ладони --- */
var LEGS = [
    { n: 'index',  hx: 14, hy: 5,   L1: 15, L2: 13, r: 5.3, ph: 0.00, sx: 25, bend: 1,  near: true },
    { n: 'middle', hx: 7,  hy: 9.5, L1: 16, L2: 14, r: 5.5, ph: 0.50, sx: 12, bend: 1,  near: true },
    { n: 'ring',   hx: 0,  hy: 9.5, L1: 15, L2: 12, r: 5.1, ph: 0.25, sx: -3, bend: -1, near: false },
    { n: 'thumb',  hx: -6, hy: 5,   L1: 12, L2: 10, r: 5.4, ph: 0.75, sx: 3,  bend: 1,  near: true, thumb: true }
];
var PALM_Y = -28;   // высота центра ладони над землёй

/* двухзвенная IK: возвращает коленный сустав */
function ik(bx, by, tx, ty, L1, L2, bend, biasUp) {
    var dx = tx - bx, dy = ty - by, d = Math.sqrt(dx * dx + dy * dy);
    var maxd = L1 + L2 - 0.05, mind = Math.abs(L1 - L2) + 0.5;
    if (d > maxd) { tx = bx + dx / d * maxd; ty = by + dy / d * maxd; d = maxd; dx = tx - bx; dy = ty - by; }
    if (d < mind) d = mind;
    var a = Math.atan2(dy, dx);
    var c = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    var A = Math.acos(c);
    var k1 = { x: bx + Math.cos(a + A) * L1, y: by + Math.sin(a + A) * L1 };
    var k2 = { x: bx + Math.cos(a - A) * L1, y: by + Math.sin(a - A) * L1 };
    // колено всегда «горбом вверх»; при равенстве — в сторону bend
    var s1 = -k1.y + bend * k1.x * 0.35, s2 = -k2.y + bend * k2.x * 0.35;
    return { knee: s1 >= s2 ? k1 : k2, tip: { x: tx, y: ty } };
}

/* капсула с двумя радиусами (касательные к окружностям) */
function capsule(c, x0, y0, r0, x1, y1, r1) {
    var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy);
    c.beginPath();
    if (d < 0.01) { c.arc(x0, y0, Math.max(r0, r1), 0, TAU); return; }
    var a = Math.atan2(dy, dx), f = Math.acos(clamp((r0 - r1) / d, -1, 1));
    c.arc(x0, y0, r0, a + f, a - f + TAU, false);
    c.arc(x1, y1, r1, a - f, a + f, false);
    c.closePath();
}
function palmPath(c) {
    c.beginPath();
    c.moveTo(-15, -4);
    c.bezierCurveTo(-15, -11.5, -8, -15.5, 1, -15.5);
    c.bezierCurveTo(11, -15.5, 19.5, -11.5, 20.5, -3);
    c.bezierCurveTo(21.5, 4.5, 16, 10.5, 8, 12);
    c.bezierCurveTo(-1, 13, -10, 9.5, -15, 4);
    c.closePath();
}

/* ---------- материалы: узор внутри заготовки (в локальных координатах части) ----------
   b — границы {x0,y0,x1,y1}; sk — скин; S — контекст: { t, rnd, edge(), axis, isPalm } */
var MAT = {
    skin: function () {},
    neon: function (c, b, sk, S) {
        c.lineWidth = 3.2; c.strokeStyle = sk.glow; c.globalAlpha = 0.9; S.edge(); c.stroke();
        c.lineWidth = 1.3; c.strokeStyle = '#ffffff'; c.globalAlpha = 0.7; S.edge(); c.stroke(); c.globalAlpha = 1;
        var g = c.createLinearGradient(0, b.y0, 0, b.y1); g.addColorStop(0, sk.light); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = 0.35; c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); c.globalAlpha = 1;
    },
    bolt: function (c, b, sk, S) {
        c.strokeStyle = sk.dark; c.lineWidth = 1.2; c.globalAlpha = 0.75;
        var n = S.isPalm ? 3 : 2;
        for (var k = 0; k < n; k++) {
            var x = b.x0 + (b.x1 - b.x0) * (k + 0.6) / (n + 0.2), y = b.y0 - 2;
            c.beginPath(); c.moveTo(x, y);
            for (var j = 0; j < 5; j++) { x += (j % 2 ? 3.2 : -3.2); y += (b.y1 - b.y0) / 4.5; c.lineTo(x, y); }
            c.stroke();
        }
        c.globalAlpha = 0.5; c.fillStyle = '#fff';
        c.beginPath(); c.ellipse((b.x0 + b.x1) / 2 - 2, b.y0 + (b.y1 - b.y0) * 0.28, (b.x1 - b.x0) * 0.16, (b.y1 - b.y0) * 0.1, -0.4, 0, TAU); c.fill(); c.globalAlpha = 1;
    },
    slime: function (c, b, sk, S) {
        var r = S.rnd; c.globalAlpha = 0.5; c.fillStyle = sk.light;
        for (var i = 0; i < (S.isPalm ? 6 : 3); i++) { c.beginPath(); c.arc(lerp(b.x0, b.x1, r()), lerp(b.y0, b.y1, r()), 1.1 + r() * 2.2, 0, TAU); c.fill(); }
        c.globalAlpha = 0.7; c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.lineCap = 'round';
        c.beginPath(); c.arc((b.x0 + b.x1) / 2 - 2, (b.y0 + b.y1) / 2 - 1, Math.min(b.x1 - b.x0, b.y1 - b.y0) * 0.32, 3.4, 4.7); c.stroke();
        c.globalAlpha = 0.25; c.fillStyle = sk.dark; c.fillRect(b.x0, b.y1 - (b.y1 - b.y0) * 0.3, b.x1 - b.x0, (b.y1 - b.y0) * 0.3); c.globalAlpha = 1;
    },
    flame: function (c, b, sk, S) {
        var g = c.createLinearGradient(b.x0, 0, b.x1, 0);
        if (S.isPalm) { g = c.createLinearGradient(0, b.y1, 0, b.y0); g.addColorStop(0, '#c8300c'); g.addColorStop(0.55, '#ff8a2a'); g.addColorStop(1, '#ffd066'); }
        else { g.addColorStop(0, '#d2380f'); g.addColorStop(0.5, '#ff8a2a'); g.addColorStop(1, '#ffe27a'); }
        c.globalAlpha = 0.85; c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); c.globalAlpha = 1;
    },
    ice: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        for (var i = 0; i < 6; i++) {
            var x = b.x0 + r() * w, y = b.y0 + r() * h;
            c.globalAlpha = 0.22; c.fillStyle = i % 2 ? '#fff' : sk.dark;
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.3) * w * 0.6, y + (r() - 0.5) * h * 0.6); c.lineTo(x + (r() - 0.5) * w * 0.5, y + (r() * 0.6) * h * 0.6); c.closePath(); c.fill();
        }
        c.globalAlpha = 0.7; c.strokeStyle = '#fff'; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(b.x0 + w * 0.2, b.y0 + h * 0.15); c.lineTo(b.x0 + w * 0.5, b.y0 + h * 0.4); c.stroke(); c.globalAlpha = 1;
    },
    metal: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.35; c.strokeStyle = '#fff'; c.lineWidth = 0.6;
        for (var y = b.y0 + 2; y < b.y1; y += 2.4) { c.beginPath(); c.moveTo(b.x0, y); c.lineTo(b.x1, y); c.stroke(); }
        c.globalAlpha = 0.9; c.strokeStyle = sk.outline; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(b.x0 + w * 0.5, b.y0); c.lineTo(b.x0 + w * 0.5, b.y1); c.stroke();
        c.fillStyle = sk.glow; glowShadow(c, sk.glow, 3);
        c.fillRect(b.x0 + w * 0.5 - 0.9, b.y0 + h * 0.3, 1.8, h * 0.4); c.shadowBlur = 0;
        c.fillStyle = sk.dark; c.globalAlpha = 0.9;
        c.beginPath(); c.arc(b.x0 + w * 0.22, b.y0 + h * 0.22, 0.9, 0, TAU); c.arc(b.x0 + w * 0.78, b.y1 - h * 0.22, 0.9, 0, TAU); c.fill(); c.globalAlpha = 1;
    },
    crystal: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0, r = S.rnd, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        var pts = []; for (var i = 0; i < 7; i++) pts.push([cx + Math.cos(i / 7 * TAU + 0.3) * w * 0.62, cy + Math.sin(i / 7 * TAU + 0.3) * h * 0.62]);
        for (i = 0; i < 7; i++) {
            c.globalAlpha = 0.34; c.fillStyle = i % 3 === 0 ? '#fff' : i % 3 === 1 ? sk.dark : sk.light;
            c.beginPath(); c.moveTo(cx + (r() - 0.5) * 3, cy + (r() - 0.5) * 3); c.lineTo(pts[i][0], pts[i][1]); c.lineTo(pts[(i + 1) % 7][0], pts[(i + 1) % 7][1]); c.closePath(); c.fill();
        }
        c.globalAlpha = 0.5; c.strokeStyle = '#fff'; c.lineWidth = 0.6;
        for (i = 0; i < 7; i++) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(pts[i][0], pts[i][1]); c.stroke(); } c.globalAlpha = 1;
    },
    frost: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.5; c.fillStyle = '#bfe0ff';
        for (var i = 0; i < 9; i++) { c.beginPath(); c.arc(b.x0 + r() * w, b.y0 + r() * h, 0.7 + r() * 1.4, 0, TAU); c.fill(); }
        c.globalAlpha = 0.9; c.strokeStyle = '#fff'; c.lineWidth = 1.1; c.lineCap = 'round';
        c.beginPath(); c.moveTo(b.x0 + w * 0.15, b.y0 + h * 0.2); c.lineTo(b.x0 + w * 0.6, b.y0 + h * 0.2); c.stroke();
        c.globalAlpha = 0.5; c.strokeStyle = sk.dark; c.lineWidth = 1;
        c.beginPath(); c.moveTo(b.x0, b.y1 - h * 0.15); c.lineTo(b.x1, b.y1 - h * 0.15); c.stroke(); c.globalAlpha = 1;
    },
    ghost: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.35; c.strokeStyle = '#fff'; c.lineWidth = 1;
        for (var k = 0; k < 3; k++) { c.beginPath(); for (var x = b.x0; x <= b.x1; x += 2) { var y = b.y0 + h * (0.25 + k * 0.25) + Math.sin(x * 0.5 + S.t * 3 + k) * 1.2; if (x === b.x0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
        c.globalAlpha = 1;
    },
    void: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        var g = c.createRadialGradient((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.max(w, h) * 0.6);
        g.addColorStop(0, 'rgba(150,80,255,0.75)'); g.addColorStop(1, 'rgba(20,0,50,0)');
        c.fillStyle = g; c.fillRect(b.x0, b.y0, w, h);
        c.fillStyle = '#fff';
        for (var i = 0; i < (S.isPalm ? 14 : 6); i++) { c.globalAlpha = 0.5 + 0.5 * Math.sin(S.t * 3 + i * 1.7); c.beginPath(); c.arc(b.x0 + r() * w, b.y0 + r() * h, 0.4 + r() * 0.7, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
    },
    phantom: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.45; c.strokeStyle = '#eafffa'; c.lineWidth = 0.9;
        for (var y = b.y0 + 1; y < b.y1; y += 3) { c.beginPath(); c.moveTo(b.x0, y + Math.sin(S.t * 6 + y) * 0.8); c.lineTo(b.x1, y + Math.sin(S.t * 6 + y + 2) * 0.8); c.stroke(); }
        c.globalAlpha = 1;
    },
    gold: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.5; c.fillStyle = '#fffbe0';
        var off = ((S.t * 14) % 40) - 10;
        c.save(); c.rotate(-0.6);
        c.fillRect(b.x0 + off - 20, b.y0 - 10, 4, h + 30); c.fillRect(b.x0 + off - 12, b.y0 - 10, 1.5, h + 30);
        c.restore();
        c.globalAlpha = 0.35; c.strokeStyle = sk.dark; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(b.x0, b.y1 - h * 0.25); c.lineTo(b.x1, b.y1 - h * 0.3); c.stroke(); c.globalAlpha = 1;
    },
    shadow: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        for (var i = 0; i < 5; i++) { c.globalAlpha = 0.28; c.fillStyle = i % 2 ? '#000' : '#4a4060'; c.beginPath(); c.arc(b.x0 + r() * w + Math.sin(S.t * 2 + i) * 1.5, b.y0 + r() * h, 2 + r() * 3.5, 0, TAU); c.fill(); }
        c.globalAlpha = 0.8; c.lineWidth = 1.6; c.strokeStyle = sk.glow; S.edge(); c.stroke(); c.globalAlpha = 1;
    },
    moon: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        for (var i = 0; i < (S.isPalm ? 6 : 2); i++) {
            var x = b.x0 + r() * w, y = b.y0 + r() * h, rr = 1.2 + r() * 2.4;
            c.globalAlpha = 0.28; c.fillStyle = sk.dark; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
            c.globalAlpha = 0.5; c.strokeStyle = '#fff'; c.lineWidth = 0.6; c.beginPath(); c.arc(x - 0.3, y - 0.3, rr, 3.6, 5.5); c.stroke();
        }
        c.globalAlpha = 1;
    },
    obsidian: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.globalAlpha = 0.45; c.fillStyle = '#fff';
        c.beginPath(); c.ellipse(b.x0 + w * 0.3, b.y0 + h * 0.25, w * 0.22, h * 0.09, -0.5, 0, TAU); c.fill();
        c.globalAlpha = 1; c.lineCap = 'round'; c.lineJoin = 'round';
        for (var k = 0; k < (S.isPalm ? 3 : 2); k++) {
            var x = b.x0 + w * (0.2 + r() * 0.6), y = b.y0 + h * (0.1 + r() * 0.2);
            c.beginPath(); c.moveTo(x, y);
            for (var j = 0; j < 4; j++) { x += (r() - 0.5) * w * 0.4; y += h * 0.22; c.lineTo(x, y); }
            c.strokeStyle = '#ff5a1a'; c.lineWidth = 1.8; c.globalAlpha = 0.35 + 0.25 * Math.sin(S.t * 3 + k); c.stroke();
            c.strokeStyle = '#ffd08a'; c.lineWidth = 0.7; c.globalAlpha = 0.9; c.stroke();
        }
        c.globalAlpha = 1;
    },
    scales: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0, s = 4.2;
        c.strokeStyle = sk.dark; c.lineWidth = 0.9; c.globalAlpha = 0.85;
        for (var row = 0, y = b.y0; y < b.y1 + s; y += s * 0.7, row++) {
            for (var x = b.x0 - (row % 2 ? s / 2 : 0); x < b.x1 + s; x += s) { c.beginPath(); c.arc(x, y, s / 2, 0.15, Math.PI - 0.15); c.stroke(); }
        }
        c.globalAlpha = 0.28; c.fillStyle = sk.light;
        for (row = 0, y = b.y0; y < b.y1; y += s * 1.4, row++) { for (x = b.x0 + (row % 2 ? s : 0); x < b.x1; x += s * 2) { c.beginPath(); c.arc(x, y, 1, 0, TAU); c.fill(); } }
        c.globalAlpha = 1;
    },
    galaxy: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        var g = c.createRadialGradient(cx - w * 0.15, cy, 0, cx, cy, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(255,120,220,0.7)'); g.addColorStop(0.5, 'rgba(90,60,220,0.4)'); g.addColorStop(1, 'rgba(10,0,60,0)');
        c.fillStyle = g; c.fillRect(b.x0, b.y0, w, h);
        c.fillStyle = '#fff';
        for (var i = 0; i < (S.isPalm ? 16 : 6); i++) { c.globalAlpha = 0.5 + 0.5 * Math.sin(S.t * 2.6 + i * 2.1); c.beginPath(); c.arc(b.x0 + r() * w, b.y0 + r() * h, 0.4 + r() * 0.8, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
    },
    stormcloud: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        for (var i = 0; i < 6; i++) { c.globalAlpha = 0.4; c.fillStyle = i % 2 ? sk.light : sk.dark; c.beginPath(); c.arc(b.x0 + r() * w, b.y0 + r() * h, 2 + r() * 3.6, 0, TAU); c.fill(); }
        c.globalAlpha = 0.5 + 0.4 * Math.max(0, Math.sin(S.t * 5)); c.strokeStyle = '#ffe14d'; c.lineWidth = 1.2; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(b.x0 + w * 0.55, b.y0); c.lineTo(b.x0 + w * 0.4, b.y0 + h * 0.4); c.lineTo(b.x0 + w * 0.6, b.y0 + h * 0.5); c.lineTo(b.x0 + w * 0.42, b.y1); c.stroke(); c.globalAlpha = 1;
    },
    royal: function (c, b, sk, S) {
        var w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.strokeStyle = '#ffd24a'; c.lineWidth = 0.9; c.globalAlpha = 0.9; c.lineCap = 'round';
        for (var x = b.x0 + 3; x < b.x1; x += 5) { c.beginPath(); c.moveTo(x, b.y0); c.quadraticCurveTo(x + 2.5, (b.y0 + b.y1) / 2, x, b.y1); c.stroke(); }
        c.fillStyle = '#ff3a5a'; c.globalAlpha = 1;
        if (S.isPalm) { c.beginPath(); c.arc(b.x0 + w * 0.5, b.y0 + h * 0.45, 2.1, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.globalAlpha = 0.8; c.beginPath(); c.arc(b.x0 + w * 0.5 - 0.6, b.y0 + h * 0.45 - 0.7, 0.7, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
    },
    abyss: function (c, b, sk, S) {
        var r = S.rnd, w = b.x1 - b.x0, h = b.y1 - b.y0;
        c.strokeStyle = sk.glow; c.lineWidth = 0.8; c.globalAlpha = 0.45;
        for (var k = 0; k < 3; k++) { c.beginPath(); for (var x = b.x0; x <= b.x1; x += 2) { var y = b.y0 + h * (0.2 + k * 0.3) + Math.sin(x * 0.4 + S.t * 2 + k * 2) * 1.6; if (x === b.x0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
        c.fillStyle = sk.nail; glowShadow(c, sk.glow, 3);
        for (var i = 0; i < (S.isPalm ? 8 : 3); i++) { c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(S.t * 2 + i * 1.3)); c.beginPath(); c.arc(b.x0 + r() * w, b.y0 + r() * h, 0.7 + r() * 0.7, 0, TAU); c.fill(); }
        c.shadowBlur = 0; c.globalAlpha = 1;
    },
    iri: function (c, b, sk, S) {
        var g = c.createLinearGradient(b.x0, b.y0, b.x1, b.y1), h0 = (S.t * 60) % 360;
        for (var i = 0; i <= 4; i++) g.addColorStop(i / 4, 'hsla(' + ((h0 + i * 70) % 360) + ',95%,68%,0.75)');
        c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        c.globalAlpha = 0.5; c.fillStyle = '#fff'; c.beginPath(); c.ellipse((b.x0 + b.x1) / 2 - 2, b.y0 + (b.y1 - b.y0) * 0.25, (b.x1 - b.x0) * 0.2, (b.y1 - b.y0) * 0.09, -0.4, 0, TAU); c.fill(); c.globalAlpha = 1;
    },
    pixel: function (c, b, sk, S) {
        var s = 3, r = S.rnd;
        for (var x = b.x0; x < b.x1; x += s) for (var y = b.y0; y < b.y1; y += s) { if (r() < 0.3) { c.globalAlpha = 0.2; c.fillStyle = r() < 0.5 ? '#fff' : sk.dark; c.fillRect(x, y, s, s); } }
        c.globalAlpha = 1;
    },
    /* --- материалы особых скинов 1.44 --- */
    hero: function (c, b, sk, S) {
        c.fillStyle = sk.base; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        var g = c.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.45, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
        c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        c.globalAlpha = 0.5; c.fillStyle = '#ffe14d';
        var my = (b.y0 + b.y1) / 2;
        c.fillRect(b.x0, my - 1.4, b.x1 - b.x0, 2.8);
        c.globalAlpha = 1;
    },
    megapixel: function (c, b, sk, S) {
        var s = 7.5, r = S.rnd, cols = [sk.base, sk.light, sk.dark, sk.base];
        for (var x = b.x0; x < b.x1; x += s) for (var y = b.y0; y < b.y1; y += s) {
            c.fillStyle = cols[Math.floor(r() * cols.length)];
            c.fillRect(x, y, s + 0.6, s + 0.6);
        }
    },
    smoke: function (c, b, sk, S) {
        var g = c.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
        g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.5, sk.base); g.addColorStop(1, sk.dark);
        c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        c.globalAlpha = 0.35; c.fillStyle = sk.light;
        for (var i = 0; i < 3; i++) {
            var k = (S.t * 0.35 + i * 0.33) % 1;
            c.beginPath(); c.arc(b.x0 + (b.x1 - b.x0) * k, b.y0 + (b.y1 - b.y0) * (0.3 + 0.4 * Math.sin(S.t * 2 + i)), 3.4, 0, TAU); c.fill();
        }
        c.globalAlpha = 1;
    },
    aurora: function (c, b, sk, S) {
        var g = c.createLinearGradient(b.x0, b.y0, b.x1, b.y1), h0 = (S.t * 80) % 360;
        for (var i = 0; i <= 4; i++) g.addColorStop(i / 4, 'hsla(' + ((h0 + i * 60) % 360) + ',92%,70%,0.9)');
        c.fillStyle = g; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        c.globalAlpha = 0.6; c.fillStyle = '#ffffff';
        c.beginPath(); c.ellipse((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.28, (b.x1 - b.x0) * 0.26, (b.y1 - b.y0) * 0.1, -0.35, 0, TAU); c.fill();
        c.globalAlpha = 1;
    },
    chrono: function (c, b, sk, S) {
        c.fillStyle = sk.base; c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        c.strokeStyle = 'rgba(255,240,170,0.55)'; c.lineWidth = 1.2;
        var cy = (b.y0 + b.y1) / 2, cx = (b.x0 + b.x1) / 2, rr = Math.min((b.x1 - b.x0) * 0.34, 11);
        c.beginPath(); c.arc(cx, cy, rr, 0, TAU); c.stroke();
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(S.t * 1.2) * rr * 0.7, cy + Math.sin(S.t * 1.2) * rr * 0.7); c.stroke();
        c.globalAlpha = 0.35; c.fillStyle = '#ffe9a0'; c.fillRect(b.x0, b.y0, b.x1 - b.x0, 2); c.globalAlpha = 1;
    }
};
var BUFFERED = { ghost: 0.78, phantom: 0.78, pixel: 1, iri: 1, megapixel: 1, smoke: 0.85 };

/* ---------- манжета ---------- */
function drawCuff(c, sk, ow) {
    var cf = sk.cuff || { a: '#fffaf0', b: '#e3d6c4', link: '#ffcf4a', kind: 'shirt' }, kind = cf.kind;
    // локальная система: x — вдоль запястья наружу (от ладони), центр манжеты в (0,0)
    var L = kind === 'wisp' ? 18 : 16, hp = 7.4, ho = kind === 'fur' ? 12 : kind === 'sun' ? 11.4 : 11;
    function shape() {
        c.beginPath();
        c.moveTo(-L / 2, -hp); c.lineTo(L / 2, -ho); c.quadraticCurveTo(L / 2 + 3, 0, L / 2, ho); c.lineTo(-L / 2, hp);
        c.quadraticCurveTo(-L / 2 - 2, 0, -L / 2, -hp); c.closePath();
    }
    if (kind === 'wisp') {
        var g = c.createLinearGradient(-L / 2, 0, L / 2 + 6, 0);
        g.addColorStop(0, Utils.rgba(cf.a, 0.9)); g.addColorStop(1, Utils.rgba(cf.a, 0));
        c.fillStyle = g; c.beginPath(); c.moveTo(-L / 2, -hp);
        c.bezierCurveTo(4, -ho - 3, 12, -ho * 0.6, 20, 3);
        c.bezierCurveTo(14, 4, 12, 10, 8, 8); c.bezierCurveTo(6, 13, 0, 11, -2, 9); c.bezierCurveTo(-4, 11, -8, 10, -L / 2, hp); c.closePath(); c.fill();
        return;
    }
    c.lineJoin = 'round';
    c.strokeStyle = sk.outline; c.lineWidth = ow * 2; shape(); c.stroke();
    var gr = c.createLinearGradient(0, -ho, 0, ho); gr.addColorStop(0, cf.a); gr.addColorStop(1, cf.b);
    c.fillStyle = gr; shape(); c.fill();
    c.save(); shape(); c.clip();
    if (kind === 'fur') {
        c.fillStyle = '#fff'; for (var i = -1; i <= 1; i++) { c.beginPath(); c.arc(L / 2 - 1, i * 5.6, 4.4, 0, TAU); c.fill(); }
        c.fillStyle = '#e8eefc'; for (i = -1; i <= 1; i++) { c.beginPath(); c.arc(L / 2 - 2.6, i * 5.6 + 1.6, 2, 0, TAU); c.fill(); }
    } else if (kind === 'tech') {
        c.fillStyle = cf.link; glowShadow(c, cf.link, 4); c.fillRect(-1, -ho, 2, ho * 2); c.fillRect(3, -ho, 1.2, ho * 2); c.shadowBlur = 0;
    } else if (kind === 'sun') {
        c.strokeStyle = cf.link; c.lineWidth = 1.2; for (var k = 0; k < 6; k++) { c.beginPath(); c.moveTo(-5, -ho + k * 3.4); c.lineTo(6, -ho + k * 3.4 + 0.6); c.stroke(); }
    } else if (kind === 'royal') {
        c.fillStyle = '#ffd24a'; c.fillRect(L / 2 - 4, -ho, 3, ho * 2); c.fillRect(-L / 2, -hp, 2.2, hp * 2);
    } else if (kind === 'moon') {
        c.fillStyle = 'rgba(255,255,255,0.7)'; for (k = 0; k < 4; k++) { c.beginPath(); c.arc(-3 + (k % 2) * 7, -4 + k * 2.6, 0.7, 0, TAU); c.fill(); }
    }
    // складки и блик
    c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-L / 2 + 4, -hp + 1); c.lineTo(-L / 2 + 4, hp - 1); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(-1, -ho + 3, L * 0.36, 1.6, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(L / 2 - 4.6, -ho + 1); c.quadraticCurveTo(L / 2 - 3.4, 0, L / 2 - 4.6, ho - 1); c.stroke();
    c.restore();
    // открытый край манжеты (пустой внутри — она надета на руку)
    c.fillStyle = sk.outline; c.beginPath(); c.ellipse(L / 2 + 0.5, 0, 2.6, ho - 0.8, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(L / 2 + 0.3, 0, 1.9, ho - 2, 0, 0, TAU); c.fill();
    // запонка
    c.fillStyle = cf.link; c.strokeStyle = sk.outline; c.lineWidth = 0.9;
    c.beginPath(); c.arc(-2, -ho + 5.2, 1.9, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(-2.6, -ho + 4.6, 0.6, 0, TAU); c.fill();
}

/* ---------- аксессуары ---------- */
function drawAcc(c, sk, t, o) {
    var acc = sk.acc;
    if (acc === 'crown') {
        c.save(); c.translate(3, PALM_Y - 17 + (o.bob || 0)); c.rotate(-0.12);
        c.lineJoin = 'round';
        function crown() { c.beginPath(); c.moveTo(-9, 3); c.lineTo(-10, -7); c.lineTo(-4.5, -2); c.lineTo(0, -10); c.lineTo(4.5, -2); c.lineTo(10, -7); c.lineTo(9, 3); c.closePath(); }
        c.strokeStyle = '#5a3406'; c.lineWidth = 3.4; crown(); c.stroke();
        var g = c.createLinearGradient(0, -10, 0, 3); g.addColorStop(0, '#fff3a0'); g.addColorStop(0.5, '#ffd24a'); g.addColorStop(1, '#d9931a');
        c.fillStyle = g; crown(); c.fill();
        c.fillStyle = '#ff3a5a'; c.beginPath(); c.arc(0, -1.6, 1.6, 0, TAU); c.fill();
        c.fillStyle = '#4de0ff'; c.beginPath(); c.arc(-5.6, 0, 1.1, 0, TAU); c.arc(5.6, 0, 1.1, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(-9.6, -7.4, 1.1, 0, TAU); c.arc(0, -10.4, 1.2, 0, TAU); c.arc(9.6, -7.4, 1.1, 0, TAU); c.fill();
        c.restore();
    } else if (acc === 'halo') {
        c.save(); c.translate(2, PALM_Y - 24 + Math.sin(t * 3) * 1.2 + (o.bob || 0)); c.scale(1, 0.34);
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,240,150,0.9)'; c.lineWidth = 3.4; glowShadow(c, '#fff0a0', 8);
        c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.stroke();
        c.restore();
    } else if (acc === 'sun') {
        c.save(); c.translate(1, PALM_Y - 2 + (o.bob || 0)); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,220,90,0.75)'; c.lineWidth = 2; c.lineCap = 'round';
        for (var i = 0; i < 12; i++) { var a = t * 1.4 + i / 12 * TAU, r0 = 22 + (i % 2) * 2, r1 = r0 + 6 + (i % 2) * 4; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.85); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.85); c.stroke(); }
        c.restore();
    } else if (acc === 'moon') {
        c.save(); c.translate(-2, PALM_Y - 22 + Math.sin(t * 2.2) * 1.6 + (o.bob || 0));
        c.fillStyle = '#5a6aa0'; c.beginPath(); c.arc(0, 0, 6.6, 0, TAU); c.fill();
        c.fillStyle = '#fff5c8'; c.beginPath(); c.arc(0, 0, 5.4, 0, TAU); c.fill();
        c.fillStyle = '#5a6aa0'; c.beginPath(); c.arc(2.6, -1.2, 4.6, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(-3.6, -3.6, 0.9, 0, TAU); c.fill();
        c.restore();
    } else if (acc === 'planet') {
        var a2 = t * 2.4, px = Math.cos(a2) * 26, py = PALM_Y - 4 + Math.sin(a2) * 11 + (o.bob || 0);
        if (Math.sin(a2) > 0) {   // передняя часть орбиты
            c.save(); c.translate(px, py);
            var gg = c.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 4.6); gg.addColorStop(0, '#ffb3f5'); gg.addColorStop(1, '#8a3ad0');
            c.fillStyle = sk.outline; c.beginPath(); c.arc(0, 0, 5.6, 0, TAU); c.fill(); c.fillStyle = gg; c.beginPath(); c.arc(0, 0, 4.4, 0, TAU); c.fill(); c.restore();
        }
    } else if (acc === 'spikes') {    // гребень дракона на тыльной стороне ладони
        c.save(); c.translate(0, PALM_Y + (o.bob || 0)); c.lineJoin = 'round';
        for (var k = 0; k < 4; k++) {
            var x = -9 + k * 6.5, h2 = 6 - Math.abs(k - 1.5) * 1.1;
            c.beginPath(); c.moveTo(x - 3, -11.5); c.lineTo(x + 0.8, -11.5 - h2 - 2); c.lineTo(x + 3.6, -11.5); c.closePath();
            c.fillStyle = '#ff5a3a'; c.strokeStyle = '#3a0a04'; c.lineWidth = 1.5; c.stroke(); c.fill();
        }
        c.restore();
    } else if (acc === 'santa') {     // шапка Деда Мороза
        c.save(); c.translate(2, PALM_Y - 18 + (o.bob || 0)); c.rotate(-0.1); c.lineJoin = 'round';
        c.beginPath(); c.moveTo(-10, 2); c.quadraticCurveTo(-7, -13, 7, -16); c.quadraticCurveTo(2, -6, 10, 2); c.closePath();
        c.fillStyle = '#d32f2f'; c.strokeStyle = '#3a0505'; c.lineWidth = 2.4; c.stroke(); c.fill();
        c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(0, 2.4, 11, 3.4, 0, 0, TAU); c.fill();
        c.beginPath(); c.arc(8.2, -16.4, 3.6, 0, TAU); c.fill();
        c.restore();
    } else if (acc === 'ny_star') {   // звезда на макушке ёлочки
        c.save(); c.translate(1, PALM_Y - 22 + Math.sin(t * 2.4) * 1.2 + (o.bob || 0));
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = 'rgba(255,220,90,0.95)'; glowShadow(c, '#ffd24a', 8);
        c.beginPath();
        for (var q = 0; q < 10; q++) {
            var aq = -Math.PI / 2 + q * Math.PI / 5, rq = q % 2 ? 4 : 9;
            if (q) c.lineTo(Math.cos(aq) * rq, Math.sin(aq) * rq); else c.moveTo(Math.cos(aq) * rq, Math.sin(aq) * rq);
        }
        c.closePath(); c.fill();
        c.restore();
    }
}

/* ---------- плащ (особый скин «Супергеройский») ---------- */
function drawCape(c, cp, o, pose) {
    var t = o.t || 0, vy = o.vy || 0, air = (o.mode === 'air');
    var y0 = pose.py - 5;
    var flut = Math.sin(t * 6.2) * 3.2 + (vy / 760) * 10;
    var len = 44 + Math.sin(t * 3.1) * 5 + (air ? 10 : 0);
    var wave = Math.sin(t * 7.5 + 0.6);
    function cloth(k) {
        c.beginPath();
        c.moveTo(-3, y0 - 9 * k);
        c.bezierCurveTo(-len * 0.45, y0 - 15 * k + flut, -len * 0.95, y0 - 4 * k + flut * 1.8, -len - 5 * k, y0 + 7 + flut + wave * 2);
        c.bezierCurveTo(-len * 0.66, y0 + 19 + flut * 0.5, -len * 0.28, y0 + 15, -3, y0 + 7 * k);
        c.closePath();
    }
    c.save();
    c.globalAlpha = 0.55; c.fillStyle = cp.b; cloth(1.12); c.fill();
    c.globalAlpha = 0.97;
    var g = c.createLinearGradient(0, y0 - 10, -len, y0 + 18);
    g.addColorStop(0, cp.a); g.addColorStop(1, cp.b);
    c.fillStyle = g; cloth(1); c.fill();
    c.globalAlpha = 0.8; c.strokeStyle = cp.inner; c.lineWidth = 1.7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-8, y0 + 5); c.quadraticCurveTo(-len * 0.55, y0 + 13 + wave * 3, -len - 2, y0 + 3 + flut); c.stroke();
    c.restore();
}

/* ---------- Hand ---------- */
var Hand = window.Hand = {
    _buf: null, _px: null, _cache: {},

    /* заготовка позы: положения суставов всех «пальцев-ножек» */
    solve: function (o) {
        var t = o.t || 0, mode = o.mode || 'run', legs = [], i, L;
        var landK = clamp((o.landT || 0) / 0.16, 0, 1);
        var bob = 0, lean = 0;
        var run = o.run || 0;
        if (mode === 'run') bob = -Math.abs(Math.sin(run * Math.PI * 2)) * 1.7 + landK * 3;
        else if (mode === 'stand') bob = Math.sin(t * 2.2) * 0.9;
        else if (mode === 'air') bob = 0; else if (mode === 'swim') bob = Math.sin(t * 4) * 1.6;
        var py = PALM_Y + bob;
        var s = clamp((o.vy || 0) / 760, -1, 1);   // -1 взлёт ... +1 падение
        for (i = 0; i < LEGS.length; i++) {
            L = LEGS[i];
            var bx = L.hx, by = py + L.hy, tx, ty;
            if (mode === 'air') {
                var wig = Math.sin(t * 16 + i * 1.7) * 1.2;
                var up = { x: L.hx * 0.35 + L.sx * 0.18, y: by + 9 }, ap = { x: L.hx * 0.5 + L.sx * 0.75 + 4, y: by + 15 }, dn = { x: L.hx * 0.45 + L.sx * 0.42 + 7, y: by + 27 };
                var a, b2, k;
                if (s < 0) { a = up; b2 = ap; k = s + 1; } else { a = ap; b2 = dn; k = s; }
                if (s < 0) { k = 1 + s; tx = lerp(up.x, ap.x, k); ty = lerp(up.y, ap.y, k); }
                else { tx = lerp(ap.x, dn.x, s); ty = lerp(ap.y, dn.y, s); }
                ty += wig * 0.6; tx += wig * 0.4;
            } else if (mode === 'swim') {
                var sa = t * 8 + L.ph * 6.28;
                tx = L.hx + 10 + Math.sin(sa) * 11 - (L.thumb ? 4 : 0); ty = by + 12 + Math.cos(sa) * 9;
            } else if (mode === 'cheer') {
                var sp = (i - 1.5) * 0.62 + 0.1;
                tx = L.hx + Math.sin(sp) * 25 + Math.sin(t * 6 + i) * 1.5; ty = by - Math.cos(sp) * 20 - 6 + Math.cos(t * 6 + i) * 1.5;
            } else {
                var u, stride = 14, lift = 9, duty = 0.6;
                if (mode === 'run') u = (run + L.ph) % 1; else u = 0.3;
                var fx, fy;
                if (u < duty) { fx = L.sx + stride * (0.5 - u / duty); fy = 0; }
                else { var sw = (u - duty) / (1 - duty); fx = L.sx + stride * (-0.5 + sw); fy = -Math.sin(sw * Math.PI) * lift; }
                if (mode === 'stand') { fx = L.sx * (L.thumb ? 0.9 : 1); fy = 0; if (L.n === 'index') fy = -Math.max(0, Math.sin(t * 1.7)) * 3.5; }
                tx = fx; ty = fy;
            }
            var r = ik(bx, by, tx, ty, L.L1, L.L2, L.bend);
            legs.push({ L: L, b: { x: bx, y: by }, k: r.knee, tip: r.tip });
        }
        return { py: py, bob: bob, legs: legs, s: s, mode: mode };
    },

    _shade: function (c, x0, y0, x1, y1, sk, tone) {
        // градиент поперёк части: от светлой стороны (вверх-влево) к тёмной
        var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / d, ny = dx / d;
        if (nx * -0.6 + ny * -0.8 < 0) { nx = -nx; ny = -ny; }
        var mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = 5.2;
        var g = c.createLinearGradient(mx + nx * w, my + ny * w, mx - nx * w, my - ny * w);
        g.addColorStop(0, sk.light); g.addColorStop(0.42, sk.base); g.addColorStop(1, sk.dark);
        return g;
    },

    /* одна ножка-палец: контур, заливка, узор, блики, ноготь */
    _leg: function (c, lg, sk, S, ow, tone) {
        var L = lg.L, b = lg.b, k = lg.k, p = lg.tip;
        var r1 = L.r, r2 = L.r * 0.93, r3 = L.r * 0.88;
        var segs = [[b.x, b.y, r1, k.x, k.y, r2], [k.x, k.y, r2, p.x, p.y, r3]];
        var i, sg;
        c.lineJoin = 'round'; c.lineCap = 'round';
        c.strokeStyle = sk.outline; c.lineWidth = ow * 2;
        for (i = 0; i < 2; i++) { sg = segs[i]; capsule(c, sg[0], sg[1], sg[2], sg[3], sg[4], sg[5]); c.stroke(); }
        for (i = 0; i < 2; i++) {
            sg = segs[i];
            capsule(c, sg[0], sg[1], sg[2], sg[3], sg[4], sg[5]);
            c.fillStyle = this._shade(c, sg[0], sg[1], sg[3], sg[4], sk, tone); c.fill();
            if (tone) { c.fillStyle = 'rgba(20,0,30,' + tone + ')'; c.fill(); }
            // узор в системе координат сегмента
            var dx = sg[3] - sg[0], dy = sg[4] - sg[1], len = Math.sqrt(dx * dx + dy * dy), ang = Math.atan2(dy, dx);
            c.save();
            capsule(c, sg[0], sg[1], sg[2], sg[3], sg[4], sg[5]); c.clip();
            c.translate(sg[0], sg[1]); c.rotate(ang);
            var bb = { x0: -sg[2], y0: -sg[2], x1: len + sg[5], y1: sg[2] };
            var mat = MAT[sk.mat] || MAT.skin;
            mat(c, bb, sk, { t: S.t, rnd: rngOf(hash(sk.id) + lg.L.hx * 7 + i * 13), isPalm: false, edge: function () { c.beginPath(); c.moveTo(-sg[2], -sg[2]); c.lineTo(len + sg[5], -sg[2]); } });
            // блик вдоль верхней стороны
            c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = sg[2] * 0.34; c.lineCap = 'round';
            var lightSide = (Math.cos(ang - Math.PI / 2) * -0.6 + Math.sin(ang - Math.PI / 2) * -0.8) > 0 ? -1 : 1;
            c.beginPath(); c.moveTo(sg[2] * 0.6, lightSide * sg[2] * 0.42); c.lineTo(len - sg[2] * 0.3, lightSide * sg[2] * 0.4); c.stroke();
            c.restore();
            // складка на суставе
            if (i === 1 && !S.noDetail) {
                c.save(); c.translate(sg[0], sg[1]); c.rotate(ang);
                c.strokeStyle = Utils.rgba(sk.outline, 0.42); c.lineWidth = 1.1; c.lineCap = 'round';
                c.beginPath(); c.arc(-1, 0, sg[2] * 0.62, -0.75, 0.75); c.stroke(); c.restore();
            }
        }
        // округлый кончик: блик вместо ногтя
        var ex = p.x - k.x, ey = p.y - k.y, ea = Math.atan2(ey, ex);
        c.save(); c.translate(p.x - Math.cos(ea) * r3 * 0.35, p.y - Math.sin(ea) * r3 * 0.35); c.rotate(ea);
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-r3 * 0.15, -r3 * 0.42, r3 * 0.55, r3 * 0.26, -0.25, 0, TAU); c.fill();
        c.restore();
    },

    /* основной вызов. o: { x,y, scale, t, mode, run, vy, landT, sq, tilt, alpha, skin } */
    draw: function (ctx, o) {
        var sk = o.skin || GD.skins[0], mode = o.mode || 'run';
        var buffered = BUFFERED[sk.mat];
        var pose = this.solve(o);
        var sc = o.scale || 1;
        var t = o.t || 0;
        var self = this;
        ctx.save();
        ctx.translate(o.x || 0, o.y || 0);
        if (o.flip) ctx.scale(-1, 1);
        ctx.scale(sc, sc);
        var sq = o.sq || 0;
        ctx.scale(1 + sq * 0.55, 1 - sq * 0.55);
        if (o.tilt) { ctx.translate(0, PALM_Y); ctx.rotate(o.tilt); ctx.translate(0, -PALM_Y); }
        if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha *= o.alpha;

        var target = ctx;
        if (buffered) {
            // группа с общей прозрачностью / пикселизацией — рисуем в буфер
            var res = (o.res || 2) * sc;
            var W = 130, H = 100, ox = 78, oy = 84;
            var buf = this._buf || (this._buf = document.createElement('canvas'));
            var bw = Math.ceil(W * res), bh = Math.ceil(H * res);
            if (sk.mat === 'pixel') { res = 0.42; bw = Math.ceil(W * res); bh = Math.ceil(H * res); }
            if (sk.mat === 'megapixel') { res = 0.2; bw = Math.ceil(W * res); bh = Math.ceil(H * res); }
            if (buf.width !== bw || buf.height !== bh) { buf.width = bw; buf.height = bh; }
            var bc = this._bufCtx || (this._bufCtx = buf.getContext('2d')); bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, bw, bh);
            bc.setTransform(res, 0, 0, res, ox * res, oy * res);
            target = bc;
        }

        var c = target, ow = 2.5;
        if (sk.cape) drawCape(c, sk.cape, o, pose);
        var S = { t: t, rnd: null, noDetail: !!o.noDetail };

        // манжета/запястье
        var wrAng = Math.PI + (-0.46 + (o.tilt || 0) * 1.4 + pose.s * 0.12 * (pose.mode === 'air' ? 1 : 0));
        var wx = -13, wy = pose.py - 1.5, cl = 13;
        var cx = wx + Math.cos(wrAng) * cl, cy = wy + Math.sin(wrAng) * cl;

        // ножка-пальцы дальнего плана
        var far = [], nearL = [], i;
        for (i = 0; i < pose.legs.length; i++) (pose.legs[i].L.near ? nearL : far).push(pose.legs[i]);
        nearL.sort(function (a, b) { return (b.L.thumb ? 1 : 0) - (a.L.thumb ? 1 : 0); });
        for (i = 0; i < far.length; i++) this._leg(c, far[i], sk, S, ow, 0.22);

        // запястье (трубка)
        c.lineCap = 'round';
        c.strokeStyle = sk.outline; c.lineWidth = ow * 2; capsule(c, wx, wy, 5.6, cx, cy, 5.4); c.stroke();
        capsule(c, wx, wy, 5.6, cx, cy, 5.4); c.fillStyle = this._shade(c, wx, wy, cx, cy, sk); c.fill();

        // ладонь (тыльная сторона)
        c.save(); c.translate(0, pose.py);
        c.lineJoin = 'round'; c.strokeStyle = sk.outline; c.lineWidth = ow * 2; palmPath(c); c.stroke();
        var pg = c.createRadialGradient(-2, -10, 2, 4, 0, 26);
        pg.addColorStop(0, sk.light); pg.addColorStop(0.45, sk.base); pg.addColorStop(1, sk.dark);
        c.fillStyle = pg; palmPath(c); c.fill();
        c.save(); palmPath(c); c.clip();
        (MAT[sk.mat] || MAT.skin)(c, { x0: -15, y0: -15.5, x1: 21, y1: 12 }, sk, { t: t, rnd: rngOf(hash(sk.id) + 99), isPalm: true, edge: function () { palmPath(c); } });
        // блик и тень
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-2, -11.5, 8.5, 2.6, -0.2, 0, TAU); c.fill();
        c.fillStyle = 'rgba(30,0,20,0.14)'; c.beginPath(); c.ellipse(4, 10.5, 16, 4.6, 0, 0, TAU); c.fill();
        // три складки на тыльной стороне перчатки
        if (!o.noDetail) {
            c.strokeStyle = sk.outline; c.lineWidth = 2; c.lineCap = 'round';
            [[-5.5, -11.5, -3.8, -6, -3.4, -1.4], [1, -12.8, 3, -7.4, 3.7, -2.4], [7.6, -12.4, 9.6, -7.4, 10.2, -2.6]].forEach(function (q) { c.beginPath(); c.moveTo(q[0], q[1]); c.quadraticCurveTo(q[2], q[3], q[4], q[5]); c.stroke(); });
        }
        c.restore();
        c.restore();

        // ближние пальцы
        for (i = 0; i < nearL.length; i++) this._leg(c, nearL[i], sk, S, ow, 0);

        // манжета поверх запястья
        c.save(); c.translate(cx, cy); c.rotate(wrAng + Math.PI); drawCuff(c, sk, ow); c.restore();

        // аксессуары
        drawAcc(c, sk, t, { bob: pose.bob });

        if (buffered) {
            var w2 = 130, h2 = 100;
            ctx.save();
            if (sk.mat === 'pixel' || sk.mat === 'megapixel') ctx.imageSmoothingEnabled = false;
            ctx.globalAlpha *= (sk.mat === 'ghost' || sk.mat === 'phantom') ? BUFFERED[sk.mat] : 1;
            ctx.drawImage(this._buf, -78, -84, w2, h2);
            if (sk.mat === 'phantom' && !o.noEcho) {   // эхо-силуэты
                ctx.globalAlpha *= 0.35; ctx.drawImage(this._buf, -78 - 9, -84 + 1, w2, h2);
                ctx.globalAlpha *= 0.6; ctx.drawImage(this._buf, -78 - 18, -84 + 2, w2, h2);
            }
            if (sk.mat === 'iri' && !o.noEcho) {
                ctx.globalAlpha = 0.3; ctx.drawImage(this._buf, -78 + 4, -84 - 3, w2, h2);
                ctx.globalAlpha = 0.2; ctx.drawImage(this._buf, -78 - 5, -84 + 3, w2, h2);
            }
            ctx.restore();
        }
        ctx.restore();
    },

    /* сияние под героем (аддитивное) */
    /* Мягкое свечение под героем. Градиент создаётся один раз на цвет/альфу
       и рисуется через translate — иначе каждый кадр новый радиальный градиент. */
    glow: function (ctx, x, y, r, color, a) {
        var key = color + '|' + a + '|' + r;
        var cache = this._glowC || (this._glowC = {});
        var g = cache[key];
        if (!g || g.ctx !== ctx) {
            g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
            g.addColorStop(0, Utils.rgba(color, a)); g.addColorStop(1, Utils.rgba(color, 0));
            g.ctx = ctx; cache[key] = g;
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.translate(x, y); ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
    },

    /* портрет для магазина/меню: рисует героя по центру холста */
    portrait: function (canvas, skin, t, opts) {
        opts = opts || {};
        var c = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
        var sc = (opts.scale || 1) * Math.min(W / 92, H / 74);
        this.glow(c, W * 0.52, H * 0.55, W * 0.5, skin.glow, 0.32);
        this.draw(c, { x: W * 0.56, y: H * 0.88, scale: sc, t: t || 0, mode: opts.mode || 'stand', run: opts.run || 0, skin: skin, res: 1, vy: opts.vy || 0, noDetail: !!opts.noDetail });
    }
};

Hand.PALM_Y = PALM_Y;
})();
