/* ВЕЩЬ — первый уровень как интерактивное обучение.
   Модерация VK (п. 4.1.6.4) попросила не текстовую инструкцию, а обучение
   через геймплей: сначала площадка без препятствий, затем один шип, узкая
   яма и широкая яма, которую надо перелететь с удержанием прыжка.
   Уровень 1 заменяется целиком, поэтому все остальные уровни и их номера
   (sid) не меняются. */
(function () {
    'use strict';
    if (!window.GD || !window.Game || !window.Render || !window.UI || !window.Input) return;
    var G = window.GD, Game = window.Game, Input = window.Input, Render = window.Render;
    var base = G.levels && G.levels[0];
    if (!base) return;

    /* Пикабу: обучение короче — все пять уроков остались, но пустые
       пробежки между ними сжаты. Забег ~12 с вместо ~17 с. */
    var LEN = 2550, FLOOR = 340, SPEED = 205;

    /* Ровный пол: без уклона, чтобы первый прыжок читался с первого раза. */
    var terrain = [], x;
    for (x = 0; x <= LEN; x += 40) terrain.push([x, FLOOR]);
    if (terrain[terrain.length - 1][0] < LEN) terrain.push([LEN, FLOOR]);

    /* Монеты ведут по траектории прыжка: над шипом, над ямами и на финише. */
    var coins = [], i;
    for (i = 0; i < 7; i++) coins.push({ x: 150 + i * 48, y: -58 });
    for (i = 0; i < 5; i++) coins.push({ x: 570 + i * 36, y: -72 - Math.sin(i / 4 * Math.PI) * 42 });
    for (i = 0; i < 5; i++) coins.push({ x: 1075 + i * 36, y: -72 - Math.sin(i / 4 * Math.PI) * 38 });
    for (i = 0; i < 4; i++) coins.push({ x: 1370 + i * 52, y: -62 });
    for (i = 0; i < 7; i++) coins.push({ x: 1745 + i * 40, y: -82 - Math.sin(i / 6 * Math.PI) * 52 });
    for (i = 0; i < 4; i++) coins.push({ x: 2230 + i * 58, y: -60 });

    var objects = [
        { t: 's', x: 640, y: 0 },              // один шип — первый экзамен
        { t: 'g', x: 1120, w: 130 },           // узкая яма
        { t: 'g', x: 1800, w: 220 }            // широкая: только с удержанием
    ];

    G.levels[0] = {
        id: 1, sid: base.sid, tut: 1,
        name: 'Первые шаги', name_en: 'First Steps',
        world: base.world || 0, theme: base.theme || 'meadow',
        mode: 'run', d: 0.2, diff: 1,
        speed: SPEED, bpm: 100, length: LEN,
        pal: base.pal, music: base.music,
        objects: objects, coins: coins, spd: [[0, SPEED]],
        secret: null, terrain: terrain,
        cutscene: [
            'Я — Вещь. Белая перчатка, которая умеет бегать.',
            'Фокусник уснул. Выберись из особняка — впереди свобода!'
        ],
        cutscene_en: [
            "I'm Thing. A white glove that can run.",
            'The Magician is asleep. Escape the manor — freedom awaits!'
        ],
        styleIdx: base.styleIdx, bg: base.bg, thumb: base.thumb
    };

    var T = window.Tutorial = {
        started: false, replay: false, jumped: false, done: false, t: 0,

        active: function () {
            return !!(Game.level && Game.level.tut && !Game.headless);
        },

        init: function () {
            var sd = {};
            try { sd = Save.get() || {}; } catch (e) { }
            this.replay = !!sd.tutorialDone;
            this.started = this.replay;
            this.jumped = false;
            this.done = false;
            this.t = 0;
        },

        begin: function () {
            if (this.started) return;
            this.started = true;
            this.t = 0;
        },

        hint: function () {
            if (!this.started) return 'start';
            if (this.replay) return '';
            if (!this.jumped) return 'jump';
            var x = Game.scrollX;
            if (x < 500) return 'hold';
            if (x < 860) return 'spike';
            if (x < 1400) return 'gap';
            if (x < 2080) return 'wide';
            if (x < 2320) return 'run';
            return 'finish';
        },

        /* Мягкий респавн: без экрана поражения и без потери монет. */
        respawn: function (g) {
            var cps = [380, 985, 1590], cp = 0, i;
            for (i = 0; i < cps.length; i++) if (g.scrollX >= cps[i] - 30) cp = cps[i];
            var p = g.player;
            p.dead = false; p.vy = 0; p.jbuf = 0; p.coyote = 0; p.sq = 0;
            p.tilt = 0; p.grounded = true; p.airT = 0; p.landT = 0;
            p.jumpT = 0; p.driftT = 0;
            g.scrollX = cp; g.lastCP = cp; g.progress = cp / g.level.length;
            p.x = G.PLAYER_X; p.y = g.terrainAt(cp); g._lastGY = p.y;
            g.deadTimer = 0; g.timeScale = 1; g.slowT = 0;
            g.shake = 0; g.freezeT = 0; g.invT = 1.6; g.camY = 0;
            try { Sound.checkpoint(); } catch (e) { }
            try { g.floater(p.x, p.y - 80, I18n.lang === 'en' ? 'Try again!' : 'Ещё раз!', '#7dfbff'); } catch (e) { }
            return true;
        },

        draw: function (c, g) {
            if (g.noHud || g.state !== 'playing' || this.replay) return;
            var key = this.hint();
            if (!key) return;
            var en = window.I18n && I18n.lang === 'en';
            var map = {
                start: en ? ['Tap to run', 'Space, click or tap'] : ['Нажми, чтобы бежать', 'Пробел, клик или касание'],
                jump: en ? ['Jump', 'Space / tap'] : ['Прыжок', 'Пробел / тап'],
                hold: en ? ['Hold to jump higher', 'Release to land'] : ['Удерживай — прыжок выше', 'Отпусти, чтобы приземлиться'],
                spike: en ? ['Spikes!', 'Jump over'] : ['Шипы!', 'Перепрыгни'],
                gap: en ? ['Gap', 'Jump across'] : ['Яма', 'Прыгай через ямы'],
                wide: en ? ['Wide gap', 'Hold the jump'] : ['Широкая яма', 'Удерживай прыжок'],
                run: en ? ['Collect coins', 'Spend them in the workshop'] : ['Собирай монеты', 'Они пригодятся в мастерской'],
                finish: en ? ['Finish!', 'Reach the arch'] : ['Финиш!', 'Доберись до арки']
            };
            var t = map[key], W = g.W || 800, H = g.H || 450;
            var bw = key === 'start' ? 360 : 410, bh = 54, bx = (W - bw) / 2, by = H - 86;
            c.save();
            c.fillStyle = 'rgba(0,0,0,0.30)';
            this.rr(c, bx + 1, by + 3, bw, bh, 14); c.fill();
            this.rr(c, bx, by, bw, bh, 14);
            c.fillStyle = 'rgba(24,14,44,0.88)'; c.fill();
            c.lineWidth = 2.2; c.strokeStyle = 'rgba(255,214,90,0.82)'; c.stroke();
            c.textAlign = 'center'; c.textBaseline = 'middle';
            c.font = '800 15px system-ui, -apple-system, "Segoe UI", sans-serif';
            c.fillStyle = '#fff6d8'; c.fillText(t[0], W / 2, by + 21);
            c.font = '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif';
            c.fillStyle = 'rgba(255,240,200,0.74)'; c.fillText(t[1], W / 2, by + 39);
            c.restore();
        },

        rr: function (c, x, y, w, h, r) {
            r = Math.min(r, w / 2, h / 2);
            c.beginPath();
            c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
            c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r);
            c.arcTo(x, y, x + w, y, r); c.closePath();
        }
    };

    /* ---------- хуки движка ---------- */
    var loadLevel = Game.loadLevel;
    Game.loadLevel = function () {
        var r = loadLevel.apply(this, arguments);
        if (this.level && this.level.tut) {
            T.init();
            if (!T.replay) this.countdownTotal = this.countdownTimer = 0.6;
        }
        return r;
    };

    var press = Input.press;
    Input.press = function () {
        if (T.active() && !T.started && Game.state !== 'dead') T.begin();
        return press.apply(this, arguments);
    };

    var step = Game.step;
    Game.step = function (h) {
        if (T.active()) {
            if (!T.started) return;
            T.t += h;
        }
        return step.apply(this, arguments);
    };

    var onJump = Game.onJump;
    Game.onJump = function () {
        if (T.active() && !T.replay) T.jumped = true;
        return onJump.apply(this, arguments);
    };

    var die = Game.die;
    Game.die = function (cause) {
        if (T.active() && !T.replay && !T.done && this.finishT < 0 && T.respawn(this)) return;
        return die.apply(this, arguments);
    };

    var complete = Game.onLevelComplete;
    Game.onLevelComplete = function () {
        var r = complete.apply(this, arguments);
        if (this.level && this.level.tut) {
            T.done = true;
            try {
                var sd = Save.get();
                sd.tutorialDone = 1;
                if (sd.unlockedLevels && sd.unlockedLevels.indexOf(1) < 0) sd.unlockedLevels.push(1);
                Save.commit();
            } catch (e) { }
        }
        return r;
    };

    var hud = Render.drawHUD;
    Render.drawHUD = function (c, g, lv) {
        hud.apply(this, arguments);
        if (T.active()) T.draw(c, g);
    };
})();
