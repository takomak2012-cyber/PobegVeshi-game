/* Боссовые атаки и сам босс.
   Ключевая идея: объекты НЕ появляются динамически (это ломало бы индексы
   near и отрисовку). В уровне они лежат статически, но «просыпаются» только
   в своей фазе боя. Поле act = номер фазы, начиная с которой объект опасен.
   Проверка фазы и проверка столкновения используют ОДНУ функцию bossActive. */
(function () {
    window.Boss = {
        /* Текущая фаза боя по прогрессу уровня. -1 = фазы ещё не начались. */
        phaseOf: function (g) {
            var b = g.level && g.level.boss;
            if (!b || !b.phases) return -1;
            var pr = g.progress;
            var ph = -1;
            for (var i = 0; i < b.phases.length; i++) {
                if (pr >= b.phases[i].at) ph = i;
            }
            return ph;
        },

        /* Объект опасен? Учитывает фазу боя и период «вылазки». */
        active: function (g, o) {
            var ph = Boss.phaseOf(g);
            if (o.act === undefined || o.act === null) return true;
            if (ph < o.act) return false;
            var per = o.per || 1.4;
            /* каждая фаза со своим сдвигом — иначе все атаки бьют синхронно */
            var off = (o.ph || 0) + (o.x % 1000) / 1000;
            var t = (g.levelTime / per + off) % 1;
            var duty = o.duty === undefined ? 0.34 : o.duty;
            return t < duty;
        },

        /* Предупреждение: за сколько секунд до вылазки мигает метка. */
        warn: function (g, o) {
            var per = o.per || 1.4;
            var off = (o.ph || 0) + (o.x % 1000) / 1000;
            var t = (g.levelTime / per + off) % 1;
            var duty = o.duty === undefined ? 0.34 : o.duty;
            /* идёт вылазка */
            if (t < duty) return { warn: 0, go: 1 };
            /* сейчас не идёт, но скоро начнётся — 18% цикла перед этим */
            if (t > duty && t < duty + 0.18) return { warn: (t - duty) / 0.18, go: 0 };
            return { warn: 0, go: 0 };
        },

        /* Положение падающего снаряда: чем ближе к вылазке, тем ниже он «висит»,
           затем срывается и падает. */
        fallPos: function (g, o) {
            var per = o.per || 1.4;
            var off = (o.ph || 0) + (o.x % 1000) / 1000;
            var t = (g.levelTime / per + off) % 1;
            var duty = o.duty === undefined ? 0.34 : o.duty;
            var gy = g.terrainAt(o.x);
            var top = gy - 340;
            if (t < duty * 0.28) {
                /* замах: снаряд висит на месте */
                return { x: o.x, y: top + 26, a: 1, go: 0 };
            }
            if (t < duty) {
                var u = (t - duty * 0.28) / (duty * 0.72);
                return { x: o.x, y: top + 26 + u * (gy - top - 26), a: 1, go: 1 };
            }
            return { x: o.x, y: top, a: 0, go: 0 };
        },

        /* Растущий из земли снаряд. */
        risePos: function (g, o) {
            var per = o.per || 1.4;
            var off = (o.ph || 0) + (o.x % 1000) / 1000;
            var t = (g.levelTime / per + off) % 1;
            var duty = o.duty === undefined ? 0.34 : o.duty;
            var gy = g.terrainAt(o.x);
            var h = o.h || 78;
            if (t < duty) {
                var u = t / duty;
                /* быстрый выброс, затем удержание */
                var e = u < 0.22 ? (u / 0.22) : 1;
                return { x: o.x, y: gy, h: h * e, go: 1 };
            }
            return { x: o.x, y: gy, h: 0, go: 0 };
        },

        /* Насколько близко босс (для рису��а «преследователя» за спиной). */
        bossScreen: function (g) {
            var b = g.level && g.level.boss;
            if (!b) return null;
            var gy = g.terrainAt(g.scrollX + GD.PLAYER_X);
            return {
                x: 40 - (g.scrollX % 1) * 0,
                y: gy - (b.h || 96),
                scale: b.sc || 1,
                name: b.name
            };
        }
    };
})();