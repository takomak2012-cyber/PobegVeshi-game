/* ВЕЩЬ — движок: утилиты, звук, сохранения, ввод */
'use strict';

window.Utils = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    easeOutBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    easeOutCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    easeInOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    hexToRgb: function (h) {
        h = h.replace('#', '');
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    },
    /* Строки 'rgba(...)' строятся в кадре десятки раз (частицы, свечение,
       градиенты). Кэшируем: одинаковые цвет+альфа встречаются постоянно. */
    rgba: function (h, a) {
        var key = h + '|' + a;
        var cache = Utils._rgba || (Utils._rgba = { n: 0 });
        var v = cache[key];
        if (v !== undefined) return v;
        var c = Utils.hexToRgb(h);
        v = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
        if (cache.n > 400) { Utils._rgba = cache = { n: 0 }; }
        cache[key] = v; cache.n++;
        return v;
    },
    mix: function (h1, h2, t) {
        var a = Utils.hexToRgb(h1), b = Utils.hexToRgb(h2);
        var r = Math.round(a[0] + (b[0] - a[0]) * t), g = Math.round(a[1] + (b[1] - a[1]) * t), bl = Math.round(a[2] + (b[2] - a[2]) * t);
        return 'rgb(' + r + ',' + g + ',' + bl + ')';
    },
    /* число -> строка с русскими окончаниями: plural(5,'монета','монеты','монет') */
    plural: function (n, one, few, many) {
        var m10 = n % 10, m100 = n % 100;
        if (m10 === 1 && m100 !== 11) return one;
        if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
        return many;
    },
    formatTime: function (t, lang) {
        if (!t || t <= 0) return '—';
        var m = Math.floor(t / 60), s = Math.floor(t % 60), en = lang === 'en';
        return m > 0 ? m + (en ? ' min ' : ' мин ') + s + (en ? ' s' : ' с') : s + (en ? ' s' : ' с');
    }
};

/* ============================ ЗВУК ============================ */
/* Стили музыки по темам уровня. Каждый стиль задаёт:
   kick/snare/hat — 16 шагов ударных (1 = удар на этом шаге),
   bass/mel — 4 такта по 8 (бас) / 16 (мелодия) шагов,
   deg — ступени лада для мелодии, scale — интервалы лада (полутоны от тоники),
   root — тоника, громкости и фильтры. Так каждая тема звучит по-своему. */
