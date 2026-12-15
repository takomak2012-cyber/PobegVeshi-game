/* ЯМЫ ПОСЛЕ РАЗВОДКИ — сгенерировано (fix_pits_after.js).
   Разводка препятствий могла сузить площадку перед ямой либо прижать
   к ней препятствия. Ямы перепроверены: ширина приведена к проходимой,
   мешающие препятствия убраны. */
GD.levels[14].objects = GD.levels[14].objects.filter(function (o) { return !(o.t === "s" && Math.round(o.x) === 9012); });
/* ЯМЫ У ФИНИША — вручную.
   На У38 финишная линия оказалась НАД ЯМОЙ: с края платформы до дальнего
   края 444 px при прыжке 292 px — перепрыгнуть физически нельзя. Ширина
   приведена к 100 px, тогда перелёт 275 px и финиш достижим.
   На У13 подобрана минимальная проходимая ширина по строгой проверке. */
GD.levels[12].objects = (function (ob) { ob.forEach(function (o) { if (o.t === "g" && Math.abs(o.x - 7805) < 5) o.w = 218; }); return ob; })(GD.levels[12].objects);
GD.levels[37].objects = (function (ob) { ob.forEach(function (o) { if (o.t === "g" && Math.abs(o.x - 26138) < 5) o.w = 100; }); return ob; })(GD.levels[37].objects);