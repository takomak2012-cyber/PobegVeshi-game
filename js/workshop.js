/* МАСТЕРСКАЯ — постоянные улучшения за монеты.
   ВАЖНО: здесь НЕТ «+10% к прыжку». Уровни спроектированы под конкретную
   физику, и любое усиление прыжка/скорости ломает проходимость. Поэтому все
   улучшения либо дают запас прочности, либо убирают неудобство, но НЕ делают
   забег легче в разы. */
(function () {
    /* cost — цена уровня n (в монетах). val — эффект на этом уровне.
       max — сколько раз можно купить. */
    var UPGRADES = [
        {
            id: 'revive', icon: '❤', max: 3,
            cost: function (n) { return 600 * n; },
            val: function (n) { return n; },
            name: 'up.revive', desc: 'upDesc.revive', valTpl: 'up.val.revive',
            note: 'upNote.revive'
        },
        {
            id: 'slowmo', icon: '⏱', max: 3,
            cost: function (n) { return 800 * n; },
            val: function (n) { return 1 + (n - 1) * 0.6; },   // секунды
            name: 'up.slowmo', desc: 'upDesc.slowmo', valTpl: 'up.val.slowmo',
            note: 'upNote.slowmo'
        },
        {
            id: 'combo', icon: '⚡', max: 3,
            cost: function (n) { return 500 * n; },
            val: function (n) { return n; },                    // стартовое комбо
            name: 'up.combo', desc: 'upDesc.combo', valTpl: 'up.val.combo',
            note: 'upNote.combo'
        },
        {
            id: 'magnet', icon: '🧲', max: 3,
            cost: function (n) { return 400 * n; },
            val: function (n) { return 70 * n; },               // px радиуса
            name: 'up.magnet', desc: 'upDesc.magnet', valTpl: 'up.val.magnet',
            note: 'upNote.magnet'
        },
        {
            id: 'headstart', icon: '⏩', max: 2,
            cost: function (n) { return 1200 * n; },
            val: function (n) { return 150 * n; },              // px вперёд
            name: 'up.headstart', desc: 'upDesc.headstart', valTpl: 'up.val.headstart',
            note: 'upNote.headstart'
        },
        {
            id: 'shieldcoin', icon: '🛡', max: 3,
            cost: function (n) { return 700 * n; },
            val: function (n) { return 12 * n; },               // % шанс
            name: 'up.shieldcoin', desc: 'upDesc.shieldcoin', valTpl: 'up.val.shieldcoin',
            note: 'upNote.shieldcoin'
        },
        {
            id: 'greedy', icon: '💎', max: 3,
            cost: function (n) { return 400 * n; },
            val: function (n) { return -8 * n; },              // минус ПРОЦЕНТ от монет уровня
            name: 'up.greedy', desc: 'upDesc.greedy', valTpl: 'up.val.greedy',
            note: 'upNote.greedy'
        }
    ];

    function byId(id) { for (var i = 0; i < UPGRADES.length; i++) if (UPGRADES[i].id === id) return UPGRADES[i]; return null; }

    window.Workshop = {
        UPGRADES: UPGRADES,
        byId: byId,
        /* текущий уровень улучшения */
        level: function (sd, id) { return (sd.up && sd.up[id]) || 0; },
        /* цена следующего уровня (null = максимум) */
        /* цена следующего уровня (null = максимум) */
        nextCost: function (sd, id) {
            var u = byId(id);
            if (!u) return null;
            var lv = Workshop.level(sd, id);
            if (lv >= u.max) return null;
            return u.cost(lv + 1);
        },
        /* уровень, который реально даст следующая покупка */
        valAt: function (sd, id, plus) {
            var u = byId(id);
            if (!u) return 0;
            var lv = Workshop.level(sd, id) + (plus === undefined ? 0 : plus);
            return u.val(Math.max(1, lv));
        },
        /* Текст эффекта для карточки: «сейчас -> станет». Игрок должен видеть
           не «greedy=-8», а «монеты: -8% -> -16%». */
        effectText: function (sd, id) {
            var u = byId(id);
            if (!u || !u.valTpl) return '';
            var lv = Workshop.level(sd, id);
            if (lv >= u.max) return I18n.t(u.valTpl, { n: u.val(u.max) });
            /* При нулевом уровне показывать val(1) бессмысленно: получалось
               «1 → 1», и выглядело как отсутствие выгоды. Поэтому сейчас
               показываем «нет», а после покупки — конкретное значение. */
            var now = lv === 0 ? I18n.t('ws.none') : I18n.t(u.valTpl, { n: u.val(lv) });
            return now + ' \u2192 ' + I18n.t(u.valTpl, { n: u.val(lv + 1) });
        },
        canBuy: function (sd, id) {
            var c = Workshop.nextCost(sd, id);
            if (c === null) return false;
            return (sd.totalCoins || 0) >= c;
        },
        buy: function (sd, id) {
            if (!Workshop.canBuy(sd, id)) return false;
            var c = Workshop.nextCost(sd, id);
            sd.totalCoins -= c;
            if (!sd.up) sd.up = {};
            sd.up[id] = Workshop.level(sd, id) + 1;
            return true;
        },
        /* Влияние на игру: вызывается из Game.loadLevel/update */
        bonus: function (sd, id) {
            var lv = Workshop.level(sd, id);
            if (!lv) return 0;
            var u = byId(id);
            return u ? u.val(lv) : 0;
        },
        totalSpent: function (sd) {
            var sum = 0;
            UPGRADES.forEach(function (u) {
                var lv = Workshop.level(sd, u.id);
                for (var n = 1; n <= lv; n++) sum += u.cost(n);
            });
            return sum;
        }
    };
})();