var P = function (s) { return s.split('').map(function (c) { return c === 'x' ? 1 : 0; }); };
var MUSIC_STYLES = {
    default: {
        kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('..x...x...x...x.'),
        bass: [[0, 0, 1, 1, 0, 0, 2, 1], [0, 1, 1, 2, 0, 1, 3, 2], [0, 0, 2, 1, 0, 0, 3, 1], [1, 1, 0, 2, 1, 1, 3, 0]],
        mel: [[0, 3, 6, 8, 10, 12, 14], [0, 2, 4, 7, 8, 11, 14], [0, 3, 4, 8, 10, 12, 15], [2, 4, 6, 8, 11, 12, 14]],
        deg: [0, 2, 4, 5, 7, 5, 4, 2], scale: [0, 2, 4, 5, 7, 9, 11], root: 220, pad: 1,
        bt: 'triangle', lead: 'sine', bassVol: 0.26, bassGhost: 0.05, bassLp: 900, melVol: 0.085, melGhost: 0.025, melLp: 3200,
        padVol: 0.05, snareVol: 0.16, hatVol: 0.05
    },
    /* лёд: тонкое тиканье, высокий блеск, без низких ударов */
    ice: {
        kick: P('x.......x.......'), snare: P('....x.......x...'), hat: P('..x..x..x..x..x.'),
        bass: [[0, 0, 2, 0, 1, 0, 2, 0], [0, 2, 0, 2, 0, 1, 0, 2], [0, 0, 2, 0, 1, 0, 2, 0], [2, 0, 1, 0, 2, 0, 1, 0]],
        mel: [[0, 4, 8, 12, 8, 4], [0, 4, 8, 12, 15, 12], [0, 4, 8, 12, 8, 4], [4, 8, 12, 15, 12, 8]],
        deg: [0, 2, 4, 6, 4, 2, 6, 4], scale: [0, 2, 4, 7, 9, 12, 14, 16], root: 261.6, pad: 1,
        bt: 'sine', lead: 'sine', bassVol: 0.2, bassGhost: 0.06, bassLp: 1400, melVol: 0.07, melGhost: 0.03, melLp: 5200,
        padVol: 0.06, snareVol: 0.08, hatVol: 0.045
    },
    /* лава: тяжёлый металл, низкие удары, минор */
    lava: {
        kick: P('x...x.x.x...x.x.'), snare: P('....x.......x..x'), hat: P('x.x.x.x.x.x.x.x.'),
        bass: [[0, 0, 0, 1, 0, 0, 1, 1], [0, 1, 0, 1, 0, 1, 2, 1], [0, 0, 0, 1, 0, 0, 2, 1], [1, 1, 0, 1, 1, 1, 3, 0]],
        mel: [[0, 3, 6, 7, 6, 3], [0, 3, 7, 10, 7, 3], [0, 3, 6, 7, 6, 3], [3, 6, 7, 10, 7, 6]],
        deg: [0, 1, 3, 4, 5, 4, 3, 1], scale: [0, 2, 3, 5, 7, 8, 10], root: 196, pad: 1,
        bt: 'sawtooth', lead: 'sawtooth', bassVol: 0.3, bassGhost: 0.03, bassLp: 700, melVol: 0.075, melGhost: 0.02, melLp: 2600,
        padVol: 0.045, snareVol: 0.2, hatVol: 0.06
    },
    /* космос: нет ударных, дрон и пад — «бесконечность» */
    space: {
        kick: P('x...............'), snare: P('................'), hat: P('......x.........'),
        bass: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]],
        mel: [[0, 6, 12, 6], [0, 6, 12, 6], [0, 6, 12, 6], [0, 6, 12, 6]],
        deg: [0, 5, 7, 12, 7, 5], scale: [0, 2, 5, 7, 9, 12, 14, 17], root: 220, pad: 1,
        bt: 'sine', lead: 'sine', bassVol: 0.16, bassGhost: 0.04, bassLp: 500, melVol: 0.07, melGhost: 0.03, melLp: 4200,
        padVol: 0.07, snareVol: 0, hatVol: 0.03
    },
    /* пещера: редкие эхо-удары, пустое пространство */
    cave: {
        kick: P('x.......x...x...'), snare: P('........x.......'), hat: P('............x...'),
        bass: [[0, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0]],
        mel: [[0, 5, 8, 5], [0, 5, 8, 10], [0, 5, 8, 5], [5, 8, 10, 8]],
        deg: [0, 3, 5, 6, 8, 5, 3, 0], scale: [0, 2, 3, 5, 8, 10], root: 174.6, pad: 1,
        bt: 'sine', lead: 'sine', bassVol: 0.18, bassGhost: 0.04, bassLp: 600, melVol: 0.06, melGhost: 0.02, melLp: 2400,
        padVol: 0.05, snareVol: 0.1, hatVol: 0.03
    },
    /* лес: мягкий фолк, плавное движение */
    forest: {
        kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('..x...x...x...x.'),
        bass: [[0, 0, 1, 0, 0, 1, 0, 0], [0, 1, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 1, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0]],
        mel: [[0, 2, 4, 7, 9, 7], [0, 2, 5, 7, 9, 12], [0, 2, 4, 7, 9, 7], [7, 9, 7, 5, 4, 2]],
        deg: [0, 2, 4, 5, 4, 2, 7, 5], scale: [0, 2, 4, 5, 7, 9, 10], root: 196, pad: 1,
        bt: 'triangle', lead: 'triangle', bassVol: 0.22, bassGhost: 0.05, bassLp: 800, melVol: 0.075, melGhost: 0.03, melLp: 3400,
        padVol: 0.055, snareVol: 0.1, hatVol: 0.04
    },
    /* техно/кибер: кислотный бас, быстрые шестнадцатые */
    cyber: {
        kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('x.x.x.x.x.x.x.xx'),
        bass: [[0, 1, 0, 1, 2, 1, 0, 1], [0, 1, 2, 1, 3, 2, 1, 0], [0, 1, 0, 1, 2, 1, 0, 1], [1, 0, 1, 2, 1, 0, 3, 0]],
        mel: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 5, 7, 9, 11, 13, 15], [0, 2, 4, 6, 8, 10, 12, 14]],
        deg: [0, 1, 2, 4, 5, 4, 2, 1], scale: [0, 3, 5, 6, 7, 10], root: 220, pad: 0,
        bt: 'sawtooth', lead: 'sawtooth', bassVol: 0.24, bassGhost: 0.06, bassLp: 1600, melVol: 0.06, melGhost: 0.02, melLp: 4000,
        padVol: 0, snareVol: 0.18, hatVol: 0.06
    },
    /* город/замок: маршевая, торжественная мажорная */
    castle: {
        kick: P('x.......x...x...'), snare: P('....x.......x...'), hat: P('x...x...x...x...'),
        bass: [[0, 0, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0, 2, 0], [0, 0, 0, 0, 1, 0, 0, 0], [0, 1, 0, 2, 0, 1, 0, 0]],
        mel: [[0, 4, 7, 11, 12, 11], [0, 4, 7, 12, 11, 7], [0, 4, 7, 11, 9, 7], [4, 7, 9, 12, 11, 9]],
        deg: [0, 2, 4, 5, 7, 9, 7, 4], scale: [0, 2, 4, 5, 7, 9, 11], root: 261.6, pad: 1,
        bt: 'triangle', lead: 'triangle', bassVol: 0.24, bassGhost: 0.05, bassLp: 850, melVol: 0.08, melGhost: 0.03, melLp: 3600,
        padVol: 0.06, snareVol: 0.14, hatVol: 0.045
    },
    /* аква/коралл: мягкий «аквариум», плавные хвосты */
    water: {
        kick: P('x.......x.......'), snare: P('....x.......x...'), hat: P('...x.....x.....x'),
        bass: [[0, 0, 0, 1, 0, 0, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0], [0, 0, 0, 1, 0, 0, 1, 0], [0, 1, 0, 0, 1, 0, 0, 0]],
        mel: [[0, 3, 7, 10, 7, 3], [0, 3, 7, 10, 12, 10], [0, 3, 7, 10, 7, 3], [3, 7, 10, 12, 10, 7]],
        deg: [0, 2, 3, 5, 7, 5, 3, 2], scale: [0, 2, 4, 7, 9], root: 233.1, pad: 1,
        bt: 'sine', lead: 'sine', bassVol: 0.2, bassGhost: 0.05, bassLp: 700, melVol: 0.075, melGhost: 0.035, melLp: 3000,
        padVol: 0.07, snareVol: 0.08, hatVol: 0.03
    },
    /* небо/снег: воздушный, лиды вверх */
    sky: {
        kick: P('x...x...x...x...'), snare: P('............x...'), hat: P('..x...x...x...x.'),
        bass: [[0, 0, 1, 0, 0, 1, 0, 0], [0, 1, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 1, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0]],
        mel: [[0, 4, 7, 11, 14, 11], [0, 4, 7, 11, 12, 7], [0, 4, 7, 11, 14, 11], [7, 11, 14, 11, 7, 4]],
        deg: [0, 2, 4, 6, 7, 6, 4, 2], scale: [0, 2, 4, 7, 9, 11, 14], root: 293.7, pad: 1,
        bt: 'sine', lead: 'sine', bassVol: 0.2, bassGhost: 0.06, bassLp: 1200, melVol: 0.07, melGhost: 0.03, melLp: 4800,
        padVol: 0.07, snareVol: 0.09, hatVol: 0.04
    },
    /* сладость/радуга: игривое, быстрые арпеджио */
    candy: {
        kick: P('x...x...x...x.x.'), snare: P('....x.......x...'), hat: P('..x.x.x.x.x.x.x.'),
        bass: [[0, 1, 0, 1, 0, 1, 0, 1], [0, 1, 2, 1, 0, 1, 2, 1], [0, 1, 0, 1, 0, 1, 0, 1], [1, 0, 1, 0, 1, 0, 1, 0]],
        mel: [[0, 2, 4, 6, 8, 6, 4, 2], [0, 2, 4, 6, 8, 10, 8, 6], [0, 2, 4, 6, 8, 6, 4, 2], [6, 4, 2, 0, 2, 4, 6, 8]],
        deg: [0, 1, 2, 3, 4, 5, 6, 7], scale: [0, 2, 4, 6, 7, 9, 11, 12], root: 261.6, pad: 1,
        bt: 'square', lead: 'square', bassVol: 0.22, bassGhost: 0.05, bassLp: 1000, melVol: 0.07, melGhost: 0.03, melLp: 4400,
        padVol: 0.055, snareVol: 0.13, hatVol: 0.055
    }
};

