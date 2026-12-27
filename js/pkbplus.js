/* Пикабу-версия: ежедневный бонус за возвращение, сундук за рекламу
   и интеграция бесплатного воскрешения из сундука. Загружается последним,
   чтобы не менять общий исходник для Android/VK/Яндекс Игр. */
(function () {
'use strict';

var COOLDOWN = 25 * 60 * 1000;      // сундук раз в 25 минут (в диапазоне 20–30)
var COIN_PROMISE = 50;              // «Завтра зайди — получишь +50 монет»
var chestBusy = false;
var claimedToday = false;

function $(id) { return document.getElementById(id); }
function T(k, vars) { try { return I18n.t(k, vars); } catch (e) { return k; } }
function msg(ru, en) { return (window.I18n && I18n.lang === 'en') ? en : ru; }
function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
}
function fmtLeft(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

/* ---------- стили ---------- */
(function style() {
    var st = document.createElement('style');
    st.id = 'pkb-plus-style';
    st.textContent =
        '.pkb-chest{--c1:#b478ff;--c2:#7a3be0;--c3:#4a1ea8;--edge:#220c56;--txt:#fff;' +
        'font-size:1.12rem;min-height:2.9rem;padding:.35em .8em .4em;gap:.45em;text-shadow:0 .1rem 0 rgba(0,0,0,.4);' +
        'animation:revivePulse 2.6s ease-in-out infinite}' +
        '.pkb-chest .ic{width:1.5em;height:1.5em}' +
        '.pkb-chest:disabled{animation:none;filter:grayscale(.35) brightness(.92);opacity:.92}' +
        '.pkb-tomorrow{display:flex;align-items:center;justify-content:center;gap:.5rem;align-self:stretch;' +
        'padding:.45rem .7rem;border-radius:.9rem;background:linear-gradient(90deg,rgba(255,207,74,.24),rgba(255,158,44,.16));' +
        'border:.12rem solid rgba(255,207,74,.65);color:#fff3c4;font:800 1.02rem var(--font);line-height:1.25;text-align:center;' +
        'text-shadow:0 .08rem 0 rgba(0,0,0,.45)}' +
        '.pkb-tomorrow .ic{width:1.6rem;height:1.6rem;flex:none}' +
        '@media (max-height:430px){#menu-screen .menu-layout{padding-top:4px;padding-bottom:4px}' +
        '#menu-screen .menu-col{gap:4px}#menu-screen .menu-buttons{gap:0}#menu-screen .logo{width:min(100%,14rem)}' +
        '.pkb-chest{min-height:38px;font-size:.98rem;padding:.25em .6em .3em}' +
        '.pkb-tomorrow{font-size:.92rem;padding:.35rem .55rem}}' +
        '@media (max-width:400px){.pkb-chest{font-size:.95rem}}';
    document.head.appendChild(st);
})();

/* ---------- сундук ---------- */
function chestLeft() {
    var sd = Save.get();
    var last = sd.pkbChestAt || 0;
    if (!last) return 0;
    return Math.max(0, last + COOLDOWN - Date.now());
}
function updateChest() {
    var btn = $('pkb-chest-btn'), label = $('pkb-chest-label');
    if (!btn || !label) return;
    var left = chestLeft();
    if (chestBusy) {
        btn.disabled = true;
        btn.classList.remove('pkb-cooling');
        label.textContent = msg('Открываем сундук…', 'Opening chest…');
        return;
    }
    if (left > 0) {
        btn.disabled = true;
        btn.classList.add('pkb-cooling');
        label.textContent = msg('Сундук через ' + fmtLeft(left), 'Chest in ' + fmtLeft(left));
        btn.title = msg('Сундук откроется через ' + fmtLeft(left), 'Chest opens in ' + fmtLeft(left));
    } else {
        btn.disabled = false;
        btn.classList.remove('pkb-cooling');
        label.textContent = msg('Открыть сундук за рекламу', 'Open chest for an ad');
        btn.title = msg('Сундук за просмотр рекламы: монеты или бесплатное воскрешение', 'Watch an ad: coins or a free revive');
    }
}
function grantChest() {
    var sd = Save.get();
    sd.pkbChestAt = Date.now();
    var rewardRevive = Math.random() < 0.4;
    if (rewardRevive) {
        sd.pkbFreeRevives = (sd.pkbFreeRevives || 0) + 1;
        Save.commit();
        try { Sound.coin(6); } catch (e) {}
        UI.toast(msg('Сундук: бесплатное воскрешение +1', 'Chest: free revive +1'), 'shield');
    } else {
        var coins = 50 + Math.floor(Math.random() * 6) * 10;   // 50–100
        sd.totalCoins = (sd.totalCoins || 0) + coins;
        sd.totalEarned = (sd.totalEarned || 0) + coins;
        Save.commit();
        try { Sound.coin(6); } catch (e) {}
        UI.toast(msg('Сундук: +' + coins + ' монет', 'Chest: +' + coins + ' coins'), 'coin');
    }
    try { if (UI.grantCheck) UI.grantCheck(); } catch (e) {}
    if (UI.currentScreen === 'menu' && UI.renderStats) UI.renderStats();
    updateChest();
}
function openChest() {
    if (chestBusy || chestLeft() > 0) { updateChest(); return; }
    if (!window.YSDK || typeof YSDK.showRewarded !== 'function') {
        UI.toast(T('ad.fail'), 'ad');
        return;
    }
    chestBusy = true;
    updateChest();
    var ov = $('ad-overlay');
    if (ov) ov.classList.add('active');
    YSDK.showRewarded(function (ok) {
        chestBusy = false;
        if (ov) ov.classList.remove('active');
        if (!ok) {
            updateChest();
            UI.toast(T('ad.fail'), 'ad');
            return;
        }
        grantChest();
    });
}

/* ---------- бесплатное воскрешение из сундука ---------- */
function pkbFreeLeft() {
    var sd = Save.get();
    return Math.max(0, sd.pkbFreeRevives || 0);
}
function wsFreeLeft() {
    return Math.max(0, Game.wsBonus('revive') - (Game.freeRevivesUsed || 0));
}
function syncReviveButton() {
    if (UI.overlay !== 'dead-overlay') return;
    var btn = $('revive-btn');
    if (!btn) return;
    var ws = wsFreeLeft(), pkb = pkbFreeLeft();
    var relic = (Save.relicChargesLeft ? Save.relicChargesLeft() : 0);
    var can = ws > 0 || pkb > 0 || relic > 0 || !Game.revivedThisRun;
    btn.style.display = can ? '' : 'none';
    if (!can) return;
    var rv = btn.querySelector('[data-i18n]');
    if (!rv) return;
    var totalFree = ws + pkb;
    rv.textContent = totalFree > 0 ? T('dead.reviveFree', { n: totalFree })
        : relic > 0 ? T('dead.reviveRelic', { n: relic }) : T('dead.revive');
}

/* ---------- «Завтра зайди — получишь +50 монет» ---------- */
function claimComeback() {
    var sd = Save.get();
    var promise = sd.pkbDailyPromise || '';
    if (!promise) return 0;
    if (todayKey() <= promise) return 0;
    sd.pkbDailyPromise = '';
    sd.totalCoins = (sd.totalCoins || 0) + COIN_PROMISE;
    sd.totalEarned = (sd.totalEarned || 0) + COIN_PROMISE;
    Save.commit();
    try { if (UI.grantCheck) UI.grantCheck(); } catch (e) {}
    if (UI.currentScreen === 'menu' && UI.renderStats) UI.renderStats();
    try { Sound.coin(5); } catch (e) {}
    UI.toast(msg('Ты вернулся! +' + COIN_PROMISE + ' монет', 'Welcome back! +' + COIN_PROMISE + ' coins'), 'coin');
    return COIN_PROMISE;
}

/* ---------- обёртки UI ---------- */
var origShow = UI.show;
UI.show = function (name) {
    var r = origShow.apply(this, arguments);
    if (name === 'menu') {
        updateChest();
        claimComeback();
    }
    return r;
};

var origOnCloudLoaded = UI.onCloudLoaded;
UI.onCloudLoaded = function () {
    var r = origOnCloudLoaded.apply(this, arguments);
    updateChest();
    if (UI.currentScreen === 'menu') claimComeback();
    return r;
};

var origShowComplete = UI.showComplete;
UI.showComplete = function (res) {
    var r = origShowComplete.apply(this, arguments);
    var el = $('pkb-tomorrow');
    if (el) {
        var show = !!(res && !res.endless && !res.practice);
        if (show) {
            var sd = Save.get();
            sd.pkbDailyPromise = todayKey();
            Save.commit();
        }
        el.style.display = show ? '' : 'none';
    }
    return r;
};

var origShowDead = UI.showDead;
UI.showDead = function () {
    var r = origShowDead.apply(this, arguments);
    syncReviveButton();
    return r;
};

var origWatchRevive = UI.watchRevive;
UI.watchRevive = function () {
    if (this.overlay !== 'dead-overlay' || this._adBusy) return;
    if (wsFreeLeft() <= 0) {
        var sd = Save.get(), pkb = Math.max(0, sd.pkbFreeRevives || 0);
        if (pkb > 0) {
            sd.pkbFreeRevives = pkb - 1;
            Save.commit();
            Game.revive('revive.free');
            this.toast(msg('Бесплатное воскрешение из сундука', 'Free revive from chest'), 'shield');
            return;
        }
    }
    return origWatchRevive.apply(this, arguments);
};

/* ---------- запуск ---------- */
function init() {
    var btn = $('pkb-chest-btn');
    if (btn) {
        btn.addEventListener('click', function () {
            try { Sound.unlock(); Sound.click(); } catch (e) {}
            openChest();
        });
    }
    updateChest();
    setInterval(updateChest, 1000);
}

window.PkbPlus = {
    COOLDOWN: COOLDOWN,
    openChest: openChest,
    grantChest: grantChest,
    updateChest: updateChest,
    claimComeback: claimComeback,
    chestLeft: chestLeft,
    todayKey: todayKey,
    _setBusy: function (v) { chestBusy = !!v; updateChest(); }
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
