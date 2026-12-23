/* ЕЖЕНЕДЕЛЬНОЕ ЗАДАНИЕ И СЕЗОН.
   Отличие от дневных заданий: одно на неделю, общее для всех игроков,
   с умеренной сложностью, которая растёт вместе с прогрессом игрока.
   Это классический «якорь возвращения»: игрок знает, что в понедельник
   есть новый шанс, а очки сезона дают понятные награды за ступени. */
(function () {
    /* Сезон = 4 недели. За полное задание недели даётся WEEK_POINTS очков. */
    var SEASON_LEN = 4;                       // недель в сезоне
    var WEEK_POINTS = 600;                    // очков за полностью выполненное недельное задание

    function weekIndex() { return Math.floor(Date.now() / (7 * 86400000)); }
    function seasonIndex() { return Math.floor(weekIndex() / SEASON_LEN); }
    function weekOfSeason() { return ((weekIndex() % SEASON_LEN) + SEASON_LEN) % SEASON_LEN; }

    /* Задание недели: одно на всех, зависит от номера недели.
       reward — базовая награда монетами (растёт от серии недель). */
    var TEMPLATES = [
        { id: 'wCoins', type: 'coinsTotal', base: 900, reward: 350, name: 'wk.coins', desc: 'wk.coins.d', icon: '💰' },
        { id: 'wLevels', type: 'levelsWeek', base: 6, reward: 350, name: 'wk.levels', desc: 'wk.levels.d', icon: '🏁' },
        { id: 'wRelics', type: 'relicsWeek', base: 3, reward: 350, name: 'wk.relics', desc: 'wk.relics.d', icon: '💎' },
        { id: 'wPerfect', type: 'perfectWeek', base: 1, reward: 400, name: 'wk.perfect', desc: 'wk.perfect.d', icon: '★' },
        { id: 'wJumps', type: 'jumpsWeek', base: 200, reward: 300, name: 'wk.jumps', desc: 'wk.jumps.d', icon: '⏱' },
        { id: 'wDeaths', type: 'deathsWeek', base: 40, reward: 250, name: 'wk.deaths', desc: 'wk.deaths.d', icon: '💫' }
    ];

    /* Выбор задания одинаков для всех игроков этой недели */
    function templateFor(season, week) {
        return TEMPLATES[((season * 7 + week) % TEMPLATES.length + TEMPLATES.length) % TEMPLATES.length];
    }

    /* Сложность растёт вместе с прогрессом игрока, но не больше +50%:
       новичку цель по силам, ветерану — чуть интереснее. Сезон от 1970
       года больше не умножает цель на 3.7 и не делает задания невыполнимыми. */
    function needFor(tpl, sd) {
        var done = 0;
        try { if (sd && Save.baseCompletedCount) done = Save.baseCompletedCount(); } catch (e) { }
        var prog = Math.min(1, done / 66);
        var mult = 1 + prog * 0.5;
        return Math.max(1, Math.round(tpl.base * mult));
    }

    /* Номер сезона для показа: считаем по кругу, иначе игрок видит «сезон 741» */
    function seasonShown(season) { return ((season % 10) + 10) % 10 + 1; }

    function stateOf(sd) {
        return sd.weekState && sd.weekState.w === weekIndex() ? sd.weekState : null;
    }

    function seasonClaims(sd) {
        if (!sd.seasonClaims) sd.seasonClaims = {};
        var si = seasonIndex();
        if (!sd.seasonClaims[si]) sd.seasonClaims[si] = {};
        return sd.seasonClaims[si];
    }

    window.Weekly = {
        SEASON_LEN: SEASON_LEN,
        SEASON_CAP: 6,
        WEEK_POINTS: WEEK_POINTS,
        TEMPLATES: TEMPLATES,
        weekIndex: weekIndex,
        seasonIndex: seasonIndex,
        weekOfSeason: weekOfSeason,

        /* текущее задание и прогресс */
        current: function (sd) {
            var s = seasonIndex(), w = weekOfSeason();
            var tpl = templateFor(s, w);
            var need = needFor(tpl, sd);
            var st = stateOf(sd);
            return {
                id: tpl.id, type: tpl.type, name: tpl.name, desc: tpl.desc, icon: tpl.icon,
                need: need, reward: tpl.reward, prog: st ? (st.prog || 0) : 0,
                week: w + 1, season: seasonShown(s),
                weeksLeft: SEASON_LEN - (w + 1),
                done: !!(st && st.prog >= need),
                claimed: !!(st && st.claimed)
            };
        },

        /* сезонная шкала: сколько всего набрано за сезон */
        seasonPoints: function (sd) {
            var sd2 = sd.seasons && sd.seasons[seasonIndex()];
            return sd2 ? Math.floor(sd2.pts || 0) : 0;
        },

        bump: function (sd, type, amount) {
            var c = Weekly.current(sd);
            if (c.claimed || c.type !== type) return false;
            if (!sd.weekState || sd.weekState.w !== weekIndex()) sd.weekState = { w: weekIndex(), prog: 0, claimed: false };
            var before = sd.weekState.prog || 0;
            sd.weekState.prog = Math.min(c.need, before + (amount || 1));
            /* Очки сезона нормализованы: полностью закрытое за неделю задание
               даёт WEEK_POINTS очков, прогресс — пропорционально. «Алчный»
               умножает очки сезона, как и обещает описание улучшения. */
            var gain = Math.max(0, sd.weekState.prog - before);
            if (gain <= 0) return false;
            var pts = gain * (WEEK_POINTS / Math.max(1, c.need));
            var greedy = (typeof Workshop !== 'undefined') ? Workshop.bonus(sd, 'greedy') : 0;
            var mult = greedy < 0 ? 1 + (-greedy) / 100 : 1;
            if (!sd.seasons) sd.seasons = {};
            var si = seasonIndex();
            if (!sd.seasons[si]) sd.seasons[si] = { pts: 0 };
            sd.seasons[si].pts = (sd.seasons[si].pts || 0) + pts * mult;
            return true;
        },

        /* достижимые ступени сезона: 300/600/1000/1600 очков */
        SEASON_STEPS: [
            { at: 300, reward: 250 }, { at: 600, reward: 450 }, { at: 1000, reward: 700 }, { at: 1600, reward: 1100 }
        ],

        stepClaimed: function (sd, i) {
            var cl = (sd.seasonClaims && sd.seasonClaims[seasonIndex()]) || {};
            return !!cl[i];
        },
        /* забрать награду за ступень сезона; 0 — если ещё не достигнута
           или уже забрана */
        claimStep: function (sd, i) {
            var st = Weekly.SEASON_STEPS[i];
            if (!st) return 0;
            if (Weekly.seasonPoints(sd) < st.at) return 0;
            var cl = seasonClaims(sd);
            if (cl[i]) return 0;
            cl[i] = 1;
            sd.totalCoins = (sd.totalCoins || 0) + st.reward;
            sd.totalEarned = (sd.totalEarned || 0) + st.reward;
            return st.reward;
        },

        /* собрать недельную награду (учитывая множитель за серию недель) */
        claim: function (sd) {
            var c = Weekly.current(sd);
            if (!c.done || c.claimed) return 0;
            var wi = weekIndex();
            var streak = (sd.weekStreakWeek === wi - 1) ? Math.min(6, sd.weekStreak || 0) : 0;
            var rew = Math.round((c.reward || 300) * (1 + streak * 0.15));
            sd.totalCoins = (sd.totalCoins || 0) + rew;
            sd.totalEarned = (sd.totalEarned || 0) + rew;
            sd.weekStreak = streak + 1;
            sd.weekStreakWeek = wi;
            sd.weekState.claimed = true;
            return rew;
        },

        /* сколько ступеней сезона достигнуто (для экрана) */
        seasonStepsDone: function (sd) {
            var p = Weekly.seasonPoints(sd);
            var n = 0;
            Weekly.SEASON_STEPS.forEach(function (s) { if (p >= s.at) n++; });
            return n;
        }
    };
})();
