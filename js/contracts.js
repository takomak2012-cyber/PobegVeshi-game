/* КОНТРАКТЫ — три предложения на выбор, одно выполняется за раз.
   Зачем: дневные задания говорят «играй», а контракт говорит «делай вот это».
   Один активен одновременно, новый набор предлагается после выполнения. */
(function () {
    /* Типы прогресса. Каждый контракт = {id, type, need, reward, lv} */
    var POOL = [
        { id: 'coinRun', type: 'coinsRun', lv: 1, need: 250, reward: 900, name: 'c.coinRun', desc: 'Собери {n} монет за один забег', icon: '💰' },
        { id: 'noDie', type: 'clean', lv: 1, need: 3, reward: 1400, name: 'c.noDie', desc: 'Пройди {n} уровня без единой смерти', icon: '🛡' },
        { id: 'jump50', type: 'jumps', lv: 1, need: 40, reward: 700, name: 'c.jump50', desc: 'Сделай {n} прыжков', icon: '⏱' },
        { id: 'combo8', type: 'combo', lv: 2, need: 12, reward: 1200, name: 'c.combo8', desc: 'Держи комбо x{n}+', icon: '⚡' },
        { id: 'relic3', type: 'relics', lv: 2, need: 3, reward: 1600, name: 'c.relic3', desc: 'Собери {n} реликвии за неделю', icon: '💎' },
        { id: 'env5', type: 'envKills', lv: 3, need: 5, reward: 1800, name: 'c.env5', desc: 'Пройди {n} уровней с новыми зонами', icon: '🌫' },
        { id: 'bossFast', type: 'bossTime', lv: 3, need: 45, reward: 2200, name: 'c.bossFast', desc: 'Пройди уровень-босс быстрее {n}с', icon: '👁' },
        { id: 'perfectRun', type: 'perfect', lv: 4, need: 1, reward: 3000, name: 'c.perfectRun', desc: 'Идеальный уровень: 100% монет', icon: '★' },
        { id: 'coinBig', type: 'coinsRun', lv: 4, need: 500, reward: 3600, name: 'c.coinBig', desc: 'Собери {n} монет за один забег', icon: '💎' }
    ];

    /* сложность подбирается под прогресс игрока, чтобы контракт был и посилен, и достижим */
    function tierOf(sd) {
        var stars = 0, done = 0;
        try { stars = Save.totalStars(); } catch (e) { }
        try { done = Save.completedCount(); } catch (e) { }
        if (done >= 45) return 4;
        if (done >= 28) return 3;
        if (done >= 14) return 2;
        if (done >= 5) return 1;
        return 1;
    }

    /* детерминированный выбор: набор зависит от недели и номера попытки,
       но одинаков для всех игроков в одну неделю */
    function seed(sd) {
        var n = sd.contractPick || 0;
        return (weekIndex() * 7919 + n * 104729) >>> 0;
    }
    function weekIndex() {
        return Math.floor(Date.now() / (7 * 86400000));
    }
    function rngFrom(s) { var x = s || 1; return function () { x ^= x << 13; x >>>= 0; x ^= x >> 17; return (x >>> 0) / 4294967296; }; }

    /* Три предложения: по одному из каждой «ветки» сложности,
       чтобы игрок всегда видел выбор из разного калибра */
    function offers(sd) {
        var t = tierOf(sd);
        var branches = [
            POOL.filter(function (c) { return c.lv <= t; }).filter(function (c) { return c.type === 'coinsRun' || c.type === 'jumps' || c.type === 'clean'; }),
            POOL.filter(function (c) { return c.lv <= t + 1; }).filter(function (c) { return c.type !== 'coinsRun' && c.type !== 'jumps' && c.type !== 'clean'; }),
            POOL.filter(function (c) { return c.lv <= t + 2; })
        ];
        var r = rngFrom(seed(sd)), out = [], used = {};
        /* по ОДНОМУ предложению из каждой ветки — всего ровно три */
        branches.forEach(function (arr) {
            if (!arr.length || out.length >= 3) return;
            var start = Math.floor(r() * arr.length);
            for (var i = 0; i < arr.length; i++) {
                var c = arr[(start + i) % arr.length];
                if (used[c.id]) continue;
                used[c.id] = 1;
                out.push({ id: c.id, name: c.name, desc: c.desc, icon: c.icon, need: c.need, reward: c.reward, type: c.type });
                return;
            }
        });
        return out;
    }

    window.Contracts = {
        POOL: POOL,
        weekIndex: weekIndex,
        /* набор, который видит игрок */
        offers: function (sd) {
            if (sd.contractWeek !== weekIndex()) {
                sd.contractWeek = weekIndex();
                sd.contractPick = (sd.contractPick || 0);
            }
            return offers(sd);
        },
        active: function (sd) {
            if (!sd.contract || !sd.contract.id) return null;
            var def = null;
            POOL.forEach(function (c) { if (c.id === sd.contract.id) def = c; });
            return def ? { def: def, prog: sd.contract.prog || 0 } : null;
        },
        take: function (sd, id) {
            /* активный контракт всегда один: пока он не выполнен,
               новый взять нельзя — иначе можно фармить все три */
            if (Contracts.active(sd)) return false;
            var list = Contracts.offers(sd), found = null;
            list.forEach(function (o) { if (o.id === id) found = o; });
            if (!found) return false;
            sd.contract = { id: id, prog: 0, at: weekIndex() };
            return true;
        },
        /* рост прогресса. kind — что произошло (см. progress в game.js) */
        bump: function (sd, kind, amount) {
            var a = Contracts.active(sd);
            if (!a || a.def.type !== kind) return false;
            if (a.prog >= a.def.need) return false;
            var before = a.prog;
            sd.contract.prog = Math.min(a.def.need, a.prog + (amount || 1));
            return sd.contract.prog > before;
        },
        /* всплывашка «контракт выполнен» — вызывается после забега */
        isComplete: function (sd) {
            var a = Contracts.active(sd);
            return !!a && a.prog >= a.def.need;
        },
        claim: function (sd) {
            var a = Contracts.active(sd);
            if (!a || a.prog < a.def.need) return 0;
            var rew = a.def.reward;
            sd.totalCoins += rew;
            sd.contractsDone = (sd.contractsDone || 0) + 1;
            /* даём новый выбор: следующий набор предлагается сразу */
            sd.contract = null;
            sd.contractPick = (sd.contractPick || 0) + 1;
            sd.contractWeek = weekIndex();
            return rew;
        }
    };
})();