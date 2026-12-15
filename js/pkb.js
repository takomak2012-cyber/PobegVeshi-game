/* ВЕЩЬ — интеграция с Пикабу Играми (SDK PkbSDK).
   Полностью совместим по интерфейсу с YSDK из yandex.js: игра вызывает
   те же методы, а здесь они переведены на вызовы SDK Пикабу.
   Вне страницы игры на Пикабу (локально, на сайте, в GitHub Pages)
   SDK не инициализируется, и игра безопасно работает на локальных
   сохранениях — ровно так же, как на остальных площадках. */
(function () {
'use strict';

/* Объект sdk из PkbSDK.init(). null, пока SDK не готов. */
var sdk = null;

/* Динамическая загрузка скрипта SDK — вариант из документации
   «Подключение и запуск» (раздел «Динамическая загрузка»). Скрипт
   отдаётся только на страницах Пикабу Игр; при ошибке загрузки
   init() спокойно завершается, и игра работает локально. */
function loadSdkScript() {
    if (window.PkbSDK) return Promise.resolve(window.PkbSDK);
    return new Promise(function (resolve) {
        var done = false;
        function finish(v) { if (!done) { done = true; resolve(v || null); } }
        var s = document.createElement('script');
        s.src = 'https://games.pikabu.ru/sdk/sdk.js';
        s.async = true;
        s.onload = function () { finish(window.PkbSDK); };
        s.onerror = function () { finish(null); };
        setTimeout(function () { finish(window.PkbSDK); }, 7000);
        document.head.appendChild(s);
    });
}

/* Облачное сохранение Пикабу: хранилище «ключ — значение», лимит 200 КБ.
   Игра укладывается в него с большим запасом, поэтому сейв лежит одним
   ключом и читается как обычный объект. */
function readSave() {
    if (!sdk || !sdk.storage) return Promise.resolve(null);
    try {
        var v = sdk.storage.get('save');
        return Promise.resolve(v && typeof v === 'object' ? v : null);
    } catch (e) { return Promise.resolve(null); }
}

var YSDK = window.YSDK = {
    sdk: null, player: null, ready: false, gameplayOn: false, adShowing: false,
    debug: /[?&]debug\b/.test(location.search), lang: 'ru', uid: null,
    playerName: '',
    inPikabu: false, platform: 'pikabu',
    /* Таблиц рекордов в SDK Пикабу нет: интерфейс не показывает вкладку
       «Рейтинг» и блок входа (см. UI.renderRecords). */
    remoteTop: false,

    init: function () {
        var self = this;
        this.sdkPromise = new Promise(function (resolve) {
            loadSdkScript().then(function (P) {
                if (!P || typeof P.init !== 'function') { resolve(null); return; }
                /* init() должен вызываться один раз за сессию. */
                return P.init().then(function (api) {
                    if (!api) { resolve(null); return; }
                    sdk = api; self.sdk = api; self.ready = true; self.inPikabu = true;
                    try {
                        var pl = api.player || {};
                        if (pl.name) self.playerName = String(pl.name);
                        if (pl.id) self.uid = String(pl.id);
                    } catch (e) {}
                    /* Авторизация во время сессии: обновляем имя игрока.
                       Платформа сама перезагружает игру, если у аккаунта уже
                       есть сохранение в облаке. */
                    try {
                        if (api.on) api.on('userAuthorized', function (pl) {
                            if (pl && pl.name) self.playerName = String(pl.name);
                            if (pl && pl.id) self.uid = String(pl.id);
                        });
                        if (api.on) api.on('storageSaveError', function (reason) {
                            if (self.debug && window.console) console.warn('Pikabu storage:', reason);
                        });
                    } catch (e) {}
                    /* Облачное сохранение: молча, без запроса личных данных. */
                    return readSave().then(function (cloud) {
                        var merged = false;
                        if (cloud && window.Save && Save.mergeCloud) merged = Save.mergeCloud(cloud);
                        if (merged && window.UI && UI.onCloudLoaded) UI.onCloudLoaded();
                        else if (!cloud && window.Save && Save.get) {
                            var local = Save.get();
                            if (local && local._updated) self.saveCloud(local);
                        }
                    }).catch(function () {});
                });
            }).catch(function () {}).then(function () { resolve(sdk); });
        });
        /* Загрузочный экран не должен зависнуть из-за сети. */
        this.initPromise = new Promise(function (resolve) {
            var done = false;
            function finish() { if (!done) { done = true; resolve(); } }
            setTimeout(finish, 3500);
            self.sdkPromise.then(finish);
        });
        return this.initPromise;
    },

    sdkOrNull: function (retried, then) {
        if (sdk) { if (then) then(); return true; }
        return false;
    },
    hasPlayer: function () { return !!(sdk && sdk.storage); },
    /* Гость тоже игрок: облачное хранилище доступно без авторизации. */
    isAuthorized: function () { try { return !!(sdk && sdk.player && sdk.player.isAuthorized); } catch (e) { return false; } },

    openUrl: function (url) {
        if (!url) return;
        try { window.open(url, '_blank', 'noopener'); } catch (e) {}
    },

    /* Авторизация — только по кнопке в игре; без неё игра полностью играбельна. */
    openAuth: function () {
        var self = this;
        if (!sdk || !sdk.auth || !sdk.auth.openAuthDialog) return Promise.resolve(false);
        return sdk.auth.openAuthDialog().then(function () {
            var pl = sdk.player || {};
            if (!pl.isAuthorized) return false;
            if (pl.name) self.playerName = String(pl.name);
            if (pl.id) self.uid = String(pl.id);
            /* После входа платформа могла подтянуть облачное сохранение. */
            return readSave().then(function (cloud) {
                if (cloud && window.Save && Save.mergeCloud) Save.mergeCloud(cloud);
                return true;
            }).catch(function () { return true; });
        }).catch(function () { return false; });
    },

    /* Рекорды: в Пикабу Играх нет таблиц лидеров — показываем локальные. */
    reportProgress: function () {},
    getTop: function () { return Promise.resolve(null); },
    getTimeTop: function () { return Promise.resolve(null); },
    getPerfectTop: function () { return Promise.resolve(null); },

    saveCloud: function (data) {
        if (!sdk || !sdk.storage) return;
        try { sdk.storage.set('save', data); } catch (e) {}
    },

    shortcutAsk: function () {},

    /* Платформа Пикабу сама поднимает звук и игру после рекламы; здесь
       только сообщаем о состоянии геймплея. */
    loadingReady: function () {
        if (sdk && sdk.gameStarted) {
            try { sdk.gameStarted(); } catch (e) {}
        }
    },
    gameplayStart: function () { this.gameplayOn = true; },
    gameplayStop: function () { this.gameplayOn = false; },

    /* Межстраничная реклама. cb(shown) — true только если ролик реально был. */
    showFullscreen: function (cb) {
        var self = this, done = false, timer = null;
        function end(shown) {
            if (done) return; done = true;
            if (timer) clearTimeout(timer);
            self.adShowing = false;
            try { Sound.setSuspended(false); } catch (e) {}
            cb(!!shown);
        }
        if (!sdk || !sdk.ads || !sdk.ads.fullscreen) { end(false); return; }
        self.adShowing = true; self.gameplayStop();
        try { Sound.setSuspended(true); } catch (e) {}
        /* Страховка: если промис показа завис, игра не должна остаться на паузе. */
        timer = setTimeout(function () { end(false); }, 150000);
        var ad = sdk.ads.fullscreen;
        var can;
        try { can = ad.canShow(); } catch (e) { can = Promise.resolve(false); }
        Promise.resolve(can).then(function (ok) {
            if (!ok) { end(false); return; }
            return ad.show().then(function (r) {
                end(!!(r && r.rendered === true));
            });
        }).catch(function () { end(false); });
    },

    /* Поощрительная реклама. Награда — только при reward=true. */
    showRewarded: function (cb) {
        var self = this, done = false, timer = null;
        function end(ok) {
            if (done) return; done = true;
            if (timer) clearTimeout(timer);
            self.adShowing = false;
            try { Sound.setSuspended(false); } catch (e) {}
            cb(!!ok);
        }
        if (!sdk || !sdk.ads || !sdk.ads.rewarded) { end(false); return; }
        self.adShowing = true; self.gameplayStop();
        try { Sound.setSuspended(true); } catch (e) {}
        timer = setTimeout(function () { end(false); }, 150000);
        var ad = sdk.ads.rewarded;
        var can;
        try { can = ad.canShow(); } catch (e) { can = Promise.resolve(false); }
        Promise.resolve(can).then(function (ok) {
            if (!ok) { end(false); return; }
            return ad.show().then(function (r) {
                end(!!(r && r.reward === true));
            });
        }).catch(function () { end(false); });
    },

    /* В Пикабу Играх нет липких баннеров — оставляем пустые методы,
       чтобы общий интерфейс игры не менялся. */
    preloadAds: function () {},
    showSticky: function () {},
    hideSticky: function () {}
};

/* Перед закрытием страницы отдаём накопленные изменения на сервер. */
function flushQuiet() {
    try { if (sdk && sdk.storage && sdk.storage.flush) sdk.storage.flush(); } catch (e) {}
}
window.addEventListener('pagehide', flushQuiet);
document.addEventListener('visibilitychange', function () {
    if (document.hidden) flushQuiet();
});
})();
