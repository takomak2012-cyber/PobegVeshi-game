/* ВЕЩЬ 1.81 — «Новогодняя ночь»: сезонный мир из 10 уровней (1 декабря – 14 января).
   Уровни собираются из узоров (шипы, пропасти, платформы, пружины, батуты, дроны, лёд, горки, мосты) с запасом по расстояниям, фоны — готовые
   зимние слои; гирлянда и снег рисуются из plus.js. Вне сезона файл ничего не добавляет.
   Прогресс идёт по своим sid 81..90 и не открывает основную игру. */
(function () {
'use strict';
var G = window.GD; if (!G || !G.levels || !window.Game || !window.UI || !window.Save) return;
function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
var d = new Date();
if (!(d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14) || ls('vsh_fest') === '1')) return;

/* ---------- «живая» ёлка в главном меню (canvas #menu-hero, за персонажем) ----------
   Рисуется только в сезон (или при vsh_fest=1). Дерево чуть покачивается,
   гирлянда мигает, шары качаются на нитях, звезда пульсирует. */
window.NYTree = (function () {
    var GREENS = ['#1e7a44', '#238a4b', '#2a9a53', '#31a95b', '#38b863'];
    var DARKS = ['#14562f', '#186334', '#1d703a', '#237d40', '#288a46'];
    var LIGHTS = ['#ff4d4d', '#ffd34a', '#7fffa0', '#6fc8ff', '#ff8ae0', '#ffa64d', '#b48cff'];
    var BALLS = [['#e23b3b', '#ff9a9a'], ['#ffcf4a', '#fff0a8'], ['#4a9fe2', '#a8dcff'], ['#b45ae2', '#e8b0ff'], ['#e8e8f0', '#ffffff']];
    var TIERS = [[-4, 142, 100], [-66, 124, 94], [-124, 104, 88], [-178, 82, 80], [-226, 58, 66]];
    var ORN = [[-58, -34, 9, 'ball'], [42, -58, 8, 'ball'], [-40, -104, 8, 'bell'], [26, -134, 7, 'ball'], [-24, -176, 7, 'star'], [10, -206, 6, 'ball'], [-4, -232, 5, 'ball']];
    var SNOW = [];
    for (var i = 0; i < 16; i++) SNOW.push({ x: (i * 97 % 260) - 130, y: i * 53, r: 1.1 + (i % 3) * 0.6, sp: 0.5 + (i % 5) * 0.11, ph: i * 0.9 });
    /* Флаги стран, где игра доступна: СНГ, Европа, Америка, Азия.
       Порядок задаёт вид гирлянды; на узком экране часть флагов
       выбирается равномерно, чтобы они не стали микроскопическими. */
    var FLAGS = [
        { t: 'h3', c: ['#ffffff', '#0039a6', '#d52b1e'] },            // Россия
        { t: 'by' },                                                  // Беларусь
        { t: 'kz' },                                                  // Казахстан
        { t: 'uz' },                                                  // Узбекистан
        { t: 'kg' },                                                  // Кыргызстан
        { t: 'ge' },                                                  // Грузия
        { t: 'az' },                                                  // Азербайджан
        { t: 'h2', c: ['#ffffff', '#d52b1e'] },                       // Польша
        { t: 'h3', c: ['#000000', '#dd0000', '#ffce00'] },            // Германия
        { t: 'v3', c: ['#0055a4', '#ffffff', '#ef4135'] },            // Франция
        { t: 'v3', c: ['#009246', '#ffffff', '#ce2b37'] },            // Италия
        { t: 'es' },                                                  // Испания
        { t: 'gb' },                                                  // Великобритания
        { t: 'us' },                                                  // США
        { t: 'br' },                                                  // Бразилия
        { t: 'tr' },                                                  // Турция
        { t: 'in' },                                                  // Индия
        { t: 'cn' },                                                  // Китай
        { t: 'jp' },                                                  // Япония
        { t: 'kr' }                                                   // Корея
    ];

    function star(c, x, y, R, n) {
        c.beginPath();
        for (var i = 0; i < n * 2; i++) {
            var a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? R * 0.45 : R;
            var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            if (i) c.lineTo(px, py); else c.moveTo(px, py);
        }
        c.closePath(); c.fill();
    }

    function tier(c, y, w, h, col, dark) {
        /* основной ярус */
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(0, y - h);
        c.lineTo(w * 0.5, y);
        for (var q = 1; q <= 7; q++) {
            var x0 = w * 0.5 - w * q / 7;
            c.quadraticCurveTo(x0 + w / 14, y + 5, x0, y);
        }
        c.closePath();
        c.fill();
        /* тень справа */
        c.fillStyle = 'rgba(0,0,0,0.13)';
        c.beginPath();
        c.moveTo(0, y - h);
        c.lineTo(w * 0.5, y);
        c.quadraticCurveTo(w * 0.30, y - 9, w * 0.17, y - 2);
        c.lineTo(0, y - 6);
        c.closePath();
        c.fill();
        /* блик слева */
        c.fillStyle = 'rgba(130,230,160,0.18)';
        c.beginPath();
        c.moveTo(-w * 0.10, y - h * 0.92);
        c.lineTo(-w * 0.42, y - 2);
        c.quadraticCurveTo(-w * 0.30, y - 9, -w * 0.17, y - 2);
        c.closePath();
        c.fill();
        /* хвоя по краям */
        c.strokeStyle = dark;
        c.lineWidth = 1.1;
        for (var k = 0; k < 10; k++) {
            var u = k / 9, yy = y - h * (1 - u) * 0.94, xx = w * 0.5 * (1 - u * 0.92);
            c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 4.5, yy + 5.5); c.stroke();
            c.beginPath(); c.moveTo(-xx, yy); c.lineTo(-xx - 4.5, yy + 5.5); c.stroke();
        }
        /* снежные шапки на лапах */
        c.fillStyle = 'rgba(238,248,255,0.5)';
        for (var s = 0; s < 3; s++) {
            var sx = [-w * 0.36, 0, w * 0.36][s], sy = [y - 3, y + 1, y - 3][s];
            c.beginPath(); c.ellipse(sx, sy, w * 0.06, 2.0, 0, 0, Math.PI * 2); c.fill();
        }
        /* хвоя внутри яруса */
        for (var n = 0; n < 26; n++) {
            var u = ((n * 37) % 100) / 100, yy = y - h * u * 0.94;
            var half = w * 0.5 * u * 0.9;
            var xx = (((n * 53) % 100) / 100 * 2 - 1) * half;
            c.strokeStyle = n % 3 ? dark : 'rgba(120,220,150,0.30)';
            c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + (n % 2 ? 2 : -2), yy + 5); c.stroke();
        }
    }

    function ball(c, x, y, r, pair) {
        var bg = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.12, x, y, r);
        bg.addColorStop(0, pair[1]);
        bg.addColorStop(0.62, pair[0]);
        bg.addColorStop(1, '#2a0a0a');
        c.fillStyle = bg;
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.22, 0, Math.PI * 2); c.fill();
    }

    function bell(c, x, y, r) {
        c.fillStyle = '#ffcf4a';
        c.beginPath();
        c.moveTo(x - r * 0.75, y + r * 0.6);
        c.quadraticCurveTo(x - r * 0.8, y - r * 0.6, x, y - r);
        c.quadraticCurveTo(x + r * 0.8, y - r * 0.6, x + r * 0.75, y + r * 0.6);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.55)';
        c.beginPath(); c.arc(x - r * 0.28, y - r * 0.35, r * 0.22, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b57d1e';
        c.beginPath(); c.arc(x, y + r * 0.78, r * 0.24, 0, Math.PI * 2); c.fill();
    }

    function gift(c, x, y, w, h, col, rib) {
        c.fillStyle = col;
        c.fillRect(x - w / 2, y - h, w, h);
        c.fillStyle = 'rgba(0,0,0,0.16)';
        c.fillRect(x - w / 2, y - 3, w, 3);
        c.fillStyle = rib;
        c.fillRect(x - 2, y - h, 4, h);
        c.fillRect(x - w / 2, y - h * 0.62, w, 3);
    }

    function flag(c, x, y, w, h, f) {
        var i, cx = x + w / 2, cy = y + h / 2;
        c.save();
        c.beginPath(); c.rect(x, y, w, h); c.clip();
        if (f.t === 'h3' || f.t === 'h2') {
            var n = f.t === 'h3' ? 3 : 2, bh = h / n;
            for (i = 0; i < n; i++) { c.fillStyle = f.c[i]; c.fillRect(x, y + i * bh, w, bh + 0.5); }
        } else if (f.t === 'v3') {
            var bw = w / 3;
            for (i = 0; i < 3; i++) { c.fillStyle = f.c[i]; c.fillRect(x + i * bw, y, bw + 0.5, h); }
        } else if (f.t === 'by') {
            c.fillStyle = '#c8313e'; c.fillRect(x, y, w, h * 0.66);
            c.fillStyle = '#2f9a52'; c.fillRect(x, y + h * 0.66, w, h * 0.34);
            c.fillStyle = '#fff'; c.fillRect(x, y, w * 0.2, h);
            c.fillStyle = '#c8313e';
            for (i = 0; i < 4; i++) {
                var dy = y + h * (0.1 + i * 0.25);
                c.beginPath();
                c.moveTo(x + w * 0.1, dy - h * 0.08); c.lineTo(x + w * 0.17, dy);
                c.lineTo(x + w * 0.1, dy + h * 0.08); c.lineTo(x + w * 0.03, dy);
                c.closePath(); c.fill();
            }
        } else if (f.t === 'kz') {
            c.fillStyle = '#00afca'; c.fillRect(x, y, w, h);
            c.fillStyle = '#fec50c';
            c.beginPath(); c.arc(cx, y + h * 0.4, w * 0.13, 0, Math.PI * 2); c.fill();
            for (i = 0; i < 8; i++) {
                var a = i * Math.PI / 4;
                c.beginPath(); c.moveTo(cx + Math.cos(a) * w * 0.17, y + h * 0.4 + Math.sin(a) * w * 0.17);
                c.lineTo(cx + Math.cos(a) * w * 0.22, y + h * 0.4 + Math.sin(a) * w * 0.22); c.strokeStyle = '#fec50c'; c.lineWidth = 0.8; c.stroke();
            }
            c.fillRect(x + w * 0.25, y + h * 0.68, w * 0.5, h * 0.07);
        } else if (f.t === 'uz') {
            c.fillStyle = '#0099b5'; c.fillRect(x, y, w, h * 0.34);
            c.fillStyle = '#fff'; c.fillRect(x, y + h * 0.34, w, h * 0.32);
            c.fillStyle = '#1eb53a'; c.fillRect(x, y + h * 0.66, w, h * 0.34);
            c.fillStyle = '#ce1126'; c.fillRect(x, y + h * 0.32, w, h * 0.02); c.fillRect(x, y + h * 0.66, w, h * 0.02);
            c.fillStyle = '#fff';
            for (i = 0; i < 3; i++) { c.beginPath(); c.arc(x + w * (0.22 + i * 0.12), y + h * 0.2, w * 0.025, 0, Math.PI * 2); c.fill(); }
        } else if (f.t === 'kg') {
            c.fillStyle = '#e8112d'; c.fillRect(x, y, w, h);
            c.fillStyle = '#ffef00';
            c.beginPath(); c.arc(cx, cy, w * 0.2, 0, Math.PI * 2); c.fill();
            c.strokeStyle = '#e8112d'; c.lineWidth = 0.7;
            for (i = 0; i < 8; i++) {
                var ka = i * Math.PI / 4;
                c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ka) * w * 0.17, cy + Math.sin(ka) * w * 0.17); c.stroke();
            }
        } else if (f.t === 'ge') {
            c.fillStyle = '#fff'; c.fillRect(x, y, w, h);
            c.fillStyle = '#ff0000';
            c.fillRect(x + w * 0.42, y, w * 0.16, h); c.fillRect(x, y + h * 0.4, w, h * 0.2);
        } else if (f.t === 'az') {
            c.fillStyle = '#0092bc'; c.fillRect(x, y, w, h * 0.34);
            c.fillStyle = '#e4002b'; c.fillRect(x, y + h * 0.34, w, h * 0.32);
            c.fillStyle = '#00af66'; c.fillRect(x, y + h * 0.66, w, h * 0.34);
            c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, w * 0.13, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#e4002b'; c.beginPath(); c.arc(cx + w * 0.04, cy, w * 0.11, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#fff'; star(c, cx + w * 0.12, cy, w * 0.06, 5);
        } else if (f.t === 'es') {
            c.fillStyle = '#aa151b'; c.fillRect(x, y, w, h);
            c.fillStyle = '#f1bf00'; c.fillRect(x, y + h * 0.25, w, h * 0.5);
        } else if (f.t === 'gb') {
            c.fillStyle = '#012169'; c.fillRect(x, y, w, h);
            c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, h * 0.2);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); c.stroke();
            c.strokeStyle = '#c8102e'; c.lineWidth = Math.max(0.6, h * 0.09);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); c.stroke();
            c.fillStyle = '#fff'; c.fillRect(x + w * 0.42, y, w * 0.16, h); c.fillRect(x, y + h * 0.4, w, h * 0.2);
            c.fillStyle = '#c8102e'; c.fillRect(x + w * 0.46, y, w * 0.08, h); c.fillRect(x, y + h * 0.44, w, h * 0.12);
        } else if (f.t === 'us') {
            for (i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#fff' : '#b22234'; c.fillRect(x, y + i * h / 7, w, h / 7 + 0.5); }
            c.fillStyle = '#3c3b6e'; c.fillRect(x, y, w * 0.42, h * 0.55);
            c.fillStyle = '#fff';
            for (i = 0; i < 6; i++) { c.beginPath(); c.arc(x + w * (0.08 + (i % 3) * 0.12), y + h * (0.12 + Math.floor(i / 3) * 0.2), w * 0.02, 0, Math.PI * 2); c.fill(); }
        } else if (f.t === 'br') {
            c.fillStyle = '#009c3b'; c.fillRect(x, y, w, h);
            c.fillStyle = '#ffdf00';
            c.beginPath(); c.moveTo(cx, y + h * 0.12); c.lineTo(x + w * 0.88, cy); c.lineTo(cx, y + h * 0.88); c.lineTo(x + w * 0.12, cy); c.closePath(); c.fill();
            c.fillStyle = '#002776'; c.beginPath(); c.arc(cx, cy, w * 0.17, 0, Math.PI * 2); c.fill();
        } else if (f.t === 'tr') {
            c.fillStyle = '#e30a17'; c.fillRect(x, y, w, h);
            c.fillStyle = '#fff'; c.beginPath(); c.arc(cx - w * 0.06, cy, w * 0.15, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#e30a17'; c.beginPath(); c.arc(cx - w * 0.01, cy, w * 0.12, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#fff'; star(c, cx + w * 0.14, cy, w * 0.06, 5);
        } else if (f.t === 'in') {
            c.fillStyle = '#ff9933'; c.fillRect(x, y, w, h / 3);
            c.fillStyle = '#fff'; c.fillRect(x, y + h / 3, w, h / 3);
            c.fillStyle = '#138808'; c.fillRect(x, y + h * 2 / 3, w, h / 3);
            c.strokeStyle = '#000080'; c.lineWidth = 0.7;
            c.beginPath(); c.arc(cx, cy, w * 0.11, 0, Math.PI * 2); c.stroke();
            for (i = 0; i < 8; i++) {
                var ia = i * Math.PI / 4;
                c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ia) * w * 0.1, cy + Math.sin(ia) * w * 0.1); c.stroke();
            }
        } else if (f.t === 'cn') {
            c.fillStyle = '#de2910'; c.fillRect(x, y, w, h);
            c.fillStyle = '#ffde00';
            star(c, x + w * 0.2, y + h * 0.28, w * 0.14, 5);
            for (i = 0; i < 4; i++) star(c, x + w * (0.36 + (i % 2) * 0.1), y + h * (0.14 + Math.floor(i / 2) * 0.18), w * 0.05, 5);
        } else if (f.t === 'jp') {
            c.fillStyle = '#fff'; c.fillRect(x, y, w, h);
            c.fillStyle = '#bc002d'; c.beginPath(); c.arc(cx, cy, w * 0.18, 0, Math.PI * 2); c.fill();
        } else if (f.t === 'kr') {
            c.fillStyle = '#fff'; c.fillRect(x, y, w, h);
            c.fillStyle = '#cd2e3a'; c.beginPath(); c.arc(cx, cy, w * 0.16, Math.PI, 0); c.fill();
            c.fillStyle = '#0047a0'; c.beginPath(); c.arc(cx, cy, w * 0.16, 0, Math.PI); c.fill();
            c.fillStyle = '#000';
            c.fillRect(x + w * 0.14, y + h * 0.16, w * 0.14, h * 0.045);
            c.fillRect(x + w * 0.14, y + h * 0.26, w * 0.14, h * 0.045);
            c.fillRect(x + w * 0.7, y + h * 0.7, w * 0.14, h * 0.045);
            c.fillRect(x + w * 0.7, y + h * 0.8, w * 0.14, h * 0.045);
        }
        c.restore();
        c.strokeStyle = 'rgba(255,255,255,0.45)';
        c.lineWidth = 0.7;
        c.strokeRect(x + 0.35, y + 0.35, w - 0.7, h - 0.7);
    }

    /* Гирлянда флажков над ёлкой: на узком экране флагов меньше,
       но каждый остаётся читаемым. */
    function garland(c, t, w, y0, list) {
        var N = Math.max(6, Math.min(list.length, Math.floor((w - 16) / 30)));
        var x0 = 8, x1 = w - 8, span = x1 - x0;
        var step = span / N;
        var fw = Math.min(34, step - 3), fh = fw * 0.64;
        var sag = Math.min(34, span * 0.09);
        c.strokeStyle = 'rgba(255,235,170,0.55)';
        c.lineWidth = 1.2;
        c.beginPath();
        for (var i = 0; i <= 30; i++) {
            var u = i / 30, xx = x0 + u * span, yy = y0 + Math.sin(u * Math.PI) * sag;
            if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy);
        }
        c.stroke();
        for (var k = 0; k < N; k++) {
            var u2 = (k + 0.5) / N;
            var xx2 = x0 + u2 * span;
            var yy2 = y0 + Math.sin(u2 * Math.PI) * sag;
            var f = list[Math.floor(k * list.length / N)];
            c.save();
            c.translate(xx2, yy2);
            c.rotate(Math.sin(t * 2.4 + k * 0.9) * 0.06);
            flag(c, -fw / 2, 0, fw, fh, f);
            c.restore();
        }
    }

    function draw(c, t, w, h) {
        var th = Math.min(h * 0.80, w * 1.62), s = th / 300;
        var cx = w / 2, by = h - 22;
        var sway = Math.sin(t * 0.62) * 0.018 + Math.sin(t * 1.57) * 0.006;
        c.save();
        c.translate(cx, by);
        c.scale(s, s);
        /* тёплый отсвет */
        var g = c.createRadialGradient(0, -160, 12, 0, -160, 230);
        g.addColorStop(0, 'rgba(255,214,120,0.17)');
        g.addColorStop(0.55, 'rgba(120,220,160,0.08)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(-240, -330, 480, 360);
        c.rotate(sway);
        /* ствол с текстурой */
        c.fillStyle = '#4a2f1c';
        c.fillRect(-9, -40, 18, 42);
        c.fillStyle = '#6a4528';
        c.fillRect(-6, -40, 7, 42);
        c.strokeStyle = 'rgba(30,16,6,0.5)';
        c.lineWidth = 1;
        for (var tr = 0; tr < 3; tr++) { c.beginPath(); c.moveTo(-4 + tr * 4, -38); c.lineTo(-5 + tr * 4, -1); c.stroke(); }
        /* ярусы */
        for (var i = 0; i < TIERS.length; i++) tier(c, TIERS[i][0], TIERS[i][1], TIERS[i][2], GREENS[i], DARKS[i]);
        /* подарки */
        c.fillStyle = 'rgba(232,244,255,0.5)';
        c.beginPath(); c.ellipse(0, 3, 84, 8, 0, 0, Math.PI * 2); c.fill();
        gift(c, -58, 2, 30, 20, '#c8323c', '#ffd34a');
        gift(c, -24, 3, 22, 15, '#2f7fd0', '#e8f0ff');
        gift(c, 4, 2, 18, 12, '#2f9a52', '#ffe9a8');
        /* гирлянда-спираль */
        var N = 46, pts = [];
        for (var j = 0; j < N; j++) {
            var u = j / (N - 1);
            var y = -14 - u * 282;
            var rr = 68 * (1 - u) + 3;
            var a = u * Math.PI * 5.6 + 0.6;
            pts.push([Math.sin(a) * rr * 0.94, y]);
        }
        /* провод */
        c.strokeStyle = 'rgba(200,220,255,0.20)';
        c.lineWidth = 1;
        c.beginPath();
        for (var p = 0; p < pts.length; p++) { if (p) c.lineTo(pts[p][0], pts[p][1]); else c.moveTo(pts[p][0], pts[p][1]); }
        c.stroke();
        /* лампочки */
        for (var k = 0; k < pts.length; k++) {
            var x = pts[k][0], yy = pts[k][1], col = LIGHTS[k % LIGHTS.length];
            var br = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6 + k * 1.37), 2);
            c.globalAlpha = 0.20 * br;
            c.fillStyle = col;
            c.beginPath(); c.arc(x, yy, 9, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 0.35 + 0.65 * br;
            c.beginPath(); c.arc(x, yy, 2.7, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 0.55 * br;
            c.fillStyle = '#fff';
            c.beginPath(); c.arc(x, yy, 1.1, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 1;
        }
        /* игрушки */
        for (var o = 0; o < ORN.length; o++) {
            var ox = ORN[o][0], oy = ORN[o][1], rad = ORN[o][2], kind = ORN[o][3];
            var sw = Math.sin(t * 1.45 + o * 1.2) * 0.13, len = 8 + rad;
            var px = ox + Math.sin(sw) * len, py = oy + Math.cos(sw) * len;
            c.strokeStyle = 'rgba(255,240,200,0.35)';
            c.lineWidth = 1;
            c.beginPath(); c.moveTo(ox, oy); c.lineTo(px, py); c.stroke();
            if (kind === 'bell') bell(c, px, py, rad);
            else if (kind === 'star') { c.fillStyle = '#ffd34a'; star(c, px, py, rad * 1.2, 5); c.fillStyle = 'rgba(255,255,255,0.65)'; star(c, px, py, rad * 0.5, 5); }
            else ball(c, px, py, rad, BALLS[o % BALLS.length]);
        }
        /* звезда */
        var pulse = 1 + 0.09 * Math.sin(t * 2.4);
        c.translate(0, -304);
        c.scale(pulse, pulse);
        var sg = c.createRadialGradient(0, 0, 1, 0, 0, 30);
        sg.addColorStop(0, 'rgba(255,240,160,0.9)');
        sg.addColorStop(1, 'rgba(255,200,60,0)');
        c.fillStyle = sg;
        c.beginPath(); c.arc(0, 0, 30, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,235,150,0.75)';
        c.lineWidth = 1.4;
        for (var r = 0; r < 8; r++) {
            var ra = r * Math.PI / 4 + t * 0.25, rl = 16 + 6 * Math.sin(t * 3 + r);
            c.beginPath(); c.moveTo(Math.cos(ra) * 9, Math.sin(ra) * 9); c.lineTo(Math.cos(ra) * rl, Math.sin(ra) * rl); c.stroke();
        }
        c.fillStyle = '#ffd34a';
        star(c, 0, 0, 12, 5);
        c.fillStyle = 'rgba(255,255,255,0.85)';
        star(c, 0, 0, 6, 5);
        c.restore();
        /* две гирлянды флажков над ёлкой */
        var starY = by - 304 * s;
        var half = Math.ceil(FLAGS.length / 2);
        garland(c, t, w, Math.max(8, starY - 100), FLAGS.slice(0, half));
        garland(c, t, w, starY > 80 ? starY - 64 : starY + 22, FLAGS.slice(half));
        /* снег перед ёлкой */
        c.fillStyle = '#fff';
        for (var f = 0; f < SNOW.length; f++) {
            var fl = SNOW[f], fy = ((t * 26 * fl.sp + fl.y) % (h + 40)) - 20;
            var fx = cx + fl.x * s + Math.sin(t * 0.9 + fl.ph) * 12;
            c.globalAlpha = 0.22 + 0.30 * (0.5 + 0.5 * Math.sin(t * 1.7 + fl.ph));
            c.beginPath(); c.arc(fx, fy, fl.r, 0, Math.PI * 2); c.fill();
        }
        c.globalAlpha = 1;
    }

    return { draw: draw };
})();

