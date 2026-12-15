/* ЕЖЕНЕДЕЛЬНОЕ ЗАДАНИЕ И СЕЗОН.
   Отличие от дневных заданий: одно на неделю, общее для всех игроков,
   с нарастающей сложностью по сезону. Это классический «якорь возвращения»:
   игрок знает, что в понедельник есть новый шанс. */
(function () {
    /* Сезон = 4 недели. За неделю нужно набрать X очков. */
    var SEASON_LEN = 4;                       // недель в сезоне
    var WEEK_POINTS = 600;                    // очков за неделю (растёт с сезоном)

    function weekIndex() { return Math.floor(Date.now() / (7 * 86400000)); }
    function seasonIndex() { return Math.floor(weekIndex() / SEASON_LEN); }
    function weekOfSeason() { return ((weekIndex() % SEASON_LEN) + SEASON_LEN) % SEASON_LEN; }

    /* Задание недели: одно на всех, зависит от номера недели */
    var TEMPLATES = [
        { id: 'wCoins', type: 'coinsTotal', base: 900, name: 'wk.coins', desc: 'Собрать {n} монет за неделю', icon: '💰' },
        { id: 'wLevels', type: 'levelsWeek', base: 6, name: 'wk.levels', desc: 'Пройти {n} уровней за неделю', icon: '🏁' },
        { id: 'wRelics', type: 'relicsWeek', base: 3, name: 'wk.relics', desc: 'Найти {n} реликвии за неделю', icon: '💎' },
        { id: 'wPerfect', type: 'perfectWeek', base: 1, name: 'wk.perfect', desc: 'Уровней на 3 звезды за неделю: {n}', icon: '★' },
        { id: 'wJumps', type: 'jumpsWeek', base: 200, name: 'wk.jumps', desc: 'Сделать {n} прыжков за неделю', icon: '⏱' },
        { id: 'wDeaths', type: 'deathsWeek', base: 40, name: 'wk.deaths', desc: 'Упасть {n} раз — и не сдаться', icon: '💫' }
    ];

    /* Выбор задания одинаков для всех игроков этой недели */
    function templateFor(season, week) {
        return TEMPLATES[((season * 7 + week) % TEMPLATES.length + TEMPLATES.length) % TEMPLATES.length];
    }

    /* Сложность растёт, но с потолком: сезон считается от 1970 года, к 2026-му
       их уже сотни, и без ограничения цель стала бы x300 — недостижимой.
       Поэтому усиление действует только первые SEASON_CAP сезонов. */
    var SEASON_CAP = 6;

    /* Сложность растёт: в сезоне 0 нужно меньше, дальше круче до потолка */
    function needFor(tpl, season) {
        return Math.round(tpl.base * (1 + Math.min(season, SEASON_CAP) * 0.45));
    }

    /* Номер сезона для показа: считаем по кругу, иначе игрок видит «сезон 741» */
    function seasonShown(season) { return ((season % 10) + 10) % 10 + 1; }

    function stateOf(sd) {
        return sd.weekState && sd.weekState.w === weekIndex() ? sd.weekState : null;
    }

    window.Weekly = {
        SEASON_LEN: SEASON_LEN,
        SEASON_CAP: SEASON_CAP,
        TEMPLATES: TEMPLATES,
        weekIndex: weekIndex,
        seasonIndex: seasonIndex,
        weekOfSeason: weekOfSeason,

        /* текущее задание и прогресс */
        current: function (sd) {
            var s = seasonIndex(), w = weekOfSeason();
            var tpl = templateFor(s, w);
            var need = needFor(tpl, s);
            var st = stateOf(sd);
            return {
                id: tpl.id, type: tpl.type, name: tpl.name, desc: tpl.desc, icon: tpl.icon,
                need: need, prog: st ? (st.prog || 0) : 0,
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
            /* очки сезона капают за каждый прогресс; «Алчный» меняет монеты
               на повышенный множитель сезона — это его реальный плюс. */
            var gain = Math.max(0, sd.weekState.prog - before);
            var greedy = (typeof Workshop !== 'undefined') ? Workshop.bonus(sd, 'greedy') : 0;
            var mult = greedy < 0 ? 1 + (-greedy) / 100 : 1;
            if (!sd.seasons) sd.seasons = {};
            var si = seasonIndex();
            if (!sd.seasons[si]) sd.seasons[si] = { pts: 0 };
            sd.seasons[si].pts = (sd.seasons[si].pts || 0) + gain * mult;
            return sd.weekState.prog > before;
        },

        /* очки сезона дают разовую награду за каждую ступень */
        SEASON_STEPS: [
            { at: 1500, reward: 1500 }, { at: 4000, reward: 4000 }, { at: 9000, reward: 9000 }, { at: 18000, reward: 18000 }
        ],

        /* собрать недельную награду (учитывая множитель за серию недель) */
        claim: function (sd) {
            var c = Weekly.current(sd);
            if (!c.done || c.claimed) return 0;
            var streak = Math.min(6, (sd.weekStreak || 0));
            var rew = Math.round(c.need * 1.5 * (1 + streak * 0.2));
            sd.totalCoins += rew;
            sd.weekStreak = (sd.weekStreak || 0) + 1;
            sd.weekState.claimed = true;
            return rew;
        },

        /* сколько ступеней сезона забрано (для экрана) */
        seasonStepsDone: function (sd) {
            var p = Weekly.seasonPoints(sd);
            var n = 0;
            Weekly.SEASON_STEPS.forEach(function (s) { if (p >= s.at) n++; });
            return n;
        }
    };
})();