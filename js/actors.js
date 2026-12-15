/* ВЕЩЬ — отрисовка препятствий и врагов (динамическая, с анимацией). Мультяшный стиль: контур, градиент, блик. */
(function () {
'use strict';
var TAU = Math.PI * 2, OL = '#24112e';
var U = null;
function rgbOf(h) { return Sprites.util.hexToRgb ? Sprites.util.hexToRgb(h) : Utils.hexToRgb(h); }
function light(c, t) { return Sprites.util.lightC(c, t); }
function dark(c, t) { return Sprites.util.darkC(c, t); }
function lgv(c, x0, y0, x1, y1, a, b, m) { var g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); if (m) g.addColorStop(0.5, m); g.addColorStop(1, b); return g; }
function stroke(c, w) { c.lineWidth = w || 2.4; c.strokeStyle = OL; c.lineJoin = 'round'; c.stroke(); }
function circ(c, x, y, r, fill, w) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); stroke(c, w); }
function ell(c, x, y, rx, ry, fill, rot, w) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); stroke(c, w); }
function eyes(c, x, y, s, angry, look) {   // два глаза, смотрят влево (навстречу герою)
    [-1, 1].forEach(function (k) {
        c.beginPath(); c.ellipse(x + k * s * 0.6, y, s * 0.42, s * 0.5, 0, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = OL; c.stroke();
        c.fillStyle = '#1a0a1a'; c.beginPath(); c.arc(x + k * s * 0.6 - s * (look === undefined ? 0.14 : look), y + s * 0.04, s * 0.2, 0, TAU); c.fill();
    });
    if (angry) { c.strokeStyle = OL; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s * 1.15, y - s * 0.75); c.lineTo(x - s * 0.15, y - s * 0.4); c.moveTo(x + s * 1.15, y - s * 0.75); c.lineTo(x + s * 0.15, y - s * 0.4); c.stroke(); }
}

var Actors = window.Actors = {
    init: function () { U = Sprites.util; },

    /* ---------------- пила ---------------- */
    saw: function (c, o, ps, t, lv) {
        var r = o.r || 17, st = o.st || 'saw', pal = lv.pal;
        // направляющая для движущихся пил
        if (o.ampx || o.ampy) {
            var cx0 = ps.x - (Math.sin(Game.ph(o)) * (o.ampx || 0)), cy0 = ps.y - (Math.sin(Game.ph(o) + ((o.ampx && o.ampy) ? 1.5708 : 0)) * (o.ampy || 0));
            c.save(); c.strokeStyle = 'rgba(30,10,40,0.55)'; c.lineWidth = 3; c.setLineDash([2, 6]); c.lineCap = 'round';
            c.beginPath(); c.moveTo(cx0 - (o.ampx || 0), cy0 - (o.ampy || 0)); c.lineTo(cx0 + (o.ampx || 0), cy0 + (o.ampy || 0)); c.stroke(); c.restore();
        }
        c.save(); c.translate(ps.x, ps.y);
        var a = t * 7;
        if (st === 'cookie') {
            circ(c, 0, 0, r, lgv(c, -r, -r, r, r, '#f0c080', '#b8762e'), 2.6);
            c.fillStyle = '#4a2a1a'; for (var i = 0; i < 6; i++) { var an = a * 0.3 + i * 1.05; c.beginPath(); c.arc(Math.cos(an) * r * 0.55, Math.sin(an) * r * 0.55, 2.4, 0, TAU); c.fill(); }
            c.restore(); return;
        }
        if (st === 'prop') {   // винт-лопасти под водой
            c.rotate(a * 1.3);
            for (var b = 0; b < 3; b++) { c.rotate(TAU / 3); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.5, -r * 0.5, r * 1.1, -r * 0.1); c.quadraticCurveTo(r * 0.5, r * 0.3, 0, 0); c.fillStyle = lgv(c, 0, 0, r, 0, '#e8f0ff', '#7a86a8'); c.fill(); stroke(c, 2.2); }
            circ(c, 0, 0, 5, '#4a5268', 2);
            c.restore(); return;
        }
        var tint = st === 'fire' ? ['#ffe27a', '#ff6a1a', '#a02a0a'] : st === 'ice' ? ['#ffffff', '#9fe6ff', '#4a9ad0'] : st === 'log' ? ['#f0c080', '#b06a2a', '#6a3a14'] : st === 'laser' ? ['#ffffff', pal.acc, dark(pal.acc, 0.4)] : ['#ffffff', '#c8d2e6', '#7a86a4'];
        if (st === 'fire' || st === 'laser') { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55; c.drawImage(Render.glowSprite(st === 'fire' ? '#ff8a2a' : pal.acc), -r * 2, -r * 2, r * 4, r * 4); c.restore(); }
        c.rotate(a);
        var n = 10; c.beginPath();
        for (var k = 0; k < n * 2; k++) { var ang = k / (n * 2) * TAU, rad = k % 2 ? r * 0.74 : r * 1.06; c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad); }
        c.closePath(); c.fillStyle = lgv(c, -r, -r, r, r, tint[0], tint[2], tint[1]); c.fill(); stroke(c, 2.4);
        c.beginPath(); c.arc(0, 0, r * 0.5, 0, TAU); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 2; c.stroke();
        circ(c, 0, 0, r * 0.26, st === 'log' ? '#5a3a1a' : '#4a5268', 2);
        c.restore();
    },

    /* ---------------- струя огня / пара / лазер ---------------- */
    jet: function (c, o, ox, t, g) {
        var GY = GD.GROUND_Y + (o.y || 0), f = g.cyc(o), h = o.h || 80, st = o.st || 'fire', lv = g.level;
        // основание-сопло
        c.beginPath(); U.rr(c, ox - 2, GY - 9, 30, 12, 4); c.fillStyle = lgv(c, 0, GY - 9, 0, GY + 3, '#8a94ac', '#3a4258'); c.fill(); stroke(c, 2.2);
        c.fillStyle = OL; c.beginPath(); c.ellipse(ox + 13, GY - 9, 8, 2.6, 0, 0, TAU); c.fill();
        var col = st === 'steam' ? ['#ffffff', '#cfefff', '#8ac8ff'] : st === 'laser' ? ['#ffffff', lv.pal.acc, dark(lv.pal.acc, 0.3)] : ['#fff6a0', '#ff9a2a', '#e03a0a'];
        var cx = ox + 13;
        if (f < 0.5) {   // «дремлет»: тонкая дымка
            if (st !== 'laser') { c.globalAlpha = 0.5; c.fillStyle = st === 'steam' ? '#ffffff' : '#ff9a4a'; c.beginPath(); c.arc(cx + Math.sin(t * 5) * 2, GY - 14 - (t * 20 % 8), 2.4, 0, TAU); c.fill(); c.globalAlpha = 1; }
            return;
        }
        var warn = f < 0.72, k = warn ? (f - 0.5) / 0.22 : 1, hh = warn ? 10 + 10 * k : h, wob = Math.sin(t * 30) * 1.6;
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = warn ? 0.35 : 0.7; c.drawImage(Render.glowSprite(col[1]), cx - 34, GY - hh - 34, 68, hh + 60); c.restore();
        if (st === 'laser') {
            var wdt = warn ? 3 : 14; c.fillStyle = col[1]; c.globalAlpha = warn ? 0.5 : 0.9; c.fillRect(cx - wdt / 2, GY - 9 - hh, wdt, hh); c.fillStyle = '#fff'; c.fillRect(cx - wdt / 5, GY - 9 - hh, wdt / 2.5, hh); c.globalAlpha = 1; return;
        }
        // язык пламени (три слоя)
        for (var L = 0; L < 3; L++) {
            var w2 = (warn ? 6 : 13) * (1 - L * 0.28), h2 = hh * (1 - L * 0.16);
            c.beginPath(); c.moveTo(cx - w2, GY - 9); c.bezierCurveTo(cx - w2 * 1.4 + wob, GY - 9 - h2 * 0.5, cx - w2 * 0.5 - wob, GY - 9 - h2 * 0.85, cx + wob * 0.6, GY - 9 - h2);
            c.bezierCurveTo(cx + w2 * 0.5 + wob, GY - 9 - h2 * 0.85, cx + w2 * 1.4 - wob, GY - 9 - h2 * 0.5, cx + w2, GY - 9); c.closePath();
            c.fillStyle = col[L]; c.fill(); if (L === 0) stroke(c, st === 'steam' ? 1.6 : 2);
        }
    },

    /* ---------------- выскакивающие шипы ---------------- */
    pops: function (c, o, ox, g, S) {
        var f = g.cyc(o), n = Math.max(1, Math.round((o.w || 30) / 30)), GY = GD.GROUND_Y + (o.y || 0);
        var up = f >= 0.55 ? 1 : f >= 0.4 ? 0.14 + Math.sin((f - 0.4) * 90) * 0.05 : 0;
        // плита с отверстиями
        c.beginPath(); U.rr(c, ox - 1, GY - 3, n * 30 + 2, 8, 3); c.fillStyle = lgv(c, 0, GY - 3, 0, GY + 5, '#7a6a8a', '#3a2e48'); c.fill(); stroke(c, 2.2);
        for (var i = 0; i < n; i++) {
            var sx = ox + 15 + i * 30;
            c.fillStyle = '#12081a'; c.beginPath(); c.ellipse(sx, GY, 9, 2.6, 0, 0, TAU); c.fill();
            if (up > 0) {
                c.save(); c.beginPath(); c.rect(sx - 20, GY - 46, 40, 46); c.clip();
                c.translate(sx, GY + 2 + (1 - up) * 34); c.drawImage(S.spike.cv, -20, -45, S.spike.w, S.spike.h); c.restore();
            }
        }
    },

    /* ---------------- летуны ---------------- */
    flyer: function (c, o, ps, t) {
        var st = o.st || 'bird', fl = Math.sin(t * 14 + (o.x || 0)) , x = ps.x, y = ps.y;
        c.save(); c.translate(x, y);
        var big = st === 'eagle' || st === 'vulture' ? 1.25 : 1;
        c.scale(big, big);
        var tbl = { bat: ['#6a3a8a', '#3a1a5a', '#ff4a6a'], firebat: ['#e0501a', '#a02a0a', '#ffe27a'], moth: ['#fff4d0', '#f0d8ff', '#ff9ad0'], bird: ['#5ab8ff', '#3a8ad8', '#ffb03a'], eagle: ['#8a5a2a', '#5a3a1a', '#ffe0a0'],
                    snowbird: ['#ffffff', '#bfe6ff', '#ff9a4a'], owl: ['#a8783a', '#7a4a1a', '#ffe680'], vulture: ['#4a3a3a', '#2a1e1e', '#d8b060'], bee: ['#ffd24a', '#3a2a1a', '#ffffff'], fly: ['#3a6a3a', '#cfe8cf', '#ff4a4a'],
                    fish: ['#ff8a3a', '#ff5a2a', '#ffffff'], orb: ['#ff5ad0', '#ffe0ff', '#ffffff'], drone: ['#c8d2e6', '#7a86a4', '#ff3a3a'] };
        var p = tbl[st] || tbl.bird;
        if (st === 'bat' || st === 'firebat' || st === 'moth') {
            [-1, 1].forEach(function (k) {   // крылья-лоскуты
                c.save(); c.scale(k, 1); c.rotate(-0.3 + fl * 0.5);
                c.beginPath(); c.moveTo(4, -2); c.quadraticCurveTo(22, -20, 30, -2); c.quadraticCurveTo(24, 0, 25, 6); c.quadraticCurveTo(17, 1, 14, 8); c.quadraticCurveTo(9, 2, 4, 5); c.closePath();
                c.fillStyle = lgv(c, 4, -10, 30, 6, p[0], p[1]); c.fill(); stroke(c, 2); c.restore();
            });
            ell(c, 0, 0, 9, 10, lgv(c, 0, -10, 0, 10, light(p[0], 0.2), p[1]), 0, 2.4);
            if (st === 'moth') { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.45; c.drawImage(Render.glowSprite('#fff0c0'), -30, -30, 60, 60); c.restore(); }
            c.beginPath(); c.moveTo(-6, -8); c.lineTo(-9, -16); c.lineTo(-2, -10); c.moveTo(6, -8); c.lineTo(9, -16); c.lineTo(2, -10); c.fillStyle = p[1]; c.fill(); stroke(c, 1.6);
            c.fillStyle = p[2]; [-1, 1].forEach(function (k) { c.beginPath(); c.arc(k * 3.4 - 1, -2, 2.6, 0, TAU); c.fill(); });
            if (st === 'firebat') { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(Render.glowSprite('#ff8a2a'), -30, -30, 60, 60); c.restore(); }
        } else if (st === 'drone') {
            c.fillStyle = 'rgba(200,220,255,0.5)'; c.beginPath(); c.ellipse(0, -13, 20, 3 + Math.abs(fl) * 2, 0, 0, TAU); c.fill();
            c.beginPath(); c.moveTo(-3, -9); c.lineTo(3, -9); c.lineTo(2, -13); c.lineTo(-2, -13); c.closePath(); c.fillStyle = '#4a5268'; c.fill(); stroke(c, 1.6);
            ell(c, 0, 0, 13, 10, lgv(c, 0, -10, 0, 10, '#ffffff', p[1]), 0, 2.4);
            circ(c, -4, 0, 4.4, '#1a1226', 1.6); c.fillStyle = p[2]; c.shadowColor = p[2]; c.shadowBlur = 6; c.beginPath(); c.arc(-4, 0, 2, 0, TAU); c.fill(); c.shadowBlur = 0;
            c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.moveTo(-6, 9); c.lineTo(-8, 14); c.moveTo(6, 9); c.lineTo(8, 14); c.stroke();
        } else if (st === 'orb') {
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6; c.drawImage(Render.glowSprite(p[0]), -30, -30, 60, 60); c.restore();
            c.rotate(t * 2); for (var s = 0; s < 8; s++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(-3, -9); c.lineTo(0, -19 - Math.sin(t * 8 + s) * 2); c.lineTo(3, -9); c.fillStyle = p[0]; c.fill(); stroke(c, 1.6); }
            c.rotate(-t * 2); circ(c, 0, 0, 10, lgv(c, -8, -8, 8, 8, '#ffffff', p[0]), 2.4); eyes(c, -2, -1, 4, true);
        } else if (st === 'fish') {
            var wag = Math.sin(t * 10 + o.x) * 0.3;
            c.beginPath(); c.moveTo(11, 0); c.lineTo(22, -9 + wag * 8); c.lineTo(20, 0); c.lineTo(22, 9 + wag * 8); c.closePath(); c.fillStyle = p[1]; c.fill(); stroke(c, 2);
            ell(c, 0, 0, 15, 10, lgv(c, 0, -10, 0, 10, light(p[0], 0.3), p[1]), 0, 2.4);
            c.beginPath(); c.moveTo(-14, 2); c.lineTo(-8, 5); c.lineTo(-6, 2); c.lineTo(-2, 5); c.lineTo(0, 2); c.fillStyle = '#fff'; c.fill(); stroke(c, 1.4);
            eyes(c, -6, -3, 3.6, true); c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(4, -17, 9, -8); c.fillStyle = p[1]; c.fill(); stroke(c, 1.6);
        } else {   // птицы, пчела, муха, сова
            var isFly = st === 'fly', isBee = st === 'bee', isOwl = st === 'owl';
            [-1, 1].forEach(function (k) {
                c.save(); c.translate(-1, -3); c.rotate((k > 0 ? -1 : 1) * (0.5 + fl * 0.6) + (k > 0 ? 0.6 : 0)); c.beginPath(); c.ellipse(0, -12, 5.6, 13, 0, 0, TAU);
                c.fillStyle = isFly || isBee ? 'rgba(220,240,255,0.75)' : lgv(c, 0, -24, 0, 0, p[0], p[1]); c.fill(); stroke(c, 1.8); c.restore();
            });
            ell(c, 0, 0, isFly ? 8 : 12, isFly ? 7 : 10, isBee ? lgv(c, 0, -10, 0, 10, '#ffe27a', '#e0a010') : lgv(c, 0, -10, 0, 10, light(p[0], 0.25), p[0]), 0, 2.4);
            if (isBee) { c.fillStyle = p[1]; c.fillRect(-3, -9, 3.4, 18); c.fillRect(4, -8, 3.4, 16); }
            if (!isFly && !isBee) { c.beginPath(); c.moveTo(-11, 0); c.lineTo(-19, 2 + fl); c.lineTo(-11, 5); c.closePath(); c.fillStyle = p[2]; c.fill(); stroke(c, 1.8); if (isOwl) { c.fillStyle = p[2]; } }
            if (st === 'eagle' || st === 'vulture') { c.beginPath(); c.arc(-6, -6, 7, 0, TAU); c.fillStyle = st === 'eagle' ? '#ffffff' : '#d8b8a0'; c.fill(); stroke(c, 1.8); }
            eyes(c, -5, -3, isOwl ? 5 : 3.4, true, 0.2);
            c.beginPath(); c.moveTo(11, 0); c.lineTo(17, 3 + fl * 0.5); c.lineTo(11, 5); c.closePath(); c.fillStyle = '#4a4a5a'; c.fill();
        }
        c.restore();
    },

    /* ---------------- ходоки (12 видов) ---------------- */
    walker: function (c, o, pw, t, g) {
        var st = o.st || 'bug', x = pw.x, y = pw.y, face = pw.dirR ? 1 : -1, wig = Math.sin(t * 12 + o.x);
        c.save(); c.translate(x, y); c.scale(-face, 1);   // рисуем «смотрящим влево», разворот по направлению
        // тень
        c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(0, 1, 15, 3.6, 0, 0, TAU); c.fill();
        var legs = function (n, col) { c.strokeStyle = OL; c.lineWidth = 3.2; c.lineCap = 'round'; for (var i = 0; i < n; i++) { var lx = -10 + i * (20 / Math.max(1, n - 1)), ph = Math.sin(t * 14 + i * 2); c.beginPath(); c.moveTo(lx, -6); c.lineTo(lx + ph * 3, 0); c.stroke(); } };
        switch (st) {
            case 'ghost':
                c.translate(0, -3 + Math.sin(t * 4) * 2); c.beginPath(); c.moveTo(-13, 0); c.bezierCurveTo(-15, -30, 15, -30, 13, 0); for (var k = 0; k < 3; k++) c.quadraticCurveTo(9 - k * 9, 6 + (k % 2) * -2, 4 - k * 9, 0); c.closePath();
                c.fillStyle = lgv(c, 0, -26, 0, 4, '#ffffff', '#c8d4f0'); c.fill(); stroke(c, 2.4); eyes(c, -1, -14, 4.2, false); c.fillStyle = '#2a1a3a'; c.beginPath(); c.ellipse(-2, -7, 2.6, 3.2, 0, 0, TAU); c.fill(); break;
            case 'cookie':
                legs(2); c.strokeStyle = '#a85a1a'; ell(c, 0, -14, 10, 10, '#d8963a', 0, 2.4); circ(c, 0, -22, 8, '#d8963a', 2.4); c.fillStyle = '#fff'; c.beginPath(); c.arc(-3, -22, 1.6, 0, TAU); c.arc(3, -22, 1.6, 0, TAU); c.fill();
                c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-7, -14); c.lineTo(7, -14); c.stroke(); c.fillStyle = '#e8402a'; [[-2, -19], [2, -12], [0, -9]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], 1.3, 0, TAU); c.fill(); }); break;
            case 'scorpion':
                c.beginPath(); c.moveTo(6, -9); c.bezierCurveTo(20, -12, 20, -30, 8, -30); c.strokeStyle = OL; c.lineWidth = 6.4; c.stroke(); c.strokeStyle = '#c8823a'; c.lineWidth = 3.6; c.stroke(); circ(c, 8, -30, 3.4, '#ff4a3a', 1.8);
                legs(4); ell(c, 0, -10, 14, 8, lgv(c, 0, -18, 0, 0, '#e8a860', '#a8683a'), 0, 2.4); [-1, 1].forEach(function (k) { c.beginPath(); c.moveTo(-10, -10); c.quadraticCurveTo(-20, -14 + k * 5, -18, -20 + k * 4); c.strokeStyle = OL; c.lineWidth = 5.2; c.stroke(); c.strokeStyle = '#c8823a'; c.lineWidth = 2.8; c.stroke(); }); eyes(c, -6, -12, 3, true); break;
            case 'crab':
                legs(4); ell(c, 0, -10, 13, 9, lgv(c, 0, -18, 0, 0, '#ff8a6a', '#d8402a'), 0, 2.4); [-1, 1].forEach(function (k) { circ(c, -13, -16 - k * 5 + 5, 5, '#ff6a4a', 2); }); eyes(c, -2, -20, 3, true); break;
            case 'robot':
                circ(c, -7, -3, 4.4, '#4a5268', 2); circ(c, 7, -3, 4.4, '#4a5268', 2);
                c.beginPath(); U.rr(c, -11, -22, 22, 17, 4); c.fillStyle = lgv(c, 0, -22, 0, -5, '#e0e8f8', '#8a96b4'); c.fill(); stroke(c, 2.4);
                c.fillStyle = '#ff3a3a'; c.shadowColor = '#ff3a3a'; c.shadowBlur = 6; c.beginPath(); c.arc(-4, -15, 3, 0, TAU); c.fill(); c.shadowBlur = 0; c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -22); c.lineTo(0, -28 - wig); c.stroke(); circ(c, 0, -29 - wig, 2.4, '#ffd24a', 1.4); break;
            case 'penguin':
                legs(2); c.fillStyle = '#ff9a2a'; ell(c, -6, 0, 5, 2.4, '#ff9a2a', 0, 1.6); ell(c, 6, 0, 5, 2.4, '#ff9a2a', 0, 1.6); ell(c, 0, -13, 11, 13, '#2a2a4a', 0, 2.4); ell(c, -2, -11, 7, 9, '#ffffff', 0, 1.6); eyes(c, -3, -19, 3, true); c.beginPath(); c.moveTo(-9, -15); c.lineTo(-15, -13); c.lineTo(-9, -12); c.fillStyle = '#ff9a2a'; c.fill(); stroke(c, 1.6); break;
            case 'cloudy':
                c.translate(0, -8 + Math.sin(t * 5) * 2); [[-8, -8, 8], [2, -12, 9], [10, -6, 7], [0, -4, 9]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); c.fillStyle = '#8a92b0'; c.fill(); }); c.beginPath(); [[-8, -8, 8], [2, -12, 9], [10, -6, 7], [0, -4, 9]].forEach(function (b) { c.moveTo(b[0] + b[2], b[1]); c.arc(b[0], b[1], b[2], 0, TAU); }); c.strokeStyle = OL; c.lineWidth = 2.4; c.stroke();
                eyes(c, -1, -8, 3.6, true); c.strokeStyle = '#ffe14d'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(2, 4); c.lineTo(-2, 9); c.lineTo(3, 9); c.lineTo(-1, 15); c.stroke(); break;
            case 'frog':
                legs(2); ell(c, 0, -10, 13, 9, lgv(c, 0, -18, 0, 0, '#8aef5a', '#3a9a2a'), 0, 2.4); [-1, 1].forEach(function (k) { circ(c, k * 6 - 3, -19, 5.4, '#8aef5a', 2); }); eyes(c, -3, -19, 3, false); c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.arc(-4, -9, 6, 0.2, 2.8); c.stroke(); break;
            case 'goat':
                legs(4); ell(c, 0, -13, 13, 8, lgv(c, 0, -20, 0, -4, '#ffffff', '#c8c0d8'), 0, 2.4); circ(c, -13, -19, 6, '#ffffff', 2.2); c.beginPath(); c.moveTo(-15, -24); c.quadraticCurveTo(-16, -32, -10, -30); c.moveTo(-11, -24); c.quadraticCurveTo(-9, -32, -5, -29); c.strokeStyle = OL; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#d8b060'; c.lineWidth = 1.6; c.stroke(); eyes(c, -14, -20, 2.4, true); break;
            case 'knight':
                legs(2); c.beginPath(); U.rr(c, -8, -21, 16, 15, 4); c.fillStyle = lgv(c, 0, -21, 0, -6, '#e8eef8', '#7a86a4'); c.fill(); stroke(c, 2.4); circ(c, -1, -26, 7, lgv(c, 0, -32, 0, -20, '#f0f4ff', '#8a96b4'), 2.4); c.fillStyle = '#1a1226'; c.fillRect(-8, -27, 9, 3); c.strokeStyle = OL; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-9, -12); c.lineTo(-19, -20); c.stroke(); c.strokeStyle = '#e8eef8'; c.lineWidth = 1.6; c.stroke(); c.fillStyle = '#e03a3a'; c.beginPath(); c.moveTo(-1, -33); c.lineTo(3, -40); c.lineTo(5, -32); c.fill(); break;
            case 'lavabug':
                legs(4); ell(c, 0, -10, 14, 9, lgv(c, 0, -18, 0, 0, '#4a3a4a', '#1a1218'), 0, 2.4); c.strokeStyle = '#ff7a1a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, -16); c.lineTo(-1, -10); c.lineTo(-5, -5); c.moveTo(5, -16); c.lineTo(8, -9); c.stroke(); eyes(c, -8, -12, 3, true); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.4; c.drawImage(Render.glowSprite('#ff7a1a'), -22, -28, 44, 34); c.restore(); break;
            default:   // bug — жук-скарабей
                legs(6); ell(c, 0, -10, 14, 10, lgv(c, 0, -20, 0, 0, '#7ae05a', '#2a8a2a'), 0, 2.4); c.strokeStyle = OL; c.lineWidth = 1.8; c.beginPath(); c.moveTo(2, -19); c.lineTo(2, -1); c.stroke(); c.fillStyle = 'rgba(0,0,0,0.25)'; [[-4, -13], [7, -12], [-3, -6], [8, -6]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], 2.2, 0, TAU); c.fill(); });
                eyes(c, -9, -12, 3, true); c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.moveTo(-12, -16); c.quadraticCurveTo(-16, -24, -20, -22); c.stroke();
        }
        c.restore();
    },

    /* ---------------- маятник ---------------- */
    /* Крутящийся вентиль: 4 лопасти на земле */
    valve: function (c, o, ps, t) {
        c.save(); c.translate(ps.x, ps.y);
        circ(c, 0, 0, 7, '#6b7488', 2);
        for (var b = 0; b < 4; b++) {
            c.save(); c.rotate(t * (o.spd || 3.2) + b * TAU / 4);
            var ln = o.reach || 22;
            c.strokeStyle = '#c8d2e6'; c.lineWidth = 5; c.lineCap = 'round';
            c.beginPath(); c.moveTo(0, 0); c.lineTo(ln, 0); c.stroke();
            c.strokeStyle = '#8f9ab4'; c.lineWidth = 2; c.stroke();
            c.fillStyle = '#e8edf7';
            c.beginPath(); c.moveTo(ln - 3, -5); c.lineTo(ln + 4, 0); c.lineTo(ln - 3, 5); c.closePath(); c.fill();
            stroke(c, 1.6);
            c.restore();
        }
        circ(c, 0, 0, 5, '#dde4f0', 2); circ(c, 0, 0, 2, '#4a5468', 0);
        c.restore();
    },

    /* Ползун: низкая змейка, ползёт по земле */
    crawler: function (c, o, ps, t) {
        var segs = 6, len = 34;
        for (var i = segs; i >= 1; i--) {
            var q = i / segs;
            var sx = ps.x - q * len, sy = ps.y + Math.sin(t * 7 - i * 0.6) * 2.2;
            var rr = 8 - q * 3.2;
            circ(c, sx, sy, rr, i === 1 ? '#3f8f5a' : '#2f6b45', 1.8);
        }
        c.fillStyle = '#54c47a';
        c.beginPath(); c.ellipse(ps.x - 3, ps.y - 3, 10, 7, 0, 0, TAU); c.fill(); stroke(c, 1.8);
        c.fillStyle = '#fff';
        circ(c, ps.x + 1, ps.y - 6, 2.6, '#fff', 0);
        circ(c, ps.x + 2, ps.y - 6, 1.3, '#12210f', 0);
    },

    /* Выдвижной шип: выскакивает из земли */
    lancer: function (c, o, ps, t) {
        var h = ps.h;
        circ(c, ps.x, ps.y - 1, 12, '#59617a', 2.4);
        circ(c, ps.x, ps.y - 1, 6, '#3c4356', 1.6);
        if (h > 3) {
            var grd = c.createLinearGradient(0, ps.y, 0, ps.y - h);
            grd.addColorStop(0, '#8f9ab4'); grd.addColorStop(1, '#e8edf7');
            c.fillStyle = grd;
            c.beginPath(); c.moveTo(ps.x - 7, ps.y - 2); c.lineTo(ps.x + 7, ps.y - 2); c.lineTo(ps.x + 1, ps.y - h); c.lineTo(ps.x - 1, ps.y - h); c.closePath(); c.fill();
            stroke(c, 2);
        } else if (o.hint !== false) {
            /* мигающий контур, пока шип сидит — игрок видит, откуда придёт удар */
            var glow = 0.35 + 0.35 * Math.sin(t * 5);
            c.strokeStyle = 'rgba(255,90,90,' + glow.toFixed(2) + ')'; c.lineWidth = 2;
            c.beginPath(); c.arc(ps.x, ps.y - 2, 11, Math.PI, TAU); c.stroke();
        }
    },

    /* Падающий снаряд босса: сначала висит (замах), потом срывается вниз */
    bossFall: function (c, o, ps, t, act) {
        if (ps.a < 0.5) return;                        // между вылазками не рисуем
        c.save();
        if (ps.go) {
            /* летит — с хвостом */
            var gr = c.createLinearGradient(ps.x, ps.y - 60, ps.x, ps.y + 26);
            gr.addColorStop(0, 'rgba(255,90,60,0)');
            gr.addColorStop(1, 'rgba(255,120,60,0.55)');
            c.fillStyle = gr;
            c.fillRect(ps.x - 9, ps.y - 60, 18, 60);
            circ(c, ps.x, ps.y + 13, 15, '#ff5a3c', 2.6);
            circ(c, ps.x, ps.y + 13, 8, '#ffd24a', 0);
        } else {
            /* замах: мигает над местом удара */
            var bl = 0.35 + 0.45 * Math.abs(Math.sin(t * 9));
            c.strokeStyle = 'rgba(255,90,90,' + bl.toFixed(2) + ')';
            c.lineWidth = 2.4;
            c.beginPath(); c.arc(ps.x, ps.y + 13, 15, 0, TAU); c.stroke();
            c.fillStyle = 'rgba(255,120,80,' + (bl * 0.4).toFixed(2) + ')';
            c.fill();
        }
        c.restore();
    },

    /* Вырастающий из земли снаряд босса */
    bossRise: function (c, o, ps, t) {
        circ(c, ps.x, ps.y - 2, 13, '#4a2a2a', 2);
        if (ps.h < 4) {
            /* метка: мигающий круг на земле */
            var g2 = 0.3 + 0.4 * Math.abs(Math.sin(t * 8));
            c.strokeStyle = 'rgba(255,70,70,' + g2.toFixed(2) + ')';
            c.lineWidth = 2.2;
            c.beginPath(); c.arc(ps.x, ps.y - 3, 12, Math.PI, TAU); c.stroke();
            return;
        }
        var h = ps.h;
        var grd = c.createLinearGradient(0, ps.y, 0, ps.y - h);
        grd.addColorStop(0, '#6a2020'); grd.addColorStop(1, '#ff7a5a');
        c.fillStyle = grd;
        c.beginPath();
        c.moveTo(ps.x - 14, ps.y); c.lineTo(ps.x + 14, ps.y);
        c.lineTo(ps.x + 6, ps.y - h); c.lineTo(ps.x - 6, ps.y - h);
        c.closePath(); c.fill(); stroke(c, 2.2);
    },

    /* Сам босс — «преследователь» за спиной героя */
    bossBody: function (c, g, b) {
        if (!b) return;
        var t = g.clock, sc = b.scale || 1;
        var ph = Boss.phaseOf(g);
        var W = g.W, gy = g.terrainAt(g.scrollX + GD.PLAYER_X);
        var bx = -70 + Math.sin(t * 0.7) * 8;
        var by = gy - (b.h || 110);
        c.save();
        c.translate(bx, by);
        c.scale(sc, sc);
        var body = b.col || '#2b3550', edge = b.edge || '#6d7ba8', eye = b.eye || '#ff5a5a';
        /* корпус */
        c.fillStyle = body;
        c.beginPath();
        c.moveTo(0, 0); c.lineTo(90, -18); c.lineTo(150, -70);
        c.lineTo(190, -140); c.lineTo(150, -210); c.lineTo(60, -230);
        c.lineTo(-10, -180); c.closePath(); c.fill();
        stroke(c, 3);
        /* глаз — мигает в зависимости от фазы */
        var ep = 1 + ph * 0.35;
        circ(c, 120, -150, 26 * ep, eye, 3);
        circ(c, 120, -150, 13 * ep, '#ffe0c0', 0);
        c.fillStyle = '#101018';
        c.beginPath(); c.ellipse(120, -150, 5, 11, 0, 0, TAU); c.fill();
        /* панели */
        for (var i = 0; i < 4; i++) {
            c.strokeStyle = edge;
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(30 + i * 22, -20 - i * 8);
            c.lineTo(90 + i * 20, -70 - i * 20);
            c.stroke();
        }
        /* дым */
        c.fillStyle = 'rgba(120,130,160,0.18)';
        for (var k = 0; k < 5; k++) {
            var dx = -20 - ((t * 90 + k * 47) % 180);
            circ(c, dx, -30 - (k % 3) * 40, 16 + (k % 3) * 6, 'rgba(120,130,160,0.18)', 0);
        }
        c.restore();
    },

    pendulum: function (c, o, b, t) {
        var links = 9;
        c.strokeStyle = OL; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.x, b.y); c.stroke(); c.strokeStyle = '#a8b2c8'; c.lineWidth = 2.4; c.stroke();
        for (var i = 1; i < links; i++) { var q = i / links; circ(c, b.px + (b.x - b.px) * q, b.py + (b.y - b.py) * q, 2.6, '#c8d2e6', 1.4); }
        circ(c, b.px, b.py, 7, lgv(c, b.px - 6, b.py - 6, b.px + 6, b.py + 6, '#ffffff', '#5a6480'), 2.4);
        c.save(); c.translate(b.x, b.y); c.rotate(t * 3 + b.th);
        for (var s = 0; s < 8; s++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(-4, -13); c.lineTo(0, -22); c.lineTo(4, -13); c.fillStyle = '#d8dff0'; c.fill(); stroke(c, 1.8); }
        circ(c, 0, 0, 14, lgv(c, -10, -10, 10, 10, '#8a94ac', '#2a3048'), 2.6); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-4, -5, 4, 2.4, -0.6, 0, TAU); c.fill(); c.restore();
    },

    /* ---------------- падающий камень ----------------
       Пока падает — тень на земле и вертикальная линия падения.
       После удара — обломок (его перепрыгивают), который через ~1.2с рассыпается. */
    rock: function (c, o, pr, t, g, lv) {
        var st = o.st || 'rock', GY = GD.GROUND_Y;
        if (!pr.active) return;
        if (pr.rubble <= 0) return;                       // рассыпался — не рисуем и не мешает
        var rest = GY - 22 + (o.y || 0);
        // тень-предупреждение на земле: пока падает — растущая, при ударе — исчезает
        if (!pr.landed) {
            var k = Math.max(0, Math.min(1, (pr.y - (GY - 430)) / 400));
            c.fillStyle = 'rgba(0,0,0,' + (0.15 + 0.32 * k) + ')';
            c.beginPath(); c.ellipse(pr.x, GY + 1, 10 + 18 * k, 3 + 4 * k, 0, 0, TAU); c.fill();
            // метка опасной зоны на земле
            c.strokeStyle = 'rgba(255,120,60,' + (0.25 + 0.4 * k) + ')'; c.lineWidth = 2.4;
            c.beginPath(); c.ellipse(pr.x, GY + 1, 26 * k + 6, 7 * k + 2, 0, 0, TAU); c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 2; c.beginPath(); c.moveTo(pr.x, 0); c.lineTo(pr.x, pr.y - 22); c.stroke();
        }
        c.save();
        // рассыпающийся обломок тает и проседает
        if (pr.landed && pr.rubble < 1) {
            c.globalAlpha = pr.rubble;
            c.translate(pr.x, rest + (1 - pr.rubble) * 10);
        } else c.translate(pr.x, pr.y);
        c.rotate(pr.landed ? 0.2 : (t * 2.4 + o.x));
        var col = st === 'ice' ? ['#ffffff', '#9fe6ff', '#4a9ad0'] : st === 'candy' ? ['#ffb0d8', '#ff5a9a', '#b01a5a'] : st === 'crystal' ? ['#f0d0ff', '#b060ff', '#5a2aa0'] : ['#c8c0d0', '#8a8298', '#4a4258'];
        if (pr.landed) {
            // обломок: ниже и шире, чем падающий камень — заметно, что это стопка
            c.beginPath(); for (var i = 0; i < 8; i++) { var a = i / 8 * TAU, rr = 19 * (0.86 + ((i * 29 + o.x) % 5) / 24); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.72); } c.closePath();
            c.fillStyle = lgv(c, -18, -14, 18, 16, col[0], col[2], col[1]); c.fill(); stroke(c, 2.6);
            c.fillStyle = 'rgba(0,0,0,0.28)';
            [[-9, 8], [8, 10], [0, 13], [-4, -2]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], 3, 0, TAU); c.fill(); });
        } else {
            c.beginPath(); for (var i2 = 0; i2 < 9; i2++) { var a2 = i2 / 9 * TAU, rr2 = 21 * (0.82 + ((i2 * 37 + o.x) % 7) / 26); c.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2); } c.closePath();
            c.fillStyle = lgv(c, -20, -20, 20, 20, col[0], col[2], col[1]); c.fill(); stroke(c, 2.8);
            c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-6, -8); c.lineTo(2, 0); c.lineTo(-2, 8); c.moveTo(2, 0); c.lineTo(10, 3); c.stroke();
        }
        c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(-8, -9, 5, 2.6, -0.7, 0, TAU); c.fill();
        c.restore();
    },

    /* ---------------- катящийся валун ---------------- */
    boulder: function (c, o, b, t, lv) {
        var col = o.st === 'ice' ? ['#e8f4ff', '#8fb8d8', '#3f6a90'] : o.st === 'lava' ? ['#ffb070', '#d05a20', '#7a2408'] : ['#d8d0e0', '#8a8298', '#463e56'];
        c.save(); c.translate(b.x, b.y); c.rotate(b.rot);
        c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(0, 20, 20, 4.5, 0, 0, TAU); c.fill();
        c.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * TAU, rr = 19 * (0.9 + ((i * 23 + o.x) % 5) / 22); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath();
        c.fillStyle = lgv(c, -18, -18, 18, 18, col[0], col[2], col[1]); c.fill(); stroke(c, 2.6);
        // трещины + крапинки, чтобы читалась «каменная» фактура
        c.strokeStyle = 'rgba(0,0,0,0.26)'; c.lineWidth = 1.8;
        c.beginPath(); c.moveTo(-13, -6); c.lineTo(-2, 1); c.lineTo(-6, 12); c.moveTo(-2, 1); c.lineTo(9, 4); c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.22)'; [[-10, 8], [7, -11], [12, 8], [-3, -13]].forEach(function (d) { c.beginPath(); c.arc(d[0], d[1], 2.6, 0, TAU); c.fill(); });
        c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-8, -10, 5, 2.6, -0.7, 0, TAU); c.fill();
        c.restore();
    },

    /* ---------------- дрон ---------------- */
    drone: function (c, o, ps, t, lv) {
        var acc = lv.pal.acc, pulse = 0.5 + 0.5 * Math.sin(t * 6 + (o.ph || 0) * 6);
        c.save();
        c.translate(ps.x, ps.y);
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.32 + 0.18 * pulse;
        c.drawImage(Render.glowSprite(acc), -34, -34, 68, 68); c.restore();
        // корпус-«овал» с винтом
        c.rotate(Math.sin(t * 2.2 + (o.ph || 0)) * 0.14);
        c.beginPath(); c.ellipse(0, 0, 17, 11, 0, 0, TAU);
        c.fillStyle = lgv(c, -16, -10, 16, 10, '#f0f4ff', '#4a5470', '#8a94ac'); c.fill(); stroke(c, 2.4);
        c.fillStyle = '#1a1226'; c.beginPath(); c.ellipse(0, 1, 8, 5, 0, 0, TAU); c.fill();
        c.fillStyle = acc; c.beginPath(); c.arc(0, 1, 3 + pulse * 1.6, 0, TAU); c.fill();
        // лопасти
        c.strokeStyle = 'rgba(240,244,255,0.85)'; c.lineWidth = 2;
        var sp = t * 22 + (o.ph || 0) * 6;
        c.beginPath(); c.moveTo(Math.cos(sp) * 13, -13 + Math.sin(sp) * 2); c.lineTo(Math.cos(sp) * 13, -13 - Math.sin(sp) * 2);
        c.moveTo(-Math.cos(sp) * 13, -13 - Math.sin(sp) * 2); c.lineTo(-Math.cos(sp) * 13, -13 + Math.sin(sp) * 2); c.stroke();
        c.strokeStyle = acc; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 9); c.lineTo(0, 16); c.stroke();
        c.restore();
    },

    /* ---------------- геотермальная струя ---------------- */
    geyser: function (c, o, g, t, lv) {
        var f = g.cyc(o), GY = GD.GROUND_Y, ox = o.x - g.scrollX + GD.PLAYER_X, h = o.h || 150, w = o.w || 30;
        var hot = f >= 0.55 && f < 0.9;                     // опасная фаза
        var warn = f >= 0.4 && f < 0.55;                    // предупреждение перед выбросом
        var fade = f >= 0.9 ? Math.max(0, 1 - (f - 0.9) / 0.1) : 1;   // плавно гаснет
        var k = hot ? (f - 0.55) / 0.35 : 0, kk = hot ? Math.min(1, k * 1.6) : 0;
        // жерло
        c.fillStyle = lgv(c, ox, GY + (o.y || 0) - 10, ox + w, GY + (o.y || 0) + 4, '#8a8298', '#3a3448');
        U.rr(c, ox - 4, GY + (o.y || 0) - 10, w + 8, 16, 4); c.fill(); stroke(c, 2.4);
        if (warn) {
            var wp = 0.4 + 0.6 * Math.sin(t * 26);
            c.strokeStyle = 'rgba(255,150,60,' + wp + ')'; c.lineWidth = 2.4;
            c.beginPath(); c.moveTo(ox + 2, GY + (o.y || 0) - 14); c.lineTo(ox + 2, GY + (o.y || 0) - 28 - 8 * (1 - wp));
            c.moveTo(ox + w - 2, GY + (o.y || 0) - 14); c.lineTo(ox + w - 2, GY + (o.y || 0) - 28 - 8 * (1 - wp)); c.stroke();
        }
        if (!kk && !hot) {
            // короткий остаток пара после выброса — гаснет, чтобы не было резкого обрыва
            if (fade > 0.02) {
                c.save(); c.globalAlpha = fade * 0.35;
                c.fillStyle = '#dff2fb';
                U.rr(c, ox + 4, GY + (o.y || 0) - h * 0.35 * fade, w - 8, h * 0.35 * fade, 6); c.fill();
                c.restore();
            }
            return;
        }
        var H = h * Math.min(1, 0.35 + kk * 0.9);
        c.save(); c.globalAlpha = hot ? 1 : fade;
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= 0.5;
        c.drawImage(Render.glowSprite('#bff0ff'), ox - 34, GY + (o.y || 0) - H - 30, w + 68, H + 60); c.restore();
        c.fillStyle = lgv(c, ox, GY + (o.y || 0) - H, ox, GY + (o.y || 0), '#ffffff', '#a8d8f0');
        U.rr(c, ox + 3, GY + (o.y || 0) - H, w - 6, H, 8); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.6)';
        for (var i = 0; i < 4; i++) {
            var yy = GY + (o.y || 0) - H + (i * H / 4) + Math.sin(t * 9 + i) * 4;
            c.beginPath(); c.ellipse(ox + w / 2 + Math.sin(t * 6 + i * 2) * 5, yy, 5 + kk * 3, 4, 0, 0, TAU); c.fill();
        }
        c.restore();
    },

    /* ---------------- конвейер ---------------- */
    conveyor: function (c, o, ox, S, lv, g) {
        var GY = GD.GROUND_Y, w = o.w || 200, on = g.player.x > ox - 18 && g.player.x < ox + w + 18;
        c.fillStyle = '#2a2438'; U.rr(c, ox - 6, GY + (o.y || 0) - 12, w + 12, 20, 5); c.fill();
        c.fillStyle = on ? '#ffb43a' : '#6a5a3a'; U.rr(c, ox - 4, GY + (o.y || 0) - 10, w + 8, 16, 4); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 2;
        for (var x = ox; x < ox + w; x += 20) { c.beginPath(); c.moveTo(x, GY + (o.y || 0) - 9); c.lineTo(x + 10, GY + (o.y || 0) + 5); c.stroke(); }
        c.fillStyle = '#d8d0e0'; U.rr(c, ox - 8, GY + (o.y || 0) - 14, 10, 24, 3); c.fill(); stroke(c, 2.2);
        U.rr(c, ox + w - 2, GY + (o.y || 0) - 14, 10, 24, 3); c.fill(); stroke(c, 2.2);
        // бегущие полоски показывают направление
        c.fillStyle = on ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.3)';
        var dir = (o.spd !== undefined ? o.spd : 70) < 0 ? -1 : 1;
        for (var i = 0; i < Math.ceil(w / 46); i++) {
            var px = ox + (((i * 46 + g.clock * 60 * dir) % w) + w) % w;
            c.fillRect(px, GY + (o.y || 0) - 7, 16, 3);
        }
    },

    /* ---------------- рушащаяся плита ---------------- */
    crumble: function (c, g, o, oi, ox, S) {
        var off = g.crOffset(oi), t0 = g.crSet[oi], w = o.w || 90, GY = GD.GROUND_Y;
        if (off > 260) return;
        var shake = (t0 !== undefined && off === 0) ? Math.sin(g.clock * 90) * 1.6 : 0, x = ox + shake, y = GY + (o.y || 0) + off;
        c.save(); if (off > 0) { c.globalAlpha = Math.max(0, 1 - off / 200); c.translate(x + w / 2, y + 8); c.rotate(off * 0.004); c.translate(-(x + w / 2), -(y + 8)); }
        var sp = Sprites.platform(w, false);
        c.beginPath(); U.rr(c, x, y, w, 24, [6, 6, 10, 10]); c.fillStyle = lgv(c, 0, y, 0, y + 24, '#e8d0a0', '#8a6a3a'); c.fill(); stroke(c, 2.6);
        c.fillStyle = '#f4e0b0'; c.beginPath(); U.rr(c, x, y, w, 8, [6, 6, 2, 2]); c.fill(); stroke(c, 2);
        c.strokeStyle = 'rgba(60,30,10,0.6)'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + w * 0.3, y + 6); c.lineTo(x + w * 0.4, y + 14); c.lineTo(x + w * 0.34, y + 22); c.moveTo(x + w * 0.7, y + 4); c.lineTo(x + w * 0.62, y + 12); c.lineTo(x + w * 0.7, y + 20); c.stroke();
        c.restore();
    },

    /* ---------------- подводные враги ---------------- */
    mine: function (c, o, ps, t) {
        c.save(); c.translate(ps.x, ps.y); c.rotate(Math.sin(t * 1.6 + o.x) * 0.2);
        for (var s = 0; s < 10; s++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(-3, -12); c.lineTo(0, -21); c.lineTo(3, -12); c.fillStyle = '#c8d0e0'; c.fill(); stroke(c, 1.8); }
        circ(c, 0, 0, 13, lgv(c, -10, -10, 10, 10, '#7a86a4', '#1a2238'), 2.6);
        var on = Math.sin(t * 6) > 0; c.fillStyle = on ? '#ff3a3a' : '#7a1a1a'; c.shadowColor = '#ff3a3a'; c.shadowBlur = on ? 8 : 0; c.beginPath(); c.arc(0, -2, 3.4, 0, TAU); c.fill(); c.shadowBlur = 0;
        c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(-5, -7, 3.6, 2, -0.6, 0, TAU); c.fill(); c.restore();
    },
    jelly: function (c, o, ps, t, lv) {
        var col = lv.pal.acc, wob = Math.sin(t * 5 + o.x);
        c.save(); c.translate(ps.x, ps.y - 2);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(Render.glowSprite(col), -34, -34, 68, 68); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
        c.strokeStyle = OL; c.lineWidth = 4.4; c.lineCap = 'round'; for (var i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 5, 4); c.bezierCurveTo(i * 5 + wob * 4, 12, i * 5 - wob * 4, 18, i * 5 + wob * 3, 26); c.stroke(); }
        c.strokeStyle = light(col, 0.4); c.lineWidth = 2; for (i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 5, 4); c.bezierCurveTo(i * 5 + wob * 4, 12, i * 5 - wob * 4, 18, i * 5 + wob * 3, 26); c.stroke(); }
        c.beginPath(); c.moveTo(-15, 4); c.bezierCurveTo(-16, -22 - wob * 2, 16, -22 - wob * 2, 15, 4); c.quadraticCurveTo(0, 9 + wob * 2, -15, 4); c.closePath();
        c.fillStyle = lgv(c, 0, -20, 0, 8, light(col, 0.55), col); c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1; stroke(c, 2.4);
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(-5, -8, 5, 2.6, -0.5, 0, TAU); c.fill(); eyes(c, -1, -2, 3.2, true, 0.2); c.restore();
    },

    /* ---------------- блоки: ящики, брёвна, кораллы, лёд… ---------------- */
    block: function (c, o, ox, lv, t) {
        var st = o.st || 'crate', w = o.w || 40, h = o.h || 40, x = ox, y = GD.GROUND_Y + o.y, P = lv.pal;
        var cols = { crate: ['#e0a860', '#8a5220'], log: ['#c8884a', '#6a3a14'], candy: ['#ff7ab0', '#c81e6a'], rock: ['#c8c0d0', '#6a6280'], coral: [P.acc, dark(P.acc, 0.45)], ice: ['#e8fbff', '#6ab0e0'], cloud: ['#ffffff', '#b8c8f0'], crystal: ['#e0b0ff', '#6a30c0'],
                     barrel: ['#a8b2c8', '#4a5268'], wood: ['#a8784a', '#4a2c14'] };
        var cc = cols[st] || cols.crate, r = st === 'coral' || st === 'cloud' || st === 'ice' ? 10 : 5;
        c.beginPath(); U.rr(c, x, y, w, h, r); c.fillStyle = lgv(c, x, y, x + w, y + h, light(cc[0], 0.12), cc[1], cc[0]); c.fill(); stroke(c, 2.8);
        c.save(); U.rr(c, x, y, w, h, r); c.clip();
        c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2;
        if (st === 'crate' || st === 'wood') { for (var k = 1; k * 26 < h; k++) { c.beginPath(); c.moveTo(x, y + k * 26); c.lineTo(x + w, y + k * 26); c.stroke(); } c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + Math.min(h, w)); c.moveTo(x + w, y); c.lineTo(x, y + Math.min(h, w)); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x + 3, y + 3, w - 6, 4); }
        else if (st === 'log') { for (var j = 0; j * 12 < w; j++) { c.beginPath(); c.moveTo(x + j * 12 + 6, y); c.lineTo(x + j * 12 + 6, y + h); c.stroke(); } c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x + 3, y + 3, w - 6, 4); }
        else if (st === 'candy') { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 6; for (var q = -h; q < w + h; q += 16) { c.beginPath(); c.moveTo(x + q, y + h); c.lineTo(x + q + h, y); c.stroke(); } }
        else if (st === 'rock' || st === 'crystal') { c.beginPath(); c.moveTo(x + w * 0.2, y); c.lineTo(x + w * 0.4, y + h * 0.4); c.lineTo(x + w * 0.25, y + h); c.moveTo(x + w * 0.4, y + h * 0.4); c.lineTo(x + w * 0.85, y + h * 0.3); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(x + w * 0.3, y + 6, w * 0.22, 3, 0, 0, TAU); c.fill(); }
        else if (st === 'coral') { c.fillStyle = 'rgba(255,255,255,0.25)'; for (var m = 0; m * 26 < h; m++) { c.beginPath(); c.arc(x + w * (m % 2 ? 0.7 : 0.3), y + 13 + m * 26, 5, 0, TAU); c.fill(); } }
        else if (st === 'ice') { c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(x + 4, y + 4); c.lineTo(x + w * 0.5, y + 4); c.lineTo(x + 4, y + h * 0.4); c.fill(); }
        else if (st === 'barrel') { c.strokeStyle = '#2a3048'; c.lineWidth = 4; for (var b = 0; b < 3; b++) { c.beginPath(); c.moveTo(x, y + 6 + b * (h - 12) / 2); c.lineTo(x + w, y + 6 + b * (h - 12) / 2); c.stroke(); } }
        else if (st === 'cloud') { c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(x + w * 0.4, y + 8, w * 0.3, 5, 0, 0, TAU); c.fill(); }
        c.restore();
    },

    /* ---------------- потолочные шипы ---------------- */
    ceilSpike: function (c, o, ox, S) {
        var y = GD.GROUND_Y + (o.y || -120);
        c.save(); c.translate(ox + 16, y); c.scale(1, -1); c.drawImage(S.spike.cv, -20, -45 + 3, S.spike.w, S.spike.h); c.restore();
    }
};
})();