var base = G.levels[10], WN = G.worlds.length;
G.worlds.push({ ru: 'Новогодняя ночь', en: "New Year's Night" });
var NAMES = [['Снежная опушка', 'Snowy Glade'], ['Ёлочная аллея', 'Fir Tree Alley'], ['Горка Мороза', 'Frost Hill'], ['Ледяной каток', 'Ice Rink'], ['Мастерская подарков', 'Gift Workshop'],
    ['Хрустальная гирлянда', 'Crystal Garland'], ['Метель', 'Blizzard'], ['Заснеженный перевал', 'Snowy Pass'], ['Ледяной дворец', 'Ice Palace'], ['Новогодняя ночь', "New Year's Night"]];
var BG = [12, 3, 18, 11, 16, 3, 12, 18, 11, 16];
var PAL = [{ top: '#0b1e4a', hor: '#8fd8ff', acc: '#ff4a4a', glow: '#ffd34a' }, { top: '#06261f', hor: '#6fe0a0', acc: '#ffd34a', glow: '#ff6b6b' },
    { top: '#2a1050', hor: '#e0a0ff', acc: '#ff7ac8', glow: '#9fe8ff' }, { top: '#0a2a44', hor: '#9fe8ff', acc: '#ffffff', glow: '#ff5a5a' }, { top: '#3a0f1a', hor: '#ffb0a0', acc: '#ffd34a', glow: '#7fffa0' }];
function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }

/* ---------- узоры: у каждого заданы геометрия под скорость v и запас по времени (прыжок: 0,71 c, высота 114 px) ---------- */
var LOOK = 'pillow';
(function () { var cnt = {}, best = 0; for (var i = 20; i < 29; i++) (G.levels[i].objects || []).forEach(function (o) { if (o.t === 'p' && o.look) { cnt[o.look] = (cnt[o.look] || 0) + 1; if (cnt[o.look] > best) { best = cnt[o.look]; LOOK = o.look; } } }); })();
function arc(cs, x, w, n, h) { for (var i = 0; i < n; i++) { var k = n === 1 ? 0.5 : i / (n - 1); cs.push({ x: Math.round(x + k * w), y: Math.round(-46 - Math.sin(k * Math.PI) * h) }); } }
function row(cs, x, w, n, y) { for (var i = 0; i < n; i++) cs.push({ x: Math.round(x + (n === 1 ? w / 2 : i * w / (n - 1))), y: y }); }
function spikes(o, x, n) { for (var i = 0; i < n; i++) o.push({ t: 's', x: x + i * 30, y: 0 }); }
var PT = {
    carpet: function (v, r) { var n = ri(r, 2, 4), o = [], c = []; spikes(o, 0, n); arc(c, 0, n * 30, 3, 52); return { len: n * 30 + 28, o: o, c: c }; },
    hop: function (v, r) { var D = Math.round(0.711 * v + 150), o = [], c = []; spikes(o, 0, 2); spikes(o, D, 2); arc(c, 0, 60, 3, 52); arc(c, D, 60, 3, 52); return { len: D + 90, o: o, c: c }; },
    pit: function (v, r) { var w = ri(r, 90, 130), c = []; arc(c, 0, w, 5, 62); return { len: w, o: [{ t: 'g', x: 0, w: w }], c: c }; },
    pillow: function (v, r) { var wp = ri(r, 130, 190), yp = -ri(r, 70, 90), o = [{ t: 'p', x: 0, w: wp, y: yp, ylocal: yp, look: LOOK }], c = []; spikes(o, Math.round(wp / 2 - 30), 2); row(c, 14, wp - 28, Math.round(wp / 36), yp - 30); return { len: wp, o: o, c: c }; },
    stairs: function (v, r) { var o = [], c = []; [[0, -55], [170, -105], [340, -55]].forEach(function (p) { o.push({ t: 'p', x: p[0], w: 120, y: p[1], ylocal: p[1], look: LOOK }); row(c, p[0] + 14, 92, 3, p[1] - 30); }); return { len: 460, o: o, c: c }; },
    spring: function (v, r) { var o = [{ t: 'j', x: 0, y: 0 }, { t: 'p', x: 100, w: 240, y: -190, ylocal: -190, look: LOOK }], c = []; row(c, 116, 208, 6, -222); arc(c, 20, 60, 3, 120); return { len: 360, o: o, c: c }; },
    tramp: function (v, r) { var c = []; arc(c, 70, 270, 8, 200); return { len: 400, o: [{ t: 'b', x: 0, y: 0 }], c: c }; },
    drones: function (v, r) { var o = [], c = []; for (var i = 0; i < 2; i++) o.push({ t: 'dr', x: 60 + i * 170, y: -105, ampy: 13, spd: 0.56, ph: r(), r: 17 }); row(c, 0, 300, 7, -20); return { len: 320, o: o, c: c }; },
    ceil: function (v, r) { var o = [], c = []; for (var i = 0; i < 3; i++) o.push({ t: 'cs', x: i * 40, y: -120 }); row(c, 0, 200, 5, -20); return { len: 230, o: o, c: c }; },
    fan: function (v, r) { var c = []; arc(c, 6, 60, 3, 62); return { len: 130, o: [{ t: 'tw', x: 40, reach: 21, spd: 2.7 }], c: c }; },
    ice: function (v, r) { var o = [{ t: 'ic', x: 0, w: 300 }], c = []; spikes(o, 130, 2); arc(c, 120, 90, 3, 52); row(c, 0, 80, 3, -20); return { len: 320, o: o, c: c }; },
    hill: function (v, r) { var o = [{ t: 'r', x: 0, w: 180, h: 46, dir: 1 }], c = []; for (var i = 0; i < 5; i++) c.push({ x: 20 + i * 36, y: Math.round(-28 - i / 4 * 46) }); spikes(o, 400, 2); arc(c, 390, 60, 3, 52); return { len: 480, o: o, c: c }; },
    bridge: function (v, r) { var o = [{ t: 'g', x: 0, w: 330 }, { t: 'p', x: 80, w: 150, y: -50, ylocal: -50, look: LOOK }], c = []; row(c, 96, 118, 4, -82); return { len: 330, o: o, c: c }; },
    chest: function (v, r) { var c = []; row(c, 50, 200, 6, -22); return { len: 270, o: [{ t: 'ch', x: 0, y: -60 }], c: c }; }
};
var PLAN = [['carpet', 'carpet', 'pit', 'pillow', 'hill'], ['carpet', 'hop', 'pillow', 'stairs', 'pit'], ['carpet', 'pit', 'hill', 'spring', 'stairs', 'fan'],
    ['ice', 'ice', 'carpet', 'pit', 'hill', 'hop'], ['spring', 'tramp', 'drones', 'stairs', 'pillow', 'ceil'], ['ceil', 'drones', 'hop', 'bridge', 'spring', 'fan'],
    ['fan', 'hop', 'pit', 'bridge', 'ice', 'carpet', 'ceil'], ['bridge', 'hop', 'spring', 'drones', 'pit', 'ceil', 'stairs'],
    ['bridge', 'hop', 'spring', 'drones', 'ice', 'ceil', 'fan', 'hill', 'tramp'], ['bridge', 'hop', 'spring', 'drones', 'ice', 'ceil', 'fan', 'hill', 'tramp', 'stairs', 'pillow']];

function make(n) {
    var r = rng(n * 7777 + 101), L = 6000 + n * 450, speed = 300 + n * 10, objects = [], coins = [], spd = [], terrain = [], x = 800, i, last = '', cnt = 0;
    for (i = 0; i * 1500 < L; i++) spd.push([i * 1500, speed + i * 5]);
    for (var tx = 0; tx <= L; tx += 40) terrain.push([tx, 340]);
    var plan = PLAN[n];
    while (x < L - 800) {
        var v = speed + Math.floor(x / 1500) * 5, name;
        if (cnt > 0 && cnt % 4 === 0 && last !== 'chest') name = 'chest';
        else { var tries = 0; do { name = cnt === 0 ? 'carpet' : plan[Math.floor(r() * plan.length)]; } while (name === last && tries++ < 6); }
        var p = PT[name](v, r);
        p.o.forEach(function (o) { o.x += x; objects.push(o); }); p.c.forEach(function (c) { c.x += x; coins.push(c); });
        x += p.len + 240 + Math.round(v * 0.3) + ri(r, 0, 50); last = name; cnt++;
    }
    var pal = JSON.parse(JSON.stringify(base.pal)), pv = PAL[n % 5]; for (var key in pv) pal[key] = pv[key];
    pal.n = NAMES[n][0]; pal.lip = '#ffffff'; pal.fx = 'snow';
    var mus = JSON.parse(JSON.stringify(base.music)); mus.style = 'ice';
    return { id: G.levels.length + 1, sid: 81 + n, ny: 1, name: NAMES[n][0], name_en: NAMES[n][1], world: WN, theme: 'ice', bg: BG[n], mode: 'run', d: 0.28 + n * 0.05, diff: base.diff,
        speed: speed, bpm: 100 + n * 2, length: L, pal: pal, music: mus, objects: objects, coins: coins, spd: spd, secret: null, terrain: terrain, cutscene: [], cutscene_en: [],
        styleIdx: 10, thumb: 'assets/img/thumb/ny' + (n + 1) + '.webp' };
}
var first = -1;
for (var n = 0; n < 10; n++) { if (first < 0) first = G.levels.length; G.levels.push(make(n)); }

