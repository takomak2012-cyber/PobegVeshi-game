/* БЕЗОПАСНЫЙ ВЫХОД ИЗ ЗОНЫ РАЗГОНА.
   Зона магнита с dir=1 разгоняет героя на 246-293 px/с. В четырёх
   местах игры первое же препятствие стоит почти вплотную к границе зоны:

     ур. 28 «Ржавый завод»   зона кончается 2857, шип через   2px (0.00с)
     ур. 37 «Теневой лаб��ринт» зона кончается 5653, шип через   7px (0.01с)
     ур. 45 «Лунная база»    зона кончается 7837, шип через  45px (0.07с)
     ур. 56 «Пепельный город» зона кончается 6585, шип через 139px (0.20с)

   Игрок выходит из зоны на полной скорости прямо в препятствие - времени
   на реакцию нет. Остальные пять зон дают от 0.71с до 3.17с.

   Правка: первая группа препятствий после зоны сдвигается вправо так,
   чтобы до границы оставалось не меньше RUNOUT. Группа сдвигается целиком,
   поэтому расстояния внутри неё сохраняются. Если сдвиг упёрся бы в
   следующее препятствие, он увеличивается. */
(function () {
    'use strict';
    if (!window.GD || !GD.levels) return;

    var RUNOUT = 240;          /* минимум свободного места после зоны, px */
    var GAP = 34;              /* минимальный зазор между препятствиями, px */
    var CLUSTER = 120;         /* чем ближе соседние препятствия, тем это одна группа */
    var DANG = { s: 1, sp: 1, cs: 1, rk: 1, sn: 1, ar: 1, ps: 1, gt: 1, g: 1, mn: 1, bo: 1 };

    var log = [];
    GD.levels.forEach(function (lv, li) {
        (lv.envZones || []).forEach(function (z) {
            if (z.env !== 'magnet' || z.dir !== 1) return;
            var objs = (lv.objects || []).slice().sort(function (a, b) { return a.x - b.x; });
            if (!objs.some(function (o) { return DANG[o.t]; })) return;
            /* Сдвигаем кластеры по очереди, пока первое препятствие не отойдёт от
               границы на RUNOUT: сдвинув один кластер, следующий может
               оказаться впереди по x (так было на 28-м уровне). */
            var moved = [], guard = 0;
            while (guard++ < 12) {
                /* пересортировываем КАЖДЫЙ раз: после сдвига порядок
                   устаревает, и цикл принял бы уже сдвинутый объект за
                   первый - ровно так и вышло на 28-м уровне */
                objs.sort(function (a, b) { return a.x - b.x; });
                var dng = objs.filter(function (o) { return DANG[o.t]; });
                var first = null;
                dng.forEach(function (o) { if (o.x >= z.x1 && first === null) first = o.x; });
                if (first === null) break;
                var need = RUNOUT - (first - z.x1);
                if (need <= 0) break;

                /* группа - только слитная: от первого препятствия после зоны
                   и пока промежутки не больше CLUSTER */
                var group = [], prev = first;
                dng.forEach(function (o) {
                    if (o.x < z.x1) return;
                    if (o.x - prev > CLUSTER) return;
                    group.push(o); prev = o.x;
                });
                var last = group[group.length - 1].x;
                /* не втыкаемся в следующее препятствие после группы */
                var after = dng.filter(function (o) { return o.x > last; })[0];
                if (after && after.x - last + need < GAP) need += GAP - (after.x - last);

                group.forEach(function (o) { o.x += need; });
                moved.push({ first: first, last: last, n: group.length, shift: need });
            }

            if (!moved.length) return;
            var f0 = moved[0], fN = moved[moved.length - 1];
            log.push('ур. ' + (li + 1) + ' «' + lv.name + '»: зона кончается ' +
                Math.round(z.x1) + ', сдвинуто кластеров ' + moved.length +
                ' (' + f0.n + '+' + fN.n + ' препятствий) на ' +
                Math.round(moved.reduce(function (a, m) { return a + m.shift; }, 0)) +
                'px, зазор стал ' + RUNOUT + 'px');
        });
    });

    if (log.length) {
        console.log('runoutfix: добавлен выход после зон разгона — ' + log.length);
        log.forEach(function (s) { console.log('  runoutfix: ' + s); });
    }
})();