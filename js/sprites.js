/* ВЕЩЬ — спрайты уровня. Строятся один раз при загрузке уровня из его палитры
   (земля, платформы, шипы, батуты, монеты, сундуки, орбы...) в разрешении экрана. */
(function () {
'use strict';
var TAU = Math.PI * 2;

/* ---- цвет ---- */
function rgbOf(h) { h = h.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hexOf(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
function mixC(a, b, t) { var x = rgbOf(a), y = rgbOf(b); return hexOf([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
function lightC(c, t) { return mixC(c, '#ffffff', t); }
function darkC(c, t) { return mixC(c, '#000000', t); }
function alphaC(c, a) { var x = rgbOf(c); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + a + ')'; }
/* Сдвиг цвета к свету или в тень. t = -0.5..0.5: темнее или светлее. */
function shade(c, t) {
    if (Math.abs(t) < 0.02) return c;
    var x = rgbOf(c), k = t > 0 ? (255 - x[0]) * t : x[0] * -t;
    var g2 = t > 0 ? (255 - x[1]) * t : x[1] * -t;
    var b = t > 0 ? (255 - x[2]) * t : x[2] * -t;
    return hexOf([x[0] + k, x[1] + g2, x[2] + b]);
}
function rngOf(seed) { var a = seed >>> 0; var f = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.get = function () { return a; }; f.set = function (v) { a = v; }; return f; }
/* Градиенты кэшируем: createLinearGradient/createRadialGradient в каждом
   кадре — это лишние объекты, работа для GPU и мусор для сборщика. Ключ —
   все координаты и цвета, плюс сам контекст (градиент привязан к канвасу). */
var GRAD = { n: 0 };
function gradGet(key, c) { var h = GRAD[key]; return (h && h.c === c) ? h.g : null; }
function gradPut(key, c, g) {
    if (GRAD.n > 300) GRAD = { n: 0 };
    GRAD[key] = { c: c, g: g }; GRAD.n++;
}
function lg(c, x0, y0, x1, y1, st) {
    var key = 'l|' + x0 + '|' + y0 + '|' + x1 + '|' + y1 + '|' + st.join(';');
    var hit = gradGet(key, c); if (hit) return hit;
    var g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    gradPut(key, c, g); return g;
}
function rg(c, x, y, r0, r1, st) {
    var key = 'r|' + x + '|' + y + '|' + r0 + '|' + r1 + '|' + st.join(';');
    var hit = gradGet(key, c); if (hit) return hit;
    var g = c.createRadialGradient(x, y, r0, x, y, r1); st.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    gradPut(key, c, g); return g;
}
function rr(c, x, y, w, h, r) {
    if (typeof r === 'number') r = [r, r, r, r];
    c.beginPath(); c.moveTo(x + r[0], y); c.lineTo(x + w - r[1], y); c.quadraticCurveTo(x + w, y, x + w, y + r[1]);
    c.lineTo(x + w, y + h - r[2]); c.quadraticCurveTo(x + w, y + h, x + w - r[2], y + h); c.lineTo(x + r[3], y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r[3]); c.lineTo(x, y + r[0]); c.quadraticCurveTo(x, y, x + r[0], y); c.closePath();
}

/* стиль земли по уровню (индекс 0..28) */
var GROUND_STYLE = ['grass', 'metal', 'metal', 'crystal', 'lava', 'ice', 'grass', 'lava', 'candy', 'stone', 'grass', 'sand', 'sand', 'metal', 'candy', 'rock', 'lava', 'grass', 'slime', 'clouds', 'metal', 'lava', 'ice', 'stone', 'metal', 'rock', 'crystal', 'metal', 'lava'];
var SPIKE_STYLE = ['thorn', 'metal', 'metal', 'crystal', 'thorn', 'crystal', 'thorn', 'thorn', 'crystal', 'metal', 'thorn', 'thorn', 'thorn', 'metal', 'thorn', 'metal', 'thorn', 'thorn', 'thorn', 'crystal', 'metal', 'thorn', 'crystal', 'thorn', 'metal', 'metal', 'crystal', 'crystal', 'thorn'];

/* Собственные цвета предметов комнат. Ключи совпадают с look в уровнях.
   accent — то, что видно по краю (кант, ручка), mark — мелкая деталь. */
var ITEM_COLOR = {
    pillow:    { main: '#f6ecf2', accent: '#e39bb4', mark: '#c96f92' },
    headboard: { main: '#8a5a3b', accent: '#e8cba4', mark: '#c9a06a' },
    nightstand:{ main: '#7a4f36', accent: '#e0b070', mark: '#f0c86a' },
    lamp:      { main: '#5a4636', accent: '#ffd98a', mark: '#ffe9b0' },
    glass:     { main: '#cfe9f2', accent: '#8fd4e8', mark: '#ffffff' },
    board:     { main: '#c9a06a', accent: '#a87c48', mark: '#8a6134' },
    knife:     { main: '#d7dee6', accent: '#6b4a3a', mark: '#d9b45a' },
    grater:    { main: '#c3ccd6', accent: '#8d99a6', mark: '#6d7885' },
    shoe:      { main: '#9c5f33', accent: '#f0e2c8', mark: '#e8d2a8' },
    rack:      { main: '#6d4630', accent: '#a9743f', mark: '#9c5f33' },
    umbrella:  { main: '#2f8f8a', accent: '#1d5f5c', mark: '#ffd166' },
    mattress:  { main: '#f4f1e6', accent: '#7fb2c4', mark: '#e2b6c4' },
    toothglass:{ main: '#cfe6ef', accent: '#8fd4e8', mark: '#ffffff' },
    tub:       { main: '#eef7fa', accent: '#a9d8e6', mark: '#5ad2e6' },
    towel:     { main: '#f0d9c4', accent: '#c48a6a', mark: '#8fbf6a' },
    sink:      { main: '#dfe9ee', accent: '#9fb6c0', mark: '#c8f4ff' },
    soapbox:   { main: '#f6e6c8', accent: '#d9a441', mark: '#ffb3c7' },
    pot:       { main: '#8f9aa4', accent: '#4d5760', mark: '#c9d4dc' },
    plate:     { main: '#f4f1e8', accent: '#d8d2c0', mark: '#8fb8c8' },
    cup:       { main: '#f7f2e8', accent: '#c98bb0', mark: '#e07a5f' },
    teapot:    { main: '#e8eef2', accent: '#7fa8b8', mark: '#ff9bb0' },
    chair:     { main: '#9c6b3f', accent: '#d3a06a', mark: '#6b4526' },
    doormat:   { main: '#b06a3f', accent: '#e0a878', mark: '#7a4326' },
    mat:       { main: '#c8b48a', accent: '#8f7a52', mark: '#e0d0a8' },
    book:      { main: '#a8463f', accent: '#3f5a7a', mark: '#e8c86a' },
    desklamp:  { main: '#c8a23c', accent: '#ffe9a8', mark: '#6b4a2a' },
    inkpot:    { main: '#2f3a4a', accent: '#1a2230', mark: '#8fb8c8' },
    papers:    { main: '#f2eee0', accent: '#d8d2c0', mark: '#c85a4a' },
    block:     { main: '#ffd166', accent: '#ff6b9d', mark: '#5ad2e6' },
    toybox:    { main: '#e07a5f', accent: '#a8463f', mark: '#ffd166' },
    ball:      { main: '#5ad2e6', accent: '#2f8f8a', mark: '#ffd166' },
    horse:     { main: '#c98bb0', accent: '#8f5f86', mark: '#ffe9c8' },
    hanger:    { main: '#c9ccd2', accent: '#8f959e', mark: '#e8e2cf' },
    shirt:     { main: '#8fb8c8', accent: '#5d8a9c', mark: '#f2eee0' },
    hatbox:    { main: '#c8a23c', accent: '#8f6f22', mark: '#e07a5f' },
    suitcase:  { main: '#8f5a3f', accent: '#5f3a28', mark: '#e8c86a' },
    toolbox:   { main: '#c94f3f', accent: '#8f3328', mark: '#c9d4dc' },
    saw:       { main: '#c9d4dc', accent: '#8f959e', mark: '#a8463f' },
    plank:     { main: '#c9a06a', accent: '#8f6f45', mark: '#6b4526' },
    paintcan:  { main: '#9aa4ae', accent: '#f0a03c', mark: '#c94f3f' },
    jar:       { main: '#cfe0b8', accent: '#9cb87a', mark: '#e8f0d0' },
    sack:      { main: '#d8c49a', accent: '#a89060', mark: '#8f6f45' },
    barrel:    { main: '#a8763f', accent: '#6b4526', mark: '#d3a06a' },
    crate:     { main: '#c9a06a', accent: '#8f6f45', mark: '#6b4526' }
};

var ITEM_NEW = {
    /* Стакан с водой и зубной щёткой - обычное дело на тумбочке. */
    toothglass: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        var gh = 30, gy = h - gh, gx = 6;
        c.fillStyle = alphaC(lite, 0.3);
        c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + 30, gy); c.lineTo(gx + 25, h); c.lineTo(gx + 5, h); c.closePath(); c.fill();
        c.fillStyle = alphaC(glow, 0.55); c.fillRect(gx + 4, h - 13, 23, 13);
        line([[gx, gy], [gx + 30, gy]], alphaC('#ffffff', 0.9), 2.6);
        /* щётка: ручка и щетинки */
        c.save(); c.translate(gx + 15, gy + 2); c.rotate(-0.42 + r() * 0.2);
        c.fillStyle = acc; c.fillRect(-1.6, -14, 3.2, 16);
        c.fillStyle = mid; rr(c, -4, -30, 8, 17, 3); c.fill();
        c.fillStyle = alphaC('#ffffff', 0.85);
        for (var tb = -3; tb < 4; tb += 2) c.fillRect(tb, -29, 1.2, 8);
        c.restore();
    },
    tub: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Ванна: бортик, ножки и блик воды. Она широкая и низкая, поэтому
           рисуется не блоком, а чашей с толстым краем. */
        var th = 34, ty = h - th;
        c.fillStyle = lg(c, 0, ty, 0, h, [[0, lightC(lite, 0.25)], [1, darkC(lite, 0.22)]]);
        c.beginPath(); c.moveTo(4, ty + 4); c.quadraticCurveTo(4, h, 22, h);
        c.lineTo(cw - 22, h); c.quadraticCurveTo(cw - 4, h, cw - 4, ty + 4); c.closePath(); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        /* вода */
        c.fillStyle = alphaC(glow, 0.5);
        c.beginPath(); c.moveTo(10, ty + 12); c.lineTo(cw - 10, ty + 12);
        c.lineTo(cw - 20, h - 4); c.lineTo(20, h - 4); c.closePath(); c.fill();
        /* бортик */
        box(0, ty - 6, cw, 12, 6, lightC(lite, 0.3));
        c.fillStyle = alphaC('#ffffff', 0.6); c.fillRect(14, ty + 16, cw * 0.3, 3);
    },
    towel: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Полотенце: сложенный прямоугольник с бахромой и полосой. */
        var wh = 40, wy = h - wh;
        box(8, wy, cw - 16, wh, 5, lg(c, 0, wy, 0, h, [[0, lightC(lite, 0.2)], [1, darkC(lite, 0.2)]]));
        c.fillStyle = alphaC(acc, 0.8); c.fillRect(16, wy + 9, cw - 32, 7);
        c.fillStyle = alphaC(lip, 0.6); c.fillRect(16, wy + 21, cw - 32, 4);
        c.strokeStyle = alphaC(dark, 0.5); c.lineWidth = 1.6;
        for (var tx = 15; tx < cw - 12; tx += 7) { c.beginPath(); c.moveTo(tx, h); c.lineTo(tx, h - 5); c.stroke(); }
    },
    sink: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Раковина: чаша, смеситель и зеркало-подложка. */
        var sh = 26, sy = h - sh;
        c.fillStyle = lg(c, 0, sy, 0, h, [[0, lightC(lite, 0.3)], [1, darkC(lite, 0.18)]]);
        c.beginPath(); c.moveTo(6, sy); c.lineTo(cw - 6, sy); c.lineTo(cw - 16, h); c.lineTo(16, h); c.closePath(); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        /* смеситель */
        c.strokeStyle = dark; c.lineWidth = 4;
        c.beginPath(); c.moveTo(cw * 0.5, sy); c.lineTo(cw * 0.5, sy - 16);
        c.quadraticCurveTo(cw * 0.5 + 14, sy - 16, cw * 0.5 + 12, sy - 6); c.stroke();
        c.fillStyle = alphaC(glow, 0.8); c.beginPath(); c.ellipse(cw * 0.5 + 12, sy - 5, 2.4, 3.6, 0, 0, TAU); c.fill();
        box(0, sy - 3, cw, 7, 3, lightC(lite, 0.35));
    },
    soapbox: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Мыло в коробочке: блок, обёртка и блик. */
        var bh = 22, by = h - bh;
        box(12, by, cw - 24, bh, 6, lg(c, 0, by, 0, h, [[0, lightC(lite, 0.3)], [1, darkC(lite, 0.25)]]));
        c.fillStyle = alphaC(acc, 0.7); rr(c, 12, by + 6, cw - 24, 6, 3); c.fill();
        c.fillStyle = alphaC('#ffffff', 0.7); c.beginPath(); c.ellipse(cw * 0.36, by + bh * 0.45, 5, 2.6, -0.4, 0, TAU); c.fill();
    },
    pot: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Кастрюля: корпус, две ручки, крышка со Knob. */
        var ph = 34, py = h - ph;
        c.fillStyle = lg(c, 0, py, 0, h, [[0, lightC(mid, 0.35)], [0.6, mid], [1, dark]]);
        rr(c, 8, py + 6, cw - 16, ph - 6, [4, 4, 8, 8]); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        c.strokeStyle = dark; c.lineWidth = 5;
        c.beginPath(); c.moveTo(10, py + 12); c.lineTo(2, py + 12); c.stroke();
        c.beginPath(); c.moveTo(cw - 10, py + 12); c.lineTo(cw - 2, py + 12); c.stroke();
        box(6, py - 4, cw - 12, 10, 5, lightC(mid, 0.4));
        c.fillStyle = acc; c.beginPath(); c.arc(cw / 2, py - 9, 4.2, 0, TAU); c.fill();
    },
    plate: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Тарелка стопкой: видно каждую тарелку, иначе это просто круг. */
        var n = 3 + Math.floor(r() * 2);
        for (var i2 = 0; i2 < n; i2++) {
            var yy = h - 8 - i2 * 7;
            c.fillStyle = i2 % 2 ? lightC(lite, 0.22 - i2 * 0.04) : lightC(lite, 0.3 - i2 * 0.04);
            c.beginPath(); c.ellipse(cw / 2, yy, cw * 0.42, 8, 0, 0, TAU); c.fill();
            c.lineWidth = 2; c.strokeStyle = S.ol; c.stroke();
        }
        c.fillStyle = alphaC(acc, 0.5);
        c.beginPath(); c.ellipse(cw / 2, h - 8 - n * 7, cw * 0.2, 4, 0, 0, TAU); c.fill();
    },
    cup: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Чашка с блюдцем и ручкой; у чашек разный размер. */
        var ch = 24 + r() * 8, cy2 = h - ch - 5;
        c.fillStyle = alphaC(lip, 0.5); c.beginPath(); c.ellipse(cw * 0.44, h - 4, cw * 0.3, 5, 0, 0, TAU); c.fill();
        c.fillStyle = lg(c, 0, cy2, 0, h - 5, [[0, lightC(lite, 0.35)], [1, darkC(lite, 0.18)]]);
        c.beginPath(); c.moveTo(8, cy2); c.lineTo(30 + cw * 0.1, cy2); c.lineTo(26 + cw * 0.1, h - 6); c.lineTo(12, h - 6); c.closePath(); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.strokeStyle = alphaC(acc, 0.9); c.lineWidth = 3.4;
        c.beginPath(); c.arc(30 + cw * 0.1, cy2 + ch * 0.42, 6, -1.1, 1.1); c.stroke();
        c.fillStyle = alphaC('#2a1a10', 0.7);
        c.beginPath(); c.ellipse(19 + cw * 0.05, cy2 + 4, 9, 2.6, 0, 0, TAU); c.fill();
    },
    teapot: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Чайник: круглое тело, крышка, носик и ручка. */
        var th = 34, cy3 = h - th * 0.62;
        c.fillStyle = lg(c, 0, cy3 - 18, 0, cy3 + 16, [[0, lightC(lite, 0.4)], [1, darkC(lite, 0.16)]]);
        c.beginPath(); c.ellipse(cw * 0.46, cy3 + 6, 20, 17, 0, 0, TAU); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        /* носик */
        c.strokeStyle = lite; c.lineWidth = 6; c.beginPath();
        c.moveTo(cw * 0.62, cy3 + 2); c.quadraticCurveTo(cw * 0.82, cy3 - 4, cw * 0.84, cy3 - 14); c.stroke();
        c.strokeStyle = dark; c.lineWidth = 3;
        c.beginPath(); c.moveTo(cw * 0.32, cy3 - 2); c.quadraticCurveTo(cw * 0.16, cy3 + 2, cw * 0.2, cy3 + 14); c.stroke();
        /* крышка */
        c.fillStyle = lite; c.beginPath(); c.ellipse(cw * 0.46, cy3 - 11, 11, 4, 0, 0, TAU); c.fill();
        c.fillStyle = acc; c.beginPath(); c.arc(cw * 0.46, cy3 - 16, 3, 0, TAU); c.fill();
    },
    chair: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Спинка стула: две стойки, перекладины и сиденье. */
        var chh = 50, ty = h - chh;
        box(8, ty, cw - 16, 15, 6, lg(c, 0, ty, 0, ty + 15, [[0, lightC(mid, 0.3)], [1, dark]]));
        box(8, ty + 22, cw - 16, 13, 6, lightC(mid, 0.18));
        body(darkC(mid, 0.3)); c.fillRect(12, ty + 35, 9, chh - 35); c.fillRect(cw - 21, ty + 35, 9, chh - 35);
        box(2, h - 12, cw - 4, 12, 4, lightC(mid, 0.35));
    },
    doormat: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Коврик: плоский, с бахромой и полосой - лежит на полу, поэтому низкий. */
        var mh = 13;
        box(4, h - mh, cw - 8, mh, 3, lg(c, 0, h - mh, 0, h, [[0, lightC(lite, 0.25)], [1, darkC(lite, 0.3)]]));
        c.strokeStyle = alphaC(dark, 0.6); c.lineWidth = 2;
        for (var mx3 = 14; mx3 < cw - 12; mx3 += 10) { c.beginPath(); c.moveTo(mx3, h - mh + 2); c.lineTo(mx3, h - 2); c.stroke(); }
        c.fillStyle = alphaC(acc, 0.65); c.fillRect(10, h - mh + 4, cw - 20, 4);
    },
    mat: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Коврик в клетку. */
        var mh = 15;
        box(2, h - mh, cw - 4, mh, 3, lightC(lite, 0.1));
        c.strokeStyle = alphaC(dark, 0.45); c.lineWidth = 1.6;
        for (var gx2 = 8; gx2 < cw - 6; gx2 += 11) { c.beginPath(); c.moveTo(gx2, h - mh + 1); c.lineTo(gx2, h - 1); c.stroke(); }
        c.strokeStyle = alphaC(acc, 0.5); c.lineWidth = 3;
        c.beginPath(); c.moveTo(0, h - mh * 0.55); c.lineTo(cw, h - mh * 0.55); c.stroke();
    },
    book: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Стопка книг: корешки разной высоты и толщины. */
        var n = 2 + Math.floor(r() * 3), y2 = h;
        for (var b = 0; b < n; b++) {
            var bh2 = 9 + r() * 6, bw2 = cw - 16 - r() * 20;
            y2 -= bh2 + 2;
            box(8 + r() * 6, y2, bw2, bh2, 2, r() % 2 ? mid : lite);
            c.fillStyle = alphaC(acc, 0.9); c.fillRect(8 + 8, y2 + bh2 * 0.3, 7, bh2 * 0.4);
            c.fillStyle = alphaC('#ffffff', 0.85); c.fillRect(8 + 6, y2 + 2, bw2 - 12, 2);
        }
    },
    desklamp: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Настольная лампа: основание, ножка, плафон и свет. */
        c.fillStyle = dark; c.beginPath(); c.ellipse(cw / 2, h - 4, 17, 5, 0, 0, TAU); c.fill();
        c.strokeStyle = dark; c.lineWidth = 4; c.beginPath(); c.moveTo(cw / 2, h - 6); c.lineTo(cw / 2, h - 26); c.stroke();
        c.fillStyle = lg(c, 0, h - 42, 0, h - 22, [[0, lightC(acc, 0.4)], [1, acc]]);
        c.beginPath(); c.moveTo(cw / 2 - 18, h - 24); c.lineTo(cw / 2 - 10, h - 42);
        c.lineTo(cw / 2 + 10, h - 42); c.lineTo(cw / 2 + 18, h - 24); c.closePath(); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.save(); c.globalAlpha = 0.35; c.fillStyle = glow;
        c.beginPath(); c.moveTo(cw / 2 - 17, h - 24); c.lineTo(cw / 2 + 17, h - 24); c.lineTo(cw / 2 + 26, h + 2); c.lineTo(cw / 2 - 26, h + 2); c.closePath(); c.fill(); c.restore();
    },
    inkpot: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Чернильница: стеклянный пузырёк, пробка и перо рядом. */
        var ih = 22, iy = h - ih;
        c.fillStyle = alphaC(lite, 0.45); rr(c, 14, iy, 26, ih, 5); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; rr(c, 14, iy, 26, ih, 5); c.stroke();
        c.fillStyle = alphaC(dark, 0.8); rr(c, 17, iy + 10, 20, 11, 3); c.fill();
        box(18, iy - 8, 18, 9, 3, mid);
        /* перо */
        c.save(); c.translate(46, h - 4); c.rotate(-0.7 + r() * 0.2);
        c.fillStyle = alphaC(lip, 0.9); c.beginPath();
        c.moveTo(0, 0); c.quadraticCurveTo(3, -18, 9, -26); c.quadraticCurveTo(5, -12, 3, 0); c.closePath(); c.fill();
        c.restore();
    },
    papers: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Стопка бумаг с запиской на углу. */
        var n = 3 + Math.floor(r() * 3), y3 = h;
        for (var pp = 0; pp < n; pp++) {
            var ph2 = 6 + r() * 5, pw2 = cw - 18 - r() * 22;
            y3 -= ph2 + 1;
            c.save(); c.translate(8 + r() * 10, y3); c.rotate((r() - 0.5) * 0.1);
            c.fillStyle = lightC(lite, r() * 0.12); c.fillRect(0, 0, pw2, ph2);
            c.lineWidth = 1.6; c.strokeStyle = S.ol; c.strokeRect(0, 0, pw2, ph2); c.restore();
        }
        c.fillStyle = alphaC(acc, 0.8);
        c.save(); c.translate(14, h - 12); c.rotate(-0.25); c.fillRect(0, 0, 20, 12); c.restore();
    },
    block: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Кубики: два-три куба разного размера и цвета. */
        var b1 = Math.min(30, cw * 0.34);
        box(4, h - b1, b1, b1, 3, mid);
        c.fillStyle = alphaC(lip, 0.9); c.fillRect(4 + b1 * 0.25, h - b1 + b1 * 0.28, b1 * 0.5, b1 * 0.4);
        var b2 = b1 * 0.82;
        box(4 + b1 + 6, h - b2, b2, b2, 3, lip);
        c.fillStyle = alphaC(mid, 0.9); c.fillRect(4 + b1 + 6 + b2 * 0.25, h - b2 + b2 * 0.28, b2 * 0.5, b2 * 0.4);
        if (cw > 110) {
            var b3 = b1 * 0.68;
            box(4 + b1 * 2 + 14, h - b3, b3, b3, 3, acc);
            c.fillStyle = alphaC('#ffffff', 0.8); c.fillRect(4 + b1 * 2 + 14 + b3 * 0.28, h - b3 + b3 * 0.3, b3 * 0.44, b3 * 0.36);
        }
    },
    toybox: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Сундук с игрушками: крышка приоткрыта, внутри торчат предметы. */
        var bh3 = 26, by2 = h - bh3;
        box(8, by2 + 8, cw - 16, bh3 - 8, 4, lg(c, 0, by2, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]));
        c.save(); c.translate(cw / 2, by2 + 8); c.rotate(-0.25);
        c.fillStyle = lightC(mid, 0.45); rr(c, -(cw - 16) / 2, -9, cw - 16, 9, 4); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.strokeRect(-(cw - 16) / 2, -9, cw - 16, 9); c.restore();
        c.fillStyle = alphaC(acc, 0.85); c.fillRect(cw / 2 - 7, by2 + 16, 14, 8);
        /* торчащие из сундука игрушки */
        c.fillStyle = lip; c.beginPath(); c.arc(cw * 0.28, by2 + 4, 5, 0, TAU); c.fill();
        c.fillStyle = acc; c.fillRect(cw * 0.62, by2 - 4, 6, 12);
    },
    ball: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Мяч: круг с полосами и бликом; рядом — второй, поменьше. */
        var R = 19;
        c.fillStyle = lg(c, cw / 2 - R, h - R * 2, cw / 2 + R, h, [[0, lightC(mid, 0.4)], [1, dark]]);
        c.beginPath(); c.arc(cw * 0.42, h - R, R, 0, TAU); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        c.strokeStyle = alphaC(lip, 0.9); c.lineWidth = 3.4;
        c.beginPath(); c.arc(cw * 0.42, h - R, R * 0.55, -0.5, 0.6); c.stroke();
        c.fillStyle = alphaC('#ffffff', 0.75); c.beginPath(); c.ellipse(cw * 0.42 - 6, h - R - 7, 5, 3, -0.5, 0, TAU); c.fill();
        if (cw > 100) {
            c.fillStyle = lightC(acc, 0.2); c.beginPath(); c.arc(cw * 0.78, h - 12, 12, 0, TAU); c.fill();
            c.lineWidth = 2; c.strokeStyle = S.ol; c.stroke();
        }
    },
    horse: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Лошадка-качалка: корпус, голова, ноги и дуга-полозья. */
        c.strokeStyle = dark; c.lineWidth = 4;
        c.beginPath(); c.moveTo(16, h - 2); c.quadraticCurveTo(cw / 2, h + 6, cw - 16, h - 2); c.stroke();
        c.fillStyle = lg(c, 0, h - 30, 0, h - 4, [[0, lightC(mid, 0.3)], [1, dark]]);
        c.beginPath(); c.ellipse(cw * 0.5, h - 20, 26, 11, 0, 0, TAU); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.beginPath(); c.ellipse(cw * 0.76, h - 32, 10, 8, 0.4, 0, TAU); c.fill();
        c.strokeStyle = S.ol; c.stroke();
        c.strokeStyle = dark; c.lineWidth = 4;
        [cw * 0.34, cw * 0.44, cw * 0.56, cw * 0.66].forEach(function (lx) {
            c.beginPath(); c.moveTo(lx, h - 14); c.lineTo(lx, h - 2); c.stroke();
        });
        c.fillStyle = acc; c.beginPath(); c.moveTo(cw * 0.5, h - 30); c.lineTo(cw * 0.47, h - 40); c.lineTo(cw * 0.53, h - 40); c.closePath(); c.fill();
    },
    hanger: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Вешалка: крючок и треугольная рамка. Её верх — и есть поверхность. */
        c.strokeStyle = mid; c.lineWidth = 3.4;
        c.beginPath(); c.moveTo(cw * 0.26, h - 12); c.lineTo(cw / 2, h - 30); c.lineTo(cw * 0.74, h - 12); c.closePath(); c.stroke();
        c.lineWidth = 3.4; c.beginPath(); c.moveTo(cw * 0.26, h - 12); c.lineTo(cw * 0.74, h - 12); c.stroke();
        c.beginPath(); c.arc(cw / 2, h - 35, 5, Math.PI * 0.9, TAU * 0.95); c.stroke();
        c.strokeStyle = alphaC(lip, 0.7); c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(cw * 0.34, h - 17); c.lineTo(cw / 2, h - 27); c.stroke();
    },
    shirt: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Рубашка на плечиках: воротник, рукава, пуговицы. */
        var shh = 40, sy3 = h - shh;
        c.fillStyle = lg(c, 0, sy3, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]);
        c.beginPath();
        c.moveTo(cw * 0.32, sy3 + 6); c.lineTo(cw * 0.18, sy3 + 2); c.lineTo(4, sy3 + 18); c.lineTo(16, sy3 + 26);
        c.lineTo(16, h); c.lineTo(cw - 16, h); c.lineTo(cw - 16, sy3 + 26); c.lineTo(cw - 4, sy3 + 18);
        c.lineTo(cw * 0.82, sy3 + 2); c.lineTo(cw * 0.68, sy3 + 6);
        c.quadraticCurveTo(cw / 2, sy3 + 14, cw * 0.32, sy3 + 6); c.closePath(); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = alphaC(lip, 0.55); c.beginPath();
        c.moveTo(cw * 0.36, sy3 + 5); c.lineTo(cw / 2, sy3 + 15); c.lineTo(cw * 0.64, sy3 + 5); c.closePath(); c.fill();
        c.fillStyle = alphaC(acc, 0.9);
        for (var bt = 0; bt < 3; bt++) { c.beginPath(); c.arc(cw / 2, sy3 + 18 + bt * 8, 2.2, 0, TAU); c.fill(); }
    },
    hatbox: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Шляпная коробка: круглая крышка и лента. */
        var bh4 = 26, by3 = h - bh4;
        box(12, by3, cw - 24, bh4, 5, lg(c, 0, by3, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]));
        c.fillStyle = lightC(mid, 0.4); c.beginPath(); c.ellipse(cw / 2, by3, (cw - 24) / 2, 7, 0, 0, TAU); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = alphaC(acc, 0.85); c.fillRect(12, by3 + 9, cw - 24, 5);
    },
    suitcase: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Чемодан: корпус, ремни, замок и ручка сверху. */
        var sh2 = 34, sy4 = h - sh2;
        c.strokeStyle = dark; c.lineWidth = 4;
        c.beginPath(); c.moveTo(cw / 2 - 11, sy4); c.quadraticCurveTo(cw / 2, sy4 - 13, cw / 2 + 11, sy4); c.stroke();
        box(6, sy4 + 4, cw - 12, sh2 - 4, 5, lg(c, 0, sy4, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]));
        c.fillStyle = alphaC(dark, 0.8); c.fillRect(cw * 0.3, sy4 + 4, 6, sh2 - 4); c.fillRect(cw * 0.62, sy4 + 4, 6, sh2 - 4);
        c.fillStyle = acc; c.fillRect(cw / 2 - 5, sy4 + 11, 10, 7);
    },
    toolbox: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Ящик с инструментом: корпус, крышка, ручка и замок. */
        var tb2 = 28, ty4 = h - tb2;
        box(6, ty4 + 7, cw - 12, tb2 - 7, 4, lg(c, 0, ty4, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]));
        c.strokeStyle = dark; c.lineWidth = 3.4;
        c.beginPath(); c.moveTo(cw / 2 - 12, ty4 + 7); c.quadraticCurveTo(cw / 2, ty4 - 2, cw / 2 + 12, ty4 + 7); c.stroke();
        c.fillStyle = alphaC(lip, 0.9); c.fillRect(8, ty4 + 14, cw - 16, 4);
        c.fillStyle = acc; c.fillRect(cw / 2 - 4, ty4 + 20, 8, 5);
    },
    saw: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Пила: полотно с зубьями и рукоять. */
        var sw2 = 22, sy5 = h - sw2;
        c.fillStyle = lg(c, 0, sy5, 0, h, [[0, '#ffffff'], [1, '#b9c4cd']]);
        c.beginPath(); c.moveTo(4, sy5); c.lineTo(cw * 0.62, sy5); c.lineTo(cw * 0.62, h); c.lineTo(4, h); c.closePath(); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = alphaC(dark, 0.85);
        for (var tx2 = 8; tx2 < cw * 0.6; tx2 += 9) { c.beginPath(); c.moveTo(tx2, h); c.lineTo(tx2 + 4, h - 5); c.lineTo(tx2 + 8, h); c.closePath(); c.fill(); }
        box(cw * 0.62, sy5 - 3, cw * 0.3, sw2 + 6, 6, lightC(accentOf(mid), 0.2));
    },
    plank: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Доска: брусок с торцевыми волокнами и двумя гвоздями. */
        var pl2 = 16, py3 = h - pl2;
        box(4, py3, cw - 8, pl2, 3, lg(c, 0, py3, 0, h, [[0, lightC(mid, 0.3)], [1, darkC(mid, 0.28)]]));
        c.strokeStyle = alphaC(dark, 0.45); c.lineWidth = 1.4;
        for (var px3 = 16; px3 < cw - 14; px3 += 18) { c.beginPath(); c.moveTo(px3, py3 + 2); c.lineTo(px3, py3 + pl2 - 2); c.stroke(); }
        c.fillStyle = alphaC(acc, 0.9);
        c.beginPath(); c.arc(12, py3 + pl2 / 2, 2.2, 0, TAU); c.fill();
        c.beginPath(); c.arc(cw - 12, py3 + pl2 / 2, 2.2, 0, TAU); c.fill();
    },
    paintcan: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Банка краски: корпус, ободок, крышка и потёк. */
        var pc = 32, py4 = h - pc;
        box(14, py4 + 6, cw - 28, pc - 6, 4, lg(c, 0, py4, 0, h, [[0, lightC(mid, 0.35)], [1, dark]]));
        c.fillStyle = lightC(mid, 0.45); c.beginPath(); c.ellipse(cw / 2, py4 + 6, (cw - 28) / 2, 6, 0, 0, TAU); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = alphaC(acc, 0.9); c.beginPath(); c.ellipse(cw / 2, py4 + 6, (cw - 28) / 2 - 5, 3.4, 0, 0, TAU); c.fill();
        c.fillStyle = alphaC(acc, 0.55); c.fillRect(20, py4 + 16, 7, 12);
    },
    jar: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Банка с закаткой: стекло, содержимое, крышка и этикетка. */
        var jh = 30, jy = h - jh, jx = 10;
        c.fillStyle = alphaC(lite, 0.4); rr(c, jx, jy, 30, jh, 5); c.fill();
        c.fillStyle = alphaC(mid, 0.75); rr(c, jx + 4, jy + 10, 22, jh - 14, 3); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = S.ol; rr(c, jx, jy, 30, jh, 5); c.stroke();
        box(jx - 2, jy - 7, 34, 8, 3, lightC(mid, 0.45));
        c.fillStyle = alphaC(lip, 0.85); c.fillRect(jx + 6, jy + 15, 18, 8);
        c.fillStyle = alphaC('#ffffff', 0.6); c.fillRect(jx + 4, jy + 5, 3, 16);
    },
    sack: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Мешок: завязанный верх, выпуклое тело, складки. */
        var sh3 = 38, sy6 = h - sh3;
        c.fillStyle = lg(c, 0, sy6, 0, h, [[0, lightC(mid, 0.28)], [1, darkC(mid, 0.25)]]);
        c.beginPath();
        c.moveTo(cw * 0.34, sy6 + 6); c.quadraticCurveTo(cw * 0.06, h - 8, cw * 0.2, h);
        c.lineTo(cw * 0.8, h); c.quadraticCurveTo(cw * 0.94, h - 8, cw * 0.66, sy6 + 6); c.closePath(); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = dark; c.fillRect(cw * 0.32, sy6, cw * 0.36, 8);
        c.strokeStyle = alphaC(dark, 0.45); c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(cw * 0.42, sy6 + 12); c.quadraticCurveTo(cw * 0.5, h - 14, cw * 0.58, sy6 + 12); c.stroke();
        c.fillStyle = alphaC(lip, 0.7); c.fillRect(cw * 0.4, sy6 + 18, cw * 0.2, 7);
    },
    barrel: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Бочка: выпуклый корпус, два обода и верхняя доска. */
        var br2 = 40, by4 = h - br2;
        c.fillStyle = lg(c, 0, by4, 0, h, [[0, lightC(mid, 0.32)], [0.55, mid], [1, dark]]);
        c.beginPath();
        c.moveTo(cw * 0.26, by4); c.quadraticCurveTo(cw * 0.12, (by4 + h) / 2, cw * 0.26, h);
        c.lineTo(cw * 0.74, h); c.quadraticCurveTo(cw * 0.88, (by4 + h) / 2, cw * 0.74, by4); c.closePath(); c.fill();
        c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        c.fillStyle = alphaC(dark, 0.8);
        c.fillRect(cw * 0.16, by4 + 12, cw * 0.68, 5); c.fillRect(cw * 0.16, h - 18, cw * 0.68, 5);
        c.fillStyle = lightC(mid, 0.4); c.beginPath(); c.ellipse(cw / 2, by4, cw * 0.24, 6, 0, 0, TAU); c.fill();
        c.lineWidth = 2; c.strokeStyle = S.ol; c.stroke();
    },
    crate: function (c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body) {
        /* Ящик: планки, диагональ и уголки. */
        var cr2 = 34, cy5 = h - cr2;
        box(6, cy5, cw - 12, cr2, 3, lg(c, 0, cy5, 0, h, [[0, lightC(mid, 0.3)], [1, dark]]));
        c.strokeStyle = alphaC(dark, 0.6); c.lineWidth = 3;
        c.beginPath(); c.moveTo(10, cy5 + 4); c.lineTo(cw - 10, h - 4); c.moveTo(cw - 10, cy5 + 4); c.lineTo(10, h - 4); c.stroke();
        c.strokeStyle = alphaC(lip, 0.7); c.lineWidth = 3;
        c.beginPath(); c.moveTo(6, cy5 + 6); c.lineTo(cw - 6, cy5 + 6); c.stroke();
        c.fillStyle = alphaC(acc, 0.8);
        c.fillRect(10, cy5 + 3, 5, 5); c.fillRect(cw - 15, cy5 + 3, 5, 5);
    }
};
/* Мелкий помощник: у доски свой оттенок, берём его из pal. */
function accentOf(c2) { return c2; }
var Sprites = window.Sprites = {
    vs: 2, cache: null, levelIdx: -1, S: null,

    setScale: function (vs) {
        vs = Math.min(3, Math.max(1, vs));
        if (Math.abs(vs - this.vs) > 0.15) { this.vs = vs; this.levelIdx = -1; this.S = null; }
    },

    mk: function (w, h, readable) {
        var cv = document.createElement('canvas'), vs = this.vs;
        cv.width = Math.max(1, Math.ceil(w * vs)); cv.height = Math.max(1, Math.ceil(h * vs));
        /* readable: холст остаётся в памяти CPU. Нужен там, где после рисования
           читаем пиксели (границы предмета): getImageData с GPU-канваса — это
           синхронное чтение с видеопамяти, до 30 мс на слабых устройствах. */
        var c = readable ? cv.getContext('2d', { willReadFrequently: true }) : cv.getContext('2d');
        c.scale(vs, vs);
        return { cv: cv, c: c, w: w, h: h };
    },

    /* набор спрайтов текущего уровня */
    forLevel: function (idx) {
        if (this.levelIdx === idx && this.S) return this.S;
        var lv = GD.levels[idx], P = lv.pal;
        /* стиль берём по исходному индексу уровня: позиция в списке меняется
           при добавлении новых уровней, а стиль должен остаться прежним */
        var si = lv.styleIdx !== undefined ? lv.styleIdx : idx;
        var S = { P: P, gs: P.gs || GROUND_STYLE[si] || 'stone', ss: P.ss || SPIKE_STYLE[si] || 'thorn', ol: darkC(P.soil, 0.62), platCache: {}, mpCache: {} };
        this.S = S; this.levelIdx = idx;
        S.ground = this.groundTile(S);
        S.spike = this.spike(S);
        S.coin = this.coinFrames();
        S.gem = this.gem();
        S.chestC = this.chest(false); S.chestO = this.chest(true);
        S.springA = this.spring(false); S.springB = this.spring(true);
        S.tramA = this.trampoline(false); S.tramB = this.trampoline(true);
        S.airPad = this.airPad(S);
        S.orb = this.orb();
        S.flag = this.flag(S);
        S.clock = this.clock();
        S.groundPat = null;
        return S;
    },

    /* ---------------- ЗЕМЛЯ: бесшовный тайл 256×112 ---------------- */
    groundTile: function (S) {
        var P = S.P, W = 256, H = 112, o = this.mk(W, H + 8), c = o.c, r = rngOf(hashStr(P.soil + S.gs)), gs = S.gs;
        c.translate(0, 8);                                   // 8 px сверху — под траву/иней
        var body = lg(c, 0, 0, 0, H, [[0, mixC(P.soil, P.lip, 0.22)], [0.14, mixC(P.soil, P.lip, 0.06)], [0.55, P.soil], [1, darkC(P.soil, 0.55)]]);
        c.fillStyle = body; c.fillRect(0, 0, W, H);
        function wrapDo(x, m, fn) { var st = r.get(); fn(x); if (x < m) { r.set(st); fn(x + W); } else if (x > W - m) { r.set(st); fn(x - W); } }
        c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
        var i;
        // фактура тела
        if (gs === 'stone' || gs === 'crystal' || gs === 'rock') {
            c.strokeStyle = alphaC(darkC(P.soil, 0.6), 0.55); c.lineWidth = 2;
            for (var row = 0; row < 4; row++) for (var col = -1; col < 5; col++) {
                var bx = col * 64 + (row % 2 ? 32 : 0), by = 20 + row * 24;
                c.fillStyle = alphaC(lightC(P.soil, 0.16 + r() * 0.1), 0.5); rr(c, bx + 2, by + 2, 58, 20, 5); c.fill(); c.stroke();
                c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(bx + 6, by + 4, 50, 3);
            }
        } else if (gs === 'metal') {
            c.fillStyle = 'rgba(255,255,255,0.05)'; for (i = 0; i < 8; i++) c.fillRect(i * 32, 16, 1.5, H);
            c.strokeStyle = alphaC(darkC(P.soil, 0.65), 0.7); c.lineWidth = 2;
            for (row = 0; row < 3; row++) { c.beginPath(); c.moveTo(0, 30 + row * 26); c.lineTo(W, 30 + row * 26); c.stroke(); }
            for (col = 0; col < 4; col++) { c.beginPath(); c.moveTo(col * 64 + 2, 16); c.lineTo(col * 64 + 2, H); c.stroke(); }
            for (row = 0; row < 3; row++) for (col = 0; col < 4; col++) { [8, 56].forEach(function (dx) { c.fillStyle = lightC(P.soil, 0.35); c.beginPath(); c.arc(col * 64 + dx, 38 + row * 26, 2.2, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(col * 64 + dx + 0.6, 38.6 + row * 26, 1.2, 0, TAU); c.fill(); }); }
            c.fillStyle = alphaC(P.glow, 0.5); for (col = 0; col < 4; col++) c.fillRect(col * 64 + 22, 24 + (col % 2) * 26, 20, 3);
        } else if (gs === 'lava') {
            for (i = 0; i < 14; i++) wrapDo(r() * W, 30, function (x) { var y = 24 + r() * 80, s = 8 + r() * 20; c.fillStyle = alphaC(darkC(P.soil, 0.4), 0.55); c.beginPath(); c.ellipse(x, y, s, s * 0.6, 0, 0, TAU); c.fill(); });
            c.strokeStyle = P.acc; c.lineWidth = 2.4; c.lineCap = 'round'; c.shadowColor = P.lip; c.shadowBlur = 8;
            for (i = 0; i < 6; i++) wrapDo(r() * W, 40, function (x) { var y = 26 + r() * 70; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 14 + r() * 14, y + 8 + r() * 12); c.lineTo(x + 30 + r() * 16, y + 4 + r() * 10); c.stroke(); });
            c.shadowBlur = 0;
        } else if (gs === 'sand' || gs === 'candy') {
            for (i = 0; i < 22; i++) wrapDo(r() * W, 30, function (x) {
                var y = 24 + r() * 84, s = 2 + r() * 5; c.fillStyle = i % 3 === 0 ? alphaC(lightC(P.soil, 0.4), 0.6) : alphaC(darkC(P.soil, 0.3), 0.4);
                if (gs === 'candy' && i % 2) { c.fillStyle = [P.acc, '#ffd24a', '#5ad8ff', '#fff'][i % 4]; c.save(); c.translate(x, y); c.rotate(r() * 3); rr(c, -5, -1.6, 10, 3.2, 1.6); c.fill(); c.restore(); }
                else { c.beginPath(); c.ellipse(x, y, s * 1.4, s, 0, 0, TAU); c.fill(); }
            });
            c.strokeStyle = alphaC(lightC(P.soil, 0.35), 0.45); c.lineWidth = 2; c.lineCap = 'round';
            for (i = 0; i < 5; i++) { var yy = 32 + i * 16; c.beginPath(); for (var x = 0; x <= W; x += 8) { var wy = yy + Math.sin(x * TAU / W * 2 + i) * 3; if (x === 0) c.moveTo(x, wy); else c.lineTo(x, wy); } c.stroke(); }
        } else if (gs === 'ice') {
            for (i = 0; i < 12; i++) wrapDo(r() * W, 30, function (x) { var y = 24 + r() * 80; c.fillStyle = alphaC('#ffffff', 0.22); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 14 + r() * 16, y + 6); c.lineTo(x + 6, y + 16 + r() * 8); c.closePath(); c.fill(); c.strokeStyle = alphaC('#ffffff', 0.45); c.lineWidth = 1.2; c.stroke(); });
        } else if (gs === 'slime') {
            for (i = 0; i < 16; i++) wrapDo(r() * W, 20, function (x) { var y = 24 + r() * 80, s = 3 + r() * 6; c.fillStyle = alphaC(lightC(P.lip, 0.3), 0.35); c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill(); c.strokeStyle = alphaC('#ffffff', 0.5); c.lineWidth = 1.2; c.beginPath(); c.arc(x - s * 0.2, y - s * 0.2, s * 0.6, 3.4, 4.8); c.stroke(); });
        } else if (gs === 'pillow') {
            /* подушки и одеяла: мягкая стежка вертикальными полосами.
               Цвета берём из P, а не из body: body здесь градиент,
               и rgbOf на нём падает. */
            for (i = 0; i < W; i += 64) {
                c.strokeStyle = alphaC(darkC(P.soil, 0.35), 0.5); c.lineWidth = 2;
                c.beginPath(); c.moveTo(i + 2, 6); c.quadraticCurveTo(i + 8, H * 0.6, i + 2, H - 6); c.stroke();
                c.fillStyle = alphaC(lightC(P.soil, 0.45), 0.3);
                c.beginPath(); c.ellipse(i + 18, H * 0.35, 9, 5, 0, 0, TAU); c.fill();
            }
            c.fillStyle = alphaC(P.glow, 0.25); c.fillRect(0, 4, W, 4);
        } else if (gs === 'glass') {
            /* стекло: полупрозрачные блики и пузырьки */
            c.fillStyle = alphaC('#ffffff', 0.14); c.fillRect(0, 0, W, H);
            for (i = 0; i < W; i += 48) {
                c.fillStyle = alphaC('#ffffff', 0.22); c.fillRect(i, 4, 5, H - 12);
                c.fillStyle = alphaC(P.glow, 0.3);
                c.beginPath(); c.arc(i + 22, H * 0.5, 5 + (i % 3), 0, TAU); c.fill();
            }
        } else if (gs === 'shoe') {
            /* кожа: подошва и строчка */
            c.fillStyle = alphaC('#2b1d14', 0.75); c.fillRect(0, H - 9, W, 9);
            for (i = 0; i < W; i += 34) {
                c.strokeStyle = alphaC(P.glow, 0.55); c.lineWidth = 1.6;
                c.beginPath(); c.moveTo(i + 4, H - 16); c.lineTo(i + 20, H - 12); c.stroke();
            }
        } else if (gs === 'clouds') {
            for (i = 0; i < 12; i++) wrapDo(r() * W, 40, function (x) { var y = 26 + r() * 80, s = 14 + r() * 22; c.fillStyle = alphaC('#ffffff', 0.3); c.beginPath(); c.arc(x, y, s, 0, TAU); c.arc(x + s * 0.8, y + 3, s * 0.7, 0, TAU); c.fill(); });
        } else {   // grass: корни и камешки
            for (i = 0; i < 16; i++) wrapDo(r() * W, 30, function (x) { var y = 26 + r() * 80, s = 3 + r() * 7; c.fillStyle = alphaC(darkC(P.soil, 0.35), 0.5); c.beginPath(); c.ellipse(x, y, s * 1.3, s, 0, 0, TAU); c.fill(); c.fillStyle = alphaC(lightC(P.soil, 0.3), 0.35); c.beginPath(); c.ellipse(x - 1, y - 1.2, s * 0.8, s * 0.5, 0, 0, TAU); c.fill(); });
            c.strokeStyle = alphaC(darkC(P.soil, 0.5), 0.5); c.lineWidth = 2; c.lineCap = 'round';
            for (i = 0; i < 5; i++) wrapDo(r() * W, 30, function (x) { c.beginPath(); c.moveTo(x, 18); c.quadraticCurveTo(x + 6, 40 + r() * 20, x - 4, 60 + r() * 30); c.stroke(); });
        }
        // затемнение вниз
        c.fillStyle = lg(c, 0, 40, 0, H, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.38)']]); c.fillRect(0, 40, W, H - 40);
        c.restore();

        // кромка: тёмная подложка-контур + цветная губа
        var lipH = 15;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0);
        for (x = W; x >= 0; x -= 4) { c.lineTo(x, lipH + Math.sin(x * TAU / W * 5) * 2.4 + Math.sin(x * TAU / W * 11 + 1) * 1.4); }
        c.closePath();
        c.fillStyle = lg(c, 0, 0, 0, lipH + 4, [[0, lightC(P.lip, 0.35)], [0.35, P.lip], [1, darkC(P.lip, 0.28)]]); c.fill();
        c.lineWidth = 3; c.strokeStyle = S.ol; c.lineJoin = 'round';
        c.beginPath(); for (x = 0; x <= W; x += 4) { var ly = lipH + Math.sin(x * TAU / W * 5) * 2.4 + Math.sin(x * TAU / W * 11 + 1) * 1.4 + 1.2; if (x === 0) c.moveTo(x, ly); else c.lineTo(x, ly); } c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(0, 1.5, W, 2);
        // декор кромки по стилю
        if (gs === 'grass' || gs === 'slime') {
            c.lineCap = 'round';
            for (i = 0; i < 46; i++) wrapDo(r() * W, 10, function (x) { var h2 = 5 + r() * 6, lean = (r() - 0.5) * 6; c.strokeStyle = S.ol; c.lineWidth = 4.4; c.beginPath(); c.moveTo(x, 4); c.lineTo(x + lean, -h2); c.stroke(); c.strokeStyle = lightC(P.lip, 0.15 + r() * 0.25); c.lineWidth = 2.6; c.beginPath(); c.moveTo(x, 4); c.lineTo(x + lean, -h2 + 0.6); c.stroke(); });
        } else if (gs === 'ice') {
            for (i = 0; i < 20; i++) wrapDo(r() * W, 10, function (x) { var h2 = 8 + r() * 16; c.beginPath(); c.moveTo(x - 3, lipH); c.lineTo(x + 0.6, lipH + h2); c.lineTo(x + 3, lipH); c.closePath(); c.fillStyle = lightC(P.lip, 0.4); c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.5; c.stroke(); });
            for (i = 0; i < 14; i++) wrapDo(r() * W, 10, function (x) { var s = 3 + r() * 4; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, 1, s, Math.PI, 0); c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.5; c.stroke(); });
        } else if (gs === 'lava') {
            c.fillStyle = darkC(P.soil, 0.5); for (i = 0; i < 16; i++) wrapDo(r() * W, 10, function (x) { var h2 = 3 + r() * 5; c.beginPath(); c.moveTo(x - 6, 2); c.lineTo(x - 2, -h2); c.lineTo(x + 3, -h2 * 0.5); c.lineTo(x + 7, 2); c.closePath(); c.fill(); c.strokeStyle = P.acc; c.lineWidth = 1.4; c.stroke(); });
            for (i = 0; i < 10; i++) wrapDo(r() * W, 10, function (x) { c.fillStyle = P.acc; c.shadowColor = P.lip; c.shadowBlur = 6; c.beginPath(); c.ellipse(x, lipH + 2, 2.6, 4 + r() * 6, 0, 0, TAU); c.fill(); c.shadowBlur = 0; });
        } else if (gs === 'candy') {
            for (i = 0; i < 16; i++) wrapDo(r() * W, 12, function (x) { var h2 = 5 + r() * 12; c.beginPath(); c.moveTo(x - 6, lipH - 2); c.lineTo(x - 6, lipH + h2); c.arc(x, lipH + h2, 6, Math.PI, 0, true); c.lineTo(x + 6, lipH - 2); c.closePath(); c.fillStyle = P.lip; c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.8; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x - 3.4, lipH, 2, h2 * 0.7); });
        } else if (gs === 'metal') {
            c.save(); c.beginPath(); c.rect(0, 0, W, lipH); c.clip();
            c.fillStyle = 'rgba(0,0,0,0.3)'; for (i = -2; i < 20; i++) { c.beginPath(); c.moveTo(i * 16, lipH); c.lineTo(i * 16 + 8, lipH); c.lineTo(i * 16 + 16, 0); c.lineTo(i * 16 + 8, 0); c.closePath(); c.fill(); }
            c.restore();
        } else if (gs === 'pillow') {
            /* подушки и одеяла: мягкая стежка вертикальными полосами */
            for (i = 0; i < W; i += 64) {
                c.strokeStyle = alphaC(darkC(P.soil, 0.35), 0.5); c.lineWidth = 2;
                c.beginPath(); c.moveTo(i, 6); c.quadraticCurveTo(i + 6, H * 0.6, i, H - 6); c.stroke();
                c.fillStyle = alphaC(lightC(P.soil, 0.5), 0.35);
                c.beginPath(); c.ellipse(i + 16, H * 0.35, 9, 5, 0, 0, TAU); c.fill();
            }
        } else if (gs === 'glass') {
            /* стекло: полупрозрачные блики и пузырьки */
            c.fillStyle = alphaC('#ffffff', 0.14); c.fillRect(0, 0, W, H);
            for (i = 0; i < W; i += 48) {
                c.fillStyle = alphaC('#ffffff', 0.22);
                c.fillRect(i, 4, 5, H - 12);
                c.fillStyle = alphaC('#bff3ff', 0.3);
                c.beginPath(); c.arc(i + 22, H * 0.5, 5 + (i % 3), 0, TAU); c.fill();
            }
        } else if (gs === 'shoe') {
            /* кожа: подошва и строчка */
            c.fillStyle = alphaC('#2b1d14', 0.75); c.fillRect(0, H - 9, W, 9);
            for (i = 0; i < W; i += 34) {
                c.strokeStyle = alphaC('#f0d8b0', 0.55); c.lineWidth = 1.6;
                c.beginPath(); c.moveTo(i + 4, H - 16); c.lineTo(i + 20, H - 12); c.stroke();
            }
        } else if (gs === 'clouds') {
            for (i = 0; i < 16; i++) wrapDo(r() * W, 20, function (x) { var s = 6 + r() * 7; c.beginPath(); c.arc(x, 2, s, Math.PI, 0); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.6; c.stroke(); });
        } else if (gs === 'crystal') {
            for (i = 0; i < 12; i++) wrapDo(r() * W, 12, function (x) { var h2 = 6 + r() * 12; c.beginPath(); c.moveTo(x - 4, 3); c.lineTo(x - 1, -h2); c.lineTo(x + 4, 3); c.closePath(); c.fillStyle = lightC(P.glow, 0.25); c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(x - 1, -h2); c.lineTo(x - 2.4, 2); c.lineTo(x, 2); c.fill(); });
        } else if (gs === 'sand' || gs === 'rock' || gs === 'stone') {
            for (i = 0; i < 12; i++) wrapDo(r() * W, 12, function (x) { var s = 3 + r() * 4; c.beginPath(); c.ellipse(x, 1, s * 1.3, s, 0, Math.PI, 0); c.fillStyle = lightC(P.lip, 0.12); c.fill(); c.strokeStyle = S.ol; c.lineWidth = 1.5; c.stroke(); });
        }
        return o;
    },

        /* ---------------- ПРЕДМЕТ-ПЛАТФОРМА ---------------- */
    /* Силуэт предмета для комнатных уровней: подушка, стакан, ботинок,
       доска, нож и так далее. Габариты те же, что у обычной платформы,
       поэтому физика и столкновения не меняются. */
    item: function (w, look, seed) {
        /* Один спрайт на «вид предмета + ширину». Раньше в ключ входила ещё и
           мировая позиция: каждый предмет строил свой холст прямо во время
           бега (плюс getImageData), и мир дёргался при появлении нового
           предмета. Разнообразие даёт сам набор видов, который чередуется. */
        var sd = 0;
        var key = Math.round((w || 140) / 2) * 2 + '|' + look + '|' + sd;
        var S = this.S, cache = S.itemCache || (S.itemCache = {});
        if (cache[key]) return cache[key];
        /* Высота холста заведомо больше фигуры: у полки, сапога и зонта своя
           высота, и одинаковая «платформа 30px» читалась как полоска, а не
           как вещь. Снизу фигура упирается в h, сверху поднимается на 28-52px. */
        var P = S.P, cw = Math.round((w || 140) / 2) * 2, h = 56;
        var o = this.mk(cw + 8, h + 16, true), c = o.c, r = rngOf(hashStr(look + cw + sd));
        /* Цвета берём НЕ из палитры уровня. Раньше предмет красился цветом
           земли, и в тёмной «прихожей» сапог превращался в чёрный клин.
           У вещи должен быть свой цвет: коричневая кожа, белёный белильный
           холст, сталь, дерево. */
        var C0 = ITEM_COLOR[look] || ITEM_COLOR.pillow;
        /* разброс оттенка: соседние предметы не сливаются в одно пятно */
        var C = {
            main: shade(C0.main, (r() - 0.5) * 0.16),
            accent: shade(C0.accent, (r() - 0.5) * 0.2),
            mark: shade(C0.mark, (r() - 0.5) * 0.24)
        };
        /* и разброс размера: вещи разной величины читаются как разные вещи */
        var jitter = 0.84 + r() * 0.3;
        var dark = darkC(C.main, 0.38), mid = C.main, lite = lightC(C.main, 0.3);
        var lip = C.accent, acc = C.mark, glow = C.accent;
        c.translate(4, 8);

        function body(fill) { c.fillStyle = fill; }
        function line(pts, col, lw) {
            c.strokeStyle = col; c.lineWidth = lw || 2.2; c.lineJoin = 'round'; c.lineCap = 'round';
            c.beginPath(); pts.forEach(function (p, i) { i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
            c.stroke();
        }
        function box(x, y, ww, hh, rad, fill, out) {
            c.fillStyle = fill; rr(c, x, y, ww, hh, rad); c.fill();
            if (out !== false) { rr(c, x, y, ww, hh, rad); c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke(); }
        }

        /* мягкая тень под предметом: он стоит на земле, а не висит */
        c.fillStyle = 'rgba(0,0,0,0.22)';
        c.beginPath(); c.ellipse(cw / 2, h + 4, cw * 0.44, 6, 0, 0, TAU); c.fill();

        if (look === 'pillow') {
            /* ПОДУШКА ДЛЯ СНА на простыне: прямоугольная, с собранными уголками,
               выпуклым центром и кантом. Диванную подушку отличает то, что
               она квадратная и с пуговицей в центре - здесь канта нет. */
            var ph = 26 * jitter + 8, top = h - ph;
            /* простыня под подушкой: тонкая полоса по всей длине */
            c.fillStyle = shade('#ffffff', -0.04 + r() * 0.08);
            rr(c, 0, h - 7, cw, 7, 2); c.fill();
            /* сама подушка */
            var kx = 9 + r() * 5;                    /* углы собраны неодинаково */
            body(lg(c, 0, top, 0, h, [[0, lightC(lip, 0.3)], [0.4, mid], [1, darkC(lip, 0.22)]]));
            c.beginPath();
            c.moveTo(kx, h);
            c.quadraticCurveTo(2, h - ph * 0.42, kx + 3, top + 3);
            c.quadraticCurveTo(cw * 0.5, top - 7 * jitter, cw - kx - 3, top + 3);
            c.quadraticCurveTo(cw - 2, h - ph * 0.42, cw - kx, h);
            c.closePath(); c.fill();
            c.lineWidth = 2.6; c.strokeStyle = S.ol; c.stroke();
            /* кант по периметру */
            line([[kx + 4, h - 4], [cw * 0.5, top + 5], [cw - kx - 4, h - 4]], alphaC(lip, 0.9), 2.2);
            /* стежки: их количество и шаг тоже зависят от предмета */
            c.fillStyle = alphaC(acc, 0.75);
            var step2 = 15 + r() * 12;
            for (var px = kx + 10; px < cw - kx - 6; px += step2) {
                c.beginPath(); c.arc(px, h - ph * 0.5, 2.1 + r() * 0.7, 0, TAU); c.fill();
            }
        } else if (look === 'headboard') {
            /* Спинка кровати: высокая панель с вертикальными ламелями. */
            var hh = 50, ty = h - hh;
            box(6, ty, cw - 12, hh, [16, 16, 4, 4], lg(c, 0, ty, 0, h, [[0, lightC(mid, 0.25)], [1, dark]]));
            c.strokeStyle = alphaC(dark, 0.55); c.lineWidth = 3;
            for (var sx2 = 22; sx2 < cw - 20; sx2 += 20) { c.beginPath(); c.moveTo(sx2, ty + 10); c.lineTo(sx2, h - 6); c.stroke(); }
            c.strokeStyle = alphaC(lip, 0.85); c.lineWidth = 3;
            c.beginPath(); c.moveTo(14, ty + 12); c.lineTo(cw - 14, ty + 12); c.stroke();
            /* две ножки */
            body(dark); c.fillRect(10, h - 6, 9, 6); c.fillRect(cw - 19, h - 6, 9, 6);
        } else if (look === 'nightstand') {
            /* Тумба: корпус, ящик с ручкой, ножки. */
            var nh = 36, ny = h - nh;
            box(10, ny, cw - 20, nh - 8, 4, lg(c, 0, ny, 0, h, [[0, lite], [1, dark]]));
            c.fillStyle = alphaC(lip, 0.35); rr(c, 17, ny + 7, cw - 34, 13, 3); c.fill();
            body(acc); c.beginPath(); c.arc(cw / 2, ny + 13.5, 3, 0, TAU); c.fill();
            body(dark); c.fillRect(14, h - 9, 8, 9); c.fillRect(cw - 22, h - 9, 8, 9);
            /* маленькая книга на тумбе — узнаваемый силуэт комнаты */
            body(alphaC(glow, 0.85)); rr(c, cw - 34, ny - 7, 20, 7, 2); c.fill();
        } else if (look === 'lamp') {
            /* Торшер: абажур, ножка, основание. */
            body(glow); c.beginPath(); c.ellipse(cw / 2, h - 3, 17, 5, 0, 0, TAU); c.fill();
            body(dark); c.fillRect(cw / 2 - 3, h - 30, 6, 28);
            body(lg(c, 0, h - 50, 0, h - 28, [[0, lightC(acc, 0.45)], [1, acc]]));
            c.beginPath(); c.moveTo(cw / 2 - 22, h - 28); c.lineTo(cw / 2 - 12, h - 50);
            c.lineTo(cw / 2 + 12, h - 50); c.lineTo(cw / 2 + 22, h - 28); c.closePath();
            c.fill(); c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
        } else if (look === 'glass') {
            /* Стаканы разные: высокий стакан, кружка, бокал, рюмка. Раньше все
               были одинаковые цилиндры, и ряд читался как частокол. */
            var forms = ['tumbler', 'mug', 'goblet', 'wine'];
            var gw = Math.max(24, Math.min(44, Math.floor(cw / 4) - 6));
            var n = Math.max(2, Math.min(5, Math.floor(cw / gw)));
            for (var gi = 0; gi < n; gi++) {
                var gx = 6 + gi * gw + (gw - 6) / 2;
                var f = forms[Math.floor(r() * forms.length)];
                var tint = shade('#dff1f7', (r() - 0.5) * 0.22);
                if (f === 'tumbler') {
                    var ghh = 26 + r() * 10, gy = h - ghh;
                    c.fillStyle = alphaC(tint, 0.28);
                    c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + gw - 10, gy);
                    c.lineTo(gx + gw - 15, h); c.lineTo(gx + 5, h); c.closePath(); c.fill();
                    c.fillStyle = alphaC(glow, 0.5); c.fillRect(gx + 4, h - ghh * 0.35, gw - 18, ghh * 0.35);
                    line([[gx, gy], [gx + gw - 10, gy]], alphaC('#ffffff', 0.92), 2.6);
                    line([[gx, gy], [gx + 5, h]], alphaC('#ffffff', 0.55), 2);
                    line([[gx + gw - 10, gy], [gx + gw - 15, h]], alphaC('#ffffff', 0.55), 2);
                } else if (f === 'mug') {
                    var mhh = 24 + r() * 6, my2 = h - mhh;
                    c.fillStyle = alphaC(tint, 0.42);
                    rr(c, gx, my2, gw - 12, mhh, 4); c.fill();
                    c.fillStyle = alphaC(glow, 0.55); rr(c, gx + 3, h - mhh * 0.4, gw - 18, mhh * 0.4, 2); c.fill();
                    line([[gx, my2 + 2], [gx + gw - 12, my2 + 2]], alphaC('#ffffff', 0.9), 2.4);
                    /* ручка */
                    c.strokeStyle = alphaC(tint, 0.85); c.lineWidth = 3.4;
                    c.beginPath(); c.arc(gx + gw - 10, h - mhh * 0.55, 7, -1.2, 1.2); c.stroke();
                } else if (f === 'goblet') {
                    var bhh = 38 + r() * 6, by2 = h - bhh;
                    c.fillStyle = alphaC(tint, 0.26);
                    c.beginPath(); c.moveTo(gx - 4, by2); c.lineTo(gx + gw - 4, by2);
                    c.lineTo(gx + gw * 0.5 + 3, by2 + 15); c.closePath(); c.fill();
                    c.strokeStyle = alphaC('#ffffff', 0.6); c.lineWidth = 2;
                    c.beginPath(); c.moveTo(gx - 4, by2); c.lineTo(gx + gw - 4, by2); c.stroke();
                    body(alphaC('#ffffff', 0.5)); c.fillRect(gx + gw * 0.5 - 1.6, by2 + 14, 3.2, bhh - 22);
                    c.beginPath(); c.ellipse(gx + gw * 0.5, h - 3, 11, 3.4, 0, 0, TAU); c.fill();
                } else {
                    var whh = 32 + r() * 8, wy2 = h - whh;
                    c.fillStyle = alphaC(tint, 0.24);
                    c.beginPath();
                    c.moveTo(gx - 2, wy2);
                    c.quadraticCurveTo(gx + gw * 0.5, wy2 - 8, gx + gw - 6, wy2);
                    c.lineTo(gx + gw * 0.5, wy2 + 20); c.closePath(); c.fill();
                    c.strokeStyle = alphaC('#ffffff', 0.62); c.lineWidth = 2; c.stroke();
                    c.fillStyle = alphaC(glow, 0.55);
                    c.beginPath(); c.moveTo(gx + 1, wy2 + 3);
                    c.quadraticCurveTo(gx + gw * 0.5, wy2 - 5, gx + gw - 7, wy2 + 3);
                    c.lineTo(gx + gw * 0.5, wy2 + 15); c.closePath(); c.fill();
                    body(alphaC('#ffffff', 0.5)); c.fillRect(gx + gw * 0.5 - 1.4, wy2 + 18, 2.8, whh - 24);
                    c.beginPath(); c.ellipse(gx + gw * 0.5, h - 2.5, 9, 3, 0, 0, TAU); c.fill();
                }
                /* блик на стекле */
                c.fillStyle = alphaC('#ffffff', 0.45);
                c.fillRect(gx + 4, h - (bhh || whh || 26) * 0.7, 2.4, (bhh || whh || 26) * 0.42);
            }
        } else if (look === 'board') {
            /* Разделочная доска: толстая доска с ручкой и торцевыми волокнами. */
            var bh = 20, by = h - bh;
            box(6, by, cw - 44, bh, 5, lg(c, 0, by, 0, h, [[0, lightC(acc, 0.3)], [1, darkC(acc, 0.34)]]));
            /* ручка с отверстием */
            box(cw - 40, by + 3, 34, bh - 6, 4, darkC(acc, 0.2));
            body(dark); c.beginPath(); c.arc(cw - 23, by + bh / 2, 3.4, 0, TAU); c.fill();
            c.strokeStyle = alphaC(dark, 0.42); c.lineWidth = 1.6;
            for (var bx2 = 18; bx2 < cw - 48; bx2 += 14) { c.beginPath(); c.moveTo(bx2, by + 3); c.lineTo(bx2, by + bh - 3); c.stroke(); }
        } else if (look === 'knife' || look === 'grater') {
            if (look === 'knife') {
                /* Нож лежит на боку: лезвие длинное, ручка с заклёпками. */
                var kh = 18, ky = h - kh;
                box(6, ky, cw * 0.56, kh, [2, 7, 7, 2], lg(c, 0, ky, 0, ky + kh, [[0, '#ffffff'], [1, '#b9c4cd']]));
                box(cw * 0.56 + 4, ky - 3, cw * 0.36, kh + 6, 6, lg(c, 0, ky - 3, 0, h, [[0, lite], [1, mid]]));
                body(acc);
                [0.25, 0.75].forEach(function (t) { c.beginPath(); c.arc(cw * 0.56 + 4 + cw * 0.36 * t, h - kh / 2, 2.4, 0, TAU); c.fill(); });
            } else {
                /* Тёрка: корпус с отверстиями и ручкой. */
                var rh = 32, ry = h - rh;
                box(8, ry, cw - 44, rh, 4, lg(c, 0, ry, 0, h, [[0, lite], [1, mid]]));
                body(dark);
                for (var gyy = ry + 6; gyy < h - 6; gyy += 6) for (var gxx = 14; gxx < cw - 50; gxx += 6) { c.fillRect(gxx, gyy, 2.4, 2.4); }
                box(cw - 38, ry + rh * 0.25, 30, 11, 5, dark);
            }
        } else if (look === 'shoe' || look === 'rack') {
            if (look === 'shoe') {
                /* Сапог стоит: подошва, бок, голенище, шнуровка. */
                var sh = 40, sy2 = h - sh;
                body('#241812'); rr(c, 4, h - 8, cw - 8, 8, 3); c.fill();
                body(lg(c, 0, sy2, 0, h, [[0, lite], [0.6, mid], [1, dark]]));
                c.beginPath();
                c.moveTo(10, h - 8);
                c.lineTo(10, sy2 + 10);
                c.quadraticCurveTo(cw * 0.22, sy2 - 6, cw * 0.42, sy2 + 2);
                c.quadraticCurveTo(cw - 6, sy2 + 12, cw - 8, h - 8);
                c.closePath(); c.fill();
                c.lineWidth = 2.6; c.strokeStyle = S.ol; c.stroke();
                c.strokeStyle = alphaC(glow, 0.9); c.lineWidth = 2;
                for (var lx2 = cw * 0.3; lx2 < cw * 0.66; lx2 += 10) {
                    c.beginPath(); c.moveTo(lx2, sy2 + 10); c.lineTo(lx2 + 8, sy2 + 20); c.stroke();
                }
                line([[10, h - 13], [cw - 12, h - 13]], alphaC(glow, 0.35), 2);
            } else {
                /* Полка для обуви: две перекладины на ножках. */
                var kh2 = 46, ky2 = h - kh2;
                body(dark); c.fillRect(12, ky2 + 2, 7, kh2 - 2); c.fillRect(cw - 19, ky2 + 2, 7, kh2 - 2);
                box(4, ky2 + 6, cw - 8, 8, 3, lite);
                box(4, ky2 + 26, cw - 8, 8, 3, mid);
                /* два ботинка на нижней полке */
                [0.28, 0.62].forEach(function (t) {
                    body(darkC(acc, 0.15));
                    c.beginPath(); c.ellipse(cw * t, h - 4, cw * 0.11, 8, 0, Math.PI, TAU); c.fill();
                });
            }
        } else if (look === 'umbrella') {
            /* Сложенный зонт стоит остриём вниз, ручка-крюк сбоку. */
            var uh = 46, uy = h - uh;
            c.fillStyle = lg(c, 0, uy, 0, uy + uh * 0.62, [[0, lite], [1, mid]]);
            c.beginPath();
            c.moveTo(cw / 2, uy);
            c.quadraticCurveTo(cw / 2 + 20, uy + uh * 0.5, cw / 2 + 7, uy + uh * 0.62);
            c.lineTo(cw / 2 - 7, uy + uh * 0.62);
            c.quadraticCurveTo(cw / 2 - 20, uy + uh * 0.5, cw / 2, uy);
            c.closePath(); c.fill();
            c.lineWidth = 2.4; c.strokeStyle = S.ol; c.stroke();
            c.strokeStyle = alphaC(dark, 0.85); c.lineWidth = 1.8;
            [-10, -4, 4, 10].forEach(function (dx) {
                c.beginPath(); c.moveTo(cw / 2, uy + 2); c.lineTo(cw / 2 + dx, uy + uh * 0.6); c.stroke();
            });
            /* стержень и ручка-крюк */
            c.strokeStyle = dark; c.lineWidth = 4;
            c.beginPath(); c.moveTo(cw / 2, uy + uh * 0.6); c.lineTo(cw / 2, h - 4);
            c.quadraticCurveTo(cw / 2 + 16, h - 4, cw / 2 + 14, h - 14); c.stroke();
            body(acc); c.beginPath(); c.arc(cw / 2, uy - 3, 3.4, 0, TAU); c.fill();
        } else if (look === 'mattress') {
            /* Матрас: толстый блок с пружинами и торцевым кантом. */
            var mh = 30, my = h - mh;
            box(4, my, cw - 8, mh, 7, lg(c, 0, my, 0, h, [[0, lite], [0.55, mid], [1, dark]]));
            c.strokeStyle = alphaC(dark, 0.45); c.lineWidth = 2;
            for (var mx2 = 16; mx2 < cw - 12; mx2 += 14) { c.beginPath(); c.moveTo(mx2, my + 4); c.lineTo(mx2, h - 4); c.stroke(); }
            c.strokeStyle = alphaC(lip, 0.85); c.lineWidth = 3;
            c.beginPath(); c.moveTo(10, my + 6); c.lineTo(cw - 10, my + 6); c.stroke();
            body(alphaC(acc, 0.9)); c.beginPath(); c.arc(cw / 2, my + mh * 0.55, 3.4, 0, TAU); c.fill();
        } else if (ITEM_NEW[look]) {
            /* S и body передаём явно: ITEM_NEW объявлен снаружи функции item,
               поэтому переменные из её области видимости (S, body) там не видны
               и без передачи вылетает ReferenceError - уровень зависал. */
            ITEM_NEW[look](c, cw, h, mid, lite, dark, lip, acc, glow, box, line, r, alphaC, lg, TAU, rr, S, body);
        } else {
            box(2, h - 26, cw - 4, 26, 8, mid);
        }
        /* ГЛАВНОЕ: находим настоящие границы нарисованной фигуры.
           Раньше предмет позиционировался «на глаз», и верхний край картинки
           не совпадал с той линией, по которой бежит герой: он то висел в
           воздухе над плитой, то проваливался под её верх. Теперь границы
           меряются по пикселям, и отрисовка ставит предмет точно по ним.
           Холст спрайта создан «читаемым» (willReadFrequently), поэтому
           чтение идёт из памяти CPU и стоит доли миллисекунды. */
        try {
            var d = c.getImageData(0, 0, o.cv.width, o.cv.height).data, wd = o.cv.width;
            var top = -1, bot = -1;
            for (var yy = 0; yy < o.cv.height && top < 0; yy++) {
                for (var xx = 0; xx < wd; xx++) {
                    if (d[(yy * wd + xx) * 4 + 3] > 12) { top = yy; break; }
                }
            }
            for (var y2b = o.cv.height - 1; y2b >= 0 && bot < 0; y2b--) {
                for (var x2 = 0; x2 < wd; x2++) {
                    if (d[(y2b * wd + x2) * 4 + 3] > 12) { bot = y2b; break; }
                }
            }
            /* переводим в логические координаты (без devicePixelRatio) */
            o.top = top < 0 ? 0 : Math.round(top / this.vs);
            o.bot = bot < 0 ? o.h : Math.round((bot + 1) / this.vs);
        } catch (e) {
            /* getImageData может быть недоступен - тогда считаем по фигуре */
            o.top = 8; o.bot = o.h;
        }
        cache[key] = o; return o;
    },


/* ---------------- ПЛАТФОРМА произвольной ширины ---------------- */
    platform: function (w, moving) {
        var S = this.S, key = Math.round(w / 2) * 2, cache = moving ? S.mpCache : S.platCache;
        if (cache[key]) return cache[key];
        var P = S.P, h = 26, o = this.mk(key + 8, h + 14), c = o.c, r = rngOf(key * 31 + 7);
        c.translate(4, 4);
        var top = moving ? mixC(P.glow, '#ffffff', 0.15) : P.lip, body = moving ? mixC(P.soil, P.glow, 0.28) : mixC(P.soil, P.lip, 0.14);
        // мягкая тень под плитой — отделяет её от фона (как в Sonic)
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.beginPath(); c.ellipse(key / 2, h + 8, key * 0.44, 6, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(0,0,0,0.28)'; rr(c, 3, 8, key - 6, h + 2, 9); c.fill();
        // корпус: чуть более округлый низ, чтобы читался как кусок земли, а не плита
        rr(c, 0, 0, key, h, [6, 6, 14, 14]);
        c.fillStyle = lg(c, 0, 0, 0, h, [[0, lightC(P.soil, 0.15)], [0.4, body], [1, darkC(P.soil, 0.42)]]); c.fill();
        c.save(); rr(c, 0, 0, key, h, [6, 6, 14, 14]); c.clip();
        c.strokeStyle = alphaC(darkC(P.soil, 0.5), 0.55); c.lineWidth = 1.6;
        var gs = moving ? 'metal' : S.gs;
        if (gs === 'metal' || gs === 'stone' || gs === 'rock' || gs === 'crystal' || gs === 'candy') {
            for (var x = 26; x < key; x += 30) { c.beginPath(); c.moveTo(x, 12); c.lineTo(x, h); c.stroke(); }
            c.beginPath(); c.moveTo(0, 18); c.lineTo(key, 18); c.stroke();
            if (gs === 'metal') { c.fillStyle = lightC(P.soil, 0.45); for (x = 12; x < key; x += 30) { c.beginPath(); c.arc(x, 21, 1.8, 0, TAU); c.fill(); } }
        } else {
            for (var i = 0; i < key / 12; i++) { c.fillStyle = alphaC(darkC(P.soil, 0.35), 0.4); c.beginPath(); c.ellipse(6 + r() * (key - 12), 15 + r() * 8, 3 + r() * 3, 2 + r() * 2, 0, 0, TAU); c.fill(); }
        }
        if (moving) { c.fillStyle = alphaC(P.glow, 0.6); c.fillRect(10, h - 6, key - 20, 2.4); }
        c.restore();
        // губа
        rr(c, 0, 0, key, 11, [7, 7, 2, 2]);
        c.fillStyle = lg(c, 0, 0, 0, 11, [[0, lightC(top, 0.4)], [0.4, top], [1, darkC(top, 0.25)]]); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.5)'; rr(c, 6, 1.6, key - 12, 2.4, 1.2); c.fill();
        if (!moving && (S.gs === 'grass' || S.gs === 'slime')) { c.lineCap = 'round'; for (i = 0; i < key / 9; i++) { var gx = 3 + r() * (key - 6), gh = 3 + r() * 4; c.strokeStyle = S.ol; c.lineWidth = 3.8; c.beginPath(); c.moveTo(gx, 2); c.lineTo(gx + (r() - 0.5) * 3, -gh); c.stroke(); c.strokeStyle = lightC(top, 0.2 + r() * 0.2); c.lineWidth = 2.2; c.beginPath(); c.moveTo(gx, 2); c.lineTo(gx + (r() - 0.5) * 3, -gh + 0.5); c.stroke(); } }
        // контур
        rr(c, 0, 0, key, h, [6, 6, 14, 14]); c.lineWidth = 2.6; c.strokeStyle = S.ol; c.lineJoin = 'round'; c.stroke();
        cache[key] = o; return o;
    },

    /* ---------------- ШИП ---------------- */
    spike: function (S) {
        var P = S.P, o = this.mk(40, 48), c = o.c, ss = S.ss, ol = darkC(P.acc, 0.72);
        c.translate(4, 4); c.lineJoin = 'round'; c.lineCap = 'round';
        var col = P.acc, cx = 16;
        // тень-основание
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(cx, 40, 15, 3.6, 0, 0, TAU); c.fill();
        if (ss === 'crystal') {
            c.beginPath(); c.moveTo(1, 38); c.lineTo(6, 14); c.lineTo(16, 0); c.lineTo(26, 14); c.lineTo(31, 38); c.closePath();
            c.fillStyle = lg(c, 0, 0, 32, 0, [[0, lightC(col, 0.45)], [0.5, col], [1, darkC(col, 0.35)]]); c.fill(); c.lineWidth = 2.6; c.strokeStyle = ol; c.stroke();
            c.beginPath(); c.moveTo(16, 0); c.lineTo(10, 24); c.lineTo(6, 14); c.closePath(); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill();
            c.beginPath(); c.moveTo(16, 0); c.lineTo(16, 38); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.2; c.stroke();
        } else if (ss === 'metal') {
            c.beginPath(); c.moveTo(1, 38); c.lineTo(16, 0); c.lineTo(31, 38); c.closePath();
            c.fillStyle = lg(c, 0, 0, 32, 0, [[0, '#f0f4ff'], [0.4, '#aab4c8'], [1, '#5c667c']]); c.fill(); c.lineWidth = 2.6; c.strokeStyle = '#1a2033'; c.stroke();
            c.beginPath(); c.moveTo(16, 0); c.lineTo(23, 22); c.lineTo(16, 38); c.closePath(); c.fillStyle = 'rgba(0,0,0,0.2)'; c.fill();
            c.beginPath(); c.moveTo(16, 0); c.lineTo(11.4, 14); c.lineTo(20.6, 14); c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 1.4; c.strokeStyle = ol; c.stroke();
            c.fillStyle = '#222b44'; c.beginPath(); c.arc(9, 33, 1.5, 0, TAU); c.arc(23, 33, 1.5, 0, TAU); c.fill();
        } else {   // thorn — изогнутый мультяшный шип-рог
            c.beginPath(); c.moveTo(1, 38); c.bezierCurveTo(5, 24, 9, 10, 20, 0); c.bezierCurveTo(20, 14, 26, 26, 31, 38); c.closePath();
            c.fillStyle = lg(c, 0, 0, 32, 0, [[0, lightC(col, 0.4)], [0.5, col], [1, darkC(col, 0.38)]]); c.fill(); c.lineWidth = 2.8; c.strokeStyle = ol; c.stroke();
            c.beginPath(); c.moveTo(6, 32); c.bezierCurveTo(9, 20, 12, 12, 18, 4); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2.2; c.stroke();
            c.strokeStyle = alphaC(ol, 0.5); c.lineWidth = 1.2; c.beginPath(); c.moveTo(11, 30); c.lineTo(20, 28); c.moveTo(14, 20); c.lineTo(21, 19); c.stroke();
        }
        // основание-манжета
        c.beginPath(); rr(c, -1, 34, 34, 7, 3.4); c.fillStyle = lg(c, 0, 34, 0, 41, [[0, darkC(P.soil, 0.05)], [1, darkC(P.soil, 0.5)]]); c.fill(); c.lineWidth = 2.2; c.strokeStyle = S.ol; c.stroke();
        return o;
    },

    /* ---------------- МОНЕТА: 16 кадров вращения ---------------- */
    coinFrames: function () {
        var frames = [], N = 16;
        for (var k = 0; k < N; k++) {
            var o = this.mk(30, 30), c = o.c, a = k / N * Math.PI, sx = Math.cos(a), asx = Math.abs(sx), R = 11.5;
            c.translate(15, 15);
            c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.ellipse(0, 1.5, Math.max(1.5, R * asx), R, 0, 0, TAU); c.fill();
            // ободок
            c.beginPath(); c.ellipse(0, 0, Math.max(1.8, R * asx), R, 0, 0, TAU);
            c.fillStyle = lg(c, -R, -R, R, R, [[0, '#fff3a0'], [0.5, '#ffc31f'], [1, '#c77a0a']]); c.fill(); c.lineWidth = 2; c.strokeStyle = '#6a3a05'; c.stroke();
            if (asx > 0.22) {
                c.save(); c.beginPath(); c.ellipse(0, 0, R * asx, R, 0, 0, TAU); c.clip();
                c.beginPath(); c.ellipse(0, 0, R * 0.68 * asx, R * 0.68, 0, 0, TAU); c.fillStyle = lg(c, 0, -R, 0, R, [[0, '#ffe36a'], [1, '#ffb01f']]); c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#b06a08'; c.stroke();
                // звезда-эмблема
                c.beginPath(); for (var i = 0; i < 10; i++) { var ang = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? R * 0.2 : R * 0.44; c.lineTo(Math.cos(ang) * rad * asx, Math.sin(ang) * rad); } c.closePath();
                c.fillStyle = '#fff3a8'; c.fill(); c.lineWidth = 1; c.strokeStyle = '#b06a08'; c.stroke();
                c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-R * 0.35 * asx, -R * 0.5, R * 0.22 * asx, R * 0.12, -0.5, 0, TAU); c.fill();
                c.restore();
            }
            frames.push(o);
        }
        return frames;
    },
    gem: function () {
        var o = this.mk(34, 34), c = o.c; c.translate(17, 17); c.lineJoin = 'round';
        c.beginPath(); c.moveTo(0, -13); c.lineTo(11, -4); c.lineTo(7, 12); c.lineTo(-7, 12); c.lineTo(-11, -4); c.closePath();
        c.fillStyle = lg(c, -11, -13, 11, 12, [[0, '#ffd0f4'], [0.5, '#ff5ad0'], [1, '#a01a90']]); c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#4a0a44'; c.stroke();
        c.beginPath(); c.moveTo(-11, -4); c.lineTo(11, -4); c.moveTo(0, -13); c.lineTo(-4, -4); c.lineTo(-7, 12); c.moveTo(0, -13); c.lineTo(4, -4); c.lineTo(7, 12); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.stroke();
        c.beginPath(); c.moveTo(0, -13); c.lineTo(-4, -4); c.lineTo(-11, -4); c.closePath(); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill();
        return o;
    },
    chest: function (open) {
        var o = this.mk(44, 40), c = o.c; c.translate(7, 4); c.lineJoin = 'round';
        c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(15, 33, 17, 3.6, 0, 0, TAU); c.fill();
        // корпус
        rr(c, 0, 14, 30, 19, [2, 2, 5, 5]); c.fillStyle = lg(c, 0, 14, 0, 33, [[0, '#c07a3a'], [1, '#7a4416']]); c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#3a1c06'; c.stroke();
        c.fillStyle = '#ffd24a'; c.strokeStyle = '#3a1c06'; c.lineWidth = 1.6; c.fillRect(4, 14, 4, 19); c.fillRect(22, 14, 4, 19); c.strokeRect(4, 14, 4, 19); c.strokeRect(22, 14, 4, 19);
        if (open) {
            c.save(); c.translate(0, 14); c.rotate(-0.95); c.translate(0, -12); rr(c, 0, 0, 30, 12, [9, 9, 2, 2]); c.fillStyle = lg(c, 0, 0, 0, 12, [[0, '#d8904a'], [1, '#8a5020']]); c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#3a1c06'; c.stroke(); c.restore();
            c.fillStyle = '#fff2a0'; c.beginPath(); c.ellipse(15, 14, 13, 4, 0, 0, TAU); c.fill();
            [[6, 10], [15, 8], [24, 10], [11, 5], [20, 5]].forEach(function (p) { c.fillStyle = '#ffc31f'; c.strokeStyle = '#8a5a08'; c.lineWidth = 1.2; c.beginPath(); c.arc(p[0], p[1], 3.4, 0, TAU); c.fill(); c.stroke(); });
        } else {
            rr(c, 0, 4, 30, 13, [11, 11, 2, 2]); c.fillStyle = lg(c, 0, 4, 0, 17, [[0, '#e0a05a'], [1, '#9a5c22']]); c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#3a1c06'; c.stroke();
            c.fillStyle = '#ffd24a'; c.fillRect(4, 5, 4, 12); c.fillRect(22, 5, 4, 12); c.strokeStyle = '#3a1c06'; c.lineWidth = 1.6; c.strokeRect(4, 5, 4, 12); c.strokeRect(22, 5, 4, 12);
            c.fillStyle = '#ffe680'; c.strokeStyle = '#3a1c06'; c.lineWidth = 1.8; rr(c, 11.5, 12, 7, 8, 2); c.fill(); c.stroke(); c.fillStyle = '#3a1c06'; c.beginPath(); c.arc(15, 15.6, 1.4, 0, TAU); c.fill();
            c.fillStyle = 'rgba(255,255,255,0.5)'; rr(c, 6, 6.4, 18, 2.6, 1.3); c.fill();
        }
        return o;
    },

    /* пружина: свёрнутая / вытянутая */
    spring: function (ext) {
        var o = this.mk(40, 44), c = o.c; c.translate(5, 4); c.lineJoin = 'round'; c.lineCap = 'round';
        var h = ext ? 26 : 14, base = 36;
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(15, base, 16, 3.6, 0, 0, TAU); c.fill();
        rr(c, 0, base - 5, 30, 7, 3); c.fillStyle = lg(c, 0, base - 5, 0, base + 2, [[0, '#8a94ac'], [1, '#4a5268']]); c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#1a2033'; c.stroke();
        // витки
        var coils = 4, top = base - 5 - h;
        for (var i = 0; i < coils; i++) {
            var y = base - 5 - (i + 0.5) * h / coils;
            c.strokeStyle = '#3a2a05'; c.lineWidth = 6.6; c.beginPath(); c.moveTo(3, y + 2); c.quadraticCurveTo(15, y - 3, 27, y + 2); c.stroke();
            c.strokeStyle = lg(c, 0, y - 4, 0, y + 4, [[0, '#fff3a0'], [1, '#e89a10']]); c.lineWidth = 4; c.beginPath(); c.moveTo(3, y + 2); c.quadraticCurveTo(15, y - 3, 27, y + 2); c.stroke();
        }
        // шляпка
        rr(c, -1, top - 8, 32, 9, [9, 9, 4, 4]); c.fillStyle = lg(c, 0, top - 8, 0, top + 1, [[0, '#ff7a86'], [1, '#c81e3a']]); c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#4a0a18'; c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.55)'; rr(c, 4, top - 6.4, 16, 2.4, 1.2); c.fill();
        return o;
    },
    trampoline: function (bulge) {
        var o = this.mk(44, 40), c = o.c; c.translate(6, 4); c.lineJoin = 'round'; c.lineCap = 'round';
        var by = 34, ty = bulge ? 12 : 18;
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(16, by + 1, 17, 3.6, 0, 0, TAU); c.fill();
        c.strokeStyle = '#1a2033'; c.lineWidth = 6; c.beginPath(); c.moveTo(4, ty + 6); c.lineTo(1, by); c.moveTo(28, ty + 6); c.lineTo(31, by); c.stroke();
        c.strokeStyle = '#9aa6c0'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, ty + 6); c.lineTo(1, by); c.moveTo(28, ty + 6); c.lineTo(31, by); c.stroke();
        c.beginPath(); c.moveTo(0, ty + 6); c.quadraticCurveTo(16, bulge ? ty - 10 : ty - 3, 32, ty + 6); c.quadraticCurveTo(16, ty + 14, 0, ty + 6); c.closePath();
        c.fillStyle = lg(c, 0, ty - 6, 0, ty + 12, [[0, '#8ff0ff'], [0.5, '#22b8e8'], [1, '#0b6a9a']]); c.fill(); c.lineWidth = 2.6; c.strokeStyle = '#06334a'; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(6, ty + 4); c.quadraticCurveTo(16, bulge ? ty - 6 : ty - 0, 24, ty + 3); c.stroke();
        return o;
    },
    airPad: function (S) {
        var P = S.P, o = this.mk(50, 44), c = o.c; c.translate(9, 8); c.lineJoin = 'round';
        // облачко-подушка с пружинным диском
        c.beginPath(); c.ellipse(16, 22, 17, 6, 0, 0, TAU); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fill();
        c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(16, 3, 32, 12); c.quadraticCurveTo(16, 24, 0, 12); c.closePath();
        c.fillStyle = lg(c, 0, 4, 0, 22, [[0, '#a8fbff'], [0.5, '#39c8f0'], [1, '#0c72a8']]); c.fill(); c.lineWidth = 2.6; c.strokeStyle = '#06334a'; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(5, 10); c.quadraticCurveTo(16, 6, 24, 10); c.stroke();
        // крылышки
        [[-1, 1], [1, 1]].forEach(function (s) {
            c.save(); c.translate(s[0] > 0 ? 33 : -1, 12); c.scale(s[0], 1); c.rotate(-0.4);
            c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(10, -14, 16, -4); c.quadraticCurveTo(10, -2, 12, 4); c.quadraticCurveTo(6, 2, 0, 5); c.closePath();
            c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#3a5a8a'; c.stroke(); c.restore();
        });
        return o;
    },
    orb: function () {
        var o = this.mk(50, 50), c = o.c; c.translate(25, 25);
        c.fillStyle = rg(c, 0, 0, 2, 22, [[0, 'rgba(255,240,150,0.9)'], [1, 'rgba(255,200,40,0)']]); c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill();
        c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fillStyle = rg(c, -3, -3, 1, 13, [[0, '#ffffff'], [0.4, '#ffe36a'], [1, '#ff9a10']]); c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#8a4a05'; c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(-4, -5, 4, 2.4, -0.6, 0, TAU); c.fill();
        return o;
    },
    flag: function (S) {
        var o = this.mk(36, 56), c = o.c; c.translate(6, 3); c.lineJoin = 'round'; c.lineCap = 'round';
        c.strokeStyle = '#3a1c06'; c.lineWidth = 5; c.beginPath(); c.moveTo(3, 50); c.lineTo(3, 2); c.stroke(); c.strokeStyle = '#e0c090'; c.lineWidth = 2.6; c.stroke();
        c.beginPath(); c.moveTo(4, 4); c.quadraticCurveTo(14, 0, 24, 6); c.quadraticCurveTo(16, 12, 24, 19); c.quadraticCurveTo(14, 15, 4, 19); c.closePath();
        c.fillStyle = '#5ae6ff'; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#06334a'; c.stroke();
        c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(3, 2, 3.6, 0, TAU); c.fill(); c.stroke();
        return o;
    },
    clock: function () {
        var o = this.mk(44, 44), c = o.c; c.translate(22, 22);
        c.fillStyle = '#fff7d0'; c.strokeStyle = '#6a4a05'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill(); c.stroke();
        c.strokeStyle = '#ffc31f'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 13.5, 0, TAU); c.stroke();
        c.strokeStyle = '#6a4a05'; c.lineWidth = 2.4; c.lineCap = 'round'; for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); c.lineTo(Math.cos(a) * 14.4, Math.sin(a) * 14.4); c.stroke(); }
        return o;
    }
};

function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
Sprites.util = { mixC: mixC, lightC: lightC, darkC: darkC, alphaC: alphaC, rngOf: rngOf, lg: lg, rg: rg, rr: rr, hashStr: hashStr };
})();
