/* ВЕЩЬ — игровая логика (физика, столкновения, состояния, прогресс).
   Отрисовка вынесена в render.js. Логика не зависит от DOM — её можно гонять ботом. */
(function () {
'use strict';

var STEP = 1 / 120;         // максимальный шаг физики
/* Опасности, за которые засчитывается «чуть не задел» */
var NEAR_HAZ = { th: 1, hc: 1, tc: 1, hd: 1, rs: 1, sg: 1, cg: 1, sh: 1, cm: 1, lg: 1, wl: 1, s: 1, cs: 1, rk: 1, bo: 1, wk: 1, mn: 1, pd: 1, dr: 1, tw: 1, sn: 1, ar: 1, bzf: 1, bzr: 1, lv: 1, fj: 1, blk: 1, ic: 1, sd: 1 };
var NEAR_W = { s: 28, cs: 28, rk: 34, bo: 38, wk: 60, mn: 26, pd: 26, dr: 34, tw: 46, sn: 34, ar: 18, bzf: 30, bzr: 26, lv: 110, fj: 26, blk: 58, ic: 112, sd: 70 };
var FINISH_BACK = 120;      // финиш срабатывает чуть раньше линии, герой пробегает через арку
var WIN_H = 0.85;           // порог для 3 звёзд
var REV_SPEED = 0.85;
var SWIM_TOP = 84, SWIM_UP = -250, SWIM_DOWN = 150;   // границы и скорости плавания
var CAMY_MAX = 260;          // максимальный подъём камеры в обычном беге (px).
                              // В обычной игре камера почти не двигается (единицы px) —
                              // предел нужен только для самых высоких прыжков с кольцами.
var ROCK_G = 1400;var ROCK_LEAD = 155;       // на сколько px камень приземляется ВПЕРЕДИ героя (запас на реакцию)
var ROCK_RUBBLE = 1.25;    // сколько секунд лежит обломок, прежде чем рассыпаться
var ASSIST_SUGGEST_AT = 10;  // столько смертей на уровне -> предлагаем мягкий режим
var HINT_AT = 5;             // столько смертей на уровне -> доступна подсказка
/* Ныряние (свайп вниз): во сколько раз тяжелее гравитация и до какой
   скорости падение. Значения подобраны так, чтобы ныряние помогало
   уходить от снарядов, но не давало провалиться сквозь пол. */
var DIVE_G = 2.1, DIVE_VMAX = 1500;
/* Аварийный зажим у левого края кадра, px (p.x — экранная координата).
   Снос зон (песок с dir = -1) в полёте накапливается, и при долгом полёте
   герой мог уйти левее кадра и стать невидимым. Зажим срабатывает только
   на самом краю: при обычной игре бот доходит до 26 px и выше, то есть
   поведение уровня не меняется. */
var HERO_MIN_X = 0;
/* Сколько герой может оставаться смещённым от центра. Смещение создаёт
   снос зон, и раньше оно держалось до гибели или конца раунда — герой
   замирал у края. Теперь по истечении этого времени он сам возвращается. */
var HERO_DRIFT_T = 1.1;
/* Насколько ещё считаем смещением: меньше этого — герой уже по центру */
var HERO_DRIFT_EPS = 6;
/* Скорость возврата к центру, px/с */
var HERO_BACK_SPEED = 360;
var HINT_SPEED = 0.3;        // скорость показа подсказки (медленно, чтобы разглядеть прыжок)
var HINT_STEP = 0.05;        // интервал записи траектории (сек)

function lowerBound(a, v) { var lo = 0, hi = a.length; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }
function upperBound(a, v) { var lo = 0, hi = a.length; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] <= v) lo = m + 1; else hi = m; } return lo; }
function fract(v) { return v - Math.floor(v); }

window.Game = {
    W: 800, H: 450, dpr: 1, viewScale: 1,
    state: 'idle', running: false, headless: false,
    canvas: null, ctx: null, animFrame: null, lastTs: 0,

    levelIndex: 0, level: null, attempt: 0, progress: 0, swim: false, camY: 0, assist: 0,
    scrollX: 0, dir: 1, revT: 0, speed: 300, timeScale: 1, slowT: 0, boostT: 0,
    deadTimer: 0, finishT: -1, countdownTimer: 0, countdownTotal: 0, warpTo: -1, invT: 0, deathX: 0, deathCount: 0, freezeT: 0, punchAmt: 0,
    levelTime: 0, realTime: 0, beatPulse: 0, beatIdx: 0, clock: 0,
    practice: false, daily: false, checkpoints: [], lastCP: null,

    player: { x: 0, y: 0, vy: 0, grounded: true, dead: false, coyote: 0, jbuf: 0, sq: 0, run: 0, airT: 0, landT: 0, jumpT: 0, tilt: 0, exitVx: 0, slopeVy: 0, wasGrounded: false, iceT: 0, windX: 0, airX: 0, driftT: 0 },

    near: [], supIdx: -1, supType: '',
    /* ГРАНИЦЫ ОПАСНЫХ ЗОН ЛЕСНЫХ ВРАГОВ — один источник для физики
       (collide) и рисунка (actors_forest.js).
       Раньше размеры были продублированы по файлам и разошлись: волк
       выглядел шире своей зоны удара, и игрок не понимал, где границы.
       Теперь у каждого врага полоса на земле — это ровно его зона удара.

       Поля: x — левый край относительно точки отсчёта, w — ширина,
       top — высота верхней границы над землёй, bot — нижней.
       Зона: по вертикали от (земля - top) до (земля - bot).
       Для круглых врагов (кот, огонёк, осколок) — r.
       Точка отсчёта: 'ox' — экранный x объекта; 'pos' — анимированная
       точка (wkPos/posOf). */
    FOREST_BOX: {
        th: { x: 2, w: 42, top: 30, bot: 2, at: 'ox' },     // терновник
        hc: { x: 3, w: 34, top: 32, bot: 2, at: 'ox' },     // споровая шапка
        rs: { x: 2, w: 42, top: 39, bot: 2, at: 'ox' },     // шипастая роза
        hd: { x: 1, w: 44, top: 58, bot: 2, at: 'ox' },     // живая изгородь
        sg: { x: -16, w: 32, top: 54, bot: 2, at: 'pos' },  // ожившая статуя
        tc: { x: -16, w: 32, top: 30, bot: 2, at: 'pos' },  // катящаяся чашка
        cg: { x: -24, w: 48, top: 40, bot: 2, at: 'pos' },  // полночная карета
        wl: { x: -18, w: 36, top: 30, bot: 0, at: 'pos' },   // волк
        cm: { r: 16 },                                     // кот Чешира
        lg: { r: 14 },                                     // болотный огонёк
        sh: { r: 15 }                                      // зеркальный осколок
    },
    coinSet: {}, orbSet: {}, tbSet: {}, chestSet: {}, rvSet: {}, warpSet: {}, cpSet: {}, crSet: {}, killed: {},
    collectedCoins: 0, bonusCoins: 0, secretGot: false, combo: 0, maxCombo: 0, comboTimer: 0,
    nearMiss: 0, grazed: {},
    particles: [], floaters: [], shake: 0, flash: 0, flashColor: '#ffffff', rewindFx: 0,
    springAnim: {}, lastResult: null, runJumps: 0,
    /* подсказка: запись лучшей попытки (x, y, scrollX, прыжок) и её покадровое воспроизведение */
    rec: [], recT: 0, hintActive: false, hintT: 0, hintJump: 0,

    /* ---------- РЕЛЬЕФ ЗЕМЛИ ----------
       lv.terrain = [[x, y], ...] — профиль земли: x по миру, y — линия поверхности
       (меньше GROUND_Y — выше, больше — ниже). Между точками интерполяция.
       Если профиля нет, земля плоская, как раньше. */
    terrainAt: function (wx, lv) {
        var tr = (lv || this.level || {}).terrain;
        if (!tr || !tr.length) return GD.GROUND_Y;
        if (wx <= tr[0][0]) return tr[0][1];
        var n = tr.length;
        if (wx >= tr[n - 1][0]) return tr[n - 1][1];
        var lo = 0, hi = n - 1;
        while (hi - lo > 1) { var m = (lo + hi) >> 1; if (tr[m][0] <= wx) lo = m; else hi = m; }
        var a = tr[lo], b = tr[hi];
        if (b[0] === a[0]) return a[1];
        return a[1] + (b[1] - a[1]) * ((wx - a[0]) / (b[0] - a[0]));
    },
    /* смещение земли относительно номинальной GY — им «поднимаем» объекты */
    terrainOff: function (wx, lv) { return this.terrainAt(wx, lv) - GD.GROUND_Y; },

    /* ---------- инициализация / размеры ---------- */
    init: function (canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        var self = this;
        /* Стартовое качество — сразу по объёму памяти устройства, чтобы
           слабый телефон не «мучился» первые секунды до авто-понижения.
           Плюс запоминаем худший уровень, до которого устройство уже
           доходило: тогда на планшете не будет двух понижений в начале
           каждого раунда (каждое пересоздаёт буфер — это рывки). */
        var qLv = this.guessQuality();
        try { qLv = Math.max(qLv, (Save.get()._qLevel || 0)); } catch (e) { }
        this.perf = { acc: 0, n: 0, level: qLv, cool: 2 };
        this.applyQuality();
        this.resize();
        window.addEventListener('resize', function () { self.resize(); });
        window.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 200); });
        if (window.Render && Render.init) Render.init(this);
    },

resize: function () {
        var c = this.canvas; if (!c) return;
        /* Учитываем место, занятое стики-баннером Яндекс Игр: платформа
           рисует его поверх страницы, значит доступная область меньше. */
        var sb = (window.YSDK && YSDK.sbInset) || { right: 0, bottom: 0, top: 0 };
        var availW = Math.max(200, window.innerWidth - (sb.right || 0));
        var availH = Math.max(200, window.innerHeight - (sb.top || 0) - (sb.bottom || 0));
        var offX = sb.right || 0, offY = sb.top || 0;
        var w = availW, h = availH, ratio = this.W / this.H;
        var cw, ch;
        if (w / h > ratio) { ch = h; cw = h * ratio; } else { cw = w; ch = w / ratio; }
        /* Качество: на слабых и средних устройствах рисуем в буфере меньшего
           разрешения — именно размер канваса даёт основную нагрузку на GPU/CPU. */
        var cap = this.dprCap || 2;
        this.dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, cap));
        c.style.width = Math.floor(cw) + 'px';
        c.style.height = Math.floor(ch) + 'px';
        c.style.left = Math.floor(offX + (w - cw) / 2) + 'px';
        c.style.top = Math.floor(offY + (h - ch) / 2) + 'px';
        c.width = Math.max(2, Math.round(cw * this.dpr));
        c.height = Math.max(2, Math.round(ch * this.dpr));
        this.viewScale = c.width / this.W;
        this.cssW = cw; this.cssH = ch; this.cssL = offX + (w - cw) / 2; this.cssT = offY + (h - ch) / 2;
    },

    /* ---------- ЧУТЬ НЕ ЗАДЕЛ (near miss) ----------
       Идея: проход вплотную к опасности должен поощряться. Игрок,
       который бежит рядом с шипом, рискует — и получает за это монеты,
       множитель комбо и всплывающую подпись. Это превращает осторожную
       игру в рискованную: ради бонуса хочется подойти ближе.

       Засчитывается не сближение, а ПРОХОД: когда опасность осталась
       позади игрока, а он при этом выжил. Каждый объект засчитывается
       один раз за попытку (ключ — координата). */
