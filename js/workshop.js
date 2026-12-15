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
            cost: function (n) { return 3000 * n; },
            val: function (n) { return n; },
            name: 'up.revive', desc: 'upDesc.revive', valTpl: 'up.val.revive',
            note: 'Бесплатные воскрешения за забег. Тратятся раньше щитов реликвий и рекламы.'
        },
        {
            id: 'slowmo', icon: '⏱', max: 3,
            cost: function (n) { return 4500 * n; },
            val: function (n) { return 1 + (n - 1) * 0.6; },   // секунды
            name: 'up.slowmo', desc: 'upDesc.slowmo', valTpl: 'up.val.slowmo',
            note: 'После воскрешения время замедляется — есть время сориентироваться.'
        },
        {
            id: 'combo', icon: '⚡', max: 3,
            cost: function (n) { return 2500 * n; },
            val: function (n) { return n; },                    // стартовое комбо
            name: 'up.combo', desc: 'upDesc.combo', valTpl: 'up.val.combo',
            note: 'Стартовое комбо. Комбо даёт бонус монет в конце уровня.'
        },
        {
            id: 'magnet', icon: '🧲', max: 3,
            cost: function (n) { return 2000 * n; },
            val: function (n) { return 70 * n; },               // px радиуса
            name: 'up.magnet', desc: 'upDesc.magnet', valTpl: 'up.val.magnet',
            note: 'Постоянный магнит монет в радиусе. Работает всегда, без расхода.'
        },
        {
            id: 'headstart', icon: '⏩', max: 2,
            cost: function (n) { return 8000 * n; },
            val: function (n) { return 150 * n; },              // px вперёд
            name: 'up.headstart', desc: 'upDesc.headstart', valTpl: 'up.val.headstart',
            note: 'Старт уровня на N пикселей дальше. Пропускает только разгон.'
        },
        {
            id: 'shieldcoin', icon: '🛡', max: 3,
            cost: function (n) { return 3500 * n; },
            val: function (n) { return 12 * n; },               // % шанс
            name: 'up.shieldcoin', desc: 'upDesc.shieldcoin', valTpl: 'up.val.shieldcoin',
            note: 'Шанс простить смертельный удар и перенести героя в безопасное место. Зарядов — уровень улучшения.'
        },
        {
            id: 'greedy', icon: '💎', max: 3,
            cost: function (n) { return 1800 * n; },
            val: function (n) { return -8 * n; },              // минус ПРОЦЕНТ от монет уровня
            name: 'up.greedy', desc: 'upDesc.greedy', valTpl: 'up.val.greedy',
            note: 'Меньше монет за уровень, но больше очков сезона. Честный размен: монеты против сезонной шкалы.'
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