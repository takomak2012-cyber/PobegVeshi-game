/* ============================================================================
   «ПРОРЫВ» — бесконечный режим сложности «Безумие» (1.44)

   Уровень не лежит в данных: он собирается на лету из кусков всех миров,
   скорость растёт, смерть = результат в метрах. Уровень добавляется в
   GD.levels временно (чтобы работали спрайты и физика), поэтому все
   счётчики прогресса его не видят: он помечен endless и удаляется при
   выходе/смерти.
   ============================================================================ */
(function () {
    var G = (typeof window !== 'undefined' && window.GD) ? window.GD : (typeof GD !== 'undefined' ? GD : null);
    if (!G) return;

    function rng(seed) {
        var a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            var t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function rint(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }

    var Endless = window.Endless = {
        _idx: null,
        LENGTH: 60000,

        /* расстояние в метрах: 10 px = 1 м */
        dist: function () { return Math.max(0, Math.floor((Game.scrollX || 0) / 10)); },
        best: function () { var sd = window.Save && Save.get(); return (sd && sd.endlessBest) || 0; },

        build: function (seed) {
            var r = rng(seed || 1), L = this.LENGTH, GY = 340;
            var terrain = [];
            for (var tx = 0; tx <= L; tx += 40) {
                var ty = GY + Math.sin(tx / 760 + 0.7) * 20 + Math.sin(tx / 310) * 6;
                terrain.push([tx, Math.round(ty)]);
            }
            var objects = [], coins = [], spd = [];
            var speed = 340;
            /* скорость ступенями: каждые 1200 px быстрее, но не больше 860 */
            for (var seg = 0; seg * 1200 < L; seg++) {
                spd.push([seg * 1200, Math.min(860, 340 + seg * 9)]);
            }

            var x = 900, types = ['s', 's', 'th', 'sw', 'mn', 'dr', 'cm', 'lg', 'wl', 'g', 'ps', 'j', 'gr', 'ch', 'ar'];
            while (x < L - 600) {
                var v = Math.min(860, 340 + Math.floor(x / 1200) * 9);
                var gap = 200 + Math.round(v * 0.26) + rint(r, 0, 60);
                var t = types[Math.floor(r() * types.length)];
                var y = 0;
                if (t === 's') {
                    objects.push({ t: 's', x: x });
                    if (r() < 0.28) objects.push({ t: 's', x: x + 56 });
                } else if (t === 'th') {
                    objects.push({ t: 'th', x: x });
                } else if (t === 'sw') {
                    objects.push({ t: 'sw', x: x, r: 20, ampx: 0, ampy: 50, spd: 1.1 + r(), ph: r(), st: 0 });
                } else if (t === 'mn') {
                    objects.push({ t: 'mn', x: x });
                } else if (t === 'dr') {
                    objects.push({ t: 'dr', x: x, y: -120 - rint(r, 0, 40), ampy: 40, spd: 1 + r(), ph: r(), r: 17 });
                } else if (t === 'cm') {
                    objects.push({ t: 'cm', x: x, y: -108 - rint(r, 0, 40), ampy: 42, spd: 1 + r(), ph: r(), phase: true, phaseBeat: 2, duty: 0.55 });
                } else if (t === 'lg') {
                    objects.push({ t: 'lg', x: x, y: -96 - rint(r, 0, 36), ampy: 36, ampx: 24, spd: 1 + r(), ph: r(), phase: true, phaseBeat: 3, duty: 0.6 });
                } else if (t === 'wl') {
                    objects.push({ t: 'wl', x: x, w: 120, spd: 60, st: 0 });
                } else if (t === 'g') {
                    var gwd = rint(r, 80, 140);
                    objects.push({ t: 'g', x: x, w: gwd });
                    x += gwd;
                } else if (t === 'ps') {
                    objects.push({ t: 'ps', x: x, w: 60, rate: 1.4, ph: r() });
                } else if (t === 'ar') {
                    objects.push({ t: 'ar', x: x, h0: 0, per: 1.8, ph: r() });
                } else if (t === 'j') {
                    objects.push({ t: 'j', x: x });
                } else if (t === 'gr') {
                    objects.push({ t: 'gr', x: x });
                } else if (t === 'ch') {
                    objects.push({ t: 'ch', x: x, y: -70 });
                }
                /* монеты дугой над препятствием */
                var n = rint(r, 2, 4);
                for (var c = 0; c < n; c++) {
                    var k = n === 1 ? 0.5 : c / (n - 1);
                    coins.push({ x: Math.round(x + (k - 0.5) * 64), y: Math.round(-48 - Math.sin(k * Math.PI) * 70) });
                }
                x += gap;
            }

            /* ---- МИНИ-БОССЫ: каждые 12 000 px (≈1200 м) плотная волна атак.
               Отдельного спрайта нет: игрок видит «стену» из падающих снарядов
               и фазовых стражей, а после неё — дугу монет как награду. ---- */
            var miniBosses = [];
            for (var mb = 12000; mb < L - 5000; mb += 12000) {
                for (var k = 0; k < 3; k++) {
                    var mx = mb + k * 240;
                    objects.push({ t: 'dr', x: mx, y: -120 - rint(r, 0, 30), ampy: 40, spd: 1.2 + r(), ph: r(), r: 17 });
                    objects.push({ t: 'cm', x: mx + 110, y: -108 - rint(r, 0, 30), ampy: 42, spd: 1.2 + r(), ph: r(), phase: true, phaseBeat: 2, duty: 0.55 });
                }
                objects.push({ t: 'ar', x: mb + 380, h0: 0, per: 1.6, ph: r() });
                for (var c2 = 0; c2 < 6; c2++) {
                    coins.push({ x: Math.round(mb + 480 + c2 * 46), y: Math.round(-52 - Math.sin((c2 / 5) * Math.PI) * 60) });
                }
                miniBosses.push({ x: mb, at: mb / L });
            }

            return {
                id: 0, sid: 999, endless: true,
                name: 'Прорыв', name_en: 'Breakthrough',
                world: 4, theme: 'madness', d: 1, speed: 340, bpm: 168, length: L,
                pal: {
                    top: '#1a0210', hor: '#5a0a2a', ridge: '#2a0418', lip: '#ff4d6a', soil: '#170410',
                    acc: '#ff2c5a', glow: '#ff7a4a', sky: 'storm', fx: 'embers', n: 'Прорыв', bg: 'madness',
                    far: '', mid: '', near: ''
                },
                music: { bass: [82.41, 110, 98, 123.47], melody: [329.63, 392, 493.88, 440, 392, 329.63], pad: [164.81, 196, 246.94], lead: 'sawtooth', bt: 'square', style: 'lava' },
                objects: objects, coins: coins, spd: spd, secret: null, terrain: terrain,
                miniBosses: miniBosses,
                cutscene: [], cutscene_en: [],
                styleIdx: 0
            };
        },

        start: function () {
            this.stop();
            var lv = this.build((Date.now() & 0x7fffffff) >>> 0);
            lv.styleIdx = 0;
            var idx = G.levels.length;
            G.levels.push(lv);
            this._idx = idx;
            try { if (window.Sound) Sound.unlock(); } catch (e) {}
            if (window.UI) { UI.hideOverlays(); UI.show('game'); }
            if (window.Game) {
                Game.loadLevel(idx, { endless: true, countdown: 2.2 });
                Game.start();
            }
            return lv;
        },

        /* убрать временный уровень: вызывается при смерти, выходе в меню и
           перед отрисовкой карты, чтобы он никогда не попал в список */
        stop: function () {
            if (this._idx !== null) {
                var lv = G.levels[this._idx];
                if (lv && lv.endless) G.levels.splice(this._idx, 1);
            }
            this._idx = null;
        },
        cleanup: function () { this.stop(); }
    };
})();