window.Sound = {
    ctx: null, master: null, musicBus: null, sfxBus: null, comp: null,
    musicVol: 0.7, sfxVol: 0.7, suspended: false,
    _timer: null, _next: 0, _step: 0, _bpm: 120, _cfg: null, _noise: null, playing: false,

    init: function () {
        var sd = Save.get();
        if (sd.settings) {
            if (sd.settings.music !== undefined) this.musicVol = sd.settings.music / 100;
            if (sd.settings.sfx !== undefined) this.sfxVol = sd.settings.sfx / 100;
        }
    },

    /* Контекст создаётся только после жеста пользователя (политика автоплея) */
    unlock: function () {
        if (!this.ctx) {
            try {
                var AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
                this.comp = this.ctx.createDynamicsCompressor();
                this.comp.threshold.value = -14; this.comp.knee.value = 24; this.comp.ratio.value = 5;
                this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
                this.master = this.ctx.createGain(); this.master.gain.value = this.suspended ? 0 : 0.9;
                this.musicBus = this.ctx.createGain(); this.sfxBus = this.ctx.createGain();
                this.musicBus.gain.value = this.musicVol; this.sfxBus.gain.value = this.sfxVol;
                this.musicBus.connect(this.master); this.sfxBus.connect(this.master);
                this.master.connect(this.comp); this.comp.connect(this.ctx.destination);
                // буфер белого шума для ударных
                var len = this.ctx.sampleRate * 0.5, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
                for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
                this._noise = buf;
            } catch (e) { this.ctx = null; }
        }
        if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    },
    resume: function () { this.unlock(); },

    /* Полное отключение звука на время рекламы / когда вкладка скрыта */
    setSuspended: function (on) {
        this.suspended = !!on;
        if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.9, this.ctx.currentTime, 0.02);
    },
    setMusicVol: function (v) { this.musicVol = v; if (this.musicBus) this.musicBus.gain.value = v; },
    setSfxVol: function (v) { this.sfxVol = v; if (this.sfxBus) this.sfxBus.gain.value = v; },

    /* одиночная нота с мягкой атакой */
    _note: function (freq, dur, type, vol, delay, bus, opts) {
        if (!this.ctx) return;
        opts = opts || {};
        var t = this.ctx.currentTime + (delay || 0);
        var o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t + dur);
        var atk = opts.attack !== undefined ? opts.attack : 0.006;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        var node = g;
        if (opts.lp) { var f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lp; g.connect(f); node = f; }
        node.connect(bus || this.sfxBus);
        o.start(t); o.stop(t + dur + 0.05);
    },
    _noiseHit: function (dur, vol, delay, hp, bus, lpFreq) {
        if (!this.ctx || !this._noise) return;
        var t = this.ctx.currentTime + (delay || 0);
        var s = this.ctx.createBufferSource(); s.buffer = this._noise;
        var f = this.ctx.createBiquadFilter(); f.type = hp ? 'highpass' : 'lowpass'; f.frequency.value = hp || lpFreq || 1200;
        var g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); g.connect(bus || this.sfxBus);
        s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
    },

    /* --- эффекты --- */
    jump: function () { this._note(420, 0.16, 'sine', 0.22, 0, null, { slideTo: 820 }); this._note(840, 0.08, 'triangle', 0.08, 0.02, null, { slideTo: 1200 }); },
    land: function () { this._note(160, 0.09, 'sine', 0.22, 0, null, { slideTo: 80 }); this._noiseHit(0.05, 0.05, 0, 0, null, 900); },
    spring: function () { this._note(300, 0.22, 'triangle', 0.22, 0, null, { slideTo: 1100 }); this._note(900, 0.12, 'sine', 0.12, 0.05, null, { slideTo: 1500 }); },
    trampoline: function () { this._note(220, 0.3, 'triangle', 0.24, 0, null, { slideTo: 1400 }); this._note(700, 0.16, 'sine', 0.14, 0.06, null, { slideTo: 1800 }); },
    coin: function (n) {
        var f = 880 * Math.pow(1.0595, Math.min(n || 0, 12));
        this._note(f, 0.09, 'sine', 0.2, 0); this._note(f * 1.5, 0.16, 'sine', 0.16, 0.05);
    },
    orb: function () { this._note(600, 0.12, 'sine', 0.22, 0, null, { slideTo: 1500 }); this._note(1200, 0.2, 'triangle', 0.12, 0.05); this._note(1800, 0.2, 'sine', 0.08, 0.1); },
    chest: function () { [523, 659, 784, 1047].forEach(function (f, i) { Sound._note(f, 0.18, 'triangle', 0.16, i * 0.06); }); },
    relic: function () { [784, 988, 1175, 1568, 1976].forEach(function (f, i) { Sound._note(f, 0.3, 'sine', 0.15, i * 0.055); }); this._noiseHit(0.3, 0.03, 0.1, 3000); },
    portal: function () { this._note(200, 0.5, 'sawtooth', 0.1, 0, null, { slideTo: 1600, lp: 2400 }); this._note(400, 0.5, 'sine', 0.14, 0.05, null, { slideTo: 2000 }); },
    rewind: function () { this._note(1200, 0.5, 'sawtooth', 0.09, 0, null, { slideTo: 200, lp: 2000 }); this._noiseHit(0.4, 0.06, 0, 2000); },
    checkpoint: function () { this._note(660, 0.12, 'triangle', 0.18, 0); this._note(990, 0.2, 'triangle', 0.18, 0.08); },
    die: function () {
        this._note(420, 0.5, 'sawtooth', 0.2, 0, null, { slideTo: 60, lp: 1800 });
        this._noiseHit(0.25, 0.14, 0, 0, null, 1500);
        this._note(90, 0.4, 'sine', 0.3, 0.02, null, { slideTo: 40 });
    },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { Sound._note(f, 0.32, 'triangle', 0.2, i * 0.11); Sound._note(f * 2, 0.24, 'sine', 0.06, i * 0.11); }); },
    star: function (i) { this._note(784 * Math.pow(1.26, i || 0), 0.3, 'triangle', 0.2, 0); this._note(1568 * Math.pow(1.26, i || 0), 0.25, 'sine', 0.08, 0.04); },
    click: function () { this._note(700, 0.05, 'sine', 0.12, 0, null, { slideTo: 500 }); },
    hover: function () { this._note(1100, 0.03, 'sine', 0.04, 0); },

    /* --- музыка: 16-шаговый секвенсор, привязан к часам AudioContext.
       Стиль (тема уровня) задаёт ударные, рисунок баса/мелодии и звуковую палитру,
       чтобы каждая тема звучала по-своему (лёд — тиканье, лава — металл, космос — дрон). */
    startMusic: function (bpm, cfg) {
        this.stopMusic();
        if (!this.ctx) return;
        this._bpm = bpm; this._cfg = cfg || { bass: [110, 110, 130, 130], melody: [440, 523, 440, 392], pad: [110, 165, 220], lead: 'sine', bt: 'sine', style: 'default' };
        this._style = MUSIC_STYLES[this._cfg.style] || MUSIC_STYLES.default;
        this._step = 0; this._next = this.ctx.currentTime + 0.06; this.playing = true;
        var self = this;
        this._timer = setInterval(function () { self._pump(); }, 40);
        this._pump();
    },
    stopMusic: function () {
        this.playing = false;
        if (this._timer) { clearInterval(this._timer); this._timer = null; }
    },
    _pump: function () {
        if (!this.ctx || !this.playing) return;
        var sixteenth = 60 / this._bpm / 4;
        while (this._next < this.ctx.currentTime + 0.3) {
            this._scheduleStep(this._step, this._next - this.ctx.currentTime, sixteenth);
            this._next += sixteenth; this._step++;
        }
    },
    /* нота из лада: deg — ступень, root — тоника (например ля 220 Гц) */
    _scaleNote: function (root, deg, scale) {
        var n = scale.length, oct = Math.floor(deg / n), i = deg % n;
        return root * Math.pow(2, oct + scale[i] / 12);
    },
    _scheduleStep: function (step, delay, sx) {
        var c = this._cfg, s = step % 16, bar = Math.floor(step / 16) % 4, bus = this.musicBus;
        var st = this._style || MUSIC_STYLES.default;
        if (delay < 0) delay = 0;
        // ---- ударные по стилю
        if (st.kick[s]) this._note(150, 0.16, 'sine', 0.4, delay, bus, { slideTo: 42, attack: 0.002 });
        if (st.snare[s]) { this._noiseHit(0.12, st.snareVol, delay, 1800, bus); this._note(190, 0.1, 'triangle', 0.12, delay, bus, { slideTo: 120 }); }
        if (st.hat[s]) this._noiseHit(0.05, st.hatVol, delay, 7000, bus);
        // ---- бас (восьмые, рисунок по стилю и такту)
        var bassPat = st.bass[bar];
        if (s % 2 === 0) {
            var bn = c.bass[bassPat[(s / 2) % bassPat.length] % c.bass.length];
            this._note(bn, sx * 1.8, c.bt || st.bt, st.bassVol, delay, bus, { lp: st.bassLp });
            this._note(bn * 2, sx * 0.9, 'triangle', st.bassGhost, delay, bus);
        }
        // ---- мелодия (шаги лада)
        var leadPat = st.mel[bar];
        if (leadPat.indexOf(s) >= 0) {
            var deg = st.deg[(leadPat.indexOf(s) + bar * 3) % st.deg.length];
            var mel = this._scaleNote(st.root, deg, st.scale);
            this._note(mel, sx * 2.2, c.lead || st.lead, st.melVol, delay, bus, { lp: st.melLp });
            this._note(mel * 2, sx * 1.2, 'sine', st.melGhost, delay, bus);
        }
        // ---- пэд
        if (s === 0 && st.pad) {
            for (var i = 0; i < c.pad.length; i++) {
                this._note(c.pad[i], sx * 15, 'sine', st.padVol, delay, bus, { attack: 0.18, lp: 1400 });
                this._note(c.pad[i] * 1.5, sx * 14, 'sine', st.padVol * 0.44, delay, bus, { attack: 0.25 });
            }
        }
    }
};

