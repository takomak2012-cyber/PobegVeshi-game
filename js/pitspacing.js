/* УРОВЕНЬ 28 «Ржавый завод»: шипы стоят впритык к яме.
   Разгон до 374 px/с стоит на x=8620. Дальше:
       шипы 9092 -> яма 9264..9500 (зазор 144px)
       шипы 10116 -> яма 10288..10524 (зазор 144px)
   Зазор в 144px - это меньше двух третей прыжка. Игрок вынужден прыгать
   ДО шип, а приземляться уже над ямой: закроешь шипы - упадишь в яму.
   Именно это и было «после ускорения нет возможности избежать шипов».

   Правка: обе группы шип сдвинуты назад на 200px. Теперь после них
   344px разгона - хватает, чтобы спокойно взлететь над ямой.
   Расстояние до предыдущего препятствия при этом остаётся нормальным:
   перед шипами стоит камень/пустой ровный участок. */
(function () {
    'use strict';
    if (!window.GD || !GD.levels) return;

    var TARGET = 'Ржавый завод';
    var BACK = 200;

    var moved = [];
    GD.levels.forEach(function (lv, li) {
        if (lv.name !== TARGET) return;
        var objs = (lv.objects || []);
        objs.forEach(function (o) {
            if (o.t !== 's' && o.t !== 'sp') return;
            /* яма, в которую шипы упираются: справа, не дальше 300px */
            for (var i = 0; i < objs.length; i++) {
                var q = objs[i];
                if (q.t !== 'g') continue;
                var gap = q.x - (o.x + 28);
                if (gap < 0 || gap > 300) continue;
                var was = o.x;
                o.x -= BACK;
                moved.push('ур. ' + (li + 1) + ' «' + lv.name + '»: шипы ' +
                    Math.round(was) + ' -> ' + Math.round(o.x) +
                    ', зазор до ямы ' + Math.round(gap) + ' -> ' + Math.round(gap + BACK) + 'px');
                return;
            }
        });
    });

    if (moved.length) {
        console.log('pitspacing: отодвинуты шипы от ям — ' + moved.length);
        moved.forEach(function (s) { console.log('  pitspacing: ' + s); });
    }
})();