/* Новогодний мир остаётся в конце карты и открывается после обучения:
   новый игрок не должен попадать сразу на сложный уровень. */
var orl = UI.renderLevels;
UI.renderLevels = function () {
    var sd = Save.get();
    var baseDone = !!(sd.tutorialDone || (sd.bestProgress && sd.bestProgress[G.levels[0].sid] !== undefined));
    if (baseDone && sd.unlockedLevels && sd.unlockedLevels.indexOf(first) < 0) {
        sd.unlockedLevels.push(first);
        Save.commit();
    }
    orl.apply(this, arguments);
};

/* прогресс события не открывает основную игру; награды: 100 монет за первое прохождение, 1000 за все десять */
var oc = Game.onLevelComplete;
Game.onLevelComplete = function () {
    var lv = this.level; if (!lv || !lv.ny) return oc.apply(this, arguments);
    var sd = Save.get(), snap = (sd.unlockedLevels || []).slice(), isNew = !sd.bestProgress || sd.bestProgress[lv.sid] === undefined, idx = this.levelIndex;
    var r = oc.apply(this, arguments);
    sd.unlockedLevels = snap;
    [idx, idx + 1].forEach(function (i) { var l = G.levels[i]; if (l && l.ny && sd.unlockedLevels.indexOf(i) < 0) sd.unlockedLevels.push(i); });
    if (isNew) {
        var en = window.I18n && I18n.lang === 'en', msg = en ? '+100 coins: New Year level cleared' : '+100 монет: новогодний уровень пройден';
        sd.totalCoins = (sd.totalCoins || 0) + 100; sd.totalEarned = (sd.totalEarned || 0) + 100;
        if (G.levels.filter(function (l) { return l.ny; }).every(function (l) { return sd.bestProgress[l.sid] !== undefined; })) { sd.totalCoins += 1000; sd.totalEarned = (sd.totalEarned || 0) + 1000; msg = en ? '+1000 coins: all New Year levels cleared!' : '+1000 монет: вся Новогодняя ночь пройдена!'; }
        try { UI.toast(msg, 'star'); } catch (e) { }
    }
    Save.commit();
    return r;
};
})();