checkNearMiss: function () {
        var p = this.player, GY = GD.GROUND_Y;
        if (this._nmCd > 0) this._nmCd -= 1;   /* пауза между звуками, без setTimeout */
        if (p.dead || this.finishT >= 0 || this.invT > 0) return;
        var MARGIN = 22;                       /* насколько близко считается */
        var near = this.near || [];
        for (var i = 0; i < near.length; i++) {
            var o = this.level.objects[near[i]];
            if (!o) continue;
            if (!NEAR_HAZ[o.t]) continue;
            var w = o.w || (NEAR_W[o.t] || 30);
            var right = o.x + w;
            /* объект должен остаться ПОЗАДИ: значит игрок его пересек */
            if (right > this.scrollX + 6) continue;
            var key = Math.round(o.x / 10) + ':' + o.t;
            if (this.grazed[key]) continue;
            this.grazed[key] = 1;
            /* насколько близко он прошёл: чем плотнее, тем больше бонус */
            var gap = Math.abs(this.scrollX - right);
            var tight = gap <= MARGIN;
            if (!tight && !this.grazed['all' + key]) continue;
            this.nearMiss++;
            var gain = tight ? 3 : 1;
            this.bonusCoins += gain;
            this.addCombo(tight ? 2 : 1);
            this.floater(o.x + w, GY + (o.y || 0) - 24, '+' + gain, tight ? '#7dffb0' : '#ffe680');
            if (tight && !(this._nmCd > 0)) { Sound.coin(2); this._nmCd = 8; }
        }
    },
    /* ---------- подготовка уровня ---------- */
    _prepare: function (lv) {
        if (lv._ready) return;
        /* Страховка для любых данных (в т.ч. будущих миров): _xs/_cxs ниже
           обязаны быть возрастающими, иначе lowerBound/upperBound теряют
           объекты и монеты, и они не рисуются и не сталкиваются. */
        lv.objects.sort(function (a, b) { return a.x - b.x; });
        lv.coins.sort(function (a, b) { return a.x - b.x; });
        lv._xs = []; var maxExt = 80;
        for (var i = 0; i < lv.objects.length; i++) {
            var o = lv.objects[i]; lv._xs.push(o.x);
            var ext = (o.w || 0) + (o.ampx || 0) + (o.L || 0) + (o.trig || 0) + 70;
            if (ext > maxExt) maxExt = ext;
        }
        lv._maxExt = maxExt;
        lv._cxs = lv.coins.map(function (c) { return c.x; });
        /* ---- подъём объектов на рельеф ----
           Все объекты и монеты хранят y относительно GD.GROUND_Y (отсутствующее
           поле = 0). Если земля волнистая, сдвигаем их на высоту местной
           поверхности — тогда они сохраняют исходную высоту над землёй.
           ВАЖНО: у части объектов (например, шипов) поля y в данных нет вовсе,
           поэтому пишем (to.y || 0), а не проверяем undefined. */
        if (lv.terrain && lv.terrain.length) {
            var self = this;
            function off(x) { return self.terrainAt(x, lv) - GD.GROUND_Y; }
            /* Ширина объекта нужна, чтобы брать высоту земли по ЦЕНТРУ, а не по
               левому краю: у полосы шириной 230px (конвейер) на уклоне 0.26 разница
               между краями достигает 60px, и полоса наполовину уходит в грунт. */
            var HALF = { s: 16, j: 15, b: 17, gt: 15, ps: 40, wb: 100 };
            for (var ti = 0; ti < lv.objects.length; ti++) {
                var to = lv.objects[ti];
                if (to.t === 'g' || to.t === 'rv' || to.t === 'wk' || to.t === 'bo') continue;  // яма/зоны/ездящие
                var w = to.w || (HALF[to.t] ? HALF[to.t] * 2 : 0);
                var d = off(to.x + w / 2);
                if (to.t === 'sl') { to.y0 = (to.y0 || 0) + d; to.y1 = (to.y1 || 0) + d; continue; }
                to.y = (to.y || 0) + d;          // в т.ч. клин 'r' — он считается от GY
            }
            for (var ci = 0; ci < lv.coins.length; ci++) lv.coins[ci].y = (lv.coins[ci].y || 0) + off(lv.coins[ci].x);
            if (lv.secret) lv.secret.y = (lv.secret.y || 0) + off(lv.secret.x);
        }
        // чекпоинты для тренировки: в местах, где рядом нет препятствий
        lv._cps = [];
        var busy = { s: 1, g: 1, p: 1, mp: 1, r: 1, sl: 1, cr: 1, sw: 1, fl: 1, wk: 1, pd: 1, rk: 1, fj: 1, ps: 1, cs: 1, blk: 1, mn: 1, jf: 1, rv: 1, l: 1, j: 1, b: 1, lv: 1, ic: 1, sd: 1, bo: 1, dr: 1, gt: 1, cv: 1 };
        for (var k = 1; k < 10; k++) {
            var target = lv.length * k / 10, best = null, bd = 1e9;
            for (var x = target - 500; x <= target + 500; x += 20) {
                var safe = true;
                for (var j = 0; j < lv.objects.length && safe; j++) {
                    var q = lv.objects[j], qe = (q.w || 30) + (q.ampx || 0) + (q.L || 0) + (q.trig || 0);
                    if (q.x - qe - 200 > x + 300) continue;
                    if (busy[q.t] && q.x + qe + 200 > x && q.x - 200 < x + 320) safe = false;
                }
                if (safe && Math.abs(x - target) < bd) { bd = Math.abs(x - target); best = x; }
            }
            if (best !== null && (!lv._cps.length || best - lv._cps[lv._cps.length - 1] > 500)) lv._cps.push(best);
        }
        lv._ready = true;
    },

    loadLevel: function (index, opts) {
        opts = opts || {};
        this.levelIndex = index;
        this.level = opts.customLevel || GD.levels[index];
        this.swim = this.level.mode === 'swim';
        this._prepare(this.level);
        this.attempt = 0;
        this.levelTime = 0; this.realTime = 0;
        this.practice = !!opts.practice;
        this.daily = !!opts.daily;
        this.dailyChallenge = opts.dailyChallenge || null;
        this.endless = !!opts.endless;
        /* модификатор испытания дня (детерминирован по коду дня) */
        this.gravMul = (this.level.mod && this.level.mod.gravity) || 1;
        this.coinMul = (this.level.mod && this.level.mod.coins) || 1;
        this.checkpoints = [];
        this.lastCP = null; this.cpSet = {};
        this.runJumps = 0; this.warpTo = -1;
        this.revivedThisRun = false;
        // запись траектории для подсказки живёт весь уровень, а не одну попытку
        this.rec = []; this.recT = 0; this.bestRec = null; this.bestX = -1; this.hintActive = false; this.hintT = 0;
        /* ПРИЗРАК: эталон лучшего забега хранится в сохранении и виден сразу,
           а не только в режиме подсказки. */
        try {
            if (!this.dailyChallenge) {
                var sdG = Save.get(), gsid = this.level.sid;
                var savedGhost = sdG.ghosts && sdG.ghosts[gsid];
                if (savedGhost && savedGhost.length >= 12) {
                    this.bestRec = savedGhost.slice();
                    this.bestX = savedGhost[savedGhost.length - 3] || 0;
                }
            }
        } catch (e) { }
        this.reset(true);
        this.state = 'countdown'; this._resumed = false;
        this.countdownTotal = this.countdownTimer = opts.countdown !== undefined ? opts.countdown : 2.4;
        if (window.Render && Render.onLevelLoaded && !this.headless) Render.onLevelLoaded(this);
    },

    retry: function () {
        this.reset(true);
        this.state = 'countdown'; this._resumed = false;
        this.countdownTotal = this.countdownTimer = 0.9;
    },

    reset: function (fullCoins) {
        var p = this.player, lv = this.level;
        p.x = GD.PLAYER_X; p.y = this.swim ? 250 : GD.GROUND_Y; p.vy = 0; p.grounded = !this.swim; p.dead = false;
        p.coyote = 0; p.jbuf = 0; p.sq = 0; p.run = 0; p.airT = 0; p.landT = 0; p.jumpT = 0; p.tilt = 0; p.exitVx = 0; p.slopeVy = 0; p.wasGrounded = !this.swim;
        p.iceT = 0; p.windX = 0; p.airX = 0; p.ceilMode = false; p.sandT = 0; p.driftT = 0;
        // мягкий режим (assist): читаем настройку, обновляем параметры «прощения»
        var st = Save.get().settings || Save.defaults().settings;
        this.assist = st.assist ? 1 : 0;
        /* «спасательные» ресурсы забега: бесплатные воскрешения, страховка,
           одноразовое спасение мягкого режима. Обнуляются на старте забега. */
        this.revivedThisRun = false;
        this.freeRevivesUsed = 0;
        this.assistSaveUsed = false;
        this.shieldCharges = this.wsLevel('shieldcoin');
        this.scrollX = this.lastCP ? this.lastCP : 0;
        this.dir = 1; this.revT = 0; this.rewindFx = 0;
        this.speed = lv.speed; this.boostT = 0;
        this.timeScale = 1; this.slowT = 0;
        /* hit-stop и тряска тоже обнуляем: иначе после сильного удара
           остаток заморозки переживал перезапуск и первые кадры уровня
           игрок не мог двинуться (ввод глушился). */
        this.freezeT = 0; this.shake = 0; this.punchAmt = 0;
        this.camY = 0;
        this.progress = this.scrollX / lv.length;
        this.deadTimer = 0; this.finishT = -1; this.warpTo = -1;
        this.tbSet = {}; this.orbSet = {}; this.rvSet = {}; this.warpSet = {}; this.chestSet = {}; this.springAnim = {}; this.crSet = {}; this.killed = {};
        this.magOff = {};
        this.runDeaths = 0;
        this.crumbSet = {};                      // crumble: какие куски земли уже рухнули
        p.sandT = 0;
        this.supIdx = -1; this.supType = '';
        if (!this.lastCP || fullCoins) { this.coinSet = {}; this.collectedCoins = 0; this.bonusCoins = 0; this.coinPctAcc = 0; this.coinsTaken = 0; this.secretGot = false; }
        this.combo = 0; this.maxCombo = 0; this.comboTimer = 0; this.nearMiss = 0; this.grazed = {};
        /* стартовое комбо из мастерской */
        var wsC = this.wsStartCombo();
        if (wsC > 0) { this.combo = wsC; this.comboTimer = 2.2; }
        /* фору из мастерской: сдвиг старта, но не больше длины уровня */
        var wsH = this.wsBonus('headstart');
        if (wsH > 0 && !this.lastCP) {
            this.scrollX = Math.min(wsH, Math.max(0, lv.length - 2000));
            this._gatherNear();
        }
        this.rec = []; this.recT = 0; this.hintActive = false; this.hintT = 0; this.hintJump = 0;
        this.particles.length = 0; this.floaters.length = 0;
        this.shake = 0; this.flash = 0; this.beatPulse = 0;
        if (!this.lastCP) { this.levelTime = 0; this.realTime = 0; }
        this.attempt++;
        this.near.length = 0;
        Input.reset();
    },

    /* ---------- главный цикл ---------- */
    start: function () {
        if (this.running) return;
        this.running = true; this.lastTs = 0;
        var self = this;
        function loop(ts) {
            if (!self.running) return;
            try { self.frame(ts); }
            catch (e) { console.error('[Вещь] Ошибка игрового цикла:', e); self.running = false; if (window.UI && UI.onCrash) UI.onCrash(e); return; }
            self.animFrame = requestAnimationFrame(loop);
        }
        this.animFrame = requestAnimationFrame(loop);
    },
    stop: function () {
        this.running = false;
        if (this.animFrame) { cancelAnimationFrame(this.animFrame); this.animFrame = null; }
        Sound.stopMusic();
    },

    frame: function (ts) {
        var dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.05) : 0.016;
        this.lastTs = ts;
        this.clock += dt;
        this.perfWatch(dt);
        if (this.state === 'paused') { this.lastTs = 0; return; }
        if (this.state === 'countdown') {
            this.countdownTimer -= dt;
            this.updateFx(dt);
            if (this.countdownTimer <= 0) this.beginRun();
        } else if (this.state === 'playing') {
            this.update(dt);
        } else if (this.state === 'dead' || this.state === 'complete') {
            this.updateFx(dt);
        }
        this.render();
        Input.endFrame();
    },

    /* Стартовая ступень качества по памяти устройства.
       navigator.deviceMemory — приблизительная величина (ГБ), в Chrome
       округляется до 0.25/0.5/1/2/4/8; на iOS её нет — тогда начинаем
       с полного качества и полагаемся на замер FPS. */
    guessQuality: function () {
        var mem = navigator.deviceMemory || 0;
        if (!mem) return 0;
        if (mem <= 2) return 2;      // 1–2 ГБ: минимальный уровень
        if (mem <= 4) return 1;      // 3–4 ГБ: средний
        return 0;                    // 8 ГБ и выше: полный
    },

    /* ---------- адаптивное качество ----------
       Слабые и средние устройства не должны «тупить»: если кадры стабильно
       тяжёлые, снижаем разрешение буфера и отключаем дорогие эффекты.
       Только в сторону ухудшения и по одной ступени, чтобы не было «качелей». */
    perfWatch: function (dt) {
        var p = this.perf || (this.perf = { acc: 0, n: 0, level: 0, cool: 2 });
        /* Первые секунды раунда — прогрев: движок компилирует горячий код,
           декодируются звуки и картинки, поэтому кадры там «врут». Если им
           верить, качество падает дважды подряд, а каждый applyQuality()
           пересоздаёт буфер канваса — это и есть подтупливание на старте.
           Даём 8 секунд прогрева и только потом судим о fps. */
        p.warm = (p.warm || 0) + dt;
        if (p.warm < 8) return;
        p.acc += dt; p.n++;
        if (p.acc < 1.2) return;
        var fps = p.n / p.acc;
        p.acc = 0; p.n = 0;
        if (p.cool > 0) { p.cool--; return; }
        if (fps < 46 && p.level < 2) {
            p.level++;
            p.cool = 2;
            this.applyQuality();
        }
    },

    applyQuality: function () {
        var lv = (this.perf && this.perf.level) || 0;
        /* ступень 1: буфер 1.25x вместо 2x и лёгкие эффекты;
           ступень 2: буфер 0.9x (на слабом GPU именно заливка пикселей —
           основная статья расхода), ещё меньше частиц и фоновых слоёв. */
        this.dprCap = lv >= 2 ? 0.9 : lv === 1 ? 1.25 : 2;
        this.maxParticles = lv >= 2 ? 140 : lv === 1 ? 260 : 420;
        if (window.Render) { Render.lowFx = lv >= 1; Render.lowFx2 = lv >= 2; }
        /* Запоминаем уровень: в следующий раз игра стартует сразу с него. */
        try { var sd = Save.get(); if (sd._qLevel !== lv) { sd._qLevel = lv; Save.commit(); } } catch (e) { }
        /* resize() пересоздаёт буфер канваса — это стоп-кадр. Если разрешение
           не изменилось, он не нужен. */
        if (this._appliedDpr === this.dprCap) return;
        this._appliedDpr = this.dprCap;
        try { this.resize(); } catch (e) { }
    },

    beginRun: function () {
        this.state = 'playing';
        Sound.startMusic(this.level.bpm, this.level.music);
        if (window.YSDK) YSDK.gameplayStart();
        this._resumed = false;
    },

    render: function () { if (window.Render) Render.frame(this); },

    /* ---------- обновление (подшаги для стабильной физики) ---------- */
    update: function (dt) {
        if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.timeScale = 1; }
        // зум-толчок камеры затухает всегда, даже после смерти
        if (this.punchAmt > 0) this.punchAmt = Math.max(0, this.punchAmt - dt * 4);
        // hit-stop: короткая заморозка кадра после сильных событий — придаёт «вес» удару
        if (this.freezeT > 0) {
            var fr = Math.min(this.freezeT, dt);
            this.freezeT -= fr;
            this.updateFx(fr * 0.2);
            if (!this.player.dead) return;      // живой игрок стоит на месте; после смерти анимация идёт
        }
        if (this.player.dead) {
            this.deadTimer += dt;
            this.updateFx(dt * this.timeScale);
            if (this.deadTimer > 0.85) this.onDeadDone();
            return;
        }
        // подсказка: показываем запись лучшей попытки, физика отключена
        if (this.hintActive) { this.updateHint(dt); this.updateFx(dt); return; }
        /* реальное время забега: не зависит от замедления и паузы,
           именно его показываем в итогах и пишем в рекорды */
        if (this.state === 'playing') this.realTime = (this.realTime || 0) + dt;
        var sdt = dt * this.timeScale;
        var n = Math.max(1, Math.ceil(sdt / STEP)), h = sdt / n;
        for (var i = 0; i < n; i++) {
            this.step(h);
            if (this.player.dead || this.state !== 'playing') break;
        }
        this.updateFx(sdt);
    },
    /* Заморозка кадра (секунды) + зум-толчок камеры.
       ВАЖНО: заморозка НЕ должна обрывать дугу прыжка. Если герой в воздухе, физика
       замирает и он не долетает — в полёте над ямой это смерть. Поэтому по умолчанию
       заморозка применяется только на земле; для событий после смерти airOk=true. */
    hitStop: function (t, airOk) {
        if (!airOk && this.player && !this.player.grounded) return;
        this.freezeT = Math.max(this.freezeT || 0, t);
    },
    punch: function (a) { this.punchAmt = Math.max(this.punchAmt || 0, a); },

    /* фаза анимации объекта — зависит только от положения игрока относительно объекта (детерминированно) */
    ph: function (o) { return ((this.scrollX - o.x) / this.speed) * (o.spd || 1) + (o.ph || 0); },
    cyc: function (o) { return fract(((this.scrollX - o.x) / this.speed) * (o.rate || 0.5) + (o.ph || 0)); },

    /* центр подвижного объекта в экранных координатах */
    posOf: function (o) {
        var a = this.ph(o), sx0 = GD.PLAYER_X - this.scrollX, GY = GD.GROUND_Y;
        var ax = o.ampx || 0, ay = o.ampy || 0, off = (ax && ay) ? 1.5708 : 0;
        return { x: o.x + sx0 + Math.sin(a) * ax, y: GY + (o.y || 0) + Math.sin(a + off) * ay };
    },
    mpPos: function (o) { return this.posOf(o); },
    /* ходок: движется вдоль земли между x и x+w */
    wkPos: function (o) { var a = this.ph(o); var wx = o.x + GD.PLAYER_X - this.scrollX + (o.w || 80) / 2 * (1 + Math.sin(a)); return { x: wx, y: this.terrainAt(wx + this.scrollX - GD.PLAYER_X), dirR: Math.cos(a) >= 0 }; },
    pdBall: function (o) {
        var th = (o.amp || 1) * Math.sin(this.ph(o)), px = o.x + GD.PLAYER_X - this.scrollX, py = GD.GROUND_Y + (o.y || -230), L = o.L || 150;
        return { px: px, py: py, x: px + Math.sin(th) * L, y: py + Math.cos(th) * L, th: th };
    },
    /* Падающий камень сверху.
       ВАЖНО про честность: триггер падения НЕ фиксирован в данных, а считается
       от скорости уровня, иначе на быстрых уровнях камень приземлялся прямо на
       героя (замеряли: зазор от −125 до +30 px) и увернуться было невозможно.
       Теперь камень всегда приземляется на ROCK_LEAD px ВПЕРЕДИ героя — есть
       время среагировать. После удара остаётся обломок (его перепрыгивают),
       который через ROCK_RUBBLE секунд рассыпается и больше не мешает. */
    rockPos: function (o) {
        var gy = this.terrainAt(o.x);                       // камень падает на местную землю
        var y0 = gy - 430, rest = gy - 22 + (o.y || 0);
        var tLand = Math.sqrt(2 * (rest - y0) / ROCK_G);        // сколько камень падает
        var lead = o.lead !== undefined ? o.lead : ROCK_LEAD;
        var trig = this.speed * tLand + lead;                   // дистанция срабатывания
        if (o.trig > trig) trig = o.trig;                       // авторская разметка важнее
        var t = (this.scrollX - (o.x - trig)) / this.speed;
        var y = t <= 0 ? y0 : Math.min(rest, y0 + 0.5 * ROCK_G * t * t);
        var landed = t >= tLand;
        var life = o.rubble !== undefined ? o.rubble : ROCK_RUBBLE;
        // 1 — опасен (падает или свежий обломок), 0 — рассыпался и безвреден
        var rubble = t <= 0 ? 0 : (landed ? Math.max(0, 1 - (t - tLand) / life) : 1);
        return { x: o.x + GD.PLAYER_X - this.scrollX, y: y, landed: landed, active: t > 0, rubble: rubble, sinceLand: t - tLand };
    },
    crOffset: function (i) { var t0 = this.crSet[i]; if (t0 === undefined) return 0; var t = this.levelTime - t0 - 0.45; return t <= 0 ? 0 : 0.5 * 1500 * t * t; },

    /* ---------- ПОДСКАЗКА (после 5+ смертей) ----------
       Каждую попытку пишем траекторию героя (x, y, scrollX, был прыжок).
       Лучшую попытку (самую длинную) сохраняем и потом показываем в замедлении —
       игрок видит, где и когда надо было прыгать. */
    recordTick: function (h) {
        if (this.practice || this.hintActive) return;
        this.recT += h;
                if (this.recT < HINT_STEP) return;
        this.recT = 0;
        var p = this.player;
        this.rec.push(p.x, p.y, this.scrollX, p.jbuf > 0 || Input.jumpPressed ? 1 : 0);
        if (this.rec.length > 4 * 1600) this.rec.splice(0, 4);   // предохранитель от роста памяти
    },
    /* сохраняем попытку как эталон, если она прошла дальше предыдущей */
    keepBest: function () {
        if (this.practice || this.dailyChallenge || this.rec.length < 12) return;
        if (this.scrollX <= this.bestX) return;
        this.bestX = this.scrollX;
        this.bestRec = this.rec.slice();
        /* В сохранение — сжато: целые числа и не больше 300 точек (6 КБ на
           уровень), иначе localStorage распухнет на сотне уровней. */
        try {
            var sd = Save.get();
            sd.ghosts = sd.ghosts || {};
            var sid = this.level ? this.level.sid : (this.levelIndex + 1);
            var src = this.bestRec, n = Math.min(src.length / 4, 300), out = [];
            for (var i = src.length / 4 - n; i < src.length / 4; i++) {
                out.push(Math.round(src[i * 4]), Math.round(src[i * 4 + 1]),
                    Math.round(src[i * 4 + 2]), src[i * 4 + 3] > 0.5 ? 1 : 0);
            }
            sd.ghosts[sid] = out;
            Save.commit();
        } catch (e) { }
    },
    /* Позиция призрака на текущей дистанции (null, если записи нет/уже позади). */
    ghostAt: function () {
        var g = this.bestRec;
        if (!g || g.length < 12 || this.hintActive || this.practice) return null;
        var x = this.scrollX, last = g.length / 4 - 1;
        if (x <= g[2] || x >= g[last * 4 + 2]) return null;
        var lo = 0, hi = last;
        while (hi - lo > 1) {
            var mid = (lo + hi) >> 1;
            if (g[mid * 4 + 2] <= x) lo = mid; else hi = mid;
        }
        var a = lo * 4, b = hi * 4, span = g[b + 2] - g[a + 2];
        var k = span > 0 ? (x - g[a + 2]) / span : 0;
        return { y: g[a + 1] + (g[b + 1] - g[a + 1]) * k };
    },
    hintAvailable: function () {
        if (this.practice || !this.bestRec || this.bestRec.length < 12) return false;
        var sd = Save.get();
        var hSid = this.level ? this.level.sid : (this.levelIndex + 1);
        return ((sd.deathsByLevel && sd.deathsByLevel[hSid]) || 0) >= HINT_AT;
    },
    /* запуск показа подсказки: уровень перезапускается, герой повторяет лучшую попытку */
    playHint: function () {
        if (!this.hintAvailable()) return false;
        this.reset(true);
        this.hintActive = true; this.hintT = 0; this.hintJump = 0;
        this.state = 'countdown'; this._resumed = false;
        this.countdownTotal = this.countdownTimer = 1.2;
        if (window.Render && Render.onLevelLoaded && !this.headless) Render.onLevelLoaded(this);
        return true;
    },
    /* покадровое воспроизведение: позиция берётся из записи, физика отключена */
    updateHint: function (dt) {
        var g = this.bestRec, p = this.player;
        if (!g) { this.endHint(); return; }
        this.hintT += dt * HINT_SPEED;
        var total = g.length / 4;
        var f = this.hintT / HINT_STEP, i0 = Math.floor(f);
        if (i0 >= total - 1) { this.endHint(); return; }
        var a = i0 * 4, b = (i0 + 1) * 4, k = f - i0;
        p.x = g[a] + (g[b] - g[a]) * k;
        p.y = g[a + 1] + (g[b + 1] - g[a + 1]) * k;
        this.scrollX = g[a + 2] + (g[b + 2] - g[a + 2]) * k;
        this.hintJump = Math.max(0, this.hintJump - dt * 2.2);
        if (g[b + 3] > 0.5) this.hintJump = 1;      // подсветка момента прыжка
        p.vy = 0; p.grounded = false; p.sq = 0; p.dead = false;
        this.camY = 0;
        if (this.scrollX >= this.level.length) this.endHint();
    },
    /* конец подсказки: возвращаем управление игроку */
    endHint: function () {
        this.hintActive = false; this.hintT = 0; this.hintJump = 0;
        this.timeScale = 1; this.slowT = 0;
        this.reset(true);
        this.state = 'countdown'; this._resumed = false;
        this.countdownTotal = this.countdownTimer = 0.7;
        if (window.UI && UI.onHintEnd) UI.onHintEnd();
    },

    /* один шаг симуляции. Единственное место, где меняется состояние мира. */
    step: function (h) {
        var p = this.player, lv = this.level, i, o;
        this.recordTick(h);

        // --- финишная анимация ---
        if (this.finishT >= 0) {
            this.finishT += h;
            this.speed *= Math.max(0, 1 - 2.6 * h);
            this.scrollX += this.speed * h;
            p.exitVx = Math.min(420, p.exitVx + 900 * h);
            p.x += p.exitVx * h * (this.finishT > 0.3 ? 1 : 0.4);
            p.run += h * 14;
            if (this.swim) { p.y += (250 - p.y) * Math.min(1, 3 * h); }
            if (!this._finishFx && this.finishT > 0.25) {
                this._finishFx = true;
                this.confetti(GD.PLAYER_X + 140, 200, 46);
                this.emit('ring', GD.PLAYER_X + 140, 230, { color: '#ffd24a', size: 10, life: 0.7, grow: 260 });
            }
            if (this.finishT > 1.55) this.finishLevel();
            return;
        }

        // --- мир ---
        if (this.boostT > 0) this.boostT -= h;
        var boostK = this.boostT > 0 ? 1 + Math.min(0.6, this.boostT * 0.7) : 1;
        // скорость может меняться по ходу уровня (спуски ускоряют, «выдохи» замедляют)
        var want = lv.speed, zs = lv.spd;
        if (zs) for (var zi = 0; zi < zs.length; zi++) { if (this.scrollX >= zs[zi][0]) want = zs[zi][1]; else break; }
        // конвейер под ногами: меняет натяжение (spd со знаком: + разгон, - торможение)
        var cv = this.conveyorMod(p);
        if (cv) want = Math.max(140, want + cv);
        this.speed += (want - this.speed) * Math.min(1, 1.1 * h);
        if (this.speed < 20) this.speed = 20;
        var sp = this.speed * boostK * (this.dir < 0 ? REV_SPEED : 1);
        this.scrollX += sp * h * this.dir;
        if (this.scrollX < 0) this.scrollX = 0;
        if (this.dir < 0) { this.revT -= h; if (this.revT <= 0) { this.dir = 1; this.revT = 0; } }
        this.levelTime += h;
        if (this.invT > 0) this.invT -= h;
        var beat = 60 / lv.bpm, bp = (this.levelTime % beat) / beat;
        this.beatPulse = Math.max(0, 1 - bp / 0.3);
if (this.comboTimer > 0) { this.comboTimer -= h; if (this.comboTimer <= 0) this.combo = 0; }
        this.checkNearMiss();
        this.rewindFx = this.dir < 0 ? Math.min(1, this.rewindFx + h * 6) : Math.max(0, this.rewindFx - h * 4);

        this._gatherNear();
        if (Input.consumeJump()) p.jbuf = this.assist ? GD.JBUF * 1.8 : GD.JBUF;
        p.jbuf -= h;

        if (this.swim) this.stepSwim(h); else this.stepRun(h);
        if (p.dead) return;
        this.keepHeroOnScreen(p, h);


        this.collide(h);
        if (p.dead) return;

        this.progress = Utils.clamp(this.scrollX / lv.length, 0, 1);

        // --- чекпоинты (тренировка) ---
        if (this.practice) {
            for (i = 0; i < this.checkpoints.length; i++) {
                var cx = this.checkpoints[i];
                if (!this.cpSet[i] && this.scrollX >= cx) {
                    this.cpSet[i] = true; this.lastCP = cx;
                    Sound.checkpoint();
                    this.emit('ring', GD.PLAYER_X, p.y - 24, { color: '#7dfbff', size: 8, life: 0.6, grow: 200 });
                    this.floater(GD.PLAYER_X, p.y - 80, T('hud.checkpoint'), '#7dfbff');
                }
            }
        }

        // --- финиш ---
        if (this.scrollX >= lv.length - FINISH_BACK && this.finishT < 0 && this.dir > 0) this.beginFinish();
    },

    beginFinish: function () {
        this.finishT = 0; this._finishFx = false; this.timeScale = 1;
        Sound.stopMusic(); Sound.win();
        if (window.YSDK) YSDK.gameplayStop();
    },

    /* Вертикальная камера для обычного бега.
       camY <= 0 (ноль — камера на месте, отрицательное — сдвиг вверх).
       Держим не большой подъём: земля остаётся в кадре, а на высоких прыжках
       и после трамплинов герой не упирается в невидимый потолок. */
    updateCamY: function (h) {
        var p = this.player;
        if (p.grounded) { this.camY *= Math.max(0, 1 - 5 * h); if (this.camY > -1) this.camY = 0; return; }
        // хотим держать голову героя не выше ~60px от верхней кромки кадра
        var want = Math.min(0, p.y - (GD.PLAYER_SIZE + 60));
        if (want < -CAMY_MAX) want = -CAMY_MAX;
        if (want < this.camY) this.camY += (want - this.camY) * Math.min(1, 12 * h);   // вверх — быстро
        else this.camY += (want - this.camY) * Math.min(1, 4 * h);                    // вниз — мягко
        if (this.camY > 0) this.camY = 0;
    },

    /* Страховка видимости: герой не должен уйти за левый край кадра.
   Камера едет сама (scrollX += speed * h), а зоны окружения двигают p.x
   вбок: песок с dir = -1 уводит влево до 105 px/с, и снос копится —
   p.x нигде не возвращается к PLAYER_X. При долгом полёте герой целиком
   уезжал за кадр, и игрок его не видел.

   Зажим намеренно самый крайний. Проверены и отвергнуты более широкие
   варианты: зажим на 26 px, возврат к камере на земле и следование камеры
   за героем — все они двигают героя относительно препятствий и ломали
   проходимость (уровень 4 падал до 44%, а уровень 10 становился
   непроходимым). Здесь же меняется только уже невидимый случай. */
    keepHeroOnScreen: function (p, h) {
        var off = p.x - GD.PLAYER_X;
        /* у края канала держим в любом случае — иначе герой исчезнет */
        if (p.x < HERO_MIN_X) p.x = HERO_MIN_X;
        if (Math.abs(p.x - GD.PLAYER_X) <= HERO_DRIFT_EPS) { p.driftT = 0; return; }
        /* пока время смещения не вышло, ведём себя как раньше */
        p.driftT += h || 0;
        if (p.driftT < HERO_DRIFT_T) return;
        /* время вышло — возвращаем к центру. Возврат идёт и в полёте,
           поэтому зона с обратным сносом не сможет удержать героя */
        var back = HERO_BACK_SPEED * (h || 0);
        if (Math.abs(off) <= back) { p.x = GD.PLAYER_X; p.driftT = 0; }
        else p.x -= off > 0 ? back : -back;
    },

    /* ---------- бег ---------- */
    stepRun: function (h) {
        var p = this.player, GY = GD.GROUND_Y, sz = GD.PLAYER_SIZE;
        var grav = GD.GRAVITY * (this.gravMul || 1);
        var lv = this.level;
        var env = lv.env;
        var wx = p.x + this.scrollX - GD.PLAYER_X;          // мировая координата героя
        var zone = Envs.zoneAt(lv, wx);
        var zenv = zone ? zone.env : env;

        if (zenv === 'lowg') grav *= 0.72;
        /* ПЕСОК: слабое сцепление и сильный снос в полёте */
        if (zenv === 'sand') {
            p.sandT = Math.min(1, (p.sandT || 0) + h * 2.4);
            if (!p.grounded) {
                var sandV = (zone && zone.dir ? zone.dir : 1) * (zone && zone.p ? zone.p : 210);
                p.x += sandV * h * 0.5;
                p.airX = (p.airX || 0) + sandV * h * 0.5;
            }
        } else p.sandT = Math.max(0, (p.sandT || 0) - h * 3.2);
        /* МАГНИТ: тянет к центру зоны (или в сторону dir).
           В воздухе магнит раньше сносил прыжок на 250-280px, тогда как
           зазор между шипами в зоне - 185px. Игрок целился в промежуток, а
           приземлялся на шип, и обойти это было нельзя: дальность прыжка
           переставала зависеть от нажатия. Теперь разгон работает на земле,
           а в прыжке магнит не действует - прыжок остаётся предсказуемым. */
        if (zenv === 'magnet' && zone && p.grounded) {
            var mp = Envs.magnetPull(zone, wx);
            p.x += mp * h;
        }

        /* ПОТОЛОК в зоне flip. Пока герой касается потолка — он ПРИЛИПАЕТ к нему
           (режим ceilMode), а не падает вверх: гравитация вверх отрывала бы
           его от границы и он улетал за экран. Оттолкнулся (прыжок) — падает вниз
           как обычно, и наземный режим возвращается. */
        var ceil = null, onCeil = false;
        if (zenv === 'flip' && zone) {
            var base = this.terrainAt(wx, lv);
            ceil = (zone.top !== undefined ? zone.top : base - (zone.h || 175));
            if (p.ceilMode) {
                p.y = ceil + sz / 2; p.vy = 0;
                p.grounded = true; p.coyote = this.assist ? GD.COYOTE * 1.9 : GD.COYOTE;
                p.airT = 0; p.slopeVy = 0; p.jumpT = 0.18;
                onCeil = true; grav = 0;                    // держим, гравитация не нужна
            } else if (p.y - sz / 2 <= ceil + 10 && p.vy <= 0) {
                p.ceilMode = true;
                p.y = ceil + sz / 2; p.vy = 0;
                p.grounded = true; p.coyote = this.assist ? GD.COYOTE * 1.9 : GD.COYOTE;
                p.airT = 0; p.slopeVy = 0; p.jumpT = 0.18;
                onCeil = true; grav = 0;
            }
        } else if (p.ceilMode) {
            p.ceilMode = false;                            // вышли из зоны — падаем вниз
        }

        if (Input.jumpPressed && p.vy < 0) grav *= 0.38;      // удержание = выше прыжок (vy<0 — вверх)
        /* НЫРЯНЕ (свайп вниз): падение резко ускоряется. В забеге это спасает
           от снарядов и позволяет быстро приземлиться на узкую площадку.
           Работает только в полёте и только вниз — вверх прыгает свайп. */
        if (Input.dive && p.vy > 0 && !p.grounded) grav *= DIVE_G;
        p.vy += grav * h;
        if (Input.dive && p.vy > DIVE_VMAX) p.vy = DIVE_VMAX;
        var prevY = p.y;
        p.y += p.vy * h;
        /* Раньше здесь был жёсткий потолок кадра (герой упирался в невидимую
           границу на высоте 42px). Вместо него — мягкая вертикальная камера
           (см. updateCamY): она поднимается только на высоких прыжках,
           поэтому упираться в невидимую стену больше не приходится. */
        p.coyote -= h;
        if (p.landT > 0) p.landT -= h;
        if (p.jumpT > 0) p.jumpT -= h;

        var ground = this.surfaceY(p.x, prevY);
        var snap = p.grounded ? (this.supType === 'mp' || this.supType === 'cr' ? 20 : 13) : 2;
        var wasG = p.grounded, prevGY = this._lastGY;

        /* прилипание к потолку уже посчитано выше (ceilMode) */

        if (!onCeil && p.y >= ground - snap && p.y <= ground + 14 + Math.max(0, p.vy * h) && p.vy >= 0 && ground < this.H + 60) {
            var dy = ground - p.y;
            p.y = ground;
            if (!p.grounded) this.onLand();
            p.slopeVy = wasG ? (ground - (prevGY === undefined ? ground : prevGY)) / h : 0;
            p.vy = 0; p.grounded = true; p.coyote = this.assist ? GD.COYOTE * 1.9 : GD.COYOTE; this.tbSet = {}; p.airT = 0;
            this._lastGY = ground;
            // рушащаяся плита: запускаем таймер при первом касании
            if (this.supIdx >= 0 && this.supType === 'cr' && this.crSet[this.supIdx] === undefined) this.crSet[this.supIdx] = this.levelTime;
            /* crumble: земля под героем начинает проваливаться */
            if (zenv === 'crumble') {
                var ck = Envs.crumbKey(wx);
                if (this.crumbSet[ck] === undefined) this.crumbSet[ck] = this.levelTime;
            }
        } else if (!onCeil && (p.y < ground - 0.001 || ground >= this.H + 60 || p.y > ground + 14)) {
            if (p.grounded && p.slopeVy < -80) { p.vy = Math.max(p.slopeVy * 0.95, -720); p.jumpT = 0.2; this.onSlopeLaunch(); }   // сход с трамплина
            p.grounded = false; this._lastGY = undefined; p.slopeVy = 0;
        }
        if (zenv === 'crumble') Envs.tickCrumb(this, h);

        // лёд: инерция — медленное торможение, прыжок «скользкий»
        if (zenv === 'ice' && p.grounded) p.iceT = Math.min(1, (p.iceT || 0) + h * 2.2);
        else p.iceT = Math.max(0, (p.iceT || 0) - h * 3.4);

        // ветер: горизонтальное смещение в полёте (не меняет auto-scroll, только сдвигает героя по X-«весу»)
        var windX = 0;
        if (zenv === 'wind') {
            windX = (zone && zone.v !== undefined ? zone.v : (lv.windV || 0));
            p.windX = windX;
            if (!p.grounded) { p.x += windX * h; p.airX = (p.airX || 0) + windX * h; }
        } else { p.windX = 0; if (p.grounded) p.airX = 0; }


        if (p.jbuf > 0 && p.coyote > 0) {
            var jf = GD.JUMP_FORCE;
            if (p.iceT > 0.5) jf *= 0.92;                      // на льду прыжок чуть слабее
            if (p.sandT > 0.5) jf *= 0.88;                     // в песке ноги проваливаются
            /* с потолка прыжок ОТТАЛКИВАЕТ вниз — иначе прилипнуть не оторвать */
            p.vy = onCeil ? -jf : jf;
            if (onCeil) p.ceilMode = false;
            p.grounded = false; p.coyote = 0; p.jbuf = 0; p.jumpT = 0.18; p.airT = 0;
            Save.get().totalJumps++; this.runJumps++; this.contract('jumps', 1); if (typeof Weekly !== 'undefined' && !this.practice && !this.dailyChallenge) Weekly.bump(Save.get(), 'jumpsWeek', 1);
            this.onJump();
        }
        if (!p.grounded) p.airT += h;
        if (p.y > this.H + 40) {
            /* Пол рассыпался (зона crumble) - это не «яма шире прыжка».
               Раньше обе смерти выглядели одинаково, и на обвалившемся
               полу игрок получал совет, которого там нет. */
            var wxDead = p.x + this.scrollX - GD.PLAYER_X;
            this.die(Envs.envAt(this.level, wxDead) === 'crumble' ? 'collapse' : 'pit');
            return;
        }

        p.sq += (0 - p.sq) * Math.min(1, 12 * h);
        if (p.grounded) p.run += h * (this.speed / 62) * (1 - p.iceT * 0.35);
        var tiltTarget = p.grounded ? Utils.clamp(p.slopeVy / 900, -0.4, 0.4) : Utils.clamp(p.vy / 1400, -0.22, 0.3);
        p.tilt += (tiltTarget - p.tilt) * Math.min(1, 14 * h);
        this.updateCamY(h);
    },

    /* ---------- плавание ---------- */
    stepSwim: function (h) {
        var p = this.player, GY = GD.GROUND_Y;
        if (this._nmCd > 0) this._nmCd -= 1;   /* пауза между звуками, без setTimeout */
        if (p.jbuf > 0) { p.vy = Math.min(p.vy, SWIM_UP * 0.55); p.jbuf = 0; if (!this._swimSnd) { Sound.swim && Sound.swim(); } Save.get().totalJumps++; }
        var target = Input.jumpPressed ? SWIM_UP : SWIM_DOWN;
        p.vy += (target - p.vy) * Math.min(1, 6.5 * h);
        p.y += p.vy * h;
        if (p.y < SWIM_TOP) { p.y = SWIM_TOP; if (p.vy < 0) p.vy = 0; }
        // дно водоёма повторяет рельеф, иначе на подъёме герой окажется в грунте
        var floorY = this.terrainAt(this.scrollX);
        if (p.y > floorY) { p.y = floorY; if (p.vy > 0) p.vy = 0; }
        p.grounded = false;
        p.run += h * 2.2;
        p.tilt += (Utils.clamp(p.vy / 700, -0.4, 0.4) - p.tilt) * Math.min(1, 10 * h);
        p.sq += (0 - p.sq) * Math.min(1, 12 * h);
        // пузырьки
        if (!this.headless && Math.random() < h * 9) this.emit('ring', p.x - 12, p.y - 24, { vx: -30, vy: Utils.rand(-40, -14), life: 0.9, size: Utils.rand(2, 4), color: '#ffffff', grow: 2 });
    },

    /* ---------- объекты рядом с героем ---------- */
    _gatherNear: function () {
        var lv = this.level, xs = lv._xs;
        var lo = lowerBound(xs, this.scrollX - lv._maxExt - 140);
        var hi = upperBound(xs, this.scrollX + 740);
        var n = this.near; n.length = 0;
        for (var i = lo; i < hi; i++) n.push(i);
    },

    /* высота поверхности под героем (яма = «нет земли») */
    surfaceY: function (px, prevY) {
        // в башне земли нет: под героем только платформы, всё остальное — пустота
        var lv = this.level, near = this.near, sz = GD.PLAYER_SIZE, hw = sz / 2 - 2;
        var GY = GD.GROUND_Y, VOID = this.H + 100;
        // базовая высота — рельеф земли (по умолчанию плоский GY)
        var wxHere = px + this.scrollX - GD.PLAYER_X;
        var groundBase = this.terrainAt(wxHere, lv);
        /* Окружение crumble: провалившиеся куски земли перестают держать героя.
           Рисунок и физика берут ОДНУ И ТУ ЖЕ функцию Envs.crumbSolid. */
        var envHere = Envs.envAt(lv, wxHere);
        if (envHere === 'crumble' && groundBase < VOID) {
            var ck = Envs.crumbKey(wxHere);
            if (!Envs.crumbSolid(this, ck)) groundBase = VOID;
        }
        var best = groundBase, k, o, sup = -1, supT = '';
        for (k = 0; k < near.length; k++) {
            o = lv.objects[near[k]];
            if (o.t === 'g') {
                /* Провал совпадает с НАРИСОВАННЫМ: ровно [край, край+ширина].
                   Раньше зона пустоты была шире на sz/2 с каждой стороны, из-за
                   чего нельзя было приземлиться на дальний край ямы — визуально
                   игрок перепрыгивал, а падение засчитывалось. */
                var gs = o.x - this.scrollX + GD.PLAYER_X;
                if (px > gs && px < gs + o.w) best = VOID;
            }
        }
        for (k = 0; k < near.length; k++) {
            o = lv.objects[near[k]]; var oi = near[k];
            var sy = -1e9, x0, w;
            if (o.t === 'p') { x0 = o.x - this.scrollX + GD.PLAYER_X; w = o.w || 140; if (px > x0 - hw && px < x0 + w + hw) sy = GY + o.y; }
            else if (o.t === 'cr') { x0 = o.x - this.scrollX + GD.PLAYER_X; w = o.w || 90; if (px > x0 - hw && px < x0 + w + hw && this.crOffset(oi) < 6) sy = GY + o.y + this.crOffset(oi); }
            else if (o.t === 'mp') { var mp = this.posOf(o); w = o.w || 120; if (px > mp.x - hw && px < mp.x + w + hw) sy = mp.y; }
            else if (o.t === 'r') {
                var rx = o.x - this.scrollX + GD.PLAYER_X, rw = o.w || 160, rh = o.h || 50, ry = GY + (o.y || 0);
                if (px > rx - hw && px < rx + rw + hw) { var pct = Utils.clamp((px - rx) / rw, 0, 1); sy = o.dir === 1 ? ry - pct * rh : ry - (1 - pct) * rh; }
            } else if (o.t === 'sl') {
                var lx = o.x - this.scrollX + GD.PLAYER_X, lw = o.w || 160;
                if (px > lx - hw && px < lx + lw + hw) { var q = Utils.clamp((px - lx) / lw, 0, 1); sy = GY + o.y0 + q * (o.y1 - o.y0); }
            }
            if (sy > -1e8 && sy < best && prevY <= sy + 2) { best = sy; sup = oi; supT = o.t; }
        }
        this.supIdx = sup; this.supType = supT;
        return best;
    },

    /* ---------- столкновения и подбор предметов ---------- */
    collide: function (h) {
        var p = this.player, lv = this.level, sz = GD.PLAYER_SIZE, k, o, GY = GD.GROUND_Y;
        // мягкий режим: хитбокс героя чуть меньше — касание «差点» прощается
        var pad = this.assist ? 8 : 4;
        var pL = p.x - sz / 2 + pad, pR = p.x + sz / 2 - pad, pT = p.y - sz + pad, pB = p.y;
        var near = this.near, sx0 = GD.PLAYER_X - this.scrollX;
        var self = this;
        function circ(cx, cy, r) {   // круг против коробки героя
            var nx = Math.max(pL, Math.min(cx, pR)), ny = Math.max(pT, Math.min(cy, pB)), dx = cx - nx, dy = cy - ny;
            return dx * dx + dy * dy < r * r;
        }
        function box(x, y, w, hh) { return pR > x && pL < x + w && pB > y && pT < y + hh; }

        // монеты собираем в первую очередь (раньше любых выходов из функции)
        // монеты
        var coins = lv.coins;
        /* Магнит скина: близкие монеты сами тянутся к герою.
           Смещение magOff[k] НАКАПЛИВАЕТСЯ по кадрам — иначе монету
           каждый кадр снова считали бы с исходной точки и она не двигалась. */
        /* Магнит: работает и от скина, и от мастерской (берём максимум) */
        var magR = this.wsMagnetR();
        var cLo = lowerBound(lv._cxs, this.scrollX - (magR ? magR + 80 : 70)), cHi = upperBound(lv._cxs, this.scrollX + 90);
        for (k = cLo; k < cHi; k++) {
            if (this.coinSet[k]) continue;
            var c = coins[k], cx = c.x + sx0, cy3 = GY + c.y;
            if (magR) {
                var off = this.magOff[k];
                if (!off) { off = this.magOff[k] = { x: 0, y: 0 }; }
                var mdx = cx + off.x - p.x, mdy = cy3 + off.y - (p.y - sz / 2);
                var md = Math.sqrt(mdx * mdx + mdy * mdy);
                if (md < magR && md > 0.5) {
                    var mstep = Math.min(md, 6);
                    off.x -= mdx / md * mstep; off.y -= mdy / md * mstep;
                } else if (md >= magR) {
                    off.x *= 0.9; off.y *= 0.9;              // отошла — возвращается на место
                    if (Math.abs(off.x) < 0.2 && Math.abs(off.y) < 0.2) { off.x = 0; off.y = 0; }
                }
                cx += off.x; cy3 += off.y;
            }
            if (Math.abs(p.x - cx) < 32 && Math.abs((p.y - sz / 2) - cy3) < 34) {
                this.coinSet[k] = true;
                var mult = this.coinMul || 1;
                this.collectedCoins += mult;
                this.coinsTaken = (this.coinsTaken || 0) + 1;
                /* Бонус скина — процент от собранного. Копим дробную часть,
                   чтобы +5% за монету не терялись на каждой монете. */
                var cb = this.skinBonus('coin'), add = 0;
                if (cb > 0) {
                    this.coinPctAcc = (this.coinPctAcc || 0) + mult * cb;
                    add = Math.floor(this.coinPctAcc / 100);
                    if (add > 0) { this.bonusCoins += add; this.coinPctAcc -= add * 100; }
                }
                this.contract('coinsRun', mult + add);
                delete this.magOff[k];               // потянутая монета убрана — сбросим смещение
                this.addCombo(1);
                if (this.combo >= 3) Sound.coin(this.combo); else Sound.coin(0);
                this.coinFx(cx, cy3);
            }
        }

        // секретная реликвия уровня (спрятана в труднодоступном месте)
        if (lv.secret && !this.secretGot) {
            var sc2 = lv.secret, sgx = sc2.x + sx0, sgy = GY + sc2.y;
            if (Math.abs(p.x - sgx) < 36 && Math.abs((p.y - sz / 2) - sgy) < 42) {
                this.secretGot = true; this.bonusCoins += 5; this.contract('relics', 1); if (typeof Weekly !== 'undefined' && !this.practice && !this.dailyChallenge) Weekly.bump(Save.get(), 'relicsWeek', 1);
                this.addCombo(10);
                Sound.relic();
                this.hitStop(0.12); this.punch(0.2);
                this.burst(sgx, sgy, 26, '#ff5ad0');
                this.emit('ring', sgx, sgy, { color: '#ff5ad0', size: 10, life: 0.8, grow: 320 });
                this.flashFx('#ff5ad0', 0.4);
                this.floater(sgx, sgy - 40, T('secret.found'), '#ff5ad0');
            }
        }

        for (k = 0; k < near.length; k++) {
            var i = near[k]; o = lv.objects[i];
            var ox = o.x + sx0;
            /* Зона phase: опасные объекты мигают по такту — то опасны, то нет.
               Рисунок (render.js) считает это ТОЙ ЖЕ функцией Envs.phaseOn,
               поэтому невидимого удара быть не может. */
            if (o.phase && Envs.envAt(lv, o.x) === 'phase' && !Envs.phaseOn(o, this.levelTime, lv.bpm)) break;
            /* Боссовые атаки: снаряд опасен только в своей фазе и только
               во время вылазки. Проверка одна и та же, что и в render. */
            if ((o.t === 'bzf' || o.t === 'bzr') && !Boss.active(this, o)) break;
            switch (o.t) {
                case 'bzf': {   // падающий снаряд босса
                    var bz = Boss.fallPos(this, o);
                    /* Снаряд босса - не шип. Раньше здесь стоял die('spike'),
                       и игрок, погибший от выстрела, получал подсказку
                       «Шипы! прыгай за 60-80 px до края» - совет не про то.
                       Своего текста «Босс!» в игре было, но он не выдавался
                       ни разу за всю игру. */
                    if (bz.go && box(bz.x + sx0 - 15, bz.y, 30, 26)) { this.die('boss'); return; }
                    break;
                }
                case 'bzr': {   // вырастающий из земли снаряд босса
                    var br = Boss.risePos(this, o);
                    if (br.go && br.h > 8 && box(br.x + sx0 - 13, br.y - br.h, 26, br.h)) { this.die('boss'); return; }
                    break;
                }
                case 's': {
                    /* Шип стоит на МЕСТНОЙ земле - ровно там же, где его рисует
                       отрисовка. Иначе на ступенчатом рельефе комнат картинка
                       и хитбокс расходились: шип висел в воздухе или уходил
                       под землю, а убивал совсем не там, где видели. */
                    var sy = this.terrainAt(o.x + 16, lv);
                    if (pR > ox + 4 && pL < ox + 28 && pB > sy - 32 + 4 && pT < sy - 2) { this.die('spike'); return; }
                    break;
                }
                /* ---- ЧЕШИРСКИЙ ЛЕС 1.44 ---- */
                case 'th': {
                    /* терновник: широкий куст, перепрыгивается целиком */
                    var Bth = this.FOREST_BOX.th;
                    var thy = this.terrainAt(o.x + 22, lv);
                    if (box(ox + Bth.x, thy - Bth.top, Bth.w, Bth.top - Bth.bot)) { this.die('thorn'); return; }
                    break;
                }
                case 'hc': {
                    /* споровая шапка: сам гриб и облако спор над ним */
                    var Bhc = this.FOREST_BOX.hc;
                    var hcy = this.terrainAt(o.x + 20, lv);
                    if (box(ox + Bhc.x, hcy - Bhc.top, Bhc.w, Bhc.top - Bhc.bot)) { this.die('spore'); return; }
                    break;
                }
                case 'tc': {
                    /* катящаяся чашка: ходит по земле между x и x+w */
                    var Btc = this.FOREST_BOX.tc;
                    var ptc = this.wkPos(o);
                    if (box(ptc.x + Btc.x, ptc.y - Btc.top, Btc.w, Btc.top - Btc.bot)) { this.die('teacup'); return; }
                    break;
                }
                case 'hd': {
                    /* живая изгородь: высокая стена, перепрыгивается */
                    var Bhd = this.FOREST_BOX.hd;
                    var hdy = this.terrainAt(o.x + 23, lv);
                    if (box(ox + Bhd.x, hdy - Bhd.top, Bhd.w, Bhd.top - Bhd.bot)) { this.die('hedge'); return; }
                    break;
                }
                case 'gr': {
                    /* гриб-батут: безопасный, подбрасывает как трамплин */
                    var gry = this.terrainAt(o.x + 18, lv);
                    if (pR > ox && pL < ox + 36 && pB >= gry - 24 && pB <= gry + 4 && p.vy >= 0) {
                        p.vy = GD.TRAMPOLINE_FORCE * 1.05;
                        p.grounded = false; p.coyote = 0; p.jumpT = 0.22; p.sq = -0.3;
                        this.springAnim[i] = 0.35;
                        this.hitStop(0.04, true); this.punch(0.08);
                        if (window.Sound) Sound.trampoline();
                        if (this.springFx) this.springFx(ox + 18, gry - 22, 'b');
                        return;
                    }
                    break;
                }
                case 'cm': {
                    /* кот Чешира: мигает по своему ритму. Пока улыбка
                       видима — он смертелен, исчез — проходишь. */
                    var pcat = this.posOf(o);
                    if (Envs.blinkOn(o, this.levelTime) && circ(pcat.x, pcat.y, this.FOREST_BOX.cm.r)) { this.die('cat'); return; }
                    break;
                }
                /* ---- СКАЗОЧНЫЙ ЛЕС 1.44 ---- */
                case 'lg': {
                    var pwisp = this.posOf(o);
                    if (circ(pwisp.x, pwisp.y, this.FOREST_BOX.lg.r)) { this.die('wisp'); return; }
                    break;
                }
                case 'wl': {
                    if (this.killed[i]) break;
                    var pwl = this.wkPos(o);
                    /* размеры зоны — из FOREST_BOX: тот же источник, что и
                       рисунок волка в actors_forest.js. Раньше тут стояли
                       числа 36x30, а рисовали 62 px — «границы» не читались. */
                    var Bwl = this.FOREST_BOX.wl;
                    if (box(pwl.x + Bwl.x, pwl.y - Bwl.top, Bwl.w, Bwl.top - Bwl.bot)) {
                        if (p.vy > 60 && pB < pwl.y - 12) {          // прыжок сверху — раздавили
                            this.killed[i] = true; p.vy = -560; p.jumpT = 0.18; p.grounded = false; p.coyote = 0;
                            if (window.Sound) Sound.spring();
                            this.burst(pwl.x, pwl.y - 16, 14, '#ffd24a'); this.addCombo(2);
                            this.floater(pwl.x, pwl.y - 42, '+2', '#ffd24a');
                        } else { this.die('enemy'); return; }
                    }
                    break;
                }
                case 'rs': {
                    /* шипастая роза: куст с розами, шипы по всему объёму */
                    var Brs = this.FOREST_BOX.rs;
                    var rsy = this.terrainAt(o.x + 22, lv);
                    if (box(ox + Brs.x, rsy - Brs.top, Brs.w, Brs.top - Brs.bot)) { this.die('rose'); return; }
                    break;
                }
                case 'sg': {
                    /* ожившая статуя: просыпается от шагов, но стоит на месте */
                    var Bsg = this.FOREST_BOX.sg;
                    var sgy = this.terrainAt(o.x + 17, lv);
                    if (box(ox + 17 + Bsg.x, sgy - Bsg.top, Bsg.w, Bsg.top - Bsg.bot)) { this.die('statue'); return; }
                    break;
                }
                case 'cg': {
                    /* полночная карета: едет по земле, перепрыгивается целиком */
                    var Bcg = this.FOREST_BOX.cg;
                    var pcg = this.wkPos(o);
                    if (box(pcg.x + Bcg.x, pcg.y - Bcg.top, Bcg.w, Bcg.top - Bcg.bot)) { this.die('carriage'); return; }
                    break;
                }
                case 'sh': {
                    /* зеркальный осколок: висит в воздухе и покачивается */
                    var psh = this.posOf(o);
                    if (circ(psh.x, psh.y, this.FOREST_BOX.sh.r)) { this.die('shard'); return; }
                    break;
                }
                case 'cs': {   // шипы, свисающие сверху
                    var cy2 = GY + (o.y || -120);
                    if (pR > ox + 4 && pL < ox + 28 && pB > cy2 - 30 && pT < cy2 - 2 + 4) { this.die('spike'); return; }
                    break;
                }
                case 'blk': {
                    if (box(ox + 2, GY + o.y + 2, (o.w || 40) - 4, (o.h || 40) - 4)) { this.die('block'); return; }
                    break;
                }
                case 'sw': {
                    var ps = this.posOf(o); if (circ(ps.x, ps.y, (o.r || 18) - 2)) { this.die('saw'); return; }
                    break;
                }
                case 'mn': {
                    var pm = this.posOf(o); if (circ(pm.x, pm.y, 15)) { this.die('mine'); return; }
                    break;
                }
                case 'jf': {
                    var pj = this.posOf(o); if (circ(pj.x, pj.y - 2, 14)) { this.die('jelly'); return; }
                    break;
                }
                case 'fl': {
                    var pf = this.posOf(o); if (circ(pf.x, pf.y, 14)) { this.die('fly'); return; }
                    break;
                }
                case 'wk': {
                    if (this.killed[i]) break;
                    var pw = this.wkPos(o);
                    if (box(pw.x - 15, pw.y - 28, 30, 28)) {
                        if (p.vy > 60 && pB < pw.y - 12) {           // прыжок сверху — раздавили
                            this.killed[i] = true; p.vy = -560; p.jumpT = 0.18; p.grounded = false; p.coyote = 0;
                            Sound.spring(); this.burst(pw.x, pw.y - 14, 14, '#ffd24a'); this.addCombo(2); this.floater(pw.x, pw.y - 40, '+2', '#ffd24a');
                        } else { this.die('enemy'); return; }
                    }
                    break;
                }
                case 'pd': {
                    var pb = this.pdBall(o); if (circ(pb.x, pb.y, 15)) { this.die('pend'); return; }
                    break;
                }
                case 'rk': {
                    // опасен, пока падает и пока обломок не рассыпался (rubble = 1 → 0)
                    var pr = this.rockPos(o);
                    if (pr.active && pr.rubble > 0 && circ(pr.x, pr.y, pr.landed ? 19 : 20)) { this.die('rock'); return; }
                    // момент удара: пыль и осколки, чтобы было видно, где упало
                    if (pr.active && pr.landed && pr.sinceLand >= 0 && pr.sinceLand < h * 1.5) {
                        this.emit('ring', pr.x, pr.y + 16, { color: '#ffd9a0', size: 12, life: 0.35, grow: 200 });
                        for (var rz = 0; rz < 4; rz++) this.emit('spark', pr.x, pr.y + 14, { vx: Utils.rand(-160, 160), vy: Utils.rand(-260, -80), g: 700, life: 0.4, size: Utils.rand(3, 6), color: '#d8cce8' });
                    }
                    break;
                }
                case 'tw': {   // крутящийся вентиль: лопасти на земле, касание — смерть
                    /* Хитбокс = диск, который описывают лопасти, иначе игрок
                       задевал бы невидимую зону выше картинки */
                    var twx = o.x - this.scrollX + GD.PLAYER_X, twy = this.terrainAt(o.x) - 24;
                    var twr = (o.reach || 22) + 2;
                    if (box(twx - twr, twy - twr, twr * 2, twr * 2)) { this.die('spike'); return; }
                    break;
                }
                case 'sn': {   // ползун: ползёт по земле туда-сюда
                    var sq3 = this.snPos(o);
                    if (box(sq3.x - 17, sq3.y - 13, 34, 13)) { this.die('spike'); return; }
                    break;
                }
                case 'ar': {   // выдвижной шип: периодически выскакивает из земли
                    var ar3 = this.arPos(o);
                    if (ar3.h > 5 && box(ar3.x - 8, ar3.y - ar3.h, 16, ar3.h)) { this.die('spike'); return; }
                    break;
                }
                case 'bo': {
                    // катящийся валун: сверху можно прыгнуть и разбить, сбоку — смерть
                    if (this.killed[i]) break;
                    var pb2 = this.boPos(o);
                    if (circ(pb2.x, pb2.y, pb2.r - 2)) {
                        if (p.vy > 60 && pB < pb2.y - 10) {
                            this.killed[i] = true; p.vy = -520; p.jumpT = 0.18; p.grounded = false; p.coyote = 0;
                            Sound.spring(); this.burst(pb2.x, pb2.y, 16, '#cfc6da'); this.addCombo(2);
                            this.floater(pb2.x, pb2.y - 34, '+2', '#ffd24a');
                        } else { this.die('rock'); return; }
                    }
                    break;
                }
                case 'dr': {
                    // дрон: висит и покачивается — проскочить можно только под ним или перепрыгнув
                    var pdr = this.posOf(o);
                    if (circ(pdr.x, pdr.y, (o.r || 17) - 2)) { this.die('drone'); return; }
                    break;
                }
                case 'gt': {
                    // геотермальная струя: предупреждение -> выброс пара
                    var fg = this.cyc(o), gh = o.h || 150;
                    if (fg >= 0.55 && fg < 0.9) {
                        var gx = o.x - this.scrollX + GD.PLAYER_X;
                        if (box(gx - 13, GY + (o.y || 0) - gh * (fg - 0.55) / 0.35, 26, gh * (fg - 0.55) / 0.35)) { this.die('steam'); return; }
                    }
                    break;
                }
                case 'cv': break;                                     // конвейер меняет скорость, не убивает
                case 'fj': {
                    var f = this.cyc(o);
                    if (f >= 0.72 && box(ox + 2, GY + (o.y || 0) - (o.h || 80), 26, (o.h || 80))) { this.die('fire'); return; }
                    break;
                }
                case 'ps': {
                    var f2 = this.cyc(o), n2 = Math.max(1, Math.round((o.w || 30) / 30));
                    if (f2 >= 0.55 && box(ox + 4, GY + (o.y || 0) - 30, n2 * 30 - 8, 28)) { this.die('spike'); return; }
                    break;
                }
                case 'j': case 'b': {
                    /* Пружина стоит на земле по ЦЕНТРУ: на склоне левый край
                       объекта стоит на другой высоте, и прыжок срабатывал бы
                       не там, где пружина на самом деле нарисована. */
                    var jh = o.t === 'b' ? 18 : 14, jw = o.t === 'b' ? 34 : 30;
                    var jy = this.terrainAt(o.x + jw / 2);
                    if (pR > ox && pL < ox + jw && pB >= jy - jh && pB <= jy + 4 && p.vy >= 0) {
                        /* Скин может дать шанс усиленной пружины/трамплина */
                        var sb = this.skinBonus('spring');
                        var boost = sb > 0 && Math.random() * 100 < sb ? 1.1 : 1;
                        p.vy = (o.t === 'b' ? GD.TRAMPOLINE_FORCE : GD.SPRING_FORCE) * boost;
                        p.grounded = false; p.coyote = 0; p.jumpT = 0.2; p.sq = -0.25;
                        this.springAnim[i] = 0.35;
                        this.hitStop(0.045, true); this.punch(o.t === 'b' ? 0.09 : 0.06);
                        if (o.t === 'b') Sound.trampoline(); else Sound.spring();
                        this.springFx(ox + jw / 2, jy - jh, o.t);
                        return;
                    }
                    break;
                }
                case 'tb': {
                    if (this.tbSet[i]) break;
                    var ty = GY + (o.y || -150);
                    if (pR > ox && pL < ox + 30 && pB >= ty - 18 && pT <= ty + 4) {
                        this.tbSet[i] = true;
                        p.vy = GD.TRAMPOLINE_FORCE; p.grounded = false; p.coyote = 0; p.jumpT = 0.2; p.sq = -0.25;
                        this.springAnim[i] = 0.35;
                        Sound.trampoline();
                        this.springFx(ox + 15, ty - 18, 'b');
                        return;
                    }
                    break;
                }
                case 'o': {
                    if (this.orbSet[i]) break;
                    var oy = GY + (o.y || -40);
                    if (Math.abs(p.x - ox) < 34 && Math.abs((p.y - sz / 2) - oy) < 36 && (p.jbuf > 0 || Input.jumpPressed) && !p.grounded) {
                        this.orbSet[i] = true; p.jbuf = 0;
                        p.vy = GD.ORB_FORCE; p.coyote = 0; p.jumpT = 0.18;
                        // бонус скина: шанс усиленного кольца (двойной заряд)
                        var strong = this.skinBonus('orb') > 0 && Math.random() * 100 < this.skinBonus('orb');
                        if (strong) { p.vy = GD.ORB_FORCE * 1.22; p.jumpT = 0.26; }
                        Sound.orb(); this.orbFx(ox, oy, strong);
                    }
                    break;
                }
                case 'ch': {
                    if (this.chestSet[i]) break;
                    var cy = GY + (o.y || -60);
                    if (Math.abs(p.x - (ox + 15)) < 32 && Math.abs((p.y - sz / 2) - (cy + 11)) < 34) {
                        this.chestSet[i] = this.levelTime;
                        var chestCoins = 5 + this.skinBonus('chest');
                        this.bonusCoins += chestCoins;
                        this.addCombo(5);
                        Sound.chest();
                        this.hitStop(0.07); this.punch(0.12);
                        this.burst(ox + 15, cy + 6, 16, '#ffd24a');
                        this.floater(ox + 15, cy - 14, '+' + chestCoins, '#ffd24a');
                    }
                    break;
                }
                case 'w': {   // портал на другой уровень (спрятан в труднодоступном месте)
                    if (this.warpSet[i] || this.finishT >= 0) break;
                    var wy = GY + (o.y || 0);
                    if (Math.abs(p.x - ox) < 30 && Math.abs((p.y - sz / 2) - wy) < 46) {
                        this.warpSet[i] = this.levelTime;
                        this.warpTo = this.portalTarget();
                        /* говорим игроку, куда его унесло: +2 или -5 уровней.
                           Без этого портал выглядел как случайная потеря прогресса. */
                        var pwd = this.warpTo - this.levelIndex;
                        this.floater(ox, wy - 52, (pwd > 0 ? '+' : '') + pwd, '#e08cff');
                        this.portalFloat = (pwd > 0 ? '+' : '') + pwd;
                        Sound.portal();
                        this.burst(ox, wy - 18, 30, '#e08cff');
                        this.emit('ring', ox, wy - 18, { color: '#e08cff', size: 10, life: 0.6, grow: 320 });
                        this.flashFx('#e08cff', 0.7);
                        this.beginFinish(); this.finishT = 0.45;   // быстрый уход в портал
                        return;
                    }
                    break;
                }
                case 'rv': {
                    if (this.rvSet[i]) break;
                    if (this.scrollX >= o.x && this.scrollX < o.x + o.w) {
                        this.rvSet[i] = true;
                        this.dir = -1; this.revT = o.dur || 0.7;
                        Sound.rewind();
                        this.flashFx('#ffe680', 0.4); this.shake = Math.max(this.shake, 3);
                        this.floater(GD.PLAYER_X + 60, 150, T('hud.rewind'), '#ffe680');
                    }
                    break;
                }
                case 'lv': {   // лавовое озеро: смерть при касании
                    var lw = o.w || 120, ly = GY + (o.y || 0) - 10;
                    if (pR > ox && pL < ox + lw && pB > ly) { this.die('lava'); return; }
                    break;
                }
                case 'ic': {   // ледяная полоса: скольжение
                    var iw = o.w || 120;
                    if (pR > ox && pL < ox + iw && p.grounded) p.iceT = 1;
                    break;
                }
                case 'sd': {   // ускоритель: кратковременный разгон
                    var sdt = (o.dur || 0.9) * (1 + this.skinBonus('dash') / 100);
                    if (this.scrollX >= o.x && this.scrollX < o.x + (o.w || 60)) this.boostT = Math.min(2.2, sdt);
                    break;
                }
            }
        }

    },

    addCombo: function (n) {
        var before = this.multiplier();
        this.combo += n; this.comboTimer = 2.2;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        // смена ступени множителя — короткий всплеск для ощущения прогресса
        if (this.multiplier() > before && !this.headless) {
            var m = this.multiplier();
            this.emit('ring', GD.PLAYER_X, this.player.y - 70, { color: this.multColor(), size: 8, life: 0.5, grow: 260 });
            this.floater(GD.PLAYER_X, this.player.y - 100, '×' + m, this.multColor());
            if (m >= 5) { this.hitStop(0.05); this.punch(0.10); this.flashFx(this.multColor(), 0.22); }
            if (m === 8) { this.flashFx('#ff7ab8', 0.4); this.shake = Math.max(this.shake, 5); }
        }
    },
    /* множитель очков растёт по ступеням комбо: x1 .. x8 */
    multiplier: function () { return this.multiplierFor(this.combo); },
    multiplierFor: function (v) {
        return v >= 60 ? 8 : v >= 45 ? 7 : v >= 32 ? 6 : v >= 22 ? 5 : v >= 14 ? 4 : v >= 8 ? 3 : v >= 4 ? 2 : 1;
    },
    multColor: function () {
        var m = this.multiplier();
        return m >= 7 ? '#ff7ab8' : m >= 5 ? '#ff5ad0' : m >= 3 ? '#ffd24a' : '#7dfbff';
    },

    /* ---------- события героя ---------- */
    onJump: function () {
        Sound.jump();
        var p = this.player;
        p.sq = -0.28;
        if (this.headless) return;
        for (var i = 0; i < 6; i++) this.emit('dust', p.x + Utils.rand(-12, 6), p.y - 2, { vx: Utils.rand(-70, -20), vy: Utils.rand(-30, -5), size: Utils.rand(4, 7), life: 0.4, color: this.level.pal.lip });
    },
    onLand: function () {
        var p = this.player;
        p.sq = 0.3; p.landT = 0.16;
        if (p.vy > 250) Sound.land();
        // тяжёлое приземление — короткая заморозка и толчок камеры
        if (p.vy > 700) { this.hitStop(0.05); this.punch(0.10); }
        else if (p.vy > 450) { this.punch(0.05); }
        if (this.headless) return;
        var n = p.vy > 500 ? 9 : 5;
        for (var i = 0; i < n; i++) this.emit('dust', p.x + Utils.rand(-16, 16), p.y - 2, { vx: Utils.rand(-90, 90), vy: Utils.rand(-70, -10), size: Utils.rand(4, 8), life: 0.45, color: this.level.pal.lip });
        if (p.vy > 700) this.shake = Math.max(this.shake, 2.2);
    },
    onSlopeLaunch: function () {
        Sound.spring();
        if (this.headless) return;
        var p = this.player;
        this.emit('ring', p.x, p.y - 10, { color: '#ffffff', size: 6, life: 0.3, grow: 160 });
        for (var i = 0; i < 6; i++) this.emit('spark', p.x, p.y - 6, { vx: Utils.rand(-80, 20), vy: Utils.rand(-120, -20), g: 400, life: 0.4, size: 4, color: '#ffe680', add: true });
    },

    /* ---------- портал: куда он ведёт ----------
       Раньше у каждого портала в данных уровня был один заданный target, и
       все семь порталов вели на заранее прописанные номера. Теперь любой
       портал отправляет на +2 или -5 уровней от текущего, выбор случайный.

       Границы: за пределы списка уровней не выходим. Если один из вариантов
       недопустим (у первых и последних уровней), берём второй; если
       недопустимы оба - остаёмся на текущем. */
    portalTarget: function () {
        var cur = this.levelIndex, last = GD.levels.length - 1;
        var opts = [cur + 2, cur - 5].filter(function (v) { return v >= 0 && v <= last; });
        if (!opts.length) return cur;
        return opts[Math.floor(Math.random() * opts.length)];
    },

    /* ---------- смерть и завершение ---------- */
    die: function (cause) {
        var p = this.player;
        if (p.dead || this.finishT >= 0 || this.invT > 0) return;
        /* СПАСЕНИЯ: сначала мягкий режим (один раз за забег), затем страховка
           мастерской (заряды = уровень). Оба переносят героя в безопасное место
           и дают короткую неуязвимость; смерть не засчитывается. */
        if (this.assist && !this.assistSaveUsed) {
            this.assistSaveUsed = true;
            this.deathX = this.scrollX;
            this.revive('assist.saved', 2.5);
            return;
        }
        if (this.shieldCharges > 0) {
            var shieldPct = this.wsBonus('shieldcoin');
            if (shieldPct > 0 && Math.random() * 100 < shieldPct) {
                this.shieldCharges--;
                this.deathX = this.scrollX;
                this.revive('shield.saved', 1.5);
                return;
            }
        }
        p.dead = true; this.deadTimer = 0; this.deathCause = cause;
        this.deathX = this.scrollX;
        this.shake = 11;
        this.hitStop(0.10, true);      // заморозка в момент смерти — удар читается
        this.punch(0.22);            // зум-толчок
        this.flashFx(cause === 'lava' ? '#ff8a2a' : '#ffffff', 0.55);
        if (!this.headless) { this.timeScale = 0.3; this.slowT = 0.35; }
        Sound.stopMusic(); Sound.die();
        if (window.YSDK) YSDK.gameplayStop();
        this.deathFx();
        var sd = Save.get();
        if (!this.practice && !this.dailyChallenge) {
            this.keepBest();          // лучшая попытка становится эталоном для подсказки
            sd.totalDeaths++; sd.totalAttempts++; sd._rsyaCount = (sd._rsyaCount || 0) + 1;
            this.runDeaths = (this.runDeaths || 0) + 1; if (typeof Weekly !== 'undefined' && !this.practice && !this.dailyChallenge) Weekly.bump(Save.get(), 'deathsWeek', 1);   // смерти за ТЕКУЩУЮ попытку
            // статистика смертей по уровню -> предлагаем мягкий режим при частых смертях
            sd.deathsByLevel = sd.deathsByLevel || {};
            var dIdx = this.level ? this.level.sid : (this.levelIndex + 1);
            sd.deathsByLevel[dIdx] = (sd.deathsByLevel[dIdx] || 0) + 1;
            if (!sd.settings.assist && !sd.assistSuggested && sd.deathsByLevel[dIdx] >= ASSIST_SUGGEST_AT) {
                sd.assistSuggested = 1;
                if (window.UI) UI.onAssistSuggested();
            }
            Save.commit();
        }
        Input.reset();
    },

    onDeadDone: function () {
        this.state = 'dead';
        if (window.UI) UI.showDead();
    },

    /* Воскрешение за поощряемую рекламу.
       Важно: место смерти может быть НЕБЕЗОПАСНЫМ (яма, шип, блок) — тогда игрока
       не видно (он ниже/внутри геометрии) и он сразу гибнет. Поэтому ищем безопасную
       точку рядом с местом смерти и ставим героя на землю. */
    revive: function (msgKey, invOverride) {
        var p = this.player, safe = this.findSafeSpot(this.deathX || this.scrollX);
        this.state = 'playing';
        p.dead = false; p.vy = 0; p.jbuf = 0; p.coyote = 0; p.sq = 0; p.tilt = 0;
        p.grounded = true; p.airT = 0; p.landT = 0; p.jumpT = 0; p.driftT = 0;
        this.deadTimer = 0; this.timeScale = 1; this.slowT = 0;
        this.shake = 0; this.freezeT = 0; this.rewindFx = 0;
        this.scrollX = safe;
        p.x = GD.PLAYER_X;
        // ровно на линию земли (с учётом рельефа)
        p.y = this.terrainAt(safe);
        this._lastGY = p.y;
        this.invT = invOverride !== undefined ? invOverride : 3.0 + this.skinBonus('inv');
        /* «Замедление» мастерской: после воскрешения время идёт медленнее */
        var sm = this.wsBonus('slowmo');
        if (sm > 0) { this.timeScale = 0.6; this.slowT = sm; }
        this.shake = 4; this.flashFx('#7dfbff', 0.6);
        this.emit('ring', GD.PLAYER_X, p.y - 24, { color: '#7dfbff', size: 10, life: 0.7, grow: 260 });
        this.floater(GD.PLAYER_X, p.y - 80, T(msgKey || 'revive'), '#7dfbff');
        this.deathCount = (this.deathCount || 0) + 1;
        if (window.Sound) Sound.startMusic(this.level.bpm, this.level.music);
        if (window.YSDK) YSDK.gameplayStart();
        if (window.UI) UI.hideOverlays();
    },

    /* Ищет безопасный scrollX рядом с fromX: без ям, наземных шипов, блоков и лавы
       в окне ±M. В башне дополнительно требует платформу под героем (там нет земли).
       Возвращает найденный scrollX (или fromX, если безопасного нет). */
    findSafeSpot: function (fromX, needPlatform) {
        var lv = this.level, M = 150, self = this;
        var blocked = { s: 1, g: 1, lv: 1, ic: 1, sd: 1, w: 1, rv: 1, ch: 1, j: 1, b: 1, blk: 1, p: 1, mp: 1, sl: 1, r: 1, cr: 1 };
        function safeAt(x) {
            if (x < 400) return false;                    // слишком близко к старту
            if (needPlatform && self.platformYAt(x) === null) return false;
            for (var i = 0; i < lv.objects.length; i++) {
                var o = lv.objects[i];
                if (!blocked[o.t]) continue;
                var w = o.w || 34, ext = w / 2 + 20;
                if (o.t === 'blk' && (o.y + (o.h || 0)) < -140) continue;   // высокий блок не мешает
                if (o.x + ext < x - M || o.x - ext > x + M) continue;
                return false;
            }
            return true;
        }
        // пробуем сначала чуть назад от места смерти, потом — вперёд
        for (var back = 0; back <= 1400; back += 20) {
            for (var dir = -1; dir <= 1; dir += 2) {
                var x = Math.round(fromX + dir * back);
                if (safeAt(x)) return Math.max(0, x);
            }
        }
        return Math.max(0, Math.round(fromX));
    },

    /* высота платформы под героем в башне (для воскрешения).
       Сравниваем в МИРОВЫХ координатах: платформа под игроком, когда
       o.x <= pxWorld + 16 && o.x + w >= pxWorld - 16, где pxWorld = scrollX + PLAYER_X.
       Берём самую НИЗКУЮ платформу — чтобы герой не появлялся у самой вершины. */
    platformYAt: function (x) {
        var lv = this.level, GY = GD.GROUND_Y, pxWorld = x + GD.PLAYER_X, best = null;
        for (var i = 0; i < lv.objects.length; i++) {
            var o = lv.objects[i];
            if (o.t !== 'p') continue;                    // только статические
            var w = o.w || 120;
            if (o.x > pxWorld + 16 || o.x + w < pxWorld - 16) continue;
            var oy = GY + (o.y || 0);
            if (best === null || oy > best) best = oy;    // ниже = больше значение y
        }
        return best;
    },

    /* высота ближайшей статической платформы (страховка для башни) */
    nearestPlatformY: function (x) {
        var lv = this.level, GY = GD.GROUND_Y, best = null, bestD = 1e9;
        for (var i = 0; i < lv.objects.length; i++) {
            var o = lv.objects[i];
            if (o.t !== 'p') continue;
            var w = o.w || 120, cx = o.x + w / 2, d = Math.abs(cx - (x + GD.PLAYER_X));
            if (d < bestD) { bestD = d; best = GY + (o.y || 0); }
        }
        return best;
    },

    /* сдвигает scrollX так, чтобы герой оказался над ближайшей платформой */
    scrollXOverPlatform: function (x) {
        var lv = this.level, best = null, bestD = 1e9;
        for (var i = 0; i < lv.objects.length; i++) {
            var o = lv.objects[i];
            if (o.t !== 'p') continue;
            var w = o.w || 120, d = Math.abs((o.x + w / 2) - (x + GD.PLAYER_X));
            if (d < bestD) { bestD = d; best = o.x + w / 2 - GD.PLAYER_X; }
        }
        return best === null ? x : Math.max(0, Math.round(best));
    },

    finishLevel: function () {
        if (this.state === 'complete') return;
        this.state = 'complete';
        var res = this.onLevelComplete();
        this.lastResult = res;
        if (window.UI) UI.showComplete(res);
    },

    coinTotal: function () { return this.level ? this.level.coins.length : 0; },

    /* БОНУС СКИНА (мета-прогрессия). Слабые эффекты, не ломают баланс:
         coin   — процент монет за каждую собранную (5 = +5%)
         magnet — сила магнита; радиус = 100 + magnet*2 px
         chest  — добавка монет к сундуку
         orb    — шанс, что кольцо даст двойной заряд (%)
         spring — шанс усиленной пружины (%)
         dash   — добавка к длительности разгона (%)
         inv    — добавка к неуязвимости после воскрешения (сек)
       Бонусы есть только у редких+ скинов — обычные остаются нейтральными. */
    /* ---------- прогресс контрактов ---------- */
    /* Сюда сходятся события забега. Не трогаем сохранение, если контракта нет. */
    contract: function (kind, amount) {
        /* тренировка и чужой код дня не двигают прогресс кампании */
        if (this.practice || this.dailyChallenge) return;
        var sd = Save.get();
        /* модули прогресса подключаются отдельными файлами — проверяем
           наличие, иначе игра падает на ReferenceError вместо работы */
        if (typeof Contracts !== 'undefined') Contracts.bump(sd, kind, amount);
        if (typeof Weekly !== 'undefined') {
            Weekly.bump(sd, kind, amount);
            if (kind === 'coinsRun') Weekly.bump(sd, 'coinsTotal', amount);
        }
    },

    skinBonus: function (kind) {
        var id = Save.get().selectedSkin, b = null;
        for (var i = 0; i < GD.skins.length; i++) if (GD.skins[i].id === id) { b = GD.skins[i].bonus; break; }
        return (b && typeof b[kind] === 'number') ? b[kind] : 0;
    },

    /* ---------- МАСТЕРСКАЯ (постоянные улучшения за монеты) ---------- */
    /* Все бонусы берём из Save, поэтому работают и в уровне, и в тренировке. */
    wsLevel: function (id) {
        if (typeof Workshop === 'undefined') return 0;
        return Workshop.level(Save.get(), id);
    },
    wsBonus: function (id) {
        if (typeof Workshop === 'undefined') return 0;
        return Workshop.bonus(Save.get(), id);
    },
    /* стартовое комбо множителя */
    wsStartCombo: function () { return this.wsBonus('combo'); },
    /* радиус магнита (px): скин даёт 100 + magnet*2, мастерская — до 210 */
    wsMagnetR: function () {
        var skin = this.skinBonus('magnet');
        var ws = this.wsBonus('magnet');
        return Math.max(skin > 0 ? 100 + skin * 2 : 0, ws);
    },
    /* Звёзды: 1 — уровень пройден, 2 — 50% монет, 3 — ВСЕ 100% монет.
       Третья звезда = «идеальное прохождение»: это даёт отдельную цель для перебивания
       рекордов и отдельный лидерборд (см. sd.perfect). */
    starsFor: function (collected, total) {
        if (total <= 0) return 3;
        var pct = collected / total;
        return pct >= 0.999999 ? 3 : pct >= 0.5 ? 2 : 1;
    },

    /* сохранение результата и проверка наград */
    onLevelComplete: function () {
        var sd = Save.get(), idx = this.levelIndex, lv = this.level;
        var total = this.coinTotal();
        /* Звёзды считаем по числу РЕАЛЬНО подобранных монет, а не по сумме
           с бонусами: иначе скин «+% монет», сундук или двойной модификатор
           давали бы третью звезду без сбора всех монет. */
        var stars = this.starsFor(this.coinsTaken || 0, total);
        var warp = this.warpTo >= 0 && this.warpTo < GD.levels.length ? this.warpTo : -1;
        var rt = Math.round((this.realTime || 0) * 100) / 100;
        /* ---- «Прорыв»: финиш на 60 км, награда — только собранные монеты ---- */
        if (this.endless) {
            var eCoins = this.collectedCoins + this.bonusCoins;
            var eDist = window.Endless ? Endless.dist() : 0;
            if (eDist > (sd.endlessBest || 0)) sd.endlessBest = Math.round(eDist);
            sd.totalCoins = (sd.totalCoins || 0) + eCoins;
            sd.totalEarned = (sd.totalEarned || 0) + eCoins;
            var res = { endless: true, distance: eDist, stars: stars, portalFloat: this.portalFloat || '', coins: eCoins, total: total, combo: this.maxCombo, time: rt,
                    attempt: this.attempt, newSkins: [], newAch: [], dailyBonus: 0, bestTime: false, index: idx, newStarsGained: 0, warp: -1,
                    comboBonus: 0, comboMult: 1, gotRelic: false, gotPerfect: false, dailyTasks: [] };
            if (window.Endless) Endless.stop();
            res.newAch = Save.checkAchievements();
            res.newSkins = Save.checkSkinUnlocks();
            Save.commit();
            return res;
        }
        /* ---- код дня: отдельный зачёт, кампанию не трогаем ---- */
        if (this.dailyChallenge) {
            var dcCode = this.dailyChallenge;
            var pct = total > 0 ? Math.round((this.coinsTaken || 0) / total * 100) : 100;
            if (!sd.dayResults) sd.dayResults = {};
            var prev = sd.dayResults[dcCode];
            var rec = { code: dcCode, coinsPct: pct, time: rt, perfect: stars >= 3 };
            if (!prev || rec.time < prev.time || (rec.time === prev.time && pct > prev.coinsPct)) sd.dayResults[dcCode] = rec;
            var dCoins = this.collectedCoins + this.bonusCoins;
            sd.totalCoins = (sd.totalCoins || 0) + dCoins;
            sd.totalEarned = (sd.totalEarned || 0) + dCoins;
            var res = { stars: stars, portalFloat: this.portalFloat || '', coins: dCoins, total: total, combo: this.maxCombo, time: rt,
                    attempt: this.attempt, newSkins: [], newAch: [], dailyBonus: 0, bestTime: false, index: idx, newStarsGained: 0, warp: -1,
                    comboBonus: 0, comboMult: 1, gotRelic: false, gotPerfect: stars >= 3, dailyTasks: [], dailyChallenge: dcCode, dayPct: pct };
            res.newAch = Save.checkAchievements();
            res.newSkins = Save.checkSkinUnlocks();
            Save.commit();
            if (window.YSDK) YSDK.reportProgress(sd, idx, res);
            return res;
        }
        var res = { stars: stars, portalFloat: this.portalFloat || '', coins: this.collectedCoins + this.bonusCoins, total: total, combo: this.maxCombo, time: rt,
                    attempt: this.attempt, newSkins: [], newAch: [], dailyBonus: 0, bestTime: false, index: idx, newStarsGained: 0, warp: warp,
                    comboBonus: 0, comboMult: 1, gotRelic: false, gotPerfect: false, dailyTasks: [], practice: this.practice };
        if (!this.practice) {
            var earned = 0;
            // страховка: старые/повреждённые сохранения не должны ломать прохождение
            if (!sd.bestProgress) sd.bestProgress = {};
            if (!sd.stars) sd.stars = {};
            if (!sd.unlockedLevels) sd.unlockedLevels = [0];
            if (!sd.perfect) sd.perfect = {};
            /* записи ведём по постоянному номеру уровня, а не по индексу:
               список уровней менялся и больше не должен ломать прогресс */
            var sv = lv.sid !== undefined ? lv.sid : (idx + 1);
            var oldStars = sd.stars[sv] || 0;
            var upTo = warp >= 0 ? warp : idx + 1;
            for (var u = 0; u <= upTo && u < GD.levels.length; u++) if (sd.unlockedLevels.indexOf(u) < 0) sd.unlockedLevels.push(u);
            if (sd.bestProgress[sv] === undefined) sd.bestProgress[sv] = 100;
            sd.stars[sv] = Math.max(oldStars, stars);
            res.newStarsGained = sd.stars[sv] - oldStars;
            // идеальное прохождение = собраны ВСЕ монеты
            if (stars >= 3 && !sd.perfect[sv]) { sd.perfect[sv] = 1; res.gotPerfect = true; if (typeof Weekly !== 'undefined') Weekly.bump(sd, 'perfectWeek', 1); }
            res.perfectCount = Object.keys(sd.perfect).filter(function (k) { return sd.perfect[k]; }).length;
            sd.totalStars = Save.totalStars();
            sd.totalCoins += this.collectedCoins + this.bonusCoins;
            earned += this.collectedCoins + this.bonusCoins;
            /* НАБОРЫ СКИНОВ: каждый закрытый набор даёт +5% монет за уровень.
               Считаем от собранного, но НЕ подмешиваем в звёзды: звёзды уже
               посчитаны выше, иначе наборы упрощали бы «идеал». */
            var setPct = Save.setCoinPct ? Save.setCoinPct() : 0;
            if (setPct > 0) {
                var setAdd = Math.round((this.collectedCoins + this.bonusCoins) * setPct / 100);
                if (setAdd > 0) {
                    sd.totalCoins += setAdd; earned += setAdd;
                    res.setBonus = setAdd; res.setPct = setPct;
                    res.coins += setAdd; res.total += setAdd;
                }
            }
            /* БОНУС ОТ РЕЛИКВИЙ: +1% за каждую найденную, максимум +25%.
               Монеты не влияют на проходимость, поэтому это безопасная награда. */
            var rp = Save.relicCoinPct();
            if (rp > 0) {
                var rAdd = Math.round((this.collectedCoins + this.bonusCoins) * rp / 100);
                sd.totalCoins += rAdd; earned += rAdd;
                res.relicBonus = rAdd;
                res.relicPct = rp;
            }
            /* ПОРТАЛ: время уровня не засчитывается (warp >= 0), поэтому
               даём компенсацию монетами — иначе игрок без причины теряет
               выгоду, даже не понимая правила. */
            if (warp >= 0) {
                var pAdd = Math.round((this.collectedCoins + this.bonusCoins) * 0.25);
                sd.totalCoins += pAdd; earned += pAdd;
                res.portalBonus = pAdd;
            }
            /* «Алчный»: осознанный размен — меньше монет за уровень,
               но больше очков сезона (множитель в Weekly.bump).
               Штраф показываем в итогах, чтобы он не был скрытым. */
            var wsG = this.wsBonus('greedy');
            if (wsG < 0) {
                var pct = -wsG;
                var take = Math.round((this.collectedCoins + this.bonusCoins) * pct / 100);
                take = Math.min(take, sd.totalCoins);
                sd.totalCoins -= take;
                res.greedyPenalty = take;
            }

            if (typeof Weekly !== 'undefined') Weekly.bump(sd, 'levelsWeek', 1);
            /* ---- прогресс контрактов по итогам забега ---- */
            this.contract('combo', this.maxCombo);
            if (!(this.runDeaths > 0)) this.contract('clean', 1);
            if (stars >= 3) this.contract('perfect', 1);
            /* уровень с зоной окружения засчитываем один раз за игрока */
            if (lv.envZones && lv.envZones.length) {
                if (!sd.envCounted) sd.envCounted = {};
                if (!sd.envCounted[idx]) { sd.envCounted[idx] = 1; this.contract('envKills', 1); }
            }
            /* время на боссе: цель контракта задана в секундах */
            if (lv.boss && typeof Contracts !== 'undefined') {
                var act = Contracts.active(sd);
                if (act && act.def.type === 'bossTime' && rt <= act.def.need) this.contract('bossTime', 1);
            }
            // награда за длинное комбо: множитель даёт дополнительные монеты
            // (считаем по максимальному комбо за уровень, а не по текущему — к финишу он сбрасывается)
            if (this.maxCombo >= 4) {
                var mm = this.multiplierFor(this.maxCombo);
                res.comboMult = mm;
                res.comboBonus = Math.round(this.maxCombo * (mm - 1) * 0.5);
                if (res.comboBonus > 0) { sd.totalCoins += res.comboBonus; earned += res.comboBonus; }
            }
            // секретная реликвия засчитывается один раз за уровень
            if (this.secretGot && sd.secretCoins) { sd.secretCoins[sv] = true; res.gotRelic = true; }
            var t = rt, bt = 'bestTime_' + sv;
            if (warp < 0) { if (!sd[bt] || t < sd[bt]) { sd[bt] = t; res.bestTime = true; } if (!sd.leaderboard[sv] || t < sd.leaderboard[sv]) sd.leaderboard[sv] = t; }
            if (this.maxCombo > (sd.bestCombo || 0)) sd.bestCombo = this.maxCombo;
            /* ---- флаги для коллекционерских достижений ---- */
            if (!sd.cleanLevel) sd.cleanLevel = {};
            if (!sd.bossDone) sd.bossDone = {};
                        /* «без единой смерти»: в забеге не умерли ни разу */
            if (!(this.runDeaths > 0)) sd.cleanLevel[sv] = 1;
            if (lv.boss) sd.bossDone[sv] = 1;
            /* ---- ЛЕСНЫЕ УРОВНИ 1.45 (условия особых скинов) ----
               Считаем отдельно от cleanLevel: нужно знать, сколько ИМЕННО
               лесных уровней (миры 5 и 6) пройдено, а сколько — без единой
               смерти. Общий счётчик «чистых уровней» для этого не годится:
               ветеран набил его на старых уровнях, и условие выполнялось
               само собой. «Без единой смерти» здесь — по тем же правилам,
               что и у достижения «Без единой царапины»: забег, в котором
               игрок дошёл до конца, ни разу не умер. */
            if (lv.world === 5 || lv.world === 6) {
                if (!sd.forestDone) sd.forestDone = {};
                if (!sd.forestClean) sd.forestClean = {};
                sd.forestDone[sv] = 1;
                if (!(this.runDeaths > 0)) sd.forestClean[sv] = 1;
            }
                        sd.totalPlayTime = (sd.totalPlayTime || 0) + rt;
            if (warp >= 0) { sd.portalsFound = (sd.portalsFound || 0) + 1; }
            sd.totalAttempts++; sd._rsyaCount = (sd._rsyaCount || 0) + 1;
            if (this.daily) {
                var seed = this.dailySeed();
                if (sd.dailyDone !== seed) {
                    var yest = this.dailySeed(-1);
                    sd.dailyStreak = (sd.dailyDone === yest) ? (sd.dailyStreak || 0) + 1 : 1;
                    sd.dailyDone = seed;
                    res.dailyBonus = 10 + Math.min(sd.dailyStreak, 5) * 2;
                    sd.totalCoins += res.dailyBonus; earned += res.dailyBonus;
                }
            }
            res.newAch = Save.checkAchievements();
            res.newSkins = Save.checkSkinUnlocks();
            /* ---- прогресс ежедневных заданий (3 штуки) ---- */
            this.dailyBump('levels', 1);
            this.dailyBump('coins', this.collectedCoins + this.bonusCoins);
            if (res.gotPerfect) this.dailyBump('perfect', 1);
            if (res.gotRelic) this.dailyBump('relic', 1);
            var dGot = this.dailyClaim();
            if (dGot.length) {
                res.dailyTasks = dGot;
                for (var dt = 0; dt < dGot.length; dt++) { sd.totalCoins += dGot[dt].reward; earned += dGot[dt].reward; res.dailyBonus += dGot[dt].reward; }
            }
            sd.totalEarned = (sd.totalEarned || 0) + earned;
            Save.commit();
            if (window.YSDK) YSDK.reportProgress(sd, idx, res);
        }
        return res;
    },

    dailySeed: function (offsetDays) {
        var d = new Date(); if (offsetDays) d.setDate(d.getDate() + offsetDays);
        return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    },
    /* уровень задания дня: выбирается один раз в сутки из уже открытых */
    dailyLevel: function () {
        var sd = Save.get(), s = this.dailySeed();
        if (sd.dailyPick && sd.dailyPick.seed === s && sd.unlockedLevels.indexOf(sd.dailyPick.idx) >= 0) return sd.dailyPick.idx;
        var list = sd.unlockedLevels.filter(function (i) { return i >= 0 && i < GD.levels.length; }).sort(function (a, b) { return a - b; });
        if (!list.length) return 0;
        var h = ((s * 2654435761) >>> 0) % list.length;
        sd.dailyPick = { seed: s, idx: list[h] }; Save.commit();
        return list[h];
    },

    /* значение счётчика дня для типа задания */
    dailyVal: function (t, dp) {
        if (t.type === 'level') return dp.levels || 0;
        if (t.type === 'coins') return dp.coins || 0;
        if (t.type === 'perfect') return dp.perfect || 0;
        if (t.type === 'relic') return dp.relic || 0;
        return 0;
    },
    /* ---------- ЕЖЕДНЕВНЫЕ ЗАДАНИЯ (3 штуки) ----------
       Сложность растёт вместе с игроком: у новичка цели мелкие, у ветерана — крупные.
       Список детерминирован по дате и одинаков весь день. */
    dailyTasks: function () {
        var sd = Save.get(), seed = this.dailySeed(), tasks;
        if (!sd.dailyProg || sd.dailyProg.seed !== seed) sd.dailyProg = { seed: seed, coins: 0, perfect: 0, relic: 0, levels: 0 };
        if (sd.dailyTasks && sd.dailyTasks.seed === seed) {
            tasks = sd.dailyTasks.tasks;      // список на сегодня уже создан
        } else {
            var baseN = GD.levels.filter(function (l) { return !l.ny; }).length;
            var prog = Math.min(1, Save.baseCompletedCount() / Math.max(1, baseN));
            var unlocked = sd.unlockedLevels.filter(function (i) { return i >= 0 && i < GD.levels.length; }).sort(function (a, b) { return a - b; });
            if (!unlocked.length) unlocked = [0];
            var streak = (sd.dailyDone === this.dailySeed(-1) ? (sd.dailyStreak || 0) : 0);
            var mult = 1 + Math.min(streak, 6) * 0.15;              // бонус за серию дней
            var rnd = function (n) { var x = (seed * 2654435761) >>> 0; for (var i = 0; i < n; i++) { x ^= (x << 13) >>> 0; x >>>= 0; x ^= x >>> 17; x = (x * 2246822519) >>> 0; } return x >>> 0; };
            tasks = [];
            tasks.push({ id: 'lvl', type: 'level', val: 1, level: unlocked[rnd(1) % unlocked.length], prog: 0, reward: Math.round((12 + prog * 18) * mult) });
            tasks.push({ id: 'coins', type: 'coins', val: 15 + Math.round(prog * 55), prog: 0, reward: Math.round((14 + prog * 22) * mult) });
            // третье задание по прогрессу: новичку — реликвия, игроку — идеальный уровень
            if (prog < 0.12) tasks.push({ id: 'relic', type: 'relic', val: 1, prog: 0, reward: Math.round((18 + prog * 20) * mult) });
            else tasks.push({ id: 'perfect', type: 'perfect', val: 1, prog: 0, reward: Math.round((26 + prog * 40) * mult) });
            sd.dailyTasks = { seed: seed, tasks: tasks };
        }
        // всегда освежаем прогресс по счётчикам дня
        for (var e = 0; e < tasks.length; e++) tasks[e].prog = Math.min(this.dailyVal(tasks[e], sd.dailyProg), tasks[e].val);
        Save.commit();
        return tasks;
    },
    /* счётчик прогресса дня (монеты/идеальные/реликвии/уровни) */
    dailyBump: function (kind, n) {
        var sd = Save.get(), seed = this.dailySeed();
        if (!sd.dailyProg || sd.dailyProg.seed !== seed) sd.dailyProg = { seed: seed, coins: 0, perfect: 0, relic: 0, levels: 0 };
        sd.dailyProg[kind] = (sd.dailyProg[kind] || 0) + (n || 1);
        Save.commit();
    },
    /* пересчёт прогресса заданий и список только что выполненных */
    dailyClaim: function () {
        var tasks = this.dailyTasks(), got = [];
        for (var i = 0; i < tasks.length; i++) {
            var t = tasks[i];
            if (t.prog >= t.val && !t.done) { t.done = true; got.push(t); }
        }
        if (got.length) Save.commit();
        return got;
    },

    /* Модификатор скорости от конвейера под ногами (0 — герой не на ленте) */
    conveyorMod: function (p) {
        var near = this.near, lv = this.level, hw = GD.PLAYER_SIZE / 2, sum = 0;
        for (var k = 0; k < near.length; k++) {
            var o = lv.objects[near[k]];
            if (o.t !== 'cv') continue;
            var cx = o.x - this.scrollX + GD.PLAYER_X, w = o.w || 200;
            if (p.x > cx - hw && p.x < cx + w + hw) sum += (o.spd !== undefined ? o.spd : (o.dir < 0 ? -70 : 70));
        }
        return sum;
    },

    /* Валун, катящийся навстречу герою. Движение считается от scrollX,
       поэтому при перезапуске попытки всё возвращается на место. */
    /* Ползун ходит по земле влево-вправо (синус) */
    snPos: function (o) {
        var range = o.range || 150;
        var ph = Math.sin(((this.scrollX - o.x) / this.speed) * (o.spd || 1.1));
        var wx = o.x + ph * range;
        return { x: wx + GD.PLAYER_X - this.scrollX, y: this.terrainAt(wx) - 15, ph: ph };
    },

    /* Выдвижной шип: цикл «сидит -> выскакивает -> сидит» (пологая синусоида) */
    arPos: function (o) {
        var per = o.per || 2.4, high = o.h0 || 34;
        var p = (((this.scrollX - o.x) / this.speed) / per) % 1;
        if (p < 0) p += 1;
        var h = 0;
        if (p > 0.35 && p < 0.75) h = high * Math.sin(Math.PI * (p - 0.35) / 0.40);
        var wx = o.x;
        return { x: wx + GD.PLAYER_X - this.scrollX, y: this.terrainAt(wx), h: h };
    },

    boPos: function (o) {
        var spd = o.spd || 150;                                   // скорость качения, px/с
        var ph = ((this.scrollX - o.x) / this.speed) * spd;        // «прошло времени» с точки старта
        if (ph < 0) ph = 0;
        var maxT = o.travel || 380;
        var dist = Math.min(ph, maxT);
        var wx = o.x - dist;                                      // мировая позиция: катится влево
        return { x: wx + GD.PLAYER_X - this.scrollX, y: this.terrainAt(wx) - 19, rot: -dist / 22, r: 19 };
    },

    /* ---------- пауза ---------- */
    pause: function () {
        if (this.state !== 'playing' && this.state !== 'countdown') return false;
        if (this.player.dead || this.finishT >= 0) return false;
        this.state = 'paused';
        Sound.stopMusic();
        if (window.YSDK) YSDK.gameplayStop();
        Input.reset();
        return true;
    },
    resume: function () {
        if (this.state !== 'paused') return;
        this.state = 'countdown'; this._resumed = true;
        this.countdownTotal = this.countdownTimer = 1.6;
        this.lastTs = 0;
        Input.reset();
    },

    /* ---------- эффекты (частицы) ---------- */
    emit: function (type, x, y, o) {
        if (this.headless) return null;
        if (this.particles.length > 420) return null;
        o = o || {};
        var pt = { t: type, x: x, y: y, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, life: o.life || 0.5, max: o.life || 0.5,
                   size: o.size || 4, color: o.color || '#fff', rot: o.rot || 0, vr: o.vr || 0, grow: o.grow || 0, drag: o.drag || 0, add: !!o.add, text: o.text };
        this.particles.push(pt); return pt;
    },
    burst: function (x, y, n, color) {
        if (this.headless) return;
        for (var i = 0; i < n; i++) {
            var a = Math.random() * 6.283, sp = Utils.rand(70, 240);
            this.emit(i % 3 === 0 ? 'star' : 'spark', x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 380, life: Utils.rand(0.35, 0.7), size: Utils.rand(3, 7), color: color, add: true, rot: Math.random() * 6, vr: Utils.rand(-6, 6), drag: 1.5 });
        }
    },
    coinFx: function (x, y) {
        if (this.headless) return;
        this.burst(x, y, 9, '#ffd84a');
        this.emit('ring', x, y, { color: '#ffe680', size: 6, life: 0.35, grow: 120 });
        if (this.combo >= 3) this.floater(x, y - 22, 'x' + this.combo, this.combo >= 10 ? '#ff7ab8' : this.combo >= 5 ? '#ffd24a' : '#7dfbff');
    },
    orbFx: function (x, y, strong) {
        var col = strong ? '#7dfbff' : '#ffe680';
        this.burst(x, y, strong ? 26 : 18, col);
        this.emit('ring', x, y, { color: col, size: strong ? 14 : 10, life: strong ? 0.7 : 0.5, grow: strong ? 340 : 260 });
        if (strong) this.floater(x, y - 30, T('bonus.orb'), '#7dfbff');
    },
    springFx: function (x, y, kind) {
        if (this.headless) return;
        var col = kind === 'b' ? '#7dfbff' : '#ffc23a';
        for (var i = 0; i < 10; i++) this.emit('spark', x + Utils.rand(-14, 14), y, { vx: Utils.rand(-90, 90), vy: Utils.rand(-260, -90), g: 500, life: 0.5, size: Utils.rand(3, 6), color: col, add: true, drag: 0.8 });
        this.emit('ring', x, y, { color: col, size: 8, life: 0.4, grow: 220 });
    },
    deathFx: function () {
        if (this.headless) return;
        var p = this.player, sk = Render.currentSkin ? Render.currentSkin() : { base: '#ffffff', glow: '#fff' };
        var cx = p.x, cy = p.y - 20, i, a, sp;
        for (i = 0; i < 22; i++) {
            a = Math.random() * 6.283; sp = Utils.rand(30, 190);
            this.emit('puff', cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: Utils.rand(0.5, 0.9), size: Utils.rand(9, 20), color: sk.base, drag: 2.2 });
        }
        for (i = 0; i < 18; i++) {
            a = Math.random() * 6.283; sp = Utils.rand(120, 340);
            this.emit('star', cx, cy, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 700, life: Utils.rand(0.6, 1.0), size: Utils.rand(6, 13), color: i % 2 ? '#ffe680' : sk.glow, add: true, rot: Math.random() * 6, vr: Utils.rand(-8, 8), drag: 1.2 });
        }
        this.emit('ring', cx, cy, { color: '#ffffff', size: 10, life: 0.45, grow: 380 });
    },
    confetti: function (x, y, n) {
        if (this.headless) return;
        var cols = ['#ffd24a', '#ff5a8a', '#4de0ff', '#7dff6a', '#b06bff', '#ff9a3a'];
        for (var i = 0; i < n; i++) {
            var a = Utils.rand(-2.6, -0.5), sp = Utils.rand(180, 520);
            this.emit('confetti', x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 620, life: Utils.rand(1.1, 1.9), size: Utils.rand(5, 10), color: cols[i % cols.length], rot: Math.random() * 6, vr: Utils.rand(-10, 10), drag: 0.6 });
        }
    },
    floater: function (x, y, text, color) {
        if (this.headless) return;
        this.floaters.push({ x: x, y: y, text: text, color: color || '#fff', life: 1.1, max: 1.1 });
        if (this.floaters.length > 12) this.floaters.shift();
    },
    flashFx: function (color, a) { this.flash = a; this.flashColor = color; },

    updateFx: function (dt) {
        if (this.headless) return;
        var i, p;
        for (i = this.particles.length - 1; i >= 0; i--) {
            p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) { this.particles.splice(i, 1); continue; }
            if (p.drag) { var d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
            p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
            if (p.grow) p.size += p.grow * dt;
        }
        for (i = this.floaters.length - 1; i >= 0; i--) {
            var f = this.floaters[i]; f.life -= dt; f.y -= 34 * dt;
            if (f.life <= 0) this.floaters.splice(i, 1);
        }
        this.shake *= Math.pow(0.02, dt);
        if (this.shake < 0.15) this.shake = 0;
        this.flash = Math.max(0, this.flash - dt * 2.2);
        for (var k in this.springAnim) { this.springAnim[k] -= dt; if (this.springAnim[k] <= 0) delete this.springAnim[k]; }
    },

    /* ---------- снимок состояния (для бота-проверяльщика) ---------- */
    snapshot: function () {
        var p = this.player;
        return {
            scrollX: this.scrollX, dir: this.dir, revT: this.revT, levelTime: this.levelTime, realTime: this.realTime, speed: this.speed, finishT: this.finishT, warpTo: this.warpTo,
            p: { x: p.x, y: p.y, vy: p.vy, grounded: p.grounded, dead: p.dead, coyote: p.coyote, jbuf: p.jbuf, sq: p.sq, run: p.run, airT: p.airT, landT: p.landT, jumpT: p.jumpT, tilt: p.tilt, exitVx: p.exitVx, slopeVy: p.slopeVy, wasGrounded: p.wasGrounded },
            tb: Object.assign({}, this.tbSet), orb: Object.assign({}, this.orbSet), rv: Object.assign({}, this.rvSet), cr: Object.assign({}, this.crSet), kd: Object.assign({}, this.killed), wp: Object.assign({}, this.warpSet),
            lastGY: this._lastGY, st: this.state, input: [Input.jumpPressed, Input.jumpJust]
        };
    },
    restore: function (s) {
        this.scrollX = s.scrollX; this.dir = s.dir; this.revT = s.revT; this.levelTime = s.levelTime; this.realTime = s.realTime || 0; this.speed = s.speed; this.finishT = s.finishT; this.warpTo = s.warpTo;
        Object.assign(this.player, s.p);
        this.tbSet = Object.assign({}, s.tb); this.orbSet = Object.assign({}, s.orb); this.rvSet = Object.assign({}, s.rv); this.crSet = Object.assign({}, s.cr); this.killed = Object.assign({}, s.kd); this.warpSet = Object.assign({}, s.wp);
        this._lastGY = s.lastGY; this.state = s.st; this.timeScale = 1; this.slowT = 0; this.deadTimer = 0; this.chestSet = {};
        Input.jumpPressed = s.input[0]; Input.jumpJust = s.input[1];
    }
};