/* ========================== СОХРАНЕНИЯ ========================== */
window.Save = {
    KEY: 'butch_save', data: null, _cloudTimer: null,

    defaults: function () {
        return {
            unlockedLevels: [0], bestProgress: {}, stars: {}, totalStars: 0,
            totalCoins: 0, totalEarned: 0, secretCoins: {}, coins: {},
            selectedSkin: 'default', unlockedSkins: ['default'],
            achievements: [], totalAttempts: 0, totalJumps: 0, totalDeaths: 0,
            practiceMode: false, playerName: 'Игрок', bestCombo: 0, totalPlayTime: 0,
            leaderboard: {}, dailyPick: null, portalsFound: 0, _adDoneFor: 0, hintsSeen: {}, bestRun: {}, seenCut: [], dailyDone: 0, dailyStreak: 0, lastLevel: 0, _rsyaCount: 0,
            deathsByLevel: {}, assist: 0, assistSuggested: 0, perfect: {}, dailyTasks: {}, endlessBest: 0,
            /* лесные уровни (1.45): пройдены / пройдены без единой смерти.
               Ключ — постоянный номер уровня (sid), как у остальных карт. */
            forestDone: {}, forestClean: {},
            up: {}, contractsDone: 0, weekState: null, weekStreak: 0, seasons: {}, relicChargesUsed: 0, contract: null, contractPick: 0, contractWeek: 0, jumpKey: 'Space', pauseKey: 'Escape', _v: 1, _updated: 0, _lvlSid: 0, _lvlN: 0,
            settings: { music: 70, sfx: 70, premium: 1, assist: 0 }
        };
    },
    /* Перевод сохранений на постоянные номера уровней.
       Раньше прогресс хранился по индексу в списке уровней, и удаление башен
       сдвигало все записи: рекорды, звёзды и открытые уровни приписывались
       чужим уровням. Теперь записи привязаны к sid и переживают любые
       изменения списка. Старые ключи переносим один раз. */
    _migrateLevels: function (s) {
        var L = GD.levels;
        if (!L || !L.length) return;
        if (s._lvlSid === GD.SID_MAP) return;
        var MAPS = ['bestProgress', 'stars', 'secretCoins', 'leaderboard', 'bestRun',
            'deathsByLevel', 'perfect', 'cleanLevel', 'bossDone'];
        /* hintsSeen к уровням отношения не имеет: там ключ — режим (run/swim),
           при переносе номеров эти отметки не трогаем */
        /* _lvlN — сколько уровней было в игре, когда сохранение записали.
           Без этой метки старые ключи неотличимы от текущих: и там, и там
           это индекс в списке. Пользователь без неё — версия 1.19 и старше,
           где список уже был из 46 уровней, так что индексы совпадают. */
        var hadN = s._lvlN || 0, shrunk = hadN > L.length;
        /* подстраховка для сохранений 50-уровневой сборки: если ключ вышел
           за пределы нынешнего списка, записи действительно из старого списка */
        if (!shrunk) {
            for (var m = 0; m < MAPS.length && !shrunk; m++) {
                var o = s[MAPS[m]];
                if (!o) continue;
                for (var k in o) { if (parseInt(k, 10) >= L.length) { shrunk = true; break; } }
            }
        }
        var sid = function (key) {
            var i = parseInt(key, 10);
            if (isNaN(i) || i < 0) return null;
            if (!shrunk) return L[i] ? L[i].sid : null;
            /* в старом списке номер уровня шёл подряд, поэтому он известен */
            var oldId = i + 1;
            for (var j = 0; j < L.length; j++) if (L[j].sid === oldId) return L[j].sid;
            return null;
        };
        for (var m2 = 0; m2 < MAPS.length; m2++) {
            var src = s[MAPS[m2]];
            if (!src) continue;
            var dst = {};
            for (var k2 in src) { var v = sid(k2); if (v !== null) dst[v] = src[k2]; }
            s[MAPS[m2]] = dst;
        }
        /* время прохождения хранилось в отдельных ключах bestTime_N */
        var times = {};
        for (var k3 in s) {
            var mm = /^bestTime_(\d+)$/.exec(k3);
            if (!mm) continue;
            var sv = sid(mm[1]);
            if (sv !== null) times['bestTime_' + sv] = s[k3];
            delete s[k3];
        }
        for (var k4 in times) s[k4] = times[k4];
        /* открытые уровни хранили индексы: пересчитываем по sid */
        if (s.unlockedLevels && s.unlockedLevels.length) {
            var un = [], seen = {};
            for (var u = 0; u < s.unlockedLevels.length; u++) {
                var sv2 = sid(s.unlockedLevels[u]);
                if (sv2 === null) continue;
                var ni = -1;
                for (var j2 = 0; j2 < L.length; j2++) if (L[j2].sid === sv2) { ni = j2; break; }
                if (ni < 0 || seen[ni]) continue;
                seen[ni] = 1; un.push(ni);
            }
            un.sort(function (a, b) { return a - b; });
            if (!un.length || un[0] !== 0) un.unshift(0);
            s.unlockedLevels = un;
        }
        s._lvlSid = GD.SID_MAP;
        s._lvlN = L.length;
    },
    _normalize: function (s) {
        var def = this.defaults();
        if (!s || typeof s !== 'object') return def;
        var hadEarned = typeof s.totalEarned === 'number';
        for (var k in def) { if (!(k in s)) s[k] = def[k]; }
        if (!hadEarned) s.totalEarned = s.totalCoins || 0;
        this._migrateLevels(s);
        if (!s.settings) s.settings = def.settings;
        if (s.unlockedLevels.indexOf(0) < 0) s.unlockedLevels.unshift(0);
        if (s.unlockedSkins.indexOf('default') < 0) s.unlockedSkins.unshift('default');
        // выбранный скин должен существовать и быть открыт
        var ok = false;
        for (var i = 0; i < GD.skins.length; i++) if (GD.skins[i].id === s.selectedSkin) ok = true;
        if (!ok || s.unlockedSkins.indexOf(s.selectedSkin) < 0) s.selectedSkin = 'default';
        if (typeof s.playerName !== 'string' || !s.playerName) s.playerName = 'Игрок';
        return s;
    },
    load: function () {
        var s = null;
        try { var raw = localStorage.getItem(this.KEY); if (raw) s = JSON.parse(raw); } catch (e) { s = null; }
        this.data = this._normalize(s);
        return this.data;
    },
    get: function () { return this.data || this.load(); },
    commit: function () {
        var d = this.get();
        d._updated = Date.now();
        try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) {}
        var self = this;
        if (window.YSDK && YSDK.hasPlayer()) {
            clearTimeout(this._cloudTimer);
            this._cloudTimer = setTimeout(function () { YSDK.saveCloud(self.data); }, 1500);
        }
    },
    /* Слияние с облачным сохранением Яндекса: побеждает более свежее */
    mergeCloud: function (cloud) {
        if (!cloud || typeof cloud !== 'object') return false;
        var local = this.get();
        if ((cloud._updated || 0) > (local._updated || 0)) {
            this.data = this._normalize(cloud);
            try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
            return true;
        }
        return false;
    },
    totalStars: function () { var t = 0, s = this.get().stars; for (var k in s) t += s[k]; return t; },
    totalEarned: function () { return this.get().totalEarned || 0; },
    /* Отдача от реликвий. Раньше самоцвет был просто счётчиком: игрок их
       собирал и ничего не получал. Теперь каждая найденная реликвия даёт
       постоянный бонус, а каждые 10 — дополнительный щит (бесплатное
       воскрешение без рекламы). */
    relicCount: function () {
        var s = this.get(), n = 0;
        for (var k in s.secretCoins) if (s.secretCoins[k]) n++;
        return n;
    },
    /* +1% к монетам за каждую реликвию, максимум +25% */
    relicCoinPct: function () {
        return Math.min(25, this.relicCount());
    },
    /* щиты: каждые 10 реликвий дают одно бесплатное воскрешение */
    relicCharges: function () {
        return Math.floor(this.relicCount() / 10);
    },
    /* потратить щит */
    useRelicCharge: function () {
        var used = this.get().relicChargesUsed || 0;
        if (used >= this.relicCharges()) return false;
        this.get().relicChargesUsed = used + 1;
        return true;
    },
    /* сколько щитов осталось (для кнопки воскрешения) */
    relicChargesLeft: function () {
        var used = this.get().relicChargesUsed || 0;
        return Math.max(0, this.relicCharges() - used);
    },
    completedCount: function () { return Object.keys(this.get().bestProgress).length; },
    /* только базовые уровни, без новогодних: для условий «пройдите N уровней».
       completedCount() считает и сезонные sid 81-90, из-за чего «все уровни»
       открывались без прохождения базовых. */
    baseCompletedCount: function () {
        var bp = this.get().bestProgress || {}, n = 0;
        for (var i = 0; i < GD.levels.length; i++) {
            var lv = GD.levels[i];
            if (lv.ny) continue;
            var sid = lv.sid !== undefined ? lv.sid : (i + 1);
            if (bp[sid] !== undefined) n++;
        }
        return n;
    },
    /* число идеальных прохождений (3 звезды = собраны все монеты) */
    perfectCount: function () { var p = this.get().perfect || {}, t = 0; for (var k in p) if (p[k]) t++; return t; },

    /* сколько уровней пройдено без смертей */
    cleanCount: function () { var c = this.get().cleanLevel || {}, t = 0; for (var k in c) if (c[k]) t++; return t; },
    /* ЛЕСНЫЕ УРОВНИ 1.45 (миры 5 и 6, sid 61..80): сколько пройдено и
       сколько пройдено НИ РАЗУ без смерти. Второй счётчик честный: он
       смотрит общую статистику смертей на уровне, а не последнюю попытку.
       Раньше «чистое прохождение» считалось по runDeaths, который
       обнуляется при перезапуске уровня, - и условие скина выполнялось
       простым «дойти до конца с последней попытки». */
    forestCount: function () { var f = this.get().forestDone || {}, t = 0; for (var k in f) if (f[k]) t++; return t; },
    forestCleanCount: function () { var f = this.get().forestClean || {}, t = 0; for (var k in f) if (f[k]) t++; return t; },
    /* сколько боссов побеждено */
    bossCount: function () { var b = this.get().bossDone || {}, t = 0; for (var k in b) if (b[k]) t++; return t; },
    /* набор скинов закрыт, если открыты ВСЕ его скины */
    setComplete: function (set) {
        var d = this.get();
        if (!set || !set.skins) return false;
        for (var i = 0; i < set.skins.length; i++) if (d.unlockedSkins.indexOf(set.skins[i]) < 0) return false;
        return true;
    },
    completeSetCount: function () {
        var sets = GD.skinSets || [], n = 0;
        for (var i = 0; i < sets.length; i++) if (this.setComplete(sets[i])) n++;
        return n;
    },
    /* суммарный процент монет за закрытые наборы (5 наборов = +25%) */
    setCoinPct: function () {
        var sets = GD.skinSets || [], pct = 0;
        for (var i = 0; i < sets.length; i++) if (this.setComplete(sets[i])) pct += (sets[i].pct || 0);
        return pct;
    },

    /* Открытие скинов по достижению условий. Возвращает список новых. */
    checkSkinUnlocks: function () {
        var d = this.get(), fresh = [];
        var stars = this.totalStars(), done = this.baseCompletedCount();
        var baseN = GD.levels.filter(function (l) { return !l.ny; }).length;
        for (var i = 0; i < GD.skins.length; i++) {
            var sk = GD.skins[i];
            if (d.unlockedSkins.indexOf(sk.id) >= 0) continue;
            var u = sk.unlock, ok = false;
            if (!u) ok = true;
            else if (u.type === 'stars') ok = stars >= u.val;
            else if (u.type === 'totalCoins') ok = (d.totalEarned || 0) >= u.val;
            else if (u.type === 'levels') ok = done >= u.val;
            else if (u.type === 'allLevels') ok = done >= baseN;
            /* Пиксельный скин открывается за 5 порталов. Этот тип условия
               здесь отсутствовал, и скин не открывался НИКОГДА: сколько
               порталов ни найди, checkSkinUnlocks его не считал. Тип
               «portals» знали только достижения (Game.checkAch). */
            else if (u.type === 'portals') ok = (d.portalsFound || 0) >= u.val;
            /* условия особых скинов 1.44: они требуют того, что нельзя
               нафармить за один вечер — идеальные прохождения, чистые
               прохождения, боссы, рекорд «Прорыва» и закрытые наборы */
            else if (u.type === 'perfect') ok = this.perfectCount() >= u.val;
            else if (u.type === 'clean') ok = this.cleanCount() >= u.val;
            else if (u.type === 'bosses') ok = this.bossCount() >= u.val;
            else if (u.type === 'endless') ok = (d.endlessBest || 0) >= u.val;
            else if (u.type === 'sets') ok = this.completeSetCount() >= u.val;
            /* Условия 1.46 для особых скинов. Старые три (sets 5, perfect 20/40,
               clean 15) для ветерана выполнялись уже имевшимся прогрессом:
               наборы собраны из СТАРЫХ скинов, «3 звезды» засчитывались за
               20-26% монет из-за бонусов, а «чистый уровень» обнулялся при
               перезапуске. Теперь условия требуют НОВОГО контента 1.45 —
               лесов (миры 5 и 6, sid 61..80) — который у ветерана ещё не
               пройден, и считаются честно. */
            else if (u.type === 'forestLevels') ok = this.forestCount() >= u.val;
            else if (u.type === 'forestClean') ok = this.forestCleanCount() >= u.val;
            /* «buy» — покупка в магазине скинов, здесь не открывается */
            else if (u.type === 'buy') ok = false;
            if (ok) { d.unlockedSkins.push(sk.id); fresh.push(sk); }
        }
        return fresh;
    }
};

/* ============================= ВВОД ============================= */
window.Input = {
    jumpPressed: false, jumpJust: false, crouch: false, dive: false,
    consumeJump: function () { if (this.jumpJust) { this.jumpJust = false; return true; } return false; },
    endFrame: function () { this.jumpJust = false; },
    press: function () { this.jumpJust = true; this.jumpPressed = true; },
    release: function () { this.jumpPressed = false; },
    /* Ныряние: свайп вниз. Живёт отдельно от прыжка, чтобы отпускание
       пальца после прыжка не отменяло ныряние и наоборот. */
    setDive: function (v) { this.dive = !!v; },
    reset: function () { this.jumpJust = false; this.jumpPressed = false; this.crouch = false; this.dive = false; }
};
