/* ВЕЩЬ — точка входа: загрузка, ввод (клавиатура / мышь / касания), пауза при потере фокуса */
(function () {
'use strict';
var t0 = performance.now();

function $(id) { return document.getElementById(id); }
function setLoad(p, text) {
    $('loader-fill').style.width = Math.round(p * 100) + '%';
    if (text) $('loader-text').textContent = text;
}
function loadImg(src) { return new Promise(function (res) { var im = new Image(); im.onload = im.onerror = function () { res(im); }; im.src = src; }); }
function isPlaying() { return UI.currentScreen === 'game' && !UI.overlay && (Game.state === 'playing' || Game.state === 'countdown'); }

/* ---------- анимация героя на экране загрузки ---------- */
var loaderLoop = null;
function startLoaderHero() {
    var cv = $('loader-hero'); if (!cv || !window.Hand) return;
    var c = cv.getContext('2d'), sk = GD.skins[0], start = performance.now();
    function loop(now) {
        var t = (now - start) / 1000;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
        Hand.glow(c, 120, 80, 100, sk.glow, 0.25);
        Hand.draw(c, { x: 120, y: 124 + Math.abs(Math.sin(t * 6)) * -2, scale: 2.5, t: t, mode: 'run', run: (t * 2.4) % 1, skin: sk, res: 1 });
        loaderLoop = requestAnimationFrame(loop);
    }
    loaderLoop = requestAnimationFrame(loop);
}

/* ---------- ввод ---------- */
function bindInput() {
    var jumpAlt = { ArrowUp: 1, KeyW: 1 };

    document.addEventListener('keydown', function (e) {
        if (UI.rebind) return;
        var sd = Save.get();
        Sound.unlock();
        if (UI.currentScreen === 'game' && !UI.overlay) {
            if (e.code === sd.pauseKey) { e.preventDefault(); if (!e.repeat) UI.togglePause(); return; }
            if (e.code === sd.jumpKey || (jumpAlt[e.code] && e.code !== sd.pauseKey)) { e.preventDefault(); if (!e.repeat) Input.press(); return; }
            if (e.code === 'ArrowDown' || e.code === 'KeyS') { Input.crouch = true; Input.setDive(true); e.preventDefault(); }
        } else if (UI.overlay === 'pause-overlay' && e.code === sd.pauseKey) { e.preventDefault(); UI.togglePause(); return; }
        if (e.code === 'Space' && !/^(INPUT|BUTTON|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) e.preventDefault();
    });
    document.addEventListener('keyup', function (e) {
        var sd = Save.get();
        if (e.code === sd.jumpKey || jumpAlt[e.code]) Input.release();
        if (e.code === 'ArrowDown' || e.code === 'KeyS') { Input.crouch = false; Input.setDive(false); }
    });

    /* ---------- ввод: тап и свайпы ----------
       Раньше работал только тап. На телефоне это неудобно: прыжок требовал
       точного попадания по канве, а быстрое падение (уход от снаряда,
       приземление на узкую площадку) сделать было нечем.
       Теперь: тап или свайп вверх — прыжок, свайп вниз — ныряние. */
    var activePtr = {};
    var SWIPE_MIN = 28;     // px, меньше — считается тапом
    document.addEventListener('pointerdown', function (e) {
        Sound.unlock();
        if (UI.currentScreen !== 'game' || UI.overlay) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        var r = Game.canvas.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width * Game.W, ly = (e.clientY - r.top) / r.height * Game.H;
        if (Game.state !== 'dead' && Game.state !== 'complete' && Render.hitPause(lx, ly)) { e.preventDefault(); UI.pause(); return; }
        e.preventDefault();
        activePtr[e.pointerId] = { x: e.clientX, y: e.clientY, used: false, move: 0 };
        Input.press();
    }, { passive: false });
    /* Свайп распознаём по накопленному смещению, а не по первому кадру:
       короткий рывок в начале касания не должен ломать обычный тап. */
    document.addEventListener('pointermove', function (e) {
        var st = activePtr[e.pointerId];
        if (!st || st.used) return;
        var dx = e.clientX - st.x, dy = e.clientY - st.y;
        var ad = Math.abs(dx), ady = Math.abs(dy);
        if (ad < SWIPE_MIN && ady < SWIPE_MIN) return;
        /* жест должен быть выражен по вертикали: горизонтальное ведение
           пальцем мы оставляем системе (скролл, возврат назад). */
        if (ady > ad * 1.3 && ady >= SWIPE_MIN) {
            st.used = true;
            if (dy > 0) { Input.setDive(true); Input.release(); }   // вниз — ныряние
            else { Input.press(); }                                  // вверх — прыжок
        }
    }, { passive: false });
    function up(e) {
        var st = activePtr[e.pointerId];
        if (!st) return;
        delete activePtr[e.pointerId];
        if (!Object.keys(activePtr).length) { Input.release(); Input.setDive(false); }
    }
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);

    Game.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('selectstart', function (e) { if (!/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) e.preventDefault(); });
    document.addEventListener('dragstart', function (e) { e.preventDefault(); });

    // потеря фокуса: пауза и тишина
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) { Sound.setSuspended(true); if (isPlaying()) UI.pause(); }
        else if (!(window.YSDK && YSDK.adShowing)) Sound.setSuspended(false);
    });
    window.addEventListener('blur', function () { if (isPlaying()) UI.pause(); });
    window.addEventListener('resize', function () {
        var portraitSmall = window.matchMedia && window.matchMedia('(orientation: portrait) and (max-width: 700px)').matches;
        if (portraitSmall && isPlaying()) UI.pause();
        if (Sprites && Game.viewScale) Sprites.setScale(Game.viewScale);
    });
}

/* ---------- запуск ---------- */
function boot() {
    setLoad(0.05, T('loading'));
    Save.load();
    UI.init();
    Game.init($('game-canvas'));
    bindInput();
    startLoaderHero();
    var jobs = 4, done = 0;
    function tick(text) { done++; setLoad(0.1 + 0.85 * done / jobs, text); }

    var fontP = (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('800 20px GameFont'), document.fonts.load('700 20px GameFont')]) : Promise.resolve()).then(function () { tick(); }, function () { tick(); });
    // язык выбирает Яндекс: ysdk.environment.i18n.lang (без SDK — русский)
    var sdkP = YSDK.init().then(function () {
        I18n.setLang(YSDK.lang); I18n.apply(document); UI.refreshAll();
        $('loader-text').textContent = T('loading'); tick();
        return loadImg('assets/img/logo_' + I18n.lang + '.png');
    });
    var bgP = loadImg('assets/img/menu-bg.webp').then(function () { tick(); });
    var minP = new Promise(function (r) { setTimeout(r, 700); }).then(function () { tick(); });

    Promise.all([fontP, sdkP, bgP, minP]).then(function () {
        setLoad(1, T('loading.ready'));
        setTimeout(function () {
            var ld = $('loader'); ld.classList.add('hide');
            cancelAnimationFrame(loaderLoop);
            Sound.init();
            UI.refreshAll();
            UI.show('menu');
            YSDK.loadingReady();
        }, 250);
    });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