/* ---------- достижения ---------- */
Save.checkAchievements = function () {
    var sd = Save.get(), fresh = [];
    var done = Save.completedCount(), stars = Save.totalStars();
    for (var i = 0; i < GD.achievements.length; i++) {
        var a = GD.achievements[i];
        if (sd.achievements.indexOf(a.id) >= 0) continue;
        var u = a.unlock, met = false;
        if (!u) continue;
        switch (u.type) {
            case 'level': met = sd.bestProgress[GD.sid(u.val)] !== undefined; break;
            case 'totalCoins': met = (sd.totalEarned || 0) >= u.val; break;
            case 'levels': met = done >= u.val; break;
            case 'allLevels': met = Save.baseCompletedCount() >= GD.levels.filter(function (l) { return !l.ny; }).length; break;
            case 'totalStars': met = stars >= u.val; break;
            case 'totalAttempts': met = (sd.totalAttempts || 0) >= u.val; break;
            case 'totalJumps': met = (sd.totalJumps || 0) >= u.val; break;
            case 'portals': met = (sd.portalsFound || 0) >= u.val; break;
            case 'combo': met = (sd.bestCombo || 0) >= u.val; break;
            case 'perfectLevel': for (var k in sd.stars) { if (sd.stars[k] >= 3) { met = true; break; } } break;
            /* --- новые, «коллекционерские» и разовые --- */
            /* реликвии: сколько уровней закрыто с самоцветом */
            case 'relics': {
                var rc = 0;
                for (var rk in sd.secretCoins) if (sd.secretCoins[rk]) rc++;
                met = rc >= u.val;
                break;
            }
            /* все реликвии одного мира. Ключи secretCoins — sid (см. game.js:
               secretCoins[sv]), а НЕ индекс: раньше здесь был GD.levels[+rk2],
               из-за чего миры считались по чужим уровням и достижения
               «реликвии мира 1/2/4» были невыполнимы. */
            case 'relicWorld': {
                var rc2 = 0, w = u.world;
                for (var rk2 in sd.secretCoins) {
                    if (!sd.secretCoins[rk2]) continue;
                    var lv2 = null;
                    for (var li2 = 0; li2 < GD.levels.length; li2++) {
                        if (GD.levels[li2].sid === +rk2) { lv2 = GD.levels[li2]; break; }
                    }
                    if (lv2 && lv2.world === w) rc2++;
                }
                met = rc2 >= u.val;
                break;
            }
            /* уровни без единой смерти (требует флага в sd.cleanLevel) */
            case 'clean': met = !!(sd.cleanLevel && sd.cleanLevel[GD.sid(u.val)]); break;
            /* пройти уровень с зоной окружения */
            case 'zone': met = !!(sd.envCounted && sd.envCounted[u.val - 1]); break;
            /* победить босса (u.val — номер карточки) */
            case 'boss': met = !!(sd.bossDone && sd.bossDone[GD.sid(u.val)]); break;
            /* победить всех боссов: ключи bossDone — sid, боссы помечены lv.boss */
            case 'bossAll': {
                var totalB = 0, doneB = 0;
                for (var bi = 0; bi < GD.levels.length; bi++) {
                    if (!GD.levels[bi].boss) continue;
                    totalB++;
                    if (sd.bossDone && sd.bossDone[GD.levels[bi].sid]) doneB++;
                }
                met = totalB > 0 && doneB >= Math.min(u.val, totalB);
                break;
            }
            /* пройти уровень с включённой гонкой */
            /* выполнить контракт */
            case 'contracts': met = (sd.contractsDone || 0) >= u.val; break;
            /* купить любое улучшение в мастерской */
            case 'upgrade': {
                var up = 0;
                for (var uk in (sd.up || {})) up += sd.up[uk];
                met = up >= u.val;
                break;
            }
        }
        if (met) { sd.achievements.push(a.id); fresh.push(a); }
    }
    return fresh;
};

})();
