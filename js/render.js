/* ВЕЩЬ — отрисовка кадра: параллакс-фоны, земля, объекты, герой, частицы, HUD */
(function () {
'use strict';
var TAU = Math.PI * 2;
var U = null;   // Sprites.util

function font(sz, w) { return (w || 700) + ' ' + sz + 'px GameFont, Carlito, "Segoe UI", Arial, sans-serif'; }
function hexA(h, a) { return Utils.rgba(h, a); }
/* Полупрозрачный цвет земли для размытой тени под рядом предметов. */
function alphaTop(c) { return Utils.rgba(c, 0); }
function alphaC(c, a) { return Utils.rgba(c, a); }

var Render = window.Render = {
    g: null, theme: null, themeCache: {}, amb: [], vig: null, glowCache: {}, lastScroll: 0, lastClock: 0,
    fxAcc: 0, flashT: 0, nextLightning: 4, lightning: 0, goT: 0, skinCache: null, skinId: '', hudPause: { x: 766, y: 29, r: 21 },
    stateHit: 0, deathHold: 0,
    // premium-постобработка
    premium: true, grainCv: null, grainT: 0, bloomA: null, bloomB: null, bloomC: null,

    init: function (g) {
        this.g = g; U = Sprites.util; Actors.init();
        var v = document.createElement('canvas'); v.width = 160; v.height = 90; var c = v.getContext('2d');
        var gr = c.createRadialGradient(80, 45, 26, 80, 45, 100); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(8,0,20,0.5)');
        c.fillStyle = gr; c.fillRect(0, 0, 160, 90); this.vig = v;
        // шум (4 кадра зерна, переключаются — дёшево и не мерцает)
        this.grainCv = [];
        for (var i = 0; i < 4; i++) {
            var gc = document.createElement('canvas'); gc.width = gc.height = 128; var gx = gc.getContext('2d');
            var im = gx.createImageData(128, 128);
            for (var p = 0; p < im.data.length; p += 4) { var n = (Math.random() * 255) | 0; im.data[p] = im.data[p + 1] = im.data[p + 2] = n; im.data[p + 3] = 26; }
            gx.putImageData(im, 0, 0); this.grainCv.push(gc);
        }
        // буферы bloom: 200x112 (порог) -> 100x56 -> 50x28
        function mk(w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
        this.bloomA = mk(200, 112); this.bloomB = mk(100, 56); this.bloomC = mk(50, 28);
    },

    currentSkin: function () {
        var id = Save.get().selectedSkin;
        if (id !== this.skinId) { this.skinId = id; this.skinCache = GD.skins.filter(function (s) { return s.id === id; })[0] || GD.skins[0]; }
        return this.skinCache;
    },

    /* --- загрузка изображений темы уровня --- */
    /* Загружает набор задника ПО НОМЕРУ ИЗ УРОВНЯ (lv.bg), а не по позиции
       в списке. Раньше брался индекс уровня, и после вставки серии комнат
       все задники сместились на десять позиций. */
    loadTheme: function (bg) {
        var self = this;
        if (!bg) return Promise.resolve(null);
        if (this.themeCache[bg]) return Promise.resolve(this.themeCache[bg]);
        var n = (bg < 10 ? '0' : '') + bg, keys = ['sky', 'far', 'mid', 'near'], t = {};
        return Promise.all(keys.map(function (k) {
            return new Promise(function (res) {
                var im = new Image(); im.onload = function () { t[k] = im; res(); }; im.onerror = function () { t[k] = null; res(); };
                im.src = 'assets/img/bg/' + n + '_' + k + '.webp';
            });
        })).then(function () { self.themeCache[bg] = t; return t; });
    },

    onLevelLoaded: function (g) {
        Sprites.setScale(g.viewScale);
        Sprites.forLevel(g.levelIndex);
        this.theme = this.themeCache[g.level.bg] || null;
        this._pieceC = {};          /* спрайты мебели живут в пределах уровня */
        this.prewarmSprites(g);
        this.initAmbient(g);
        this.lastScroll = g.scrollX; this.goT = 0; this.lightning = 0; this.nextLightning = 3 + Math.random() * 4;
    },

    glowSprite: function (color) {
        var k = this.glowCache[color]; if (k) return k;
        var cv = document.createElement('canvas'); cv.width = cv.height = 48; var c = cv.getContext('2d');
        var g = c.createRadialGradient(24, 24, 0, 24, 24, 24); g.addColorStop(0, hexA(color, 1)); g.addColorStop(0.35, hexA(color, 0.4)); g.addColorStop(1, hexA(color, 0));
        c.fillStyle = g; c.fillRect(0, 0, 48, 48); this.glowCache[color] = cv; return cv;
    },

    /* --- атмосферные частицы по теме --- */
    initAmbient: function (g) {
        var P = g.level.pal, fx = P.fx, n = fx === 'rain' ? 70 : fx === 'stars' ? 34 : 34;
        /* На минимальном качестве частиц фона вдвое меньше: каждая — отдельный
           save/restore + path + composite, на слабом GPU это заметно. */
        if (this.lowFx2) n = Math.max(10, Math.round(n * 0.5));
        this.amb = [];
        for (var i = 0; i < n; i++) this.amb.push({ x: Math.random() * 820, y: Math.random() * 340, s: 0.5 + Math.random(), ph: Math.random() * 6.3, sp: 0.5 + Math.random() });
    },
    updateAmbient: function (g, dt) {
        var fx = g.level.pal.fx, dx = (g.scrollX - this.lastScroll) * 0.4; this.lastScroll = g.scrollX;
        for (var i = 0; i < this.amb.length; i++) {
            var a = this.amb[i]; a.ph += dt * a.sp;
            a.x -= dx;
            switch (fx) {
                case 'snow': a.y += (24 + 22 * a.s) * dt; a.x += Math.sin(a.ph * 1.3) * 14 * dt - 10 * dt; break;
                case 'petals': a.y += (20 + 16 * a.s) * dt; a.x += Math.sin(a.ph) * 22 * dt - 14 * dt; break;
                case 'rain': a.y += 560 * dt; a.x -= 120 * dt; break;
                case 'embers': a.y -= (18 + 34 * a.s) * dt; a.x += Math.sin(a.ph * 2) * 12 * dt; break;
                case 'bubbles': a.y -= (14 + 22 * a.s) * dt; a.x += Math.sin(a.ph) * 9 * dt; break;
                case 'dust': a.x -= (26 + 26 * a.s) * dt; a.y += Math.sin(a.ph) * 6 * dt; break;
                case 'fireflies': a.x += Math.sin(a.ph * 0.9) * 22 * dt; a.y += Math.cos(a.ph * 0.7) * 16 * dt; break;
                case 'stars': a.x -= (10 + 14 * a.s) * dt; break;
                default: a.y -= (10 + 16 * a.s) * dt; a.x += Math.sin(a.ph * 1.6) * 10 * dt;   // sparks
            }
            if (a.x < -20) a.x += 840; else if (a.x > 820) a.x -= 840;
            if (a.y > 350) a.y = -10; else if (a.y < -14) a.y = 340;
        }
    },

    drawAmbient: function (c, g) {
        var P = g.level.pal, fx = P.fx, t = g.clock, i, a, gl;
        c.save();
        for (i = 0; i < this.amb.length; i++) {
            a = this.amb[i];
            switch (fx) {
                case 'snow': c.globalAlpha = 0.5 + 0.4 * a.s / 1.5; c.fillStyle = '#fff'; c.beginPath(); c.arc(a.x, a.y, 1.4 + a.s * 1.4, 0, TAU); c.fill(); break;
                case 'petals': c.globalAlpha = 0.85; c.fillStyle = i % 2 ? '#ffb0d8' : '#ffe680'; c.save(); c.translate(a.x, a.y); c.rotate(a.ph); c.beginPath(); c.ellipse(0, 0, 4 * a.s, 2.2 * a.s, 0, 0, TAU); c.fill(); c.restore(); break;
                case 'rain': c.globalAlpha = 0.35; c.strokeStyle = '#cfe0ff'; c.lineWidth = 1; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.x + 5, a.y - 16 * a.s); c.stroke(); break;
                case 'bubbles': c.globalAlpha = 0.55; c.strokeStyle = 'rgba(230,255,255,0.9)'; c.fillStyle = 'rgba(200,255,255,0.14)'; c.lineWidth = 1.2; c.beginPath(); c.arc(a.x, a.y, 2 + a.s * 3.6, 0, TAU); c.fill(); c.stroke(); break;
                case 'dust': c.globalAlpha = 0.35; c.fillStyle = P.glow; c.beginPath(); c.arc(a.x, a.y, 1 + a.s, 0, TAU); c.fill(); break;
                case 'stars': c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(a.ph * 2)); c.fillStyle = '#fff'; c.fillRect(a.x, a.y, 1.6, 1.6); break;
                default: {
                    var col = fx === 'embers' ? (i % 2 ? '#ff9a3a' : '#ffd05a') : fx === 'fireflies' ? '#e8ff8a' : P.glow;
                    var blink = fx === 'fireflies' ? 0.3 + 0.7 * Math.abs(Math.sin(a.ph * 1.8)) : 0.5 + 0.5 * Math.sin(a.ph * 3);
                    c.globalCompositeOperation = 'lighter'; c.globalAlpha = blink * 0.9; gl = this.glowSprite(col);
                    var sz = 7 + a.s * 8; c.drawImage(gl, a.x - sz / 2, a.y - sz / 2, sz, sz);
                    c.globalCompositeOperation = 'source-over';
                }
            }
        }
        c.restore();
    },

    /* Кэш вертикальных градиентов: они не меняются от кадра к кадру,
       а createLinearGradient каждый кадр — лишние аллокации и мусор для GC. */
    vgrad: function (c, key, y0, y1, stops) {
        var cache = this._vg || (this._vg = {});
        var hit = cache[key];
        if (hit && hit.ctx === c) return hit.g;
        var g = U.lg(c, 0, y0, 0, y1, stops);
        cache[key] = { ctx: c, g: g };
        return g;
    },

    /* ============================== КАДР ============================== */
    frame: function (g) {
        var c = g.ctx, vs = g.viewScale, W = g.W, H = g.H, lv = g.level;
        if (!lv) return;
        var dt = Math.min(0.05, Math.max(0, g.clock - this.lastClock)); this.lastClock = g.clock;
        // зум-толчок камеры при ударах
        var punch = g.punchAmt || 0;
        c.setTransform(vs, 0, 0, vs, 0, 0);
        if (punch > 0.002) {
            var z = 1 + punch * 0.5;
            c.setTransform(vs * z, 0, 0, vs * z, -W * (z - 1) / 2, -H * (z - 1) / 2);
        }
        c.clearRect(0, 0, W, H);
        g._gatherNear();
        this.updateAmbient(g, dt);
        var sx = 0, sy = 0;
        if (g.shake > 0.3) { sx = (Math.random() - 0.5) * g.shake; sy = (Math.random() - 0.5) * g.shake; }
        c.save(); c.translate(sx, sy);
        // вертикальная камера: в башнях — на всю camY, в бегу — на небольшой
        // подъём (CAMY_MAX), чтобы большие прыжки не упирались в верх кадра
        var camY = g.camY;
        if (camY) {
            c.save(); c.translate(0, -camY * 0.25);
            this.drawBackground(c, g, lv);
            c.restore();
        } else this.drawBackground(c, g, lv);
        if (camY) { c.save(); c.translate(0, -camY); }
        /* потолок зоны переворота - до мира, чтобы ничего не накрывал */
        this.drawFlipBand(c, g, lv);
        this.drawGround(c, g, lv);
        /* босс «висит за спиной» — рисуем первым, чтобы всё остальное было поверх */
        if (lv.boss) Actors.bossBody(c, g, lv.boss);
        this.drawWorld(c, g, lv);
        this.drawHero(c, g, lv, dt);
        this.drawParticles(c, g);
        if (camY) c.restore();
        this.drawAmbient(c, g);
        /* слой окружения (туман/песок/потолок flip) — в координатах экрана,
           камера тут уже не сдвинута */
        this.drawEnvFX(c, g, lv);
        c.restore();
        this.drawOverlay(c, g, lv, dt);
        this.drawHUD(c, g, lv);
        this.drawBossBar(c, g, lv);
        this.drawCountdown(c, g, lv);
    },


    /* Ширина предмета вдоль земли. Округляем ВВЕРХ до шага 22 px: спрайт
       чуть шире стыка (перекрытие вместо щели), зато на весь уровень хватает
       десятка холстов вместо десятков — их не надо строить во время бега. */
    pieceWidth: function (step) {
        return Math.min(176, Math.ceil(step * 1.12 / 22) * 22);
    },

    /* Прогрев спрайтов уровня.
       Часть спрайтов (предметы вдоль земли, платформы, предметы-опоры)
       раньше строилась лениво — в тот момент, когда объект впервые появлялся
       на экране. Генерация холста с десятками заливок на слабом устройстве
       стоит несколько миллисекунд: раз в ~150 px бега кадр проваливался, и
       мир шёл «микро-рывками». Теперь всё строится один раз при загрузке. */
    prewarmSprites: function (g) {
        var lv = g.level; if (!lv) return;
        var hasPerf = window.performance && performance.now;
        var t0 = hasPerf ? performance.now() : 0;
        var i, o, k, n, step, pieceW, wx, look;
        /* предметы, по которым бежит герой (lv.groundItems) */
        var items = lv.groundItems, set = lv.roomLooks || null;
        if (items && items.length) {
            for (i = 0; i < items.length; i++) {
                var it = items[i], w = it.x1 - it.x0;
                if (w < 70) continue;
                n = Math.max(1, Math.round(w / 150));
                step = w / n;
                for (k = 0; k < n; k++) {
                    pieceW = this.pieceWidth(step);
                    wx = it.x0 + step * (k + 0.5);
                    look = set ? set[((Math.round(wx / 150) % set.length) + set.length) % set.length] : lv.look;
                    try { Sprites.item(pieceW, look, wx); } catch (e) { }
                }
            }
        }
        /* платформы, движущиеся платформы и предметы-опоры */
        var objs = lv.objects || [];
        for (i = 0; i < objs.length; i++) {
            o = objs[i];
            try {
                if (o.t === 'p') { if (o.look) Sprites.item(o.w || 140, o.look, o.x); else Sprites.platform(o.w || 140, false); }
                else if (o.t === 'mp') Sprites.platform(o.w || 120, true);
            } catch (e) { }
        }
        this.prewarmMs = hasPerf ? +(performance.now() - t0).toFixed(1) : 0;
    },

    /* ---------------- фон ---------------- */
    drawBackground: function (c, g, lv) {
        var P = lv.pal, T = this.theme, W = g.W;
        /* Комнаты: снаружи рисовался пейзаж (theme = meadow), и игрок видел
           перед уровнем «Кухня» поля и небо. Для уровней-комнат рисуем
           интерьер: стена, панель/плинтус, пол и силуэты мебели. */
        if (lv.room) { this.drawRoomInterior(c, g, lv); return; }
        /* Леса 1.44: у них нет webp-задников, фон собирается кодом.
           Это не заглушка: у каждого мира свой силуэт, своё небо и свои огни. */
        if (P.bg === 'cheshire' || P.bg === 'fairy') { this.drawForestBg(c, g, lv, P); return; }
        // небо/даль: рисуется выше (camY из -150), значит задник уходит за край
        var TOP = 260;
        if (T && T.sky) c.drawImage(T.sky, -12, -12 - TOP, W + 24, g.H + 24 + TOP * 2);
        else { c.fillStyle = this.vgrad(c, 'sky|' + P.top + P.hor + P.soil, -TOP, g.H + TOP, [[0, P.top], [0.75, P.hor], [1, P.soil]]); c.fillRect(-12, -12 - TOP, W + 24, g.H + 24 + TOP * 2); }
        // дальний свет: пульсирует в такт
        var bp = g.beatPulse || 0;
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.12 + bp * 0.14;
        var gl = this.glowSprite(P.glow); c.drawImage(gl, 100, 190, 600, 280); c.restore();
        this.layer(c, T && T.far, g.scrollX * 0.10);
        this.layer(c, T && T.mid, g.scrollX * 0.26);
        // дымка у горизонта
        c.fillStyle = this.vgrad(c, 'haze|' + P.hor, 230, 345, [[0, hexA(P.hor, 0)], [1, hexA(P.hor, 0.32)]]); c.fillRect(-10, 230, W + 20, 115);
        this.layer(c, T && T.near, g.scrollX * 0.6);
        // вспышка молнии
        if (P.sky === 'storm' || P.fx === 'rain') {
            this.nextLightning -= 0.016;
            if (this.nextLightning <= 0) { this.lightning = 1; this.nextLightning = 4 + Math.random() * 6; }
            if (this.lightning > 0.02) { c.fillStyle = 'rgba(225,235,255,' + (this.lightning * 0.4) + ')'; c.fillRect(-10, -10, W + 20, 360); this.lightning *= 0.9; }
        }
    },
    /* ---------------- фоны лесов (1.44) ----------------
       Чеширский лес: бирюзовая ночь, гигантские грибы, кривые стволы,
       в небе — улыбка без кота. Сказочный лес: сумерки, замок на холме,
       болотные огни. Всё привязано к scrollX, поэтому параллакс живой. */
    /* ---------------- фоны лесов (1.44, расширены в 1.45) ----------------
       Фон собирается из шести планов с разным параллаксом:
       небо со звёздами и сиянием, дальние грибы/замок, парящие острова,
       гигантские стволы с лианами, светящиеся грибы/фонари, ближние папоротники.
       Плюс споры/светлячки, плывущий туман, падающие листья и падающая звезда.
       Всё детерминировано: рисуется от scrollX, clock и номера уровня. */
    drawForestBg: function (c, g, lv, P) {
        var W = g.W, H = g.H, t = g.clock, bx = g.scrollX;
        var ch = P.bg === 'cheshire', TOP = 260, idx = g.levelIndex || 0;
        function mod(n, m) { return ((n % m) + m) % m; }
        function h1(i) { var s = Math.sin(i * 12.9898 + idx * 4.1414) * 43758.5453; return s - Math.floor(s); }

        /* ---- небо ---- */
        c.fillStyle = this.vgrad(c, 'fsky|' + P.top + P.hor + P.soil, -TOP, H + TOP, [[0, P.top], [0.62, P.hor], [1, P.soil]]);
        c.fillRect(-12, -12 - TOP, W + 24, H + 24 + TOP * 2);

        c.save();
        c.globalCompositeOperation = 'lighter';
        /* звёзды */
        for (var s = 0, sN = this.lowFx ? 26 : 70; s < sN; s++) {
            var sx = mod(s * 151 + idx * 37, W + 40) - 20;
            var sy = 10 + mod(s * 67 + idx * 23, 218);
            var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.9 + s * 1.7));
            c.globalAlpha = tw * 0.75;
            c.fillStyle = s % 7 === 0 ? (ch ? '#ffb8ea' : '#fff2b8') : '#e8f6ff';
            c.fillRect(sx, sy, s % 9 === 0 ? 2.2 : 1.4, s % 9 === 0 ? 2.2 : 1.4);
        }
        /* северное сияние (Чешир) или световая дымка (Сказка) */
        if (ch) {
            for (var a = 0; a < 3; a++) {
                var ax = 80 + a * 240 - mod(bx * 0.02, 120);
                var ay = 70 + a * 26 + Math.sin(t * 0.35 + a) * 9;
                c.globalAlpha = 0.05 + a * 0.018;
                c.fillStyle = a % 2 ? '#ff5cc8' : '#5fffd0';
                c.beginPath();
                c.moveTo(ax - 130, ay + 40);
                c.quadraticCurveTo(ax, ay - 80, ax + 170, ay + 30);
                c.quadraticCurveTo(ax + 30, ay + 8, ax - 130, ay + 40);
                c.fill();
            }
        } else {
            for (var b = 0; b < 3; b++) {
                var bx2 = 40 + b * 300 + Math.sin(t * 0.2 + b) * 20;
                c.globalAlpha = 0.045;
                c.fillStyle = b % 2 ? '#9ad0ff' : '#ff9ac8';
                c.beginPath(); c.ellipse(bx2, 96 + b * 30, 240, 54, 0.1, 0, Math.PI * 2); c.fill();
            }
        }

        /* луна и её свет */
        var mx = ch ? 600 + (idx * 47) % 120 : 170 + (idx * 53) % 110;
        var my = ch ? 84 : 78;
        var mg = c.createRadialGradient(mx, my, 4, mx, my, ch ? 126 : 158);
        mg.addColorStop(0, ch ? 'rgba(125,255,216,0.42)' : 'rgba(255,232,150,0.5)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = 1; c.fillStyle = mg; c.fillRect(mx - 180, my - 180, 360, 360);
        c.fillStyle = ch ? 'rgba(216,255,244,0.92)' : 'rgba(255,243,196,0.94)';
        c.beginPath(); c.arc(mx, my, ch ? 29 : 37, 0, Math.PI * 2); c.fill();
        /* кратеры/моря */
        c.fillStyle = ch ? 'rgba(100,205,175,0.35)' : 'rgba(220,195,120,0.35)';
        [[-9, -8, 6], [8, 4, 4.4], [2, 14, 3.2]].forEach(function (cr) {
            c.beginPath(); c.arc(mx + cr[0], my + cr[1], cr[2], 0, Math.PI * 2); c.fill();
        });
        /* лучи */
        c.globalAlpha = 0.05;
        for (var ray = 0; ray < 5; ray++) {
            c.fillStyle = ch ? '#baffea' : '#fff2b8';
            c.beginPath(); c.moveTo(mx, my);
            c.lineTo(mx - 120 + ray * 60, H + 40);
            c.lineTo(mx - 80 + ray * 60, H + 40);
            c.closePath(); c.fill();
        }

        /* падающая звезда */
        var starPh = mod(t + idx * 1.7, 12);
        if (starPh < 0.65) {
            var k = starPh / 0.65;
            var stx = 120 + k * 520, sty = 40 + k * 150;
            c.globalAlpha = (1 - k) * 0.9;
            c.strokeStyle = ch ? '#baffea' : '#fff2c8'; c.lineWidth = 2;
            c.beginPath(); c.moveTo(stx, sty); c.lineTo(stx - 70, sty - 34); c.stroke();
            c.fillStyle = '#fff';
            c.beginPath(); c.arc(stx, sty, 2.4, 0, Math.PI * 2); c.fill();
        }

        /* улыбка Чешира */
        if (ch) {
            var gx = 520 - mod(bx * 0.05, 900) + 120, gy = 132 + Math.sin(t * 0.6) * 6;
            var ga = 0.18 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.9));
            c.globalAlpha = ga;
            c.strokeStyle = '#ff7ad9'; c.lineWidth = 5; c.lineCap = 'round';
            c.beginPath(); c.arc(gx, gy, 44, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
            c.fillStyle = '#ffe14d';
            c.beginPath(); c.ellipse(gx - 22, gy - 12, 5, 7, -0.2, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.ellipse(gx + 22, gy - 12, 5, 7, 0.2, 0, Math.PI * 2); c.fill();
        }
        c.restore();

        /* ---- дальний план: грибной лес или замок ---- */
        var off1 = mod(bx * 0.07, 760);
        if (ch) {
            for (var i1 = -1; i1 < 3; i1++) {
                var base1 = i1 * 760 - off1;
                for (var m1 = 0; m1 < 5; m1++) {
                    var x1 = base1 + m1 * 152 + h1(i1 * 9 + m1) * 36;
                    var hgt = 62 + h1(i1 * 5 + m1) * 76;
                    c.fillStyle = 'rgba(14,40,44,0.92)';
                    c.beginPath(); c.moveTo(x1 + 10, 360); c.lineTo(x1 + 22, 360 - hgt); c.lineTo(x1 + 34, 360); c.fill();
                    c.beginPath(); c.ellipse(x1 + 22, 360 - hgt, 30, 16, 0, Math.PI, 0); c.fill();
                    c.fillStyle = 'rgba(95,255,208,0.14)';
                    c.beginPath(); c.ellipse(x1 + 22, 360 - hgt - 2, 22, 8, 0, Math.PI, 0); c.fill();
                }
            }
        } else {
            for (var i2 = -1; i2 < 3; i2++) {
                var base2 = i2 * 760 - off1;
                /* холмы */
                c.fillStyle = 'rgba(20,34,62,0.9)';
                c.beginPath(); c.moveTo(base2, 360);
                c.quadraticCurveTo(base2 + 190, 276, base2 + 390, 360); c.closePath(); c.fill();
                c.beginPath(); c.moveTo(base2 + 330, 360);
                c.quadraticCurveTo(base2 + 540, 250, base2 + 760, 360); c.closePath(); c.fill();
                /* башни */
                for (var tw2 = 0; tw2 < 3; tw2++) {
                    var tx = base2 + 120 + tw2 * 190 + h1(i2 * 4 + tw2) * 40;
                    var th = 96 + tw2 * 34;
                    c.fillStyle = 'rgba(26,42,74,0.96)';
                    c.fillRect(tx, 350 - th, 40, th);
                    c.beginPath(); c.moveTo(tx - 6, 350 - th); c.lineTo(tx + 20, 350 - th - 46); c.lineTo(tx + 46, 350 - th); c.fill();
                    c.fillStyle = 'rgba(255,232,150,0.75)';
                    c.fillRect(tx + 9, 350 - th + 20, 6, 9);
                    c.fillRect(tx + 25, 350 - th + 46, 6, 9);
                    if (tw2 === 1) c.fillRect(tx + 17, 350 - th + 72, 6, 9);
                }
            }
        }

        /* ---- парящие острова ---- */
        var offIsl = mod(bx * 0.16 + idx * 90, 640);
        for (var i3 = -1; i3 < 3; i3++) {
            var ix = i3 * 640 - offIsl + 80;
            var iy = 168 + (i3 % 2 ? 46 : 0) + Math.sin(t * 0.45 + i3) * 7;
            var iw = 92 + (i3 % 2) * 38;
            c.fillStyle = ch ? 'rgba(18,48,52,0.85)' : 'rgba(24,36,66,0.9)';
            c.beginPath(); c.moveTo(ix - iw / 2, iy); c.lineTo(ix + iw / 2, iy);
            c.lineTo(ix + iw * 0.2, iy + 34); c.lineTo(ix - iw * 0.12, iy + 22); c.closePath(); c.fill();
            c.fillStyle = ch ? 'rgba(35,86,74,0.9)' : 'rgba(40,56,94,0.9)';
            c.beginPath(); c.ellipse(ix, iy, iw / 2, 9, 0, 0, Math.PI * 2); c.fill();
            /* деревце/гриб на острове */
            c.fillStyle = ch ? 'rgba(10,28,30,0.95)' : 'rgba(16,24,44,0.95)';
            c.fillRect(ix - 3, iy - 28, 6, 28);
            c.beginPath(); c.ellipse(ix, iy - 30, 18, 9, 0, Math.PI, 0); c.fill();
            /* свисающие лианы */
            c.strokeStyle = ch ? 'rgba(53,120,96,0.55)' : 'rgba(90,100,150,0.5)'; c.lineWidth = 1.4;
            for (var v = 0; v < 3; v++) {
                var vx = ix - iw * 0.3 + v * iw * 0.3;
                c.beginPath(); c.moveTo(vx, iy + 12);
                c.quadraticCurveTo(vx + Math.sin(t + v) * 4, iy + 32, vx + Math.sin(t * 0.8 + v) * 5, iy + 50); c.stroke();
            }
        }

        /* ---- средний план: гигантские стволы и лианы ---- */
        var off2 = mod(bx * 0.24, 420);
        for (var j = -1; j < 4; j++) {
            var x3 = j * 420 - off2 + (j % 2 ? 60 : 0);
            var bend = Math.sin(t * 0.3 + j) * 5;
            c.strokeStyle = ch ? 'rgba(9,26,30,0.94)' : 'rgba(14,22,44,0.94)';
            c.lineWidth = 18; c.lineCap = 'round';
            c.beginPath(); c.moveTo(x3, 380);
            c.bezierCurveTo(x3 - 18, 290, x3 + 26 + bend, 210, x3 + 6 + bend, 120);
            c.stroke();
            c.lineWidth = 7;
            c.beginPath(); c.moveTo(x3 + 4, 250); c.quadraticCurveTo(x3 + 46, 224 + bend, x3 + 70, 188 + bend); c.stroke();
            c.beginPath(); c.moveTo(x3 + 2, 200); c.quadraticCurveTo(x3 - 36, 180, x3 - 54, 150); c.stroke();
            /* лианы с листьями */
            c.strokeStyle = ch ? 'rgba(36,96,78,0.6)' : 'rgba(64,78,120,0.55)'; c.lineWidth = 2;
            for (var v2 = 0; v2 < 3; v2++) {
                var lx = x3 + (v2 - 1) * 16;
                var ll = 40 + h1(j * 7 + v2) * 70;
                c.beginPath(); c.moveTo(lx, 190 + v2 * 14);
                c.quadraticCurveTo(lx + Math.sin(t * 0.7 + v2) * 8, 190 + v2 * 14 + ll * 0.6, lx + Math.sin(t * 0.5 + v2) * 12, 190 + v2 * 14 + ll);
                c.stroke();
            }
            /* светящиеся грибы на стволе (Чешир) */
            if (ch) {
                for (var gm = 0; gm < 3; gm++) {
                    var gmy = 210 + gm * 32 + h1(j * 3 + gm) * 20;
                    c.save(); c.globalCompositeOperation = 'lighter';
                    c.globalAlpha = 0.24 + 0.14 * Math.sin(t * 2 + gm + j);
                    c.fillStyle = '#5fffd0';
                    c.beginPath(); c.arc(x3 + 10, gmy, 5 + gm, 0, Math.PI * 2); c.fill();
                    c.restore();
                }
            }
        }

        /* ---- ближний план: папоротники и светящиеся цветы ---- */
        var off3 = mod(bx * 0.55, 300);
        for (var f3 = -1; f3 < 6; f3++) {
            var fx3 = f3 * 300 - off3;
            var fy3 = 388 + Math.sin(f3 * 2.1) * 5;
            c.fillStyle = ch ? 'rgba(8,22,24,0.92)' : 'rgba(12,18,36,0.92)';
            for (var lf = 0; lf < 7; lf++) {
                var ang = -1.9 + lf * 0.27;
                var len = 34 + (lf % 3) * 12;
                c.save(); c.translate(fx3, fy3); c.rotate(ang + Math.sin(t * 0.8 + lf) * 0.035);
                c.beginPath(); c.ellipse(len / 2, 0, len / 2, 4.2, 0, 0, Math.PI * 2); c.fill();
                c.restore();
            }
            c.save(); c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.35 + 0.2 * Math.sin(t * 2.2 + f3);
            c.fillStyle = ch ? '#ff7ad9' : '#ffe08a';
            c.beginPath(); c.arc(fx3 + 10, fy3 - 26, 3, 0, Math.PI * 2); c.fill();
            c.restore();
        }

        /* ---- плывущий туман ---- */
        c.save();
        for (var fb = 0; fb < 4; fb++) {
            var fx4 = mod(fb * 260 + bx * 0.1 + t * (5 + fb * 2), W + 400) - 200;
            var fy4 = 250 + fb * 24;
            c.globalAlpha = 0.05 + fb * 0.008;
            c.fillStyle = ch ? '#7dffd8' : '#ffe6b0';
            c.beginPath(); c.ellipse(fx4, fy4, 170 + fb * 20, 22, 0, 0, Math.PI * 2); c.fill();
        }
        c.restore();

        /* ---- споры/светлячки: три плана глубины ---- */
        c.save(); c.globalCompositeOperation = 'lighter';
        for (var p = 0; p < 56; p++) {
            var depth = p % 3;
            var prx = mod(p * 137 + bx * (0.16 + depth * 0.13) + t * (7 + depth * 6), W + 80) - 40;
            var pry = 150 + mod(p * 53 + idx * 17, 220) + Math.sin(t * 0.8 + p) * 13;
            var pa = 0.18 + 0.3 * Math.abs(Math.sin(t * 1.7 + p * 2.1));
            c.fillStyle = ch
                ? (p % 8 === 0 ? 'rgba(255,122,217,' + pa + ')' : 'rgba(125,255,216,' + pa + ')')
                : (p % 7 === 0 ? 'rgba(255,180,224,' + pa + ')' : 'rgba(255,224,138,' + pa + ')');
            var pr = p % 11 === 0 ? 3.2 : (p % 4 === 0 ? 2 : 1.4);
            c.beginPath(); c.arc(prx, pry, pr, 0, Math.PI * 2); c.fill();
            if (p % 13 === 0) {
                c.globalAlpha = pa * 0.25;
                c.beginPath(); c.arc(prx, pry, pr * 4, 0, Math.PI * 2); c.fill();
                c.globalAlpha = 1;
            }
        }
        c.restore();

        /* ---- падающие листья/хлопья ---- */
        c.save();
        for (var l = 0; l < 14; l++) {
            var lx2 = mod(l * 97 + bx * 0.32 - t * (12 + l % 4), W + 60) - 30;
            var ly2 = mod(70 + l * 71 + t * (18 + (l % 5) * 5), 330);
            var rot = t * 1.4 + l;
            c.save(); c.translate(lx2, ly2); c.rotate(rot);
            c.fillStyle = ch ? 'rgba(125,255,216,0.28)' : (l % 2 ? 'rgba(255,180,224,0.4)' : 'rgba(255,224,138,0.4)');
            c.beginPath(); c.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2); c.fill();
            c.restore();
        }
        c.restore();

        /* ---- передние лианы сверху ---- */
        for (var v3 = 0; v3 < 6; v3++) {
            var vx3 = mod(v3 * 173 - bx * 0.72, W + 220) - 110;
            var vl3 = 60 + h1(v3) * 90;
            c.strokeStyle = ch ? 'rgba(7,26,22,0.92)' : 'rgba(11,16,32,0.92)'; c.lineWidth = 5; c.lineCap = 'round';
            c.beginPath(); c.moveTo(vx3, -20);
            c.quadraticCurveTo(vx3 + Math.sin(t * 0.7 + v3) * 18, -20 + vl3 * 0.55, vx3 + Math.sin(t * 0.5 + v3) * 26, -20 + vl3);
            c.stroke();
            c.fillStyle = ch ? 'rgba(24,74,60,0.9)' : 'rgba(40,54,96,0.9)';
            for (var lv2 = 0; lv2 < 3; lv2++) {
                var ly3 = -20 + vl3 * (0.35 + lv2 * 0.2);
                var lx3 = vx3 + Math.sin(t * 0.7 + v3) * (ly3 + 20) / vl3 * 18;
                c.beginPath(); c.ellipse(lx3 + (lv2 % 2 ? 9 : -9), ly3, 7, 3.4, lv2 % 2 ? 0.5 : -0.5, 0, Math.PI * 2); c.fill();
            }
        }

        /* ---- дымка у горизонта ---- */
        c.fillStyle = U.lg(c, 0, 248, 0, 356, [[0, hexA(P.hor, 0)], [1, hexA(P.hor, 0.36)]]);
        c.fillRect(-10, 248, W + 20, 108);
    },

    layer: function (c, img, off) {
        if (!img) return;
        var x = -(off % 1000); if (x > 0) x -= 1000;
        for (; x < 810; x += 1000) c.drawImage(img, x, 0, 1000, 360);
    },

    /* ---------------- земля и ямы ----------------
       Земля рисуется по профилю рельефа (g.terrainAt) и разрывается на ямах:
       сплошные участки заполняются до низа экрана, ямы остаются провалами. */
    /* Разрезает экранный отрезок земли [x0,x1] по состоянию crumble.
       Возвращает список оставшихся кусков в экранных координатах. */
    crumbCuts: function (g, lv, x0, x1) {
        var out = [], zs = lv.envZones;
        if (!zs || !zs.length) return [{ x0: x0, x1: x1 }];
        var sc = g.scrollX - GD.PLAYER_X;                    // world -> screen
        /* какие корзины crumble затрагивают этот отрезок */
        var w0 = x0 + sc, w1 = x1 + sc, CW = Envs.ZONE_W;
        var k0 = Math.floor(w0 / CW), k1 = Math.floor(w1 / CW);
        if (k1 - k0 > 400) return [{ x0: x0, x1: x1 }];
        var gone = {};
        for (var k = k0; k <= k1; k++) {
            var mid = k * CW + CW / 2;
            if (Envs.envAt(lv, mid) !== 'crumble') continue;
            if (!Envs.crumbSolid(g, k)) gone[k] = 1;
        }
        var keys = Object.keys(gone);
        if (!keys.length) return [{ x0: x0, x1: x1 }];
        keys.sort(function (a, b) { return +a - +b; });
        var cur = x0;
        for (var i = 0; i < keys.length; i++) {
            var gx0 = (+keys[i]) * CW - sc, gx1 = gx0 + CW;
            if (gx0 > cur) out.push({ x0: cur, x1: Math.min(gx0, x1) });
            cur = Math.max(cur, gx1);
            if (cur >= x1) break;
        }
        if (cur < x1) out.push({ x0: cur, x1: x1 });
        return out;
    },

    /* Слой эффектов окружения: туман, песок, потолок зоны flip.
       Вызывается ПОСЛЕ мира, но ДО интерфейса. */
    /* Потолок зоны переворота. Рисуется ДО мира: полоса - часть
       окружения, и предметы с героем должны быть поверх неё. Раньше она
       шла в drawEnvFX последним проходом и накрывала остриё шипов и
       самого героя - отсюда смерти по невидимым причинам. */
    drawFlipBand: function (c, g, lv) {
        var W = g.W, zs = lv.envZones || [], t = g.clock, i;
        for (i = 0; i < zs.length; i++) {
            var z = zs[i];
            if (z.env !== 'flip') continue;
            var s0 = z.x0 - g.scrollX + GD.PLAYER_X, s1 = z.x1 - g.scrollX + GD.PLAYER_X;
            if (s1 < -40 || s0 > W + 40) continue;
            var top = z.top !== undefined ? z.top : (g.terrainAt(z.x0) - (z.h || 175));
            var x0 = Math.max(-40, s0), x1 = Math.min(W + 40, s1);
            if (x1 <= x0) continue;
            c.save();
            var grd = c.createLinearGradient(0, top, 0, top + 74);
            grd.addColorStop(0, '#5a4a7a'); grd.addColorStop(0.45, '#3b3055'); grd.addColorStop(1, 'rgba(59,48,85,0)');
            c.fillStyle = grd;
            c.fillRect(x0, top, x1 - x0, 74);
            c.strokeStyle = 'rgba(190,170,255,0.75)'; c.lineWidth = 3;
            c.beginPath();
            for (var xx = x0; xx <= x1; xx += 12) c.lineTo(xx, top + Math.sin((xx + t * 40) * 0.05) * 3);
            c.stroke();
            c.restore();
        }
    },

    /* Магнитная зона. Её раньше не рисовали вообще: ни в render, ни в
       actors слова «magnet» не было. При этом зона разгоняет героя на
       250-293 px/с мгновенно и без предупреждения - на 37-м уровне прямо
       в разгоне стоят шипы, и игрок умирает на «пустом» месте.

       Рисуем у земли: бегущие шевроны по направлению притяжения и
       границы зоны, чтобы было видно, где разгон начинается и кончается.
       dir=1 - вперёд, dir=-1 - назад, dir=0 - к центру. */
    drawMagnet: function (c, g, lv) {
        /* H тоже нужен: подсветка полосы во весь экран. Раньше здесь стояло
           только W, и на любом уровне с магнитной зоной (на 39-м она
           начинается с 8160 px, это 37% уровня) отрисовка падала с
           «H is not defined» - игра вылетала в меню. */
        var W = g.W, H = g.H, zs = lv.envZones || [], t = g.clock, i;
        for (i = 0; i < zs.length; i++) {
            var z = zs[i];
            if (z.env !== 'magnet') continue;
            var s0 = z.x0 - g.scrollX + GD.PLAYER_X, s1 = z.x1 - g.scrollX + GD.PLAYER_X;
            if (s1 < -60 || s0 > W + 60) continue;
            var x0 = Math.max(-60, s0), x1 = Math.min(W + 60, s1);
            if (x1 <= x0) continue;
            var dir = z.dir || 0;
            var col = dir === 0 ? '125,182,255' : '255,154,90';

            /* лёгкая подсветка полосы - видно границы издалека */
            c.save();
            c.fillStyle = 'rgba(' + col + ',0.07)';
            c.fillRect(x0, 0, x1 - x0, H);
            c.restore();

            /* границы зоны: вертикальные засечки */
            c.save();
            c.fillStyle = 'rgba(' + col + ',0.5)';
            [x0, x1].forEach(function (bx) {
                if (bx < -20 || bx > W + 20) return;
                var by = g.terrainAt(bx + g.scrollX - GD.PLAYER_X);
                for (var yy = by - 34; yy < by; yy += 8) c.fillRect(bx - 1.5, yy, 3, 5);
            });
            c.restore();

            /* бегущие шевроны у земли по направлению притяжения */
            var STEP = 54, SPD = dir === 0 ? 40 : 90;
            c.save();
            c.strokeStyle = 'rgba(' + col + ',0.55)';
            c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
            for (var wx = x0 - STEP; wx < x1 + STEP; wx += STEP) {
                var ph = ((wx + t * SPD) % STEP + STEP) % STEP;
                var cx = wx + ph;
                if (cx < x0 - 6 || cx > x1 + 6) continue;
                var gy = g.terrainAt(cx + g.scrollX - GD.PLAYER_X);
                var s = dir === 0 ? (cx < (x0 + x1) / 2 ? -1 : 1) : (dir === 1 ? 1 : -1);
                c.beginPath();
                c.moveTo(cx - 7 * s, gy - 13);
                c.lineTo(cx + 3 * s, gy - 7);
                c.lineTo(cx - 7 * s, gy - 1);
                c.stroke();
            }
            c.restore();
        }
    },

    /* Ворота зоны темноты. Раньше туман начинался без предупреждения:
       игрок входил в чёрную полосу и не понимал, где она кончится.
       Теперь на обеих границах стоят светящиеся столбы-фонари, а у земли
       бегут шевроны внутрь зоны. Видно и начало, и конец. */
    drawFogGate: function (c, g, lv, wx, t) {
        var W = g.W, sx = wx - g.scrollX + GD.PLAYER_X;
        if (sx < -70 || sx > W + 70) return;
        var gy = g.terrainAt(wx), ch = lv.theme === 'cheshire';
        var pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + wx * 0.02);
        var col = ch ? '125,255,216' : '255,224,138';
        c.save();
        /* ореол */
        c.globalCompositeOperation = 'lighter';
        var gr = c.createRadialGradient(sx, gy - 62, 4, sx, gy - 62, 82);
        gr.addColorStop(0, 'rgba(' + col + ',' + (0.4 * pulse).toFixed(2) + ')');
        gr.addColorStop(1, 'rgba(' + col + ',0)');
        c.fillStyle = gr; c.fillRect(sx - 86, gy - 150, 172, 172);
        /* луч вверх */
        c.fillStyle = 'rgba(' + col + ',' + (0.18 * pulse).toFixed(2) + ')';
        c.fillRect(sx - 2, gy - 150, 4, 150);
        c.globalCompositeOperation = 'source-over';
        /* столб-корень */
        c.strokeStyle = ch ? '#173b33' : '#3a3450';
        c.lineWidth = 8; c.lineCap = 'round';
        c.beginPath(); c.moveTo(sx, gy); c.quadraticCurveTo(sx - 4, gy - 40, sx + 2, gy - 72); c.stroke();
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(sx - 1, gy - 28); c.quadraticCurveTo(sx - 12, gy - 18, sx - 16, gy - 6); c.stroke();
        c.beginPath(); c.moveTo(sx + 1, gy - 34); c.quadraticCurveTo(sx + 13, gy - 24, sx + 18, gy - 10); c.stroke();
        if (ch) {
            /* светящаяся шапка-фонарь */
            var cap = c.createLinearGradient(sx, gy - 92, sx, gy - 70);
            cap.addColorStop(0, '#8affe0'); cap.addColorStop(1, '#2fbfa0');
            c.fillStyle = cap;
            c.beginPath(); c.ellipse(sx + 2, gy - 76, 19, 10, 0, Math.PI, 0); c.closePath(); c.fill();
            c.fillStyle = 'rgba(255,255,235,0.8)';
            [[-7, -79, 2.2], [4, -83, 2.8], [12, -78, 1.8]].forEach(function (p) {
                c.beginPath(); c.arc(sx + p[0], gy + p[1], p[2], 0, Math.PI * 2); c.fill();
            });
            c.fillStyle = '#e8dcff'; c.fillRect(sx - 2, gy - 76, 8, 8);
        } else {
            /* железный фонарь со свечой */
            c.fillStyle = '#2a2338'; c.fillRect(sx - 10, gy - 92, 20, 24);
            c.fillStyle = 'rgba(255,224,138,0.9)'; c.fillRect(sx - 7, gy - 89, 14, 18);
            c.fillStyle = '#2a2338'; c.fillRect(sx - 11, gy - 94, 22, 4); c.fillRect(sx - 8, gy - 68, 16, 3);
            c.fillStyle = '#ffe08a';
            c.beginPath(); c.arc(sx, gy - 80, 3.2, 0, Math.PI * 2); c.fill();
        }
        /* шевроны у земли: показывают, куда ведёт граница */
        c.strokeStyle = 'rgba(' + col + ',0.8)'; c.lineWidth = 2.2; c.lineJoin = 'round';
        for (var k = 0; k < 3; k++) {
            var bx = sx + 16 + k * 11;
            c.beginPath(); c.moveTo(bx - 6, gy - 18); c.lineTo(bx, gy - 10); c.lineTo(bx - 6, gy - 2); c.stroke();
        }
        c.restore();
    },

    drawEnvFX: function (c, g, lv) {
        var W = g.W, H = g.H, t = g.clock, i;
        var zs = lv.envZones || [];
        /* --- магнит: разгон или притяжение --- */
        this.drawMagnet(c, g, lv);
        /* --- песок: летяющие частицы --- */
        var sand = false;
        for (i = 0; i < zs.length; i++) if (zs[i].env === 'sand' && zs[i].x1 > g.scrollX - 100 && zs[i].x0 < g.scrollX + W + 100) sand = true;
        if (sand || lv.env === 'sand') {
            c.save(); c.fillStyle = 'rgba(226,190,130,0.30)';
            for (i = 0; i < 40; i++) {
                var sy = ((i * 137.5) % H) + Math.sin(t * 2 + i) * 8;
                var sx2 = (i * 91.7 - t * (140 + (i % 5) * 40)) % (W + 80);
                if (sx2 < -40) sx2 += W + 80;
                c.fillRect(sx2, sy, 3, 1.6);
            }
            c.fillStyle = 'rgba(214,170,105,0.16)';
            c.fillRect(0, 0, W, H);
            c.restore();
        }
        /* --- туман: темнота со светом вокруг героя --- */
        var fog = false;
        for (i = 0; i < zs.length; i++) if (zs[i].env === 'fog' && zs[i].x1 > g.scrollX - 200 && zs[i].x0 < g.scrollX + W + 200) fog = true;
        if (fog || lv.env === 'fog') {
            var px = g.player.x, py = g.player.y - GD.PLAYER_SIZE / 2;
            var R = 260;
            var rg = c.createRadialGradient(px, py, 40, px, py, R);
            rg.addColorStop(0, 'rgba(6,8,18,0)');
            rg.addColorStop(0.55, 'rgba(6,8,18,0.55)');
            rg.addColorStop(1, 'rgba(6,8,18,0.94)');
            c.fillStyle = rg;
            c.fillRect(0, 0, W, H);
            /* видимые ворота на границах темноты */
            for (i = 0; i < zs.length; i++) {
                var zf = zs[i];
                if (zf.env !== 'fog') continue;
                if (zf.x1 < g.scrollX - 120 || zf.x0 > g.scrollX + W + 120) continue;
                this.drawFogGate(c, g, lv, zf.x0, t);
                this.drawFogGate(c, g, lv, zf.x1, t);
            }
        }
    },

    drawGround: function (c, g, lv) {
        var S = Sprites.forLevel(g.levelIndex), GY = GD.GROUND_Y, W = g.W, H = g.H;
        var t = g.clock, near = g.near, i, o;
        var sx0 = GD.PLAYER_X - g.scrollX;                      // мировый x -> экранный (x + sx0)
        // ВНИМАНИЕ: обратное преобразование — screen + scrollX - PLAYER_X (как в Game.surfaceY).
        // Если перепутать знак, земля рисуется по зеркальному рельефу.
        function gyAt(sx) { return g.terrainAt(sx + g.scrollX - GD.PLAYER_X); }
        // видимые ямы
        var pits = [];
        for (i = 0; i < near.length; i++) {
            o = lv.objects[near[i]];
            if (o.t !== 'g') continue;
            var gx = o.x + sx0;
            if (gx > W + 10 || gx + o.w < -10) continue;
            pits.push({ x: gx, w: o.w, o: o });
        }
        pits.sort(function (a, b) { return a.x - b.x; });
        // сплошные участки между ямами
        var segs = [], cur = -24;
        for (i = 0; i <= pits.length; i++) {
            var end = i < pits.length ? pits[i].x : W + 24;
            if (end > cur) segs.push({ x0: cur, x1: end });
            if (i < pits.length) cur = Math.max(cur, pits[i].x + pits[i].w);
        }
        for (i = 0; i < segs.length; i++) {
            if (segs[i].x1 - segs[i].x0 <= 2) continue;
            /* crumble: провалившиеся куски земли вырезаются из полосы.
               Разрезаем по тем же Envs.crumbSolid, что и физика, — иначе
               герой провалится сквозь нарисованную землю. */
            var cuts = this.crumbCuts(g, lv, segs[i].x0, segs[i].x1);
            for (var q = 0; q < cuts.length; q++) {
                if (cuts[q].x1 - cuts[q].x0 > 2) this.groundBand(c, g, lv, S, cuts[q].x0, cuts[q].x1, H, gyAt);
            }
        }
        // сами провалы
        for (i = 0; i < pits.length; i++) {
            var p = pits[i], px0 = p.x, px1 = p.x + p.w;
            /* Верх провала ВСЕГДА на одной высоте. Раньше он брался как минимум
               из двух высот земли по краям, и на наклонном предмете стенки
               разъезжались, а сам провал читался как кривая тень. */
            var yTop = this.pitTopY(g, lv, p.o);
            /* Провал - это ПУСТОТА. Никаких светлых кромок и насечек: раньше
               сверху шла светлая полоса с насечками, и провал читался как
               разметка на поверхности, а не как дыра. Теперь это чёрный
               провал между предметами, края у него - просто срез вещи. */
            c.fillStyle = '#000';
            c.fillRect(px0, yTop - 1, p.w, H - yTop + 1);
            /* чуть светлее к низу, чтобы было видно глубину, но не поверхность */
            c.fillStyle = U.lg(c, 0, yTop, 0, yTop + 90, [[0, hexA(lv.pal.soil, 0.5)], [1, 'rgba(0,0,0,0)']]);
            c.fillRect(px0, yTop, p.w, 90);
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.14 + g.beatPulse * 0.08;
            var gl = this.glowSprite(lv.pal.acc); c.drawImage(gl, px0 - 10, yTop + 46, p.w + 20, 100); c.restore();
            /* края среза: тёмная вертикаль, без светлой кромки сверху */
            [px0 - 3, px1 - 2].forEach(function (wx, k) {
                c.fillStyle = U.lg(c, 0, yTop, 0, H, [[0, 'rgba(0,0,0,1)'], [0.5, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]);
                c.fillRect(wx, yTop - 1, 5, 70);
            });
            if (p.w >= 110) {
                var blink = (Math.sin(t * 1.2 + p.o.x) > 0.93) ? 0.15 : 1;
                var ex = px0 + p.w / 2, ey = yTop + 62 + Math.sin(t * 1.7 + p.o.x) * 3;
                c.save(); c.globalAlpha = 0.9;
                [-9, 9].forEach(function (d) { c.fillStyle = '#fff8d0'; c.beginPath(); c.ellipse(ex + d, ey, 4.4, 6 * blink, 0, 0, TAU); c.fill(); c.fillStyle = '#1a0a2a'; c.beginPath(); c.arc(ex + d + Math.sin(t) * 1.4, ey, 2 * blink + 0.3, 0, TAU); c.fill(); });
                c.restore();
            }
        }
        /* предметы, по которым идёт герой: поверх земли и провалов */
        this.drawGroundItems(c, g, lv);
    },

    /* Высота верха провала — одна на весь провал.
       Берём самую высокую землю под краями: если края на разных уровнях,
       верх всё равно один, и стенки не разъезжаются. */
    pitTopY: function (g, lv, o) {
        var a = g.terrainAt(o.x + 2), b = g.terrainAt(o.x + o.w - 2);
        return Math.min(a, b);
    },

    /* ПРЕДМЕТЫ ВДОЛЬ ЗЕМЛИ =================
       В комнатных уровнях герой бежит не по ровной земле, а по самим
       предметам. Рельеф уже собран из участков предметов (dev/tools/
       item_terrain.js), и в уровне лежит список groundItems: у каждого
       участка своя высота и своё наклонное верхнее ребро.

       Здесь по центру каждого участка ставится силуэт предмета и
       наклоняется ровно на угол его кромки. Рисуем ПОСЛЕ полосы земли,
       иначе предмет уйдёт под неё и не читается. */
    drawGroundItems: function (c, g, lv) {
        var items = lv.groundItems;
        if (!items || !items.length) return;
        var W = g.W, sx0 = GD.PLAYER_X - g.scrollX;
        /* Ширину предмета ограничиваем: растянутый на 300px сапог перестаёт
           быть сапогом. Длинные участки просто заполняются несколькими
           предметами рядом — так ряд читается именно как ряд вещей. */
        var STEP = 150;
        var set = lv.roomLooks || null;
        /* Провалы: над ними предметов нет. Иначе ряд подушек накрывал бы
           чёрный провал, и яма выглядела как дыра в подушке. */
        var holes = [];
        for (var hi = 0; hi < g.near.length; hi++) {
            var ho = lv.objects[g.near[hi]];
            if (ho && ho.t === 'g') holes.push(ho);
        }
        function inHole(wx, half) {
            var hx0 = wx - (half || 0), hx1 = wx + (half || 0);
            for (var h2 = 0; h2 < holes.length; h2++) {
                if (hx1 > holes[h2].x && hx0 < holes[h2].x + holes[h2].w) return true;
            }
            return false;
        }
        for (var i = 0; i < items.length; i++) {
            var it = items[i], w = it.x1 - it.x0;
            if (w < 70) continue;                // короткий стык, а не предмет
            var n = Math.max(1, Math.round(w / STEP));
            /* последний предмет подгоняем точно: край упирается в стык */
            var step = w / n;
            for (var k = 0; k < n; k++) {
                /* Ширину рисуем С ЗАПАСОМ и с нахлёстом. Раньше предметы были
                   уже 150px, а участок мог быть 300 - между ними оставалась
                   щель, и сквозь неё было видно землю, то есть поверхность
                   читалась как земля с предметами на ней, а не как предметы. */
                var pieceW = this.pieceWidth(step);
                var wx = it.x0 + step * (k + 0.5);
                /* Пропускаем предмет, если он ЗАХОДИТ на провал, а не только
                   если его центр над ямой: раньше половина кастрюли висела
                   над чёрной дырой. */
                if (inHole(wx, pieceW / 2)) continue;
                var sx = wx + sx0;
                if (sx < -280 || sx > W + 280) continue;
                /* в комнате предметов несколько: подушка, тумба и торшер
                   рядом друг с другом. Какой именно - решает позиция, чтобы
                   набор не менялся при прокрутке туда-сюда. */
                var look = set ? set[((Math.round(wx / 150) % set.length) + set.length) % set.length] : lv.look;
                var spr = Sprites.item(pieceW, look, wx);
                c.save();
                c.translate(sx, g.terrainAt(wx));
                c.rotate(Math.atan(it.slope));
                /* Верхняя кромка картинки ложится ровно на линию бега.
                   Раньше предмет сдвигался на фиксированные -14px, и на
                   высоких силуэтах (спинка кровати, торшер) герой бежал
                   ПО ВОЗДУХУ над картинкой. */
                c.drawImage(spr.cv, -spr.cv.width / 2, -spr.top);
                c.restore();
            }
        }
    },

    /* ================= ИНТЕРЬЕР КОМНАТЫ =================
       Задник уровней-комнат - это комната, а не природа. И при этом он
       должен ОТЛИЧАТЬСЯ по светлоте от земли под предметами: раньше стена
       и мягкая тень под рядом предметов были одного тона, и ряд читался
       как продолжение фона. Теперь стена светлее и холоднее, пол темнее,
       а между ними - панель, и всё это заметно контрастирует с предметами.

       Мебели много и она разная: на каждом экране одновременно видно
       несколько предметов обстановки комнаты, а не один серый ящик. */
    drawRoomInterior: function (c, g, lv) {
        var P = lv.pal, W = g.W, H = g.H, bp = g.beatPulse || 0;
        /* Пол комнаты стоит НА ЛИНИИ БЕГА: иначе стена с полом проходят
           выше предметов и герой бежит в воздухе над полом. */
        var HOR = Math.round(g.terrainAt(g.scrollX + GD.PLAYER_X) + 10);
        HOR = Math.max(190, Math.min(H - 40, HOR));
        var wall = U.mixC(P.top, P.hor, 0.30);           /* светлее и насыщеннее земли */
        var wallLo = U.darkC(wall, 0.3);
        var floor = U.darkC(P.soil, 0.42);              /* темнее земли */

        /* стена */
        c.fillStyle = U.lg(c, 0, -60, 0, HOR, [[0, wallLo], [0.5, wall], [1, U.lightC(wall, 0.16)]]);
        c.fillRect(0, -60, W, HOR + 60);
        /* обои: узор зависит от комнаты, поэтому стены не повторяются */
        var pat = (lv.styleIdx || 0) % 4, stripe = 44 + pat * 10;
        c.save(); c.globalAlpha = 0.13; c.fillStyle = U.lightC(P.lip, 0.3);
        var off0 = -(g.scrollX * 0.12) % stripe;
        for (var sx = off0; sx < W + stripe; sx += stripe) {
            if (pat === 0) { c.fillRect(sx, 0, stripe * 0.4, HOR); }
            else if (pat === 1) {
                c.beginPath(); c.arc(sx + stripe / 2, HOR * 0.45, stripe * 0.16, 0, TAU); c.fill();
            } else if (pat === 2) {
                c.beginPath(); c.moveTo(sx, HOR); c.lineTo(sx + stripe / 2, HOR - 26); c.lineTo(sx + stripe, HOR); c.fill();
            } else {
                c.fillRect(sx, 0, 3, HOR); c.fillRect(sx + 10, 0, 3, HOR);
            }
        }
        c.restore();

        /* окно со шторой - в каждой комнате своё */
        this.roomWindow(c, g, lv, HOR);

        /* панель: полоса между обоями и полом, контрастная */
        c.fillStyle = U.lg(c, 0, HOR - 96, 0, HOR - 44, [[0, hexA(P.ridge, 0.62)], [1, hexA(P.ridge, 0.95)]]);
        c.fillRect(0, HOR - 96, W, 52);
        c.fillStyle = hexA(P.lip, 0.45); c.fillRect(0, HOR - 98, W, 3);
        /* филёнки панели */
        c.save(); c.globalAlpha = 0.22; c.strokeStyle = U.darkC(P.ridge, 0.6); c.lineWidth = 2;
        var pw = 150, po = -(g.scrollX * 0.2) % pw;
        for (var px = po; px < W + pw; px += pw) c.strokeRect(px + 14, HOR - 88, pw - 28, 36);
        c.restore();
        /* плинтус */
        c.fillStyle = U.mixC(P.lip, '#000000', 0.18); c.fillRect(0, HOR - 44, W, 9);

        /* пол: темнее и теплее земли, с досками в перспективе */
        c.fillStyle = U.lg(c, 0, HOR, 0, H, [[0, floor], [1, U.darkC(floor, 0.5)]]);
        c.fillRect(0, HOR, W, H - HOR);
        c.save(); c.globalAlpha = 0.2; c.strokeStyle = U.lightC(P.lip, 0.2); c.lineWidth = 2;
        for (var fx = -(g.scrollX * 0.35) % 88; fx < W + 88; fx += 88) {
            c.beginPath(); c.moveTo(fx, HOR); c.lineTo(fx - 46, H); c.stroke();
        }
        c.restore();

        /* разделительная тень: предметы читаются как передний план */
        c.save(); c.globalAlpha = 0.5;
        c.fillStyle = U.lg(c, 0, HOR - 74, 0, HOR + 6, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.5)']]);
        c.fillRect(0, HOR - 74, W, 80);
        c.restore();

        /* тёплый свет (на минимальном качестве пропускаем: это большая
           аддитивная заливка почти на весь экран) */
        if (!this.lowFx2) {
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.14 + bp * 0.05;
            var gl = this.glowSprite(P.glow);
            c.drawImage(gl, -60, HOR - 340, W * 0.8, 540);
            c.restore();
        }

        /* виньетка: углы темнее, комната не выглядит плоским серым листом */
        c.save();
        c.fillStyle = U.lg(c, 0, -40, 0, HOR, [[0, 'rgba(0,0,0,0.34)'], [0.45, 'rgba(0,0,0,0)']]);
        c.fillRect(0, -40, W, HOR + 40);
        c.fillStyle = U.lg(c, 0, W * 0.3, 0, W, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.3)']]);
        c.fillRect(0, 0, W, H);
        c.fillStyle = U.lg(c, W, W * 0.7, 0, W, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.3)']]);
        c.fillRect(0, 0, W, H);
        c.restore();

        /* Затопленная комната: вода, лучи и пузырьки поверх интерьера. */
        if (lv.mode === 'swim') this.roomUnderwater(c, g, lv, HOR);

        this.roomFurniture(c, g, lv, HOR);
    },

    /* Подводная атмосфера внутри комнаты: граница воды сверху, лучи света,
       медленный подъём пузырьков и общий синий тон. Рисуется поверх
       интерьера, но под героем и предметами, чтобы вода не закрывала их.
       Слой повторяется по камере, поэтому при прокрутке не «едет». */
    roomUnderwater: function (c, g, lv, HOR) {
        var W = g.W, H = g.H, t = g.clock || 0;
        var P = lv.pal, LINE = 74;            // граница воды

        /* вода от линии вниз: сначала прозрачная, у пола плотнее */
        c.save();
        c.fillStyle = U.lg(c, 0, LINE, 0, H, [
            [0, 'rgba(30,120,165,0.30)'],
            [0.45, 'rgba(20,86,135,0.44)'],
            [1, 'rgba(8,44,82,0.62)']
        ]);
        c.fillRect(0, LINE, W, H - LINE);
        /* блик на границе воды */
        c.fillStyle = 'rgba(190,240,255,0.42)';
        for (var x = -(g.scrollX * 0.3) % 90; x < W + 90; x += 90) {
            var bob = Math.sin(t * 1.4 + x * 0.02) * 3;
            c.fillRect(x, LINE - 3 + bob, 46, 3);
        }
        /* лучи света из воды */
        c.globalCompositeOperation = 'lighter';
        for (var r = 0; r < 4; r++) {
            var rx = ((r * 317 - g.scrollX * 0.18) % (W + 420)) - 210;
            var sway = Math.sin(t * 0.5 + r) * 26;
            c.globalAlpha = 0.05 + 0.03 * Math.sin(t * 0.7 + r * 1.7);
            c.fillStyle = U.lg(c, 0, LINE, 0, H, [[0, 'rgba(180,240,255,0.8)'], [1, 'rgba(180,240,255,0)']]);
            c.beginPath();
            c.moveTo(rx + sway, LINE);
            c.lineTo(rx + 46 + sway, LINE);
            c.lineTo(rx + 150 + sway, H);
            c.lineTo(rx - 78 + sway, H);
            c.closePath(); c.fill();
        }
        /* пузырьки: поднимаются и при исчезновении уходят вниз */
        c.globalCompositeOperation = 'source-over';
        var seed = Math.floor(g.scrollX / 60);
        for (var b = 0; b < 26; b++) {
            var n = seed + b * 7;
            var h1 = ((n * 9301 + 49297) % 233280) / 233280;
            var sp = 14 + h1 * 26;
            var bx = ((n * 1237 + g.scrollX * 0.6) % (W + 60)) - 30;
            var span = H - LINE + 40;
            var by = H + 20 - ((t * sp * 2 + n * 97) % span);
            if (by < LINE - 10) continue;
            var rad = 1.6 + h1 * 3.4;
            c.globalAlpha = 0.35 + h1 * 0.35;
            c.fillStyle = 'rgba(214,246,255,0.9)';
            c.beginPath(); c.arc(bx, by, rad, 0, TAU); c.fill();
            c.fillStyle = 'rgba(255,255,255,0.8)';
            c.beginPath(); c.arc(bx - rad * 0.32, by - rad * 0.34, rad * 0.32, 0, TAU); c.fill();
        }
        c.restore();
    },

    /* Окно: рама, створка, штора и подоконник. */
    roomWindow: function (c, g, lv, HOR) {
        var P = lv.pal, W = g.W;
        var span = 900, idx = Math.floor((g.scrollX * 0.18) / span);
        var x = idx * span - (g.scrollX * 0.18) % span + 120;
        if (x < -260 || x > W + 60) return;
        var wy = HOR - 250, ww = 168, wh = 190;
        var frame = U.mixC(P.lip, '#000000', 0.28);
        var glass = U.lg(c, 0, wy, 0, wy + wh, [[0, U.lightC(P.glow, 0.5)], [1, U.mixC(P.hor, P.glow, 0.4)]]);
        /* штора слева и справа */
        c.fillStyle = hexA(P.acc, 0.32);
        [[x - 46, 34], [x + ww + 12, 34]].forEach(function (d) {
            c.fillRect(d[0], wy - 16, d[1], wh + 46);
        });
        /* рама */
        c.fillStyle = frame;
        c.fillRect(x - 10, wy - 10, ww + 20, wh + 20);
        /* стекло */
        c.fillStyle = glass; c.fillRect(x, wy, ww, wh);
        /* переплёт */
        c.fillStyle = frame; c.fillRect(x + ww / 2 - 4, wy, 8, wh); c.fillRect(x, wy + wh / 2 - 4, ww, 8);
        /* подоконник */
        c.fillStyle = U.lightC(P.lip, 0.1); c.fillRect(x - 20, wy + wh + 10, ww + 40, 10);
    },

    /* Мебель по комнатам. Слои: дальний (крупные силуэты) и передний
       (мелочь на полке и у пола). Оба с прокруткой медленнее героя. */
    roomFurniture: function (c, g, lv, HOR) {
        var W = g.W;
        var layers = [{ par: 0.30, a: 0.42, span: 560, back: true }, { par: 0.52, a: 0.7, span: 430, back: false }];
        for (var L2 = 0; L2 < layers.length; L2++) {
            var ly = layers[L2];
            c.save(); c.globalAlpha = ly.a;
            var off = -(g.scrollX * ly.par) % ly.span;
            for (var i = -1; i < W / ly.span + 1; i++) {
                /* Мебель статична для уровня: держим каждый предмет готовым
                   спрайтом (см. roomPieceSprite) и просто блитим. Раньше на кадр
                   приходилось 4–6 предметов по 15–25 заливок с миксом цветов. */
                var spr = this.roomPieceSprite(lv, ly.back, i + L2 * 3);
                if (spr) c.drawImage(spr.cv, i * ly.span + off - spr.ox, HOR - spr.oy, spr.w, spr.h);
                else {
                    c.save(); c.translate(i * ly.span + off, HOR);
                    this.roomPiece(c, lv.room, lv.pal, ly.back, i + L2 * 3);
                    c.restore();
                }
            }
            c.restore();
        }
    },

    /* Предмет обстановки, отрисованный один раз в буфер. Кэш живёт до смены
       уровня: на уровень приходится 6 предметов (~4 МБ), иначе копились бы десятки МБ. */
    roomPieceSprite: function (lv, back, seed) {
        var key = (lv.index | 0) + '|' + (back ? 1 : 0) + '|' + seed;
        var cache = this._pieceC || (this._pieceC = {});
        var hit = cache[key]; if (hit) return hit;
        if (!document.createElement) return null;
        var W = 560, H = 300, OX = 20, OY = 250;
        var cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        var cc = cv.getContext('2d');
        if (!cc) return null;
        cc.setTransform(1, 0, 0, 1, OX, OY);
        try { this.roomPiece(cc, lv.room, lv.pal, back, seed); } catch (e) { return null; }
        var o = { cv: cv, ox: OX, oy: OY, w: W, h: H };
        cache[key] = o; return o;
    },

    /* Набор предметов обстановки для комнаты. back = true - крупная
       мебель у стены, false - мелочь ближе к полу. */
    roomPiece: function (c, kind, P, back, seed) {
        var v = ((seed % 3) + 3) % 3 * 16;
        var wood = U.mixC(P.ridge, P.lip, 0.32), woodD = U.darkC(wood, 0.32), woodL = U.lightC(wood, 0.26);
        var cloth = U.mixC(P.acc, '#ffffff', 0.25), metal = U.mixC(P.glow, '#8d99a6', 0.45);
        function bx(x, y, w, h, f) { c.fillStyle = f || woodD; c.fillRect(x, -y, w, h); }
        function br(x, y, w, h, rad, f) { c.fillStyle = f || wood; U.rr(c, x, -y, w, h, rad); c.fill(); }
        function leg(x, h2) { bx(x, 0, 8, h2, woodD); }
        var which = seed % 3;

        if (kind === 'bed') {
            if (back) {
                /* кровать: спинка, матрас, подушки, изголовье */
                bx(40, 96 + v, 150, 60);
                br(44, 92 + v, 142, 34, 8, U.lightC(cloth, 0.35));
                br(50, 84 + v, 40, 22, 7, U.lightC(cloth, 0.55));
                br(96, 84 + v, 40, 22, 7, U.lightC(cloth, 0.45));
                bx(30, 150 + v, 12, 54); bx(190, 150 + v, 12, 54);
                bx(196, 60 + v, 22, 96, wood);
                bx(58, 46 + v, 5, 30, metal); bx(84, 46 + v, 5, 30, metal);
            } else {
                /* тумба, торшер и стопка книг */
                br(40, 60 + v, 62, 56, 5); bx(46, 26 + v, 50, 8, woodL);
                leg(46, 26); leg(90, 26);
                bx(120, 40 + v, 6, 60, metal); bx(108, 100 + v, 30, 6, metal);
                bx(112, 84 + v, 22, 18, U.lightC(P.glow, 0.3));
                br(160, 20 + v, 46, 18, 3, U.darkC(P.acc, 0.2));
            }
        } else if (kind === 'bath') {
            if (back) {
                /* ванна на ножках, душ, полка с банками */
                br(40, 40 + v, 210, 46, 22, U.lightC('#ffffff', 0.25));
                bx(58, 0, 12, 40, metal); bx(220, 0, 12, 40, metal);
                bx(70, 34 + v, 6, 34, metal); bx(210, 34 + v, 6, 34, metal);
                bx(258, 60 + v, 150, 8, wood);
                [0, 1, 2, 3].forEach(function (k) { br(266 + k * 32, 60 + v + 22, 22, 22, 5, U.lightC(P.acc, k % 2 ? 0.3 : 0.55)); });
            } else {
                /* раковина на тумбе, зеркало, коврик */
                bx(60, 84 + v, 96, 10, U.lightC('#ffffff', 0.4));
                bx(66, 0, 10, 84, woodD); bx(140, 0, 10, 84, woodD);
                bx(88, 94 + v, 6, 26, metal);
                br(180, 120 + v, 74, 96, 8, U.mixC(P.glow, '#ffffff', 0.4));
                br(190, 6 + v, 120, 10, 3, U.mixC(P.acc, '#ffffff', 0.4));
            }
        } else if (kind === 'kitchen') {
            if (back) {
                /* тумбы, шкафчики, вытяжка, холодильник */
                bx(30, 96 + v, 250, 96);
                bx(30, 88 + v, 250, 12, U.lightC(wood, 0.3));
                [0, 1, 2].forEach(function (k) {
                    br(44 + k * 78, 124 + v, 64, 48, 4, U.lightC(wood, 0.18));
                    bx(72 + k * 78, 144 + v, 8, 4, metal);
                });
                bx(40, 20 + v, 90, 68, wood); bx(56, 44 + v, 3, 26, metal);
                bx(120, 40 + v, 60, 30, metal);
                br(296, 40 + v, 70, 152, 6, U.lightC('#ffffff', 0.22));
                bx(300, 96 + v, 62, 3, metal);
            } else {
                /* табуреты, кастрюли на столе, разделочная доска */
                bx(40, 46 + v, 54, 8, woodL); leg(44, 46); leg(88, 46);
                br(120, 34 + v, 34, 22, 4, metal); bx(126, 12 + v, 4, 12, metal);
                br(164, 38 + v, 30, 18, 4, U.darkC(P.acc, 0.2));
                bx(214, 20 + v, 60, 10, wood); bx(218, 0, 8, 20, woodD); bx(264, 0, 8, 20, woodD);
            }
        } else if (kind === 'dining') {
            if (back) {
                /* обеденный стол с посудой, буфет, люстра */
                bx(50, 96 + v, 230, 12, wood); leg(64, 96); leg(252, 96);
                br(80, 108 + v, 30, 10, 3, U.lightC('#ffffff', 0.4));
                br(140, 106 + v, 26, 12, 3, U.lightC('#ffffff', 0.35));
                br(190, 108 + v, 34, 10, 5, U.lightC(P.acc, 0.3));
                bx(120, 132 + v, 20, 26, U.lightC(P.glow, 0.3)); bx(126, 158 + v, 8, 16, metal);
                bx(300, 40 + v, 140, 56, woodD); bx(304, 46 + v, 132, 4, woodL);
                bx(160, 0, 6, 30, metal);
            } else {
                /* стулья и ковёр под столом */
                bx(40, 60 + v, 44, 8, woodL); leg(44, 60); bx(76, 60 + v, 8, 60, woodD);
                bx(140, 56 + v, 44, 8, woodL); leg(144, 56); bx(176, 56 + v, 8, 56, woodD);
                bx(230, 4 + v, 150, 8, U.mixC(P.acc, P.ridge, 0.5));
            }
        } else if (kind === 'hall') {
            if (back) {
                /* шкаф, вешалка с одеждой, зеркало, часы */
                bx(36, 40 + v, 150, 160, woodD);
                bx(36, 40 + v, 150, 10, woodL);
                bx(84, 56 + v, 4, 120, woodL); bx(134, 56 + v, 4, 120, woodL);
                bx(206, 34 + v, 6, 166, metal);
                [0, 1, 2].forEach(function (k) {
                    bx(216, 60 + v, 36, 70 + k * 10, U.mixC(P.acc, '#ffffff', 0.1 + k * 0.2));
                    bx(220, 40 + v, 28, 22, metal);
                });
                br(292, 56 + v, 64, 84, 8, U.mixC(P.glow, '#ffffff', 0.45));
                bx(320, 30 + v, 8, 22, woodD);
            } else {
                /* обувная полка, зонты, коврик */
                bx(40, 46 + v, 110, 8, woodL); bx(96, 46 + v, 8, 46, woodD);
                br(48, 34 + v, 26, 12, 4, U.darkC(P.acc, 0.3));
                br(84, 34 + v, 26, 12, 4, U.darkC(P.acc, 0.5));
                bx(172, 22 + v, 8, 68, metal); bx(176, 88 + v, 26, 6, U.darkC(P.acc, 0.4));
                bx(226, 4 + v, 130, 8, U.mixC(P.acc, P.ridge, 0.55));
            }
        } else if (kind === 'study') {
            if (back) {
                /* книжный шкаф, стол с лампой, часы */
                bx(36, 30 + v, 150, 170, woodD);
                for (var s1 = 0; s1 < 4; s1++) {
                    bx(40, 54 + v + s1 * 40, 142, 6, woodL);
                    for (var bk = 0; bk < 7; bk++) {
                        bx(46 + bk * 19, 54 + v + s1 * 40, 14, 26 + (bk % 3) * 4,
                            U.mixC(P.acc, '#ffffff', 0.05 + ((bk + s1) % 4) * 0.22));
                    }
                }
                bx(210, 92 + v, 180, 12, woodL); bx(216, 0, 12, 92, woodD); bx(372, 0, 12, 92, woodD);
                bx(240, 60 + v, 6, 32, metal); bx(232, 92 + v, 24, 14, U.lightC(P.glow, 0.3));
                bx(300, 104 + v, 50, 8, U.lightC('#ffffff', 0.35));
            } else {
                /* стул, стопка книг, чернильница */
                bx(46, 58 + v, 44, 8, woodL); leg(50, 58); bx(82, 58 + v, 8, 58, woodD);
                br(140, 8 + v, 52, 16, 3, U.darkC(P.acc, 0.2));
                br(144, 24 + v, 46, 16, 3, U.mixC(P.acc, '#ffffff', 0.3));
                br(210, 16 + v, 24, 28, 5, U.darkC(P.ridge, 0.2));
            }
        } else if (kind === 'kids') {
            if (back) {
                /* комод с ящиками, полка, окно-картинка */
                bx(36, 46 + v, 170, 154, woodD);
                [0, 1, 2].forEach(function (k) {
                    br(44, 66 + v + k * 46, 154, 38, 4, U.mixC(P.acc, '#ffffff', 0.1 + k * 0.18));
                    bx(112, 82 + v + k * 46, 18, 6, metal);
                });
                bx(36, 0, 12, 46, woodD); bx(194, 0, 12, 46, woodD);
                bx(224, 26 + v, 130, 8, woodL);
                br(236, 34 + v, 26, 20, 4, U.mixC(P.acc, '#ffffff', 0.45));
                br(272, 34 + v, 26, 20, 4, U.mixC(P.glow, '#ffffff', 0.3));
                br(308, 34 + v, 26, 20, 4, U.mixC(P.lip, '#ffffff', 0.4));
            } else {
                /* кубики, мяч, мишка, ковёр */
                bx(40, 20 + v, 24, 20, U.lightC(P.acc, 0.4));
                bx(68, 12 + v, 24, 28, U.lightC(P.glow, 0.3));
                bx(96, 22 + v, 24, 18, U.lightC(P.lip, 0.4));
                c.fillStyle = U.mixC(P.glow, '#ffffff', 0.2);
                c.beginPath(); c.arc(158, 20 + v, 20, 0, TAU); c.fill();
                br(210, 14 + v, 34, 34, 14, U.mixC(P.acc, '#ffffff', 0.15));
                bx(258, 4 + v, 140, 8, U.mixC(P.acc, P.ridge, 0.45));
            }
        } else if (kind === 'wardrobe') {
            if (back) {
                /* платяной шкаф, зеркало, комод с шляпной коробкой */
                bx(30, 36 + v, 170, 164, woodD);
                bx(30, 36 + v, 170, 10, woodL);
                bx(108, 54 + v, 5, 126, woodL);
                bx(96, 118 + v, 3, 24, metal); bx(122, 118 + v, 3, 24, metal);
                br(218, 44 + v, 66, 96, 8, U.mixC(P.glow, '#ffffff', 0.5));
                bx(244, 12 + v, 14, 34, woodD);
                bx(300, 60 + v, 120, 8, woodL);
                br(310, 68 + v, 34, 24, 5, U.mixC(P.lip, '#ffffff', 0.3));
                bx(352, 60 + v, 12, 60, woodD);
            } else {
                /* вешалка с одеждой, чемодан, туфли */
                bx(60, 30 + v, 6, 74, metal); bx(66, 104 + v, 60, 6, metal);
                bx(56, 26 + v, 14, 6, metal);
                bx(78, 40 + v, 44, 64, U.mixC(P.acc, '#ffffff', 0.35));
                bx(72, 34 + v, 10, 8, woodD);
                br(160, 10 + v, 62, 40, 5, U.darkC(P.ridge, 0.1));
                bx(184, 6 + v, 14, 6, metal);
                br(248, 16 + v, 30, 14, 6, U.darkC(P.acc, 0.35));
            }
        } else if (kind === 'workshop') {
            if (back) {
                /* верстак с тисками, стеллаж, сверлильный станок */
                bx(30, 90 + v, 220, 12, woodL); bx(36, 0, 14, 90, woodD); bx(230, 0, 14, 90, woodD);
                bx(60, 102 + v, 26, 18, metal); bx(190, 102 + v, 26, 18, metal);
                bx(266, 20 + v, 130, 8, woodL);
                [0, 1].forEach(function (k) {
                    bx(266, 66 + v + k * 62, 130, 6, woodL);
                    br(276 + k * 40, 30 + v + k * 62, 26, 22, 3, metal);
                    bx(310 + k * 40, 26 + v + k * 62, 16, 26, woodD);
                });
                bx(120, 0, 8, 36, metal); bx(104, 34 + v, 40, 10, metal);
            } else {
                /* ящик с инструментом, пила, банки, табурет */
                br(40, 20 + v, 64, 34, 4, U.darkC(P.acc, 0.15)); bx(62, 37 + v, 20, 5, metal);
                bx(120, 16 + v, 90, 8, U.lightC('#ffffff', 0.3)); bx(126, 8 + v, 8, 8, metal);
                bx(226, 24 + v, 24, 34, metal); bx(230, 18 + v, 16, 8, U.lightC(P.glow, 0.4));
                bx(286, 44 + v, 46, 8, woodL); leg(290, 44); leg(324, 44);
            }
        } else if (kind === 'pantry') {
            if (back) {
                /* полки с банками, мешки, бочка, крюки */
                bx(30, 24 + v, 200, 176, woodD);
                [0, 1, 2].forEach(function (k) {
                    bx(34, 54 + v + k * 54, 192, 7, woodL);
                    for (var j2 = 0; j2 < 4; j2++) {
                        br(42 + j2 * 46, 54 + v + k * 54 - 30, 30, 30, 6,
                            U.mixC(P.lip, '#ffffff', 0.05 + ((j2 + k) % 3) * 0.28));
                        bx(52 + j2 * 46, 54 + v + k * 54 - 34, 10, 6, woodD);
                    }
                });
                bx(248, 60 + v, 92, 100, U.darkC(P.ridge, 0.1));
                bx(248, 60 + v, 92, 8, woodL); bx(290, 40 + v, 8, 22, woodD);
            } else {
                /* мешок, ящик, банки на полу */
                br(40, 8 + v, 56, 52, 12, U.mixC(P.lip, '#ffffff', 0.1));
                bx(62, 56 + v, 12, 12, woodD);
                br(112, 6 + v, 70, 50, 4, wood); bx(116, 30 + v, 62, 5, woodL);
                br(206, 14 + v, 28, 34, 6, U.mixC(P.lip, '#ffffff', 0.35));
                bx(214, 8 + v, 12, 8, woodD);
            }
        } else {
            br(60, 40 + v, 150, 140, 6, woodD);
        }
    },
    /* ================= ПОВЕРХНОСТИ: земля, склоны, плиты =================
       Общий принцип (как в Sonic): поверхность — гладкая кривая, а материал
       кладётся СЛОЯМИ, и каждый слой повторяет эту кривую, сдвинутую вниз.
       Поэтому текстура идёт по склону, а не горизонтальной полосой. */

    /* точки профиля с мелким шагом */
    surfPoints: function (x0, x1, gyAt, step) {
        var pts = [], x;
        step = step || 8;
        for (x = x0; x < x1; x += step) pts.push([x, gyAt(x)]);
        pts.push([x1, gyAt(x1)]);
        return pts;
    },

    /* Опоры наземного объекта: высота земли под левым и правым краем + наклон.
       Нужно предметам, которые физически стоят на земле (пружины, трамплины):
       на склоне их надо ставить по касательной, иначе они уходят в грунт
       или висят в воздухе. */
    groundAnchors: function (g, o, ox, w) {
        var base = GD.PLAYER_X - g.scrollX;                     // world -> screen
        var wxL = o.x + base + g.scrollX - GD.PLAYER_X;
        var wxR = o.x + w + base + g.scrollX - GD.PLAYER_X;
        var yL = g.terrainAt(wxL), yR = g.terrainAt(wxR);
        return { yL: yL, yR: yR, y: (yL + yR) / 2 };
    },

    /* Высота земли под ЦЕНТРОМ объекта. У широких наземных полос (лёд, лава,
       ускоритель) брать высоту по левому краю нельзя: на склоне они наполовину
       уходят в грунт или наполовину висят. */
    groundY: function (g, o) {
        var w = o.w || 40;
        return g.terrainAt(o.x + w / 2);
    },

    /* высота профиля в произвольной точке (линейно между соседними) */
    gyOf: function (pts, x) {
        if (x <= pts[0][0]) return pts[0][1];
        var n = pts.length;
        if (x >= pts[n - 1][0]) return pts[n - 1][1];
        var lo = 0, hi = n - 1;
        while (hi - lo > 1) { var m = (lo + hi) >> 1; if (pts[m][0] <= x) lo = m; else hi = m; }
        var a = pts[lo], b = pts[hi];
        var dx = b[0] - a[0];
        return dx <= 0 ? a[1] : a[1] + (b[1] - a[1]) * ((x - a[0]) / dx);
    },

    /* обводит pts со сглаживанием (квадратичные кривые через середины) */
    tracePath: function (c, pts, dy) {
        var n = pts.length; if (!n) return;
        dy = dy || 0;
        c.moveTo(pts[0][0], pts[0][1] + dy);
        if (n === 2) { c.lineTo(pts[1][0], pts[1][1] + dy); return; }
        for (var i = 1; i < n - 1; i++) {
            var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2 + dy;
            c.quadraticCurveTo(pts[i][0], pts[i][1] + dy, mx, my);
        }
        c.quadraticCurveTo(pts[n - 2][0], pts[n - 2][1] + dy, pts[n - 1][0], pts[n - 1][1] + dy);
    },

    /* заливка «слоя» между двумя смещениями кривой (верхняя и нижняя границы) */
    fillLayer: function (c, pts, dTop, dBot, style) {
        c.beginPath();
        this.tracePath(c, pts, dTop);
        for (var j = pts.length - 1; j >= 0; j--) c.lineTo(pts[j][0], pts[j][1] + dBot);
        c.closePath();
        c.fillStyle = style; c.fill();
    },

    /* Общая отрисовка «куска земли»: слои по кривой + фактура + кромка.
       pts — профиль поверхности; bodyY — до какой глубины заливаем (обычно низ экрана). */
    soilShape: function (c, g, lv, S, pts, bodyY, opt) {
        opt = opt || {};
        var i, x, top = pts[0][1], n = pts.length;
        for (i = 1; i < n; i++) if (pts[i][1] < top) top = pts[i][1];
        var vs = g.viewScale, sc = g.scrollX % 256;
        var x0 = pts[0][0], x1 = pts[n - 1][0];
        var lipH = opt.lipH || 11;          // толщина травяной кромки
        var soilH = opt.soilH || 30;        // толщина верхнего слоя грунта

        /* тело до низа */
        c.save();
        c.beginPath();
        this.tracePath(c, pts, 0);
        c.lineTo(x1, bodyY); c.lineTo(x0, bodyY); c.closePath();
        c.clip();
        c.fillStyle = U.lg(c, 0, top, 0, bodyY, [[0, U.mixC(lv.pal.soil, lv.pal.lip, 0.18)], [0.35, lv.pal.soil], [1, U.darkC(lv.pal.soil, 0.55)]]);
        c.fillRect(x0 - 2, top - 4, x1 - x0 + 4, bodyY - top + 8);

        /* фактура: рисуем тайл полосами, каждая по своей высоте поверхности —
           так узор земли плавно поворачивается вместе со склоном.
           В комнатных уровнях тайл выключен: под ногами должны быть предметы,
           а не стилизованные плиты. */
        var CH = 46;
        if (!opt.noTile) {
            /* Тайл земли рисуется полосой 150px, и её нижняя граница шла
               ступеньками по склону: на прыжке, когда земли видно много, эта
               граница отчётливо читалась как «заливка отстала от поверхности».
               Поэтому рисуем тайл ТОЛЬКО в слое, который идёт точно по кривой
               поверхности: ступенек не будет, а ниже продолжается ровный
               градиент до самого низа экрана. Повторять тайл вниз нельзя -
               в нём сверху трава, и в глубине появлялись ложные слои травы. */
            var BAND = 104;                    // глубина слоя с текстурой
            c.save();
            c.beginPath();
            this.tracePath(c, pts, 0);
            for (var k = pts.length - 1; k >= 0; k--) c.lineTo(pts[k][0], pts[k][1] + BAND);
            c.closePath();
            c.clip();
            for (var bx = Math.floor((x0 - sc) / CH) * CH; bx < x1 + CH; bx += CH) {
                var xa = Math.max(x0, bx + sc), xb = Math.min(x1, bx + sc + CH);
                if (xb - xa < 3) continue;
                var mid = (xa + xb) / 2, local = this.gyOf(pts, mid);
                c.drawImage(S.ground.cv, Math.floor(xa * vs) / vs, local - 34, 257, 150);
            }
            c.restore();
        }
        /* камешки и прожилки — читается как земля, а не как заливка */
        c.globalAlpha = opt.noTile ? 0.22 : 0.5;
        for (i = 0; i < n; i += 3) {
            var px = pts[i][0], py = pts[i][1];
            var seed = ((px * 37) % 11) / 11;
            c.fillStyle = U.darkC(lv.pal.soil, 0.35);
            c.beginPath(); c.ellipse(px, py + lipH + 8 + seed * soilH, 2.6 + seed * 2, 2 + seed * 1.4, 0, 0, TAU); c.fill();
        }
        c.globalAlpha = 1;
        c.fillStyle = U.lg(c, 0, top, 0, bodyY, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.26)']]);
        c.fillRect(x0 - 2, top, x1 - x0 + 4, bodyY - top);
        c.restore();

        if (opt.bare) {
            /* Комнатные уровни: земли НЕТ. Раньше под рядом предметов была
               заливка цветом земли, и её верхняя кромка становилась линией
               бега - герой бежал по краю фонового слоя, а не по предметам.
               Поверхность - только верхние края картинок. Остаётся мягкая
               тень, уходящая в прозрачность: её верх размыт и линию бега
               не подменяет.

               Здесь раньше стоял лишний c.restore(): тело земли уже закрыто
               своим restore выше, и второй закрывал СОСТОЯНИЕ ВЫЗЫВАЮЩЕЙ
               стороны (Render.frame держал там translate камеры и clip).
               Из-за этого в комнатах каждый участок земли сбивал стек
               save/restore, и дальше мир с предметами и героем рисовался
               уже не в тех координатах - это и давало вертикальные стыки
               и «заливку, отставшую от поверхности». */
            var fadeTop = top + 40;
            c.save();
            c.beginPath();
            this.tracePath(c, pts, 40);
            c.lineTo(x1, bodyY); c.lineTo(x0, bodyY); c.closePath();
            c.clip();
            c.fillStyle = U.lg(c, 0, fadeTop, 0, bodyY, [
                [0, alphaTop(lv.pal.soil)],
                [0.4, alphaC(lv.pal.soil, 0.5)],
                [1, alphaC(lv.pal.soil, 0.9)]
            ]);
            c.fillRect(x0 - 2, fadeTop - 4, x1 - x0 + 4, bodyY - fadeTop + 8);
            c.restore();
            return;
        }

        /* слой грунта под травой — тоже по кривой */
        this.fillLayer(c, pts, lipH - 1, lipH + soilH, U.lg(c, 0, top + lipH, 0, bodyY, [[0, U.mixC(lv.pal.soil, lv.pal.lip, 0.22)], [1, U.darkC(lv.pal.soil, 0.3)]]));

        /* трава/кромка поверхности */
        this.fillLayer(c, pts, -1, lipH, U.lg(c, 0, top, 0, top + lipH, [[0, U.lightC(lv.pal.lip, 0.28)], [0.5, lv.pal.lip], [1, U.darkC(lv.pal.lip, 0.22)]]));

        /* контур и блик точно по кривой */
        c.lineJoin = 'round'; c.lineCap = 'round';
        c.strokeStyle = S.ol; c.lineWidth = 3.2;
        c.beginPath(); this.tracePath(c, pts, 1.6); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.8;
        c.beginPath(); this.tracePath(c, pts, -2.2); c.stroke();
        /* тень от кромки на грунт */
        c.strokeStyle = U.darkC(lv.pal.soil, 0.45); c.lineWidth = 3;
        c.beginPath(); this.tracePath(c, pts, lipH + 1); c.stroke();
    },

    /* Один сплошной участок земли (между ямами) */
    groundBand: function (c, g, lv, S, x0, x1, H, gyAt) {
        /* На слабых устройствах контур земли — самая дорогая часть кадра
           (сотни-тысячи вызовов), поэтому шаг точек крупнее. */
        var step = this.lowFx2 ? 16 : this.lowFx ? 12 : 8;
        var pts = this.surfPoints(x0, x1, gyAt, step);
        this.soilShape(c, g, lv, S, pts, H + 4, {
            noTile: !!(lv.groundItems && lv.groundItems.length),
            bare: !!(lv.groundItems && lv.groundItems.length)
        });
    },

    /* ---------------- объекты мира ---------------- */
    drawWorld: function (c, g, lv) {
        var S = Sprites.forLevel(g.levelIndex), GY = GD.GROUND_Y, W = 800, t = g.clock, bp = g.beatPulse;
        var near = g.near, i, o, ox, sx0 = GD.PLAYER_X - g.scrollX, idx;
        // позади: зоны перемотки, порталы, финишные ворота
        for (i = 0; i < near.length; i++) {
            o = lv.objects[near[i]]; ox = o.x + sx0;
            if (o.t === 'rv') this.drawRewind(c, g, o, ox);
            else if (o.t === 'w' && !g.warpSet[near[i]]) this.drawPortal(c, o, ox, t);
        }
        this.drawGate(c, g, lv, S);
        // опоры: платформы, плиты, склоны, рушащиеся плиты
        for (i = 0; i < near.length; i++) {
            o = lv.objects[near[i]]; ox = o.x + sx0; idx = near[i];
            if (ox > W + 60 || ox + (o.w || 0) < -60) { if (o.t !== 'mp') continue; }
            if (o.t === 'p') {
                var pw = o.w || 140, sp = o.look ? Sprites.item(pw, o.look, o.x) : Sprites.platform(pw, false);
                /* У лесов свои площадки: корни с мхом и мрамор с розами. */
                if (lv.theme === 'cheshire' || lv.theme === 'fairy') {
                    Actors.forestPlatform(c, o, ox, GY + o.y, g, t, lv.theme, false);
                } else {
                    /* спрайт предмета вешается верхней кромкой на линию бега */
                    c.drawImage(sp.cv, this.snap(ox - 4, g), this.snap(GY + o.y - (o.look ? sp.top : 4), g), sp.w, sp.h);
                }
            }
            else if (o.t === 'mp') {
                var mp = g.posOf(o), mw = o.w || 120;
                if (mp.x > W + 30 || mp.x + mw < -30) continue;
                if (lv.theme === 'cheshire' || lv.theme === 'fairy') {
                    Actors.forestPlatform(c, o, mp.x, mp.y, g, t, lv.theme, true);
                } else {
                    var sm = Sprites.platform(mw, true); c.drawImage(sm.cv, this.snap(mp.x - 4, g), this.snap(mp.y - 4, g), sm.w, sm.h); this.mpGlow(c, mp.x, mp.y, mw, lv.pal, t);
                }
            }
            else if (o.t === 'r') this.drawRamp(c, g, o, ox, S, lv);
            else if (o.t === 'sl') this.drawSlab(c, g, o, ox, S, lv);
            else if (o.t === 'cr') Actors.crumble(c, g, o, idx, ox, S);
            else if (o.t === 'blk') Actors.block(c, o, ox, lv, t);
            else if (o.t === 'cv') Actors.conveyor(c, o, ox, S, lv, g);
        }
        // препятствия и враги
        for (i = 0; i < near.length; i++) {
            o = lv.objects[near[i]]; ox = o.x + sx0; idx = near[i];
            var ext = (o.w || 0) + (o.ampx || 0) + (o.L || 0) + 90;
            if (ox > W + 90 || ox + ext < -120) continue;
            /* phase: объект мигает по такту. Прозрачный — не рисуем,
               опасный — рисуем с подсветкой. То же условие проверяет collide. */
            var phOff = false;
            if (o.phase && Envs.envAt(lv, o.x) === 'phase') {
                phOff = !Envs.phaseOn(o, g.levelTime, lv.bpm);
                if (phOff) continue;
            }
            switch (o.t) {
                            /* Снаряды босса. Boss.*Pos отдаёт МИРОВУЮ координату x, а
               drawWorld рисует в экранных. Раньше переноса не было:
               хитбокс в game.js прибавлял sx0 и попадал на экран, а
               спрайт уезжал на мировое x — на 29-м уровне снаряд bzr на
               12842 (63-64% длины) убивал на пустом месте. */
            case 'bzf': { var psF = Boss.fallPos(g, o); psF.x += sx0; Actors.bossFall(c, o, psF, t); break; }
            case 'bzr': { var psR = Boss.risePos(g, o); psR.x += sx0; Actors.bossRise(c, o, psR, t); break; }
                /* Шип стоит НА МЕСТНОЙ ЗЕМЛЕ и повторяет её наклон. Раньше он
               рисовался на общей отметке GROUND_Y, поэтому на ступеньчатом
               рельефе комнат то висел в воздухе, то уходил под поверхность. */
            case 's': {
                var wx2 = o.x + 16, gy2 = g.terrainAt(wx2);
                var gL = g.terrainAt(wx2 - 16), gR = g.terrainAt(wx2 + 16);
                var sl2 = Math.atan2(gR - gL, 32);
                var sq = 1 + bp * 0.035;
                c.save();
                c.translate(ox + 16, gy2 + 2);
                c.rotate(sl2);
                c.scale(sq, sq);
                c.drawImage(S.spike.cv, -20, -45, S.spike.w, S.spike.h);
                c.restore();
                break;
            }
                case 'th': Actors.thorn(c, o, ox, t, g, S); break;
                case 'hc': Actors.sporeCap(c, o, ox, t, g); break;
                case 'tc': Actors.teacup(c, o, g.wkPos(o), t, g); break;
                case 'hd': Actors.hedge(c, o, ox, t, g); break;
                case 'rs': Actors.roseBramble(c, o, ox, t, g); break;
                case 'sg': Actors.statue(c, o, { x: ox + 17, y: g.terrainAt(o.x + 17) }, t, g); break;
                case 'cg': Actors.carriage(c, o, g.wkPos(o), t, g); break;
                case 'sh': Actors.shard(c, o, g.posOf(o), t, g); break;
                case 'gr': Actors.mushroom(c, o, ox, t, g, S); break;
                /* кот и огонёк берут g: из него читаются зона удара
                   (FOREST_BOX) и levelTime для мигания — то же, чем
                   пользуется collide(), иначе «видно» и «убивает» разойдутся. */
                case 'cm': Actors.cat(c, o, g.posOf(o), t, g); break;
                case 'lg': Actors.wisp(c, o, g.posOf(o), t, g); break;
                case 'wl': if (!g.killed[idx]) Actors.wolf(c, o, g.wkPos(o), t, g); break;
                case 'cs': Actors.ceilSpike(c, o, ox, S); break;
                case 'sw': Actors.saw(c, o, g.posOf(o), t, lv); break;
                case 'fj': Actors.jet(c, o, ox, t, g); break;
                case 'ps': Actors.pops(c, o, ox, g, S); break;
                case 'fl': Actors.flyer(c, o, g.posOf(o), t); break;
                case 'wk': if (!g.killed[idx]) Actors.walker(c, o, g.wkPos(o), t, g); break;
                case 'tw': Actors.valve(c, o, { x: o.x - g.scrollX + GD.PLAYER_X, y: g.terrainAt(o.x) - 24 }, t); break;
                case 'sn': Actors.crawler(c, o, g.snPos(o), t); break;
                case 'ar': Actors.lancer(c, o, g.arPos(o), t); break;
                case 'pd': Actors.pendulum(c, o, g.pdBall(o), t); break;
                case 'rk': Actors.rock(c, o, g.rockPos(o), t, g, lv); break;
                case 'mn': Actors.mine(c, o, g.posOf(o), t); break;
                case 'bo': if (!g.killed[idx]) Actors.boulder(c, o, g.boPos(o), t, lv); break;
                case 'dr': Actors.drone(c, o, g.posOf(o), t, lv); break;
                case 'gt': Actors.geyser(c, o, g, t, lv); break;
                case 'jf': Actors.jelly(c, o, g.posOf(o), t, lv); break;
                case 'j': case 'b': {
                    /* Пружина и трамплин стоят на ЗЕМЛЕ, а не на плоском GY, и
                       наклоняются вместе со склоном. Раньше рисовались по GY —
                       на подъёме уходили в грунт, на спуске висели в воздухе. */
                    var jw = o.t === 'b' ? 34 : 30, isB = o.t === 'b';
                    var anc = this.groundAnchors(g, o, ox, jw);
                    var cxp = ox + jw / 2, cyp = anc.y + (isB ? 2 : 0);
                    var ang = Math.atan2(anc.yR - anc.yL, jw);
                    c.save();
                    c.translate(cxp, cyp); c.rotate(ang); c.translate(-cxp, -cyp);
                    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = isB ? 0.4 + bp * 0.3 : 0.28 + bp * 0.25;
                    var gl = isB ? 66 : 58, gy = isB ? -48 : -44;
                    c.drawImage(this.glowSprite(isB ? '#9ffbff' : '#ffd24a'), ox + jw / 2 - gl / 2, cyp + gy, gl, gl); c.restore();
                    var ext2 = g.springAnim[idx] > 0;
                    var spr = isB ? (ext2 ? S.tramB : S.tramA) : (ext2 ? S.springB : S.springA);
                    var offX = isB ? -7 : -5, offY = isB ? -37 : -41;
                    c.drawImage(spr.cv, ox + offX, cyp + offY, spr.w, spr.h);
                    c.restore();
                    break; }
                case 'tb': {
                    var ty = GY + (o.y || -150), bob = Math.sin(t * 3 + o.x * 0.01) * 2.4, used = g.tbSet[idx];
                    c.save(); c.translate(ox + 15, ty - 7 + bob); if (g.springAnim[idx] > 0) c.scale(1.08, 0.85);
                    c.globalAlpha = used ? 0.45 : 1; c.drawImage(S.airPad.cv, -25, -18, S.airPad.w, S.airPad.h); c.restore();
                    if (!used) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + bp * 0.2; c.drawImage(this.glowSprite('#5ae6ff'), ox - 12, ty - 34 + bob, 54, 54); c.restore(); }
                    break; }
            case 'lv': this.drawLava(c, g, o, ox, this.groundY(g, o), t, bp); break;
            case 'ic': this.drawIce(c, g, o, ox, this.groundY(g, o), S, bp); break;
            case 'sd': this.drawBoostPad(c, g, o, ox, this.groundY(g, o), t, bp); break;
            }
        }
        this.drawCollectibles(c, g, lv, S, t, bp);
    },
    snap: function (v, g) { var vs = g.viewScale; return Math.round(v * vs) / vs; },

    mpGlow: function (c, x, y, w, P, t) {
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(this.glowSprite(P.glow), x - 10, y + 12, w + 20, 34);
        for (var k = 0; k < 3; k++) { var px = x + 10 + ((t * 30 + k * 40) % (w - 20)); c.globalAlpha = 0.7; c.fillStyle = '#fff'; c.beginPath(); c.arc(px, y + 28 + Math.sin(t * 4 + k) * 3, 1.6, 0, TAU); c.fill(); }
        c.restore();
    },

    /* лавовое озеро: рябь, пузыри, свечение */
    drawLava: function (c, g, o, ox, GY, t, bp) {
        var w = o.w || 120, y = GY - 10;
        // корпус
        var lg = c.createLinearGradient(0, y, 0, GY + 60);
        lg.addColorStop(0, '#ff8a2a'); lg.addColorStop(0.4, '#e0300a'); lg.addColorStop(1, '#7a0d02');
        c.fillStyle = lg; c.beginPath();
        c.moveTo(ox, GY + 60); c.lineTo(ox, y + 4);
        for (var x = 0; x <= w; x += 8) { var yy = y + 3 + Math.sin(t * 3 + (ox + x) * 0.045) * 3 + Math.sin(t * 1.7 + (ox + x) * 0.09) * 2; c.lineTo(ox + x, yy); }
        c.lineTo(ox + w, GY + 60); c.closePath(); c.fill();
        // верхняя кромка — светящаяся
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55 + bp * 0.35;
        c.strokeStyle = '#ffb347'; c.lineWidth = 3; c.beginPath();
        for (x = 0; x <= w; x += 8) { var y2 = y + 3 + Math.sin(t * 3 + (ox + x) * 0.045) * 3 + Math.sin(t * 1.7 + (ox + x) * 0.09) * 2; if (x === 0) c.moveTo(ox + x, y2); else c.lineTo(ox + x, y2); }
        c.stroke(); c.restore();
        // пузыри
        c.save(); c.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 4; k++) {
            var ph = (t * (0.5 + k * 0.16) + k * 0.37) % 1;
            var bx = ox + 12 + ((k * 37 + ox) % Math.max(1, w - 24));
            var by = GY + 8 - ph * 26;
            c.globalAlpha = (1 - ph) * 0.7 * 0.9; c.fillStyle = '#ffd9a0';
            c.beginPath(); c.arc(bx, by, 1.4 + (1 - ph) * 2.4, 0, TAU); c.fill();
        }
        c.restore();
        // общее свечение
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28 + bp * 0.2;
        c.drawImage(this.glowSprite('#ff7a2a'), ox - 12, y - 18, w + 24, 70); c.restore();
    },

    /* ледяная полоса */
    drawIce: function (c, g, o, ox, GY, S, bp) {
        var w = o.w || 120, h = 12;
        var ig = c.createLinearGradient(0, GY - h, 0, GY + 4);
        ig.addColorStop(0, '#e8fbff'); ig.addColorStop(0.5, '#a8e6f7'); ig.addColorStop(1, '#68b6d8');
        c.fillStyle = ig; U.rr(c, ox, GY - h, w, h + 4, 4); c.fill();
        // блики-полоски
        c.save(); c.globalAlpha = 0.55 + bp * 0.3; c.fillStyle = '#ffffff';
        for (var k = 0; k < Math.max(1, Math.floor(w / 26)); k++) {
            var sx = ox + 6 + k * 26 + (g.clock * 20 % 26);
            c.beginPath(); c.ellipse(sx, GY - h * 0.55, 6, 1.6, 0, 0, TAU); c.fill();
        }
        c.restore();
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.2 + bp * 0.12;
        c.drawImage(this.glowSprite('#bff0ff'), ox - 6, GY - h - 6, w + 12, 26); c.restore();
    },

    /* ускоритель */
    drawBoostPad: function (c, g, o, ox, GY, t, bp) {
        var w = o.w || 60, live = g.boostT > 0;
        var gold = live ? '#fff3b0' : '#ffd24a', glowC = live ? '#ffb703' : '#ffd24a';

        /* мягкое свечение под площадкой - видно издалека */
        c.save(); c.globalCompositeOperation = 'lighter';
        c.globalAlpha = (live ? 0.55 : 0.28) + bp * 0.18;
        c.drawImage(this.glowSprite(glowC), ox - 26, GY - 86, w + 52, 96); c.restore();

        /* корпус площадки: тёмная плита со светящейся кромкой */
        c.fillStyle = '#241a33'; U.rr(c, ox, GY - 9, w, 9, 4); c.fill();
        c.lineWidth = 2.2; c.strokeStyle = 'rgba(255,240,200,0.55)'; U.rr(c, ox, GY - 9, w, 9, 4); c.stroke();
        c.fillStyle = gold; c.fillRect(ox + 2, GY - 3, w - 4, 2);

        /* болты по углам - площадка выглядит частью трассы */
        c.fillStyle = '#c9b183';
        [6, w - 10].forEach(function (dx) {
            c.beginPath(); c.arc(ox + dx, GY - 4.5, 2.2, 0, TAU); c.fill();
        });

        /* бегущие шевроны: в простое медленно, при разгоне быстро */
        c.save(); c.strokeStyle = gold; c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round';
        var spd = live ? 190 : 70;
        for (var k = 0; k < 4; k++) {
            var off = (g.clock * spd + k * (w / 4)) % (w + 10) - 5;
            c.globalAlpha = Math.max(0, 1 - Math.abs(off - w / 2) / (w / 2)) * 0.95;
            c.beginPath(); c.moveTo(ox + off, GY - 27); c.lineTo(ox + off + 8, GY - 19); c.lineTo(ox + off, GY - 11); c.stroke();
        }
        c.restore();

        /* столбы по краям - вертикальные ориентиры, видны и на бегу */
        c.fillStyle = '#3a2c4f';
        c.fillRect(ox - 5, GY - 40, 5, 40); c.fillRect(ox + w, GY - 40, 5, 40);
        c.fillStyle = gold;
        c.fillRect(ox - 5, GY - 42, 5, 4); c.fillRect(ox + w, GY - 42, 5, 4);

        /* столб света: при разгоне становится заметно ярче */
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = live ? 0.30 + bp * 0.12 : 0.10;
        c.fillStyle = U.lg(c, 0, GY - 140, 0, GY, [[0, 'rgba(255,220,130,0)'], [1, 'rgba(255,220,130,0.9)']]);
        c.fillRect(ox, GY - 140, w, 140); c.restore();
    },

    /* Заливка склона/плиты: та же послойная отрисовка, что и у земли,
       но с ограниченной глубиной и обводкой по контуру (xL,yL)-(xR,yR) сверху. */
    slopeShape: function (c, g, xL, yL, xR, yR, depth, S, lv, lipW) {
        var bodyY = Math.max(yL, yR) + depth;
        var pts = [], n = Math.max(2, Math.ceil(Math.abs(xR - xL) / 8));
        for (var i = 0; i <= n; i++) {
            var q = i / n;
            pts.push([xL + (xR - xL) * q, yL + (yR - yL) * q]);
        }
        this.soilShape(c, g, lv, S, pts, bodyY, { lipH: 12, soilH: 26, shadow: true });
        /* боковые стенки плиты — чтобы она читалась как объёмная, а не как плоскость */
        c.lineJoin = 'round'; c.lineCap = 'round';
        c.strokeStyle = S.ol; c.lineWidth = 3;
        c.beginPath();
        c.moveTo(xL, yL); c.lineTo(xL, yL + depth);
        c.moveTo(xR, yR); c.lineTo(xR, yR + depth);
        c.stroke();
    },
    drawRamp: function (c, g, o, ox, S, lv) {
        var GY = GD.GROUND_Y + (o.y || 0), rw = o.w || 160, rh = o.h || 50;
        if (ox > 830 || ox + rw < -30) return;
        var yL = o.dir === -1 ? GY - rh : GY, yR = o.dir === -1 ? GY : GY - rh;
        this.slopeShape(c, g, ox, yL, ox + rw, yR, Math.max(yL, yR) - Math.min(yL, yR) + 16, S, lv, 8);
    },
    drawSlab: function (c, g, o, ox, S, lv) {
        var GY = GD.GROUND_Y, w = o.w || 160;
        if (ox > 830 || ox + w < -30) return;
        this.slopeShape(c, g, ox, GY + o.y0, ox + w, GY + o.y1, 30, S, lv, 8);
    },

    drawLadder: function (c, o, ox, S) {
        if (ox > 830 || ox < -40) return;
        var ly = GD.GROUND_Y + (o.y || -100), lh = o.h || 100, n = Math.max(2, Math.floor(lh / 15));
        c.lineCap = 'round';
        [0, 16].forEach(function (d) { c.strokeStyle = '#2a1608'; c.lineWidth = 6.4; c.beginPath(); c.moveTo(ox + d, ly); c.lineTo(ox + d, ly + lh); c.stroke(); c.strokeStyle = '#b07a44'; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(ox + d - 0.8, ly + 2); c.lineTo(ox + d - 0.8, ly + lh - 2); c.stroke(); });
        for (var k = 0; k <= n; k++) { var y = ly + k * lh / n; c.strokeStyle = '#2a1608'; c.lineWidth = 5.4; c.beginPath(); c.moveTo(ox, y); c.lineTo(ox + 16, y); c.stroke(); c.strokeStyle = '#d29a5a'; c.lineWidth = 2.8; c.stroke(); }
        c.strokeStyle = '#3f9a4a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(ox + 16, ly + lh); c.bezierCurveTo(ox + 24, ly + lh * 0.7, ox + 8, ly + lh * 0.5, ox + 18, ly + lh * 0.2); c.stroke();
    },

    drawPortal: function (c, o, ox, t) {
        if (ox > 840 || ox < -50) return;
        var cy = GD.GROUND_Y + (o.y || 0) - 24, k;
        c.save(); c.translate(ox, cy);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6 + Math.sin(t * 4) * 0.15; c.drawImage(this.glowSprite('#c86bff'), -46, -58, 92, 116); c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = U.rg(c, 0, 0, 2, 26, [[0, '#ffffff'], [0.35, '#e9b8ff'], [1, '#6a1fb8']]); c.strokeStyle = '#2a0a4a'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(0, 0, 17, 30, 0, 0, TAU); c.fill(); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2.4; c.lineCap = 'round';
        for (k = 0; k < 3; k++) { c.beginPath(); c.ellipse(0, 0, 11 - k * 3, 22 - k * 6, 0, t * (3 + k) + k, t * (3 + k) + k + 2.2); c.stroke(); }
        c.globalCompositeOperation = 'lighter'; c.fillStyle = '#fff';
        for (k = 0; k < 5; k++) { var a = t * 2 + k * 1.26; c.globalAlpha = 0.8; c.beginPath(); c.arc(Math.cos(a) * 21, Math.sin(a) * 36, 1.8, 0, TAU); c.fill(); }
        c.restore();
    },

    drawRewind: function (c, g, o, ox) {
        var w = o.w, t = g.clock;
        if (ox > 820 || ox + w < -20) return;
        var a = 0.14 + g.beatPulse * 0.06;
        c.fillStyle = U.lg(c, ox, 0, ox + w, 0, [[0, 'rgba(255,214,90,0)'], [0.08, 'rgba(255,214,90,' + a + ')'], [0.92, 'rgba(255,214,90,' + a + ')'], [1, 'rgba(255,214,90,0)']]); c.fillRect(ox, 0, w, 340);
        c.strokeStyle = 'rgba(255,224,130,0.7)'; c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(ox, 0); c.lineTo(ox, 340); c.moveTo(ox + w, 0); c.lineTo(ox + w, 340); c.stroke(); c.setLineDash([]);
        // стрелки «назад» плывут влево
        c.strokeStyle = 'rgba(255,240,170,0.75)'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
        for (var k = 0; k < 4; k++) {
            var x = ox + w - ((t * 90 + k * w / 4) % w) ; if (x < ox + 10) continue;
            c.beginPath(); c.moveTo(x + 8, 250); c.lineTo(x, 262); c.lineTo(x + 8, 274); c.stroke();
        }
        var S = Sprites.S, cx = ox + w / 2;
        if (cx > -30 && cx < 830) {
            c.save(); c.translate(cx, 150); c.drawImage(S.clock.cv, -22, -22, 44, 44);
            c.strokeStyle = '#4a2a05'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(-t * 4) * 9, Math.sin(-t * 4) * 9); c.moveTo(0, 0); c.lineTo(Math.cos(-t * 1.2 - 1) * 13, Math.sin(-t * 1.2 - 1) * 13); c.stroke();
            c.fillStyle = '#4a2a05'; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); c.restore();
        }
    },

    drawGate: function (c, g, lv, S) {
        var gx = lv.length - g.scrollX + GD.PLAYER_X, GY = GD.GROUND_Y, t = g.clock;
        if (gx > 900 || gx < -120) return;
        // флажки чекпоинтов тренировки
        if (g.practice) g.checkpoints.forEach(function (cp) { var fx = cp - g.scrollX + GD.PLAYER_X; if (fx > -30 && fx < 830) { c.drawImage(S.flag.cv, fx - 9, GY - 53, S.flag.w, S.flag.h); } });
        var P = lv.pal, h = 170, pw = 30;
        function pillar(x) {
            c.beginPath(); U.rr(c, x, GY - h, pw, h + 4, 8); c.fillStyle = U.lg(c, x, 0, x + pw, 0, [[0, '#fff3c0'], [0.45, '#e0b050'], [1, '#8a5a18']]); c.fill(); c.lineWidth = 3; c.strokeStyle = '#3a2008'; c.stroke();
            c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 5, GY - h + 10, 4, h - 20);
            c.fillStyle = '#ff3a5a'; c.strokeStyle = '#3a2008'; c.lineWidth = 2; c.beginPath(); c.arc(x + pw / 2, GY - h + 16, 5, 0, TAU); c.fill(); c.stroke();
        }
        pillar(gx - 80); pillar(gx + 50);
        // арка-баннер
        c.beginPath(); c.moveTo(gx - 86, GY - h + 12); c.quadraticCurveTo(gx, GY - h - 52, gx + 86, GY - h + 12); c.lineTo(gx + 86, GY - h + 42); c.quadraticCurveTo(gx, GY - h - 24, gx - 86, GY - h + 42); c.closePath();
        c.fillStyle = U.lg(c, 0, GY - h - 40, 0, GY - h + 40, [[0, '#ff6b8a'], [1, '#c81e46']]); c.fill(); c.lineWidth = 3; c.strokeStyle = '#3a0a18'; c.stroke();
        c.save(); c.font = font(18, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.strokeStyle = '#3a0a18'; c.lineWidth = 5; c.strokeText(T('hud.finish'), gx, GY - h - 6); c.fillStyle = '#fff3c0'; c.fillText(T('hud.finish'), gx, GY - h - 6); c.restore();
        // шахматная дорожка
        for (var i = 0; i < 6; i++) for (var j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#ffffff' : '#241a3a'; c.fillRect(gx - 30 + i * 10, GY - 4 + j * 4, 10, 4); }
        // сияние
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + Math.sin(t * 3) * 0.1; c.drawImage(this.glowSprite('#ffd24a'), gx - 110, GY - h - 60, 220, 260); c.restore();
    },

    drawCollectibles: function (c, g, lv, S, t, bp) {
        var GY = GD.GROUND_Y, W = 800, sx0 = GD.PLAYER_X - g.scrollX, i, o, ox;
        var near = g.near;
        // орбы и сундуки
        for (i = 0; i < near.length; i++) {
            o = lv.objects[near[i]]; ox = o.x + sx0; var idx = near[i];
            if (ox > W + 40 || ox < -60) continue;
            if (o.t === 'o') {
                var oy = GY + (o.y || -40);
                if (g.orbSet[idx]) { c.globalAlpha = 0.28; c.fillStyle = '#8a86a8'; c.beginPath(); c.arc(ox, oy, 8, 0, TAU); c.fill(); c.globalAlpha = 1; continue; }
                var pulse = 1 + Math.sin(t * 5 + o.x) * 0.1 + bp * 0.08;
                c.save(); c.translate(ox, oy); c.scale(pulse, pulse); c.drawImage(S.orb.cv, -25, -25, 50, 50); c.restore();
                c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,240,150,0.9)'; c.lineWidth = 2;
                c.beginPath(); c.arc(ox, oy, 19 + Math.sin(t * 4) * 2, t * 2, t * 2 + 1.6); c.stroke(); c.beginPath(); c.arc(ox, oy, 19 + Math.sin(t * 4) * 2, t * 2 + 3.14, t * 2 + 4.7); c.stroke(); c.restore();
            } else if (o.t === 'ch') {
                var cy = GY + (o.y || -60), got = g.chestSet[idx];
                if (got && g.levelTime - got > 0.9) continue;
                var sp = got ? S.chestO : S.chestC, bob = got ? 0 : Math.sin(t * 3 + o.x) * 1.6;
                c.globalAlpha = got ? Math.max(0, 1 - (g.levelTime - got) / 0.9) : 1;
                c.drawImage(sp.cv, ox - 7, cy - 11.5 + bob, sp.w, sp.h); c.globalAlpha = 1;
                if (!got) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3 + bp * 0.2; c.drawImage(this.glowSprite('#ffd24a'), ox - 14, cy - 22, 58, 58); c.restore(); }
            }
        }
        // монеты
        var coins = lv.coins, cxs = lv._cxs || [], lo = 0, hi = coins.length, k;
        for (k = 0; k < hi; k++) {
            if (g.coinSet[k]) continue;
            var co = coins[k], cx = co.x + sx0;
            if (cx > W + 20) break; if (cx < -20) continue;
            /* Магнит скина физически сдвигает монету (g.magOff) —
               рисуем ровно там же, иначе монеты исчезали бы, не летя к герою. */
            var moff = g.magOff ? g.magOff[k] : null;
            if (moff) { cx += moff.x; }
            var cyy = GY + co.y + Math.sin(t * 3 + k) * 3.5, fr = Math.floor(((t * 7 + k * 0.7) % 1) * 16) % 16;
            if (moff) { cyy += moff.y; }
            var f = S.coin[fr];
            c.drawImage(f.cv, cx - 15, cyy - 15, 30, 30);
            if ((Math.floor(t * 2 + k * 0.37) % 4) === 0) { var sp2 = ((t * 2 + k * 0.37) % 1); c.save(); c.globalCompositeOperation = 'lighter'; this.sparkle(c, cx + 6, cyy - 7, 4 * Math.sin(sp2 * Math.PI), '#ffffff'); c.restore(); }
        }
        // секретная монета-самоцвет
        if (lv.secret && !g.secretGot) {
            var sc = lv.secret, gx = sc.x + sx0, gy = GY + sc.y + Math.sin(t * 2.5) * 4;
            if (gx > -30 && gx < W + 30) {
                c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + bp * 0.2; c.drawImage(this.glowSprite('#ff5ad0'), gx - 26, gy - 26, 52, 52); c.restore();
                c.save(); c.translate(gx, gy); c.rotate(Math.sin(t * 2) * 0.12); c.drawImage(S.gem.cv, -17, -17, 34, 34); c.restore();
                c.save(); c.globalCompositeOperation = 'lighter'; this.sparkle(c, gx + 9, gy - 10, 4 + Math.sin(t * 6) * 2, '#fff'); c.restore();
            }
        }
    },
    sparkle: function (c, x, y, s, col) {
        if (s <= 0.2) return;
        c.fillStyle = col; c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x + s * 0.12, y - s * 0.12, x + s, y); c.quadraticCurveTo(x + s * 0.12, y + s * 0.12, x, y + s);
        c.quadraticCurveTo(x - s * 0.12, y + s * 0.12, x - s, y); c.quadraticCurveTo(x - s * 0.12, y - s * 0.12, x, y - s); c.fill();
    },

    /* ---------------- герой ---------------- */
    drawHero: function (c, g, lv, dt) {
        var p = g.player, sk = this.currentSkin();
        if (p.dead) return;
        var t = g.clock, vs = g.viewScale;
        var gy = g.surfaceY(p.x, p.y);
        // контактная тень
        if (!g.swim && gy < g.H + 20) {
            var h = Math.max(0, gy - p.y), k = Math.max(0.35, 1 - h / 190);
            c.save(); c.globalAlpha = 0.34 * k; c.fillStyle = '#000'; c.beginPath(); c.ellipse(p.x + 2, gy + 1.5, 30 * k, 6 * k, 0, 0, TAU); c.fill(); c.restore();
        }
        /* ПРИЗРАК лучшего забега: полупрозрачный силуэт в той же точке трассы.
           На лёгком качестве не рисуем — это второе полноценное рисование руки
           в кадре, а выигрыш по атмосфере небольшой. */
        if ((g.state === 'playing' || g.state === 'countdown') && g.ghostAt && !this.lowFx) {
            var gh = g.ghostAt();
            if (gh) {
                c.save(); c.globalAlpha = 0.22;
                Hand.draw(c, { x: p.x, y: gh.y, scale: 1.18, t: t, mode: 'run', run: 0, vy: 0, landT: 0, sq: 0, tilt: 0, skin: sk, res: vs });
                c.restore();
            }
        }
        Hand.glow(c, p.x - 2, p.y - 28, 54, sk.glow, 0.16 + (g.beatPulse || 0) * 0.14);
        // подсказка: полупрозрачный «призрак» + вспышка в момент прыжка
        if (g.hintActive) {
            c.save();
            c.globalAlpha = 0.5;
            c.globalCompositeOperation = 'lighter';
            c.drawImage(this.glowSprite('#7dfbff'), p.x - 60, p.y - 76, 120, 120);
            c.restore();
            if (g.hintJump > 0.02) {
                c.save();
                c.globalAlpha = g.hintJump;
                c.strokeStyle = '#ffe680'; c.lineWidth = 3.4;
                c.beginPath(); c.arc(p.x, p.y - 20, 22 + 16 * (1 - g.hintJump), 0, TAU); c.stroke();
                c.restore();
            }
        }
        var mode = g.swim ? 'swim' : (p.grounded ? 'run' : 'air');
        if (g.finishT >= 0) mode = 'run';
        var run = (p.run % 1 + 1) % 1;
        // неуязвимость после воскрешения: щит + мягкая пульсация (не частое мигание)
        var alpha = 1;
        if (g.invT > 0) {
            var pulse = 0.5 + 0.5 * Math.sin(g.clock * 4.5);
            alpha = 0.72 + 0.28 * pulse;
            c.save(); c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.22 + 0.12 * pulse;
            c.drawImage(this.glowSprite('#7dfbff'), p.x - 48, p.y - 64, 96, 96);
            c.globalAlpha = 0.5 + 0.2 * pulse;
            c.strokeStyle = '#7dfbff'; c.lineWidth = 2.2;
            c.beginPath(); c.arc(p.x, p.y - 20, 30 + 2 * pulse, 0, TAU); c.stroke();
            // кольцевой импульс расходится от героя
            c.globalAlpha = 0.3 * pulse;
            c.lineWidth = 3;
            c.beginPath(); c.arc(p.x, p.y - 20, 38 + 10 * (1 - pulse), 0, TAU); c.stroke();
            c.restore();
        }
        // эхо-«полосы» от скорости при прыжке
        c.save(); c.globalAlpha = alpha;
        Hand.draw(c, { x: p.x, y: p.y, scale: 1.18, t: t, mode: mode, run: run, vy: p.vy, landT: p.landT, sq: p.sq, tilt: p.tilt, skin: sk, res: vs, noDetail: this.lowFx });
        c.restore();
        // частицы скина
        this.skinFx(g, sk, p, dt);
    },

    skinFx: function (g, sk, p, dt) {
        if (g.state !== 'playing' || g.headless) return;
        this.fxAcc += dt;
        var step = 0.06;
        if (this.fxAcc < step) return; this.fxAcc = 0;
        var fx = sk.fx, x = p.x + Utils.rand(-12, 12), y = p.y - 26 + Utils.rand(-10, 8);
        switch (fx) {
            /* особые скины 1.44 */
            case 'hero':
                g.emit('spark', p.x - 22, p.y - 24 + Utils.rand(-14, 14), { vx: -150, vy: Utils.rand(-30, 30), life: 0.26, size: Utils.rand(9, 15), color: sk.glow, add: true, drag: 1 });
                break;
            case 'trail':
                g.emit('puff', p.x - 16, p.y - 22 + Utils.rand(-8, 10), { vx: Utils.rand(-90, -40), vy: Utils.rand(-24, 6), life: 1.1, size: Utils.rand(9, 16), color: sk.glow, drag: 1.2 });
                g.emit('puff', p.x - 28, p.y - 12 + Utils.rand(-6, 8), { vx: Utils.rand(-70, -30), vy: Utils.rand(-12, 10), life: 1.4, size: Utils.rand(12, 20), color: sk.trail, drag: 1.4 });
                break;
            case 'time':
                g.emit('ring', p.x - 12, p.y - 24, { vx: -20, vy: -12, life: 0.55, size: 6, color: sk.glow, grow: 90 });
                break;
            case 'ember': g.emit('spark', x - 6, y, { vx: Utils.rand(-40, -10), vy: Utils.rand(-70, -20), g: -20, life: 0.6, size: Utils.rand(3, 5.5), color: Math.random() < 0.5 ? '#ff9a3a' : '#ffd05a', add: true }); break;
            case 'spark': case 'bolt': g.emit('spark', x, y, { vx: Utils.rand(-70, 20), vy: Utils.rand(-50, 40), life: 0.3, size: Utils.rand(2, 4.5), color: sk.glow, add: true, drag: 2 }); break;
            case 'snow': g.emit('dust', x, y - 4, { vx: Utils.rand(-30, 0), vy: Utils.rand(10, 40), life: 0.9, size: Utils.rand(3, 5), color: '#ffffff' }); break;
            case 'bubble': g.emit('ring', x, y, { vx: Utils.rand(-30, 0), vy: Utils.rand(-40, -15), life: 0.7, size: Utils.rand(3, 6), color: sk.glow, grow: 6 }); break;
            case 'star': g.emit('star', x, y, { vx: Utils.rand(-50, -5), vy: Utils.rand(-30, 20), life: 0.6, size: Utils.rand(3, 6), color: sk.trail, add: true, vr: 4 }); break;
            case 'smoke': g.emit('puff', x - 8, y + 4, { vx: Utils.rand(-40, -10), vy: Utils.rand(-20, 10), life: 0.7, size: Utils.rand(6, 11), color: sk.glow, drag: 1.5 }); break;
            case 'pixel': g.emit('confetti', x, y, { vx: Utils.rand(-50, -10), vy: Utils.rand(-30, 30), life: 0.5, size: 4, color: Math.random() < 0.5 ? sk.base : sk.glow }); break;
        }
    },

    /* ---------------- частицы ---------------- */
    drawParticles: function (c, g) {
        var ps = g.particles, i, p, k, gl;
        var lim = this.lowFx2 ? Math.min(160, ps.length) : ps.length;
        for (i = 0; i < lim; i++) {
            p = ps[i]; k = Math.max(0, p.life / p.max);
            switch (p.t) {
                case 'dust': c.globalAlpha = k * 0.7; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1.2 - k * 0.4), 0, TAU); c.fill(); break;
                case 'puff': c.globalAlpha = k * 0.85; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1.3 - k * 0.5), 0, TAU); c.fill(); c.strokeStyle = 'rgba(40,10,10,0.5)'; c.lineWidth = 1.5; c.stroke(); break;
                case 'spark': c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; gl = this.glowSprite(p.color); var s = p.size * 3.4 * (0.4 + k * 0.6); c.drawImage(gl, p.x - s / 2, p.y - s / 2, s, s); c.globalCompositeOperation = 'source-over'; break;
                case 'star': c.save(); c.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; c.globalAlpha = Math.min(1, k * 1.5); c.translate(p.x, p.y); c.rotate(p.rot); this.sparkle(c, 0, 0, p.size * (0.5 + k * 0.5), p.color); c.restore(); break;
                case 'ring': c.globalAlpha = k * 0.9; c.strokeStyle = p.color; c.lineWidth = 1 + 3 * k; c.beginPath(); c.arc(p.x, p.y, Math.max(1, p.size), 0, TAU); c.stroke(); break;
                case 'confetti': c.save(); c.globalAlpha = Math.min(1, k * 2); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.abs(Math.cos(p.rot * 2)) + 0.2); c.fillStyle = p.color; c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore(); break;
            }
        }
        c.globalAlpha = 1;
        // всплывающие надписи
        for (i = 0; i < g.floaters.length; i++) {
            var f = g.floaters[i], a = f.life / f.max, pop = a > 0.85 ? Utils.easeOutBack((1 - a) / 0.15) : 1;
            c.save(); c.globalAlpha = Math.min(1, a * 2); c.translate(f.x, f.y); c.scale(pop, pop);
            c.font = font(17, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
            c.strokeStyle = '#2a0f3a'; c.lineWidth = 5; c.strokeText(f.text, 0, 0); c.fillStyle = f.color; c.fillText(f.text, 0, 0); c.restore();
        }
    },

    /* ---------------- эффекты поверх кадра ---------------- */
    drawOverlay: function (c, g, lv, dt) {
        var W = g.W, H = g.H;
        if (g.swim) {
            var tt = g.clock;
            c.fillStyle = this.vgrad(c, 'swim', 0, H, [[0, 'rgba(60,170,255,0.20)'], [1, 'rgba(10,60,150,0.30)']]); c.fillRect(0, 0, W, H);
            c.save(); c.globalCompositeOperation = 'lighter';
            for (var k = 0, kn = this.lowFx ? 2 : 5; k < kn; k++) { var bx = ((k * 190 + tt * 22 + g.scrollX * 0.1) % 900) - 50; c.fillStyle = U.lg(c, bx, 0, bx + 70, 300, [[0, 'rgba(200,255,255,0.10)'], [1, 'rgba(200,255,255,0)']]); c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx + 50, 0); c.lineTo(bx + 130 + Math.sin(tt + k) * 20, 320); c.lineTo(bx + 60, 320); c.closePath(); c.fill(); }
            c.restore();
        }
        this.speedLines(c, g);
        c.drawImage(this.vig, 0, 0, W, H);
        if (this.premium && !this.lowFx) { this.bloom(c, g, lv); this.grain(c, g); }
        if (g.rewindFx > 0.01) {
            var a = g.rewindFx;
            c.fillStyle = 'rgba(255,205,90,' + (a * 0.16) + ')'; c.fillRect(0, 0, W, H);
            c.fillStyle = 'rgba(80,40,0,' + (a * 0.12) + ')';
            for (var y = (g.clock * 120) % 8; y < H; y += 8) c.fillRect(0, y, W, 2);
        }
        if (g.flash > 0.01) { c.fillStyle = Utils.rgba(g.flashColor, Math.min(0.9, g.flash)); c.fillRect(0, 0, W, H); }
        if (g.player.dead && g.deadTimer < 0.7) this.deathFx(c, g);
    },

    /* линии скорости: чем быстрее мир, тем длиннее штрихи по краям кадра */
    speedLines: function (c, g) {
        if (this.lowFx) return;      // слабые устройства: эффект не критичен
        var sp = g.speed || 0;
        if (sp < 300) return;
        var W = g.W, H = g.H, k = Utils.clamp((sp - 300) / 180, 0, 1);
        if (k <= 0.01) return;
        var t = g.clock, self = this;
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; c.lineCap = 'round';
        for (var i = 0; i < 14; i++) {
            // псевдослучайные, но стабильные позиции
            var seed = i * 97.13;
            var y = ((seed * 7) % H + t * (60 + i * 9) % H) % H;
            var x = ((seed * 13) % W);
            var len = (40 + k * 130) * (0.6 + ((seed % 7) / 7));
            // рисуем только у краёв — центр не засоряем
            var edge = Math.min(x, W - x) / (W / 2);
            if (edge > 0.55) continue;
            c.globalAlpha = k * 0.16 * (1 - edge / 0.55);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x - len, y); c.stroke();
        }
        c.restore();
    },

    /* финальный аккорд смерти: хроматическая аберрация + обесцвечивание */
    deathFx: function (c, g) {
        var W = g.W, H = g.H;
        var k = 1 - g.deadTimer / 0.7;          // 0 -> 1 за время смерти
        k = Utils.clamp(k, 0, 1);
        if (this.premium && this.bloomA) {
            // расщепление кадра на RGB-каналы (дешёвый вариант аберрации)
            var off = k * 5;
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.22 * k;
            c.drawImage(g.canvas, -off, 0, W, H);
            c.restore();
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.18 * k;
            c.drawImage(g.canvas, off, 0, W, H);
            c.restore();
        }
        // затемнение краёв — «закрываются глаза»
        var gr = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(6,2,14,' + (0.55 * k) + ')');
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
    },

    /* мягкое свечение (bloom): берём кадр, оставляем только яркое, размываем и добавляем в lighter.
       Три буфера: A — кадр после порога, B — половинный размер, C — четверть (два прохода дают размытие). */
    bloom: function (c, g, lv) {
        var A = this.bloomA, B = this.bloomB, C = this.bloomC;
        var ca = A.getContext('2d'), cb = B.getContext('2d'), cc = C.getContext('2d');
        // 1. кадр в маленький буфер + порог: умножение буфера на самого себя оставляет только свет
        ca.globalCompositeOperation = 'source-over';
        ca.clearRect(0, 0, A.width, A.height);
        ca.drawImage(g.canvas, 0, 0, A.width, A.height);
        ca.globalCompositeOperation = 'multiply';
        ca.drawImage(A, 0, 0);
        ca.globalCompositeOperation = 'source-over';
        // 2. размытие: 200x112 -> 100x56 -> 50x28 (билинейная фильтрация размывает)
        cb.clearRect(0, 0, B.width, B.height);
        cb.imageSmoothingEnabled = true;
        cb.drawImage(A, 0, 0, B.width, B.height);
        cc.clearRect(0, 0, C.width, C.height);
        cc.imageSmoothingEnabled = true;
        cc.drawImage(B, 0, 0, C.width, C.height);
        // 3. обратно вверх с добавлением — два наложения дают мягкое свечение
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.imageSmoothingEnabled = true;
        var a = 0.34 + (g.beatPulse || 0) * 0.16;
        c.globalAlpha = a;
        c.drawImage(C, 0, 0, g.W, g.H);
        c.globalAlpha = a * 0.6;
        c.drawImage(B, 0, 0, g.W, g.H);
        c.restore();
    },

    /* плёночное зерно — 4 предгенерированных кадра, сдвиг по времени */
    grain: function (c, g) {
        var f = this.grainCv[(Math.floor(g.clock * 14) % 4 + 4) % 4];
        c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.5;
        c.drawImage(f, 0, 0, g.W, g.H);
        c.restore();
    },

    /* ============================ HUD ============================ */
    /* HUD бесконечного режима: вместо номера уровня и полосы прогресса —
       дистанция, рекорд и скорость. Полоса прогресса тут бессмысленна. */
    drawEndlessHud: function (c, g, lv) {
        var W = g.W, m = Math.max(0, Math.floor((g.scrollX || 0) / 10));
        var best = (window.Endless ? Endless.best() : 0);
        c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
        U.rr(c, 10, 9, 230, 44, 14); c.fillStyle = U.lg(c, 0, 9, 0, 53, [[0, 'rgba(60,10,30,0.94)'], [1, 'rgba(28,4,16,0.94)']]); c.fill();
        c.lineWidth = 2.6; c.strokeStyle = U.lg(c, 0, 9, 0, 53, [[0, '#ffb3c8'], [1, '#b01840']]); c.stroke();
        c.textAlign = 'left'; c.textBaseline = 'middle';
        c.font = font(15, 900); c.fillStyle = '#fff0f4'; c.fillText(T('endless.title'), 24, 25);
        c.font = font(11, 700); c.fillStyle = 'rgba(255,220,230,0.78)';
        c.fillText(T('endless.best') + ': ' + best + ' ' + T('endless.m'), 24, 42);
        /* дистанция по центру */
        c.textAlign = 'center';
        c.font = font(30, 900);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillText(m + ' ' + T('endless.m'), W / 2 + 1, 34);
        c.fillStyle = '#ffe68a'; c.fillText(m + ' ' + T('endless.m'), W / 2, 32);
        c.font = font(11.5, 800); c.fillStyle = 'rgba(255,240,200,0.8)';
        c.fillText(T('diff.d5'), W / 2, 52);
        c.restore();
    },

    drawHUD: function (c, g, lv) {
        /* Флаг выключает интерфейс поверх игры. Нужен там, где рисуют кадр
           уровня без HUD: превью в меню выбора. Раньше табличка уровня,
           полоса прогресса и счётчик монет попадали в картинку превью. */
        if (g.noHud) return;
        if (g.endless) { this.drawEndlessHud(c, g, lv); return; }
        var P = lv.pal, W = g.W, t = g.clock;
        c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
        // ---- табличка уровня ----
        var px = 10, py = 9, pw = 196, ph = 44;
        c.fillStyle = 'rgba(0,0,0,0.28)'; U.rr(c, px + 1, py + 3, pw, ph, 14); c.fill();
        U.rr(c, px, py, pw, ph, 14); c.fillStyle = U.lg(c, 0, py, 0, py + ph, [[0, 'rgba(58,32,98,0.94)'], [1, 'rgba(28,14,56,0.94)']]); c.fill();
        c.lineWidth = 2.6; c.strokeStyle = U.lg(c, 0, py, 0, py + ph, [[0, '#ffe68a'], [1, '#d9861a']]); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.14)'; U.rr(c, px + 4, py + 3, pw - 8, 8, 6); c.fill();
        // значок номера
        var bx = px + 24, by = py + ph / 2;
        c.fillStyle = U.lg(c, 0, by - 15, 0, by + 15, [[0, '#ffe680'], [1, '#e08a14']]); c.beginPath(); c.arc(bx, by, 15, 0, TAU); c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#5a2e06'; c.stroke();
        c.font = font(g.levelIndex >= 9 ? 15 : 18, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4a2604'; c.fillText(String(g.levelIndex + 1), bx, by + 1);
        c.textAlign = 'left'; c.font = font(14, 800); c.fillStyle = '#fff6d8'; c.fillText(this.fit(c, I18n.d(lv, 'name'), 142), px + 46, py + 16);
        c.font = font(11.5, 700); c.fillStyle = 'rgba(255,240,200,0.75)';
        c.fillText(g.practice ? T('hud.practice') : T('hud.attempt', { n: Math.max(1, g.attempt) }), px + 46, py + 33);

        // ---- прогресс ----
        var bxp = 262, byp = 14, bw = 270, bh = 16;
        c.fillStyle = 'rgba(0,0,0,0.3)'; U.rr(c, bxp, byp + 2, bw, bh, 9); c.fill();
        U.rr(c, bxp, byp, bw, bh, 9); c.fillStyle = 'rgba(24,12,48,0.92)'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = U.lg(c, 0, byp, 0, byp + bh, [[0, '#ffe68a'], [1, '#d9861a']]); c.stroke();
        var fw = Math.max(0, Math.min(1, g.progress)) * (bw - 6);
        if (fw > 1) {
            c.save(); U.rr(c, bxp + 3, byp + 3, bw - 6, bh - 6, 6); c.clip();
            c.fillStyle = U.lg(c, 0, byp, 0, byp + bh, [[0, U.lightC(P.lip, 0.4)], [0.5, P.lip], [1, U.darkC(P.lip, 0.25)]]); c.fillRect(bxp + 3, byp + 3, fw, bh - 6);
            c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(bxp + 3, byp + 3, fw, 3);
            c.restore();
        }
        if (g.practice) g.checkpoints.forEach(function (cp) { var q = bxp + 3 + (cp / lv.length) * (bw - 6); c.fillStyle = '#7dfbff'; c.beginPath(); c.arc(q, byp + bh / 2, 2.4, 0, TAU); c.fill(); });
        // маркер-рука (на лёгком качестве — простой указатель: рисование руки
        // в HUD стоит почти столько же, сколько сам герой)
        var mx = bxp + 3 + Math.max(0, Math.min(1, g.progress)) * (bw - 6), sk = this.currentSkin();
        if (this.lowFx) {
            c.fillStyle = '#fff6d8';
            c.beginPath(); c.moveTo(mx, byp + bh + 4); c.lineTo(mx - 5, byp + bh + 12); c.lineTo(mx + 5, byp + bh + 12); c.closePath(); c.fill();
        } else
        Hand.draw(c, { x: mx, y: byp + bh + 9, scale: 0.36, t: t, mode: 'run', run: (t * 3) % 1, skin: sk, res: g.viewScale, noDetail: true, noEcho: true });
        c.font = font(12, 800); c.textAlign = 'left'; c.textBaseline = 'middle';
        var pct = Math.floor(g.progress * 100) + '%';
        c.strokeStyle = '#2a0f3a'; c.lineWidth = 4; c.strokeText(pct, bxp + bw + 8, byp + bh / 2 + 1); c.fillStyle = '#fff6d8'; c.fillText(pct, bxp + bw + 8, byp + bh / 2 + 1);

        // ---- индикатор неуязвимости с обратным отсчётом (после воскрешения) ----
        if (g.invT > 0) {
            var ivw = 74, ivx = 618 - 100, ivy = 54;
            c.save();
            c.fillStyle = 'rgba(0,0,0,0.28)'; U.rr(c, ivx, ivy + 3, ivw, 30, 15); c.fill();
            U.rr(c, ivx, ivy, ivw, 30, 15); c.fillStyle = U.lg(c, 0, ivy, 0, ivy + 30, [[0, 'rgba(20,72,96,0.95)'], [1, 'rgba(8,36,54,0.95)']]); c.fill();
            c.lineWidth = 2.2; c.strokeStyle = '#7dfbff'; c.stroke();
            c.font = font(16, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#d6fbff';
            c.fillText(g.invT.toFixed(1) + 's', ivx + ivw / 2, ivy + 16);
            // полоска оставшегося времени
            c.fillStyle = '#7dfbff'; c.globalAlpha = 0.5;
            U.rr(c, ivx + 3, ivy + 24, (ivw - 6) * Utils.clamp(g.invT / 3.0, 0, 1), 3, 1.5); c.fill();
            c.restore();
        }

        // ---- индикатор мягкого режима (прозрачность: игрок всегда видит, что режим активен) ----
        if (g.assist) {
            var aw = 92, ax = 618 - aw - 8, ay = 12;
            c.fillStyle = 'rgba(0,0,0,0.28)'; U.rr(c, ax, ay + 3, aw, 34, 17); c.fill();
            U.rr(c, ax, ay, aw, 34, 17); c.fillStyle = U.lg(c, 0, ay, 0, ay + 34, [[0, 'rgba(24,72,66,0.94)'], [1, 'rgba(10,44,40,0.94)']]); c.fill();
            c.lineWidth = 2.4; c.strokeStyle = U.lg(c, 0, ay, 0, ay + 34, [[0, '#7dfbff'], [1, '#2a9d8f']]); c.stroke();
            c.font = font(13, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#c9fff4';
            c.fillText(T('hud.assist'), ax + aw / 2, ay + 18);
        }

        // ---- монеты ----
        var cxp = 618, cyp = 12, cw = 88, ch = 34, tot = g.coinTotal();
        c.fillStyle = 'rgba(0,0,0,0.28)'; U.rr(c, cxp, cyp + 3, cw, ch, 17); c.fill();
        U.rr(c, cxp, cyp, cw, ch, 17); c.fillStyle = U.lg(c, 0, cyp, 0, cyp + ch, [[0, 'rgba(58,32,98,0.94)'], [1, 'rgba(28,14,56,0.94)']]); c.fill(); c.lineWidth = 2.4; c.strokeStyle = U.lg(c, 0, cyp, 0, cyp + ch, [[0, '#ffe68a'], [1, '#d9861a']]); c.stroke();
        var cf = Sprites.S.coin[Math.floor((t * 6 % 1) * 16) % 16]; c.drawImage(cf.cv, cxp + 4, cyp + 2, 30, 30);
        c.font = font(17, 800); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff6d8';
        var cxTxt = String(g.collectedCoins);
        c.fillText(cxTxt, cxp + 38, cyp + ch / 2 + 1);
        var cxW = c.measureText(cxTxt).width;
        c.font = font(11, 700); c.fillStyle = 'rgba(255,240,200,0.6)'; c.fillText('/' + tot, cxp + 38 + cxW + 3, cyp + ch / 2 + 3);

        // ---- пауза ----
        var pb = this.hudPause;
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.arc(pb.x, pb.y + 3, pb.r, 0, TAU); c.fill();
        c.beginPath(); c.arc(pb.x, pb.y, pb.r, 0, TAU); c.fillStyle = U.lg(c, 0, pb.y - pb.r, 0, pb.y + pb.r, [[0, '#8f7bff'], [1, '#4a32c8']]); c.fill(); c.lineWidth = 2.6; c.strokeStyle = '#1e1060'; c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(pb.x, pb.y - 8, 12, 6, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff'; U.rr(c, pb.x - 7, pb.y - 7, 5, 14, 2); c.fill(); U.rr(c, pb.x + 2, pb.y - 7, 5, 14, 2); c.fill();

        // ---- комбо + множитель ----
        if (g.combo >= 3 && g.state === 'playing') {
            var a = Math.min(1, g.comboTimer * 1.5), sc = 1 + Math.max(0, g.comboTimer - 2.0) * 1.6;
            var mult = g.multiplier(), col = g.multColor();
            c.save(); c.globalAlpha = a; c.translate(W / 2, 70); c.scale(sc, sc);
            c.font = font(26 + Math.min(g.combo, 20) * 0.5, 800); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.strokeStyle = '#2a0f3a'; c.lineWidth = 6; c.strokeText('x' + g.combo, 0, 0); c.fillStyle = col; c.fillText('x' + g.combo, 0, 0);
            c.font = font(11, 800); c.strokeText(T('hud.combo'), 0, 19); c.fillStyle = '#fff6d8'; c.fillText(T('hud.combo'), 0, 19);
            // множитель справа от комбо
            if (mult > 1) {
                c.font = font(30, 800);
                c.strokeStyle = '#2a0f3a'; c.lineWidth = 7; c.strokeText('\u00d7' + mult, 74, -2);
                c.fillStyle = mult >= 5 ? '#ff9ad2' : mult >= 3 ? '#ffd24a' : '#7dfbff'; c.fillText('\u00d7' + mult, 74, -2);
                c.font = font(10, 800);
                c.strokeText(T('hud.mult'), 74, 19); c.fillStyle = 'rgba(255,240,200,0.8)'; c.fillText(T('hud.mult'), 74, 19);
            }
            c.restore();
        }
        // подсказка управления (один раз для каждого режима)
        var mode = g.swim ? 'swim' : 'run', sd = Save.get(); sd.hintsSeen = sd.hintsSeen || {};
        if (!sd.hintsSeen[mode] && !g.practice && g.state === 'playing') {
            var ht = Math.min(1, g.levelTime / 0.4) * Math.max(0, Math.min(1, (6.5 - g.levelTime) / 0.6));
            if (g.levelTime > 6.5) { sd.hintsSeen[mode] = true; Save.commit(); }
            if (ht > 0.01) {
                var msg = T('hint.' + mode); c.save(); c.globalAlpha = ht; c.font = font(19, 800); var tw = c.measureText(msg).width + 34;
                U.rr(c, W / 2 - tw / 2, 372, tw, 38, 19); c.fillStyle = 'rgba(30,14,60,0.86)'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#ffd24a'; c.stroke();
                c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff6d8'; c.fillText(msg, W / 2, 392); c.restore();
            }
        }
        c.restore();
    },
    fit: function (c, text, maxW) {
        if (c.measureText(text).width <= maxW) return text;
        while (text.length > 3 && c.measureText(text + '…').width > maxW) text = text.slice(0, -1);
        return text + '…';
    },
    hitPause: function (lx, ly) { var p = this.hudPause, dx = lx - p.x, dy = ly - p.y; return dx * dx + dy * dy <= (p.r + 8) * (p.r + 8); },

    /* Полоса фаз босса: показывает, сколько ещё до следующей волны атак */
    drawBossBar: function (c, g, lv) {
        if (!lv.boss || !lv.boss.phases) return;
        var W = g.W, ph = Boss.phaseOf(g);
        var y = 74, x0 = W / 2 - 130, w = 260, h = 7;
        c.save();
        c.fillStyle = 'rgba(10,12,22,0.55)';
        c.fillRect(x0 - 3, y - 3, w + 6, h + 6);
        lv.boss.phases.forEach(function (ph2, i) {
            var a = ph2.at, b2 = (i + 1 < lv.boss.phases.length) ? lv.boss.phases[i + 1].at : 1;
            var sx = x0 + a * w, sw = (b2 - a) * w;
            c.fillStyle = i <= ph ? '#ff5a5a' : 'rgba(150,160,190,0.35)';
            c.fillRect(sx, y, Math.max(2, sw - 2), h);
        });
        /* где игрок сейчас */
        var cx = x0 + g.progress * w;
        c.fillStyle = '#ffd24a';
        c.fillRect(cx - 2, y - 4, 4, h + 8);
        c.font = '700 11px system-ui,sans-serif';
        c.textAlign = 'center';
        c.fillStyle = ph >= 0 ? 'rgba(255,140,120,0.95)' : 'rgba(200,210,235,0.7)';
        c.fillText(ph >= 0 ? (lv.boss.phaseNames ? lv.boss.phaseNames[ph] : ('ФАЗА ' + (ph + 1))) : (lv.boss.pre || ''), W / 2, y - 8);
        c.restore();
    },

    /* ---------------- обратный отсчёт ---------------- */
    drawCountdown: function (c, g, lv) {
        var W = g.W, H = g.H;
        if (g.state === 'playing' && g.levelTime < 0.7 && !g.practice || (g.state === 'playing' && this.goT > 0)) {
            if (this.goT <= 0 && g.levelTime < 0.05) this.goT = 0.75;
        }
        if (g.state === 'countdown') {
            var total = g.countdownTotal, steps = total >= 2 ? 3 : total >= 1.5 ? 2 : 0, left = Math.max(0, g.countdownTimer);
            c.fillStyle = 'rgba(10,4,26,' + (steps ? 0.3 : 0.12) + ')'; c.fillRect(0, 0, W, H);
            if (steps) {
                var per = total / steps, n = Math.min(steps, Math.ceil(left / per)), k = 1 - (left - (n - 1) * per) / per;
                this.bigText(c, String(n), W / 2, H / 2 - 10, 150, k, '#ffd24a');
            } else {
                var a = Math.min(1, g.countdownTotal - g.countdownTimer + 0.2);
                c.save(); c.globalAlpha = Math.min(1, a * 1.5) * Math.min(1, left * 4); c.font = font(38, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#2a0f3a'; c.lineWidth = 8; c.lineJoin = 'round';
                c.strokeText(T('hud.ready'), W / 2, H / 2 - 30); c.fillStyle = '#fff6d8'; c.fillText(T('hud.ready'), W / 2, H / 2 - 30); c.restore();
            }
            this.goT = 0.75;
        } else if (g.state === 'playing' && this.goT > 0) {
            this.goT -= 0.016;
            var kk = 1 - this.goT / 0.75;
            c.save(); c.globalAlpha = Math.min(1, this.goT * 3);
            this.bigText(c, T('hud.go'), W / 2, H / 2 - 20, 64, Math.min(1, kk * 2.2), '#7dfbff'); c.restore();
        }
    },
    bigText: function (c, txt, x, y, size, k, col) {
        var sc = k < 0.25 ? Utils.easeOutBack(k / 0.25) * 1.0 : 1 - (k - 0.25) * 0.12;
        c.save(); c.translate(x, y); c.scale(sc, sc);
        c.font = font(size, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.globalAlpha = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1;
        c.strokeStyle = '#2a0f3a'; c.lineWidth = size * 0.16; c.strokeText(txt, 0, size * 0.05 + 4);
        c.strokeStyle = '#5a2e06'; c.lineWidth = size * 0.11; c.strokeText(txt, 0, 0);
        c.fillStyle = U.lg(c, 0, -size * 0.45, 0, size * 0.45, [[0, U.lightC(col, 0.55)], [0.5, col], [1, U.darkC(col, 0.25)]]); c.fillText(txt, 0, 0);
        c.restore();
    }
};
})();
