/* ЯМЫ НА ФИНИШНОЙ ЛИНИИ — сгенерировано (fix_finish.js).
   Яма, перекрывающая финишную зону, делает уровень непроходимым:
   на У38 до дальнего края было 444 px при прыжке 292 px. Такие ямы
   убраны — прыгать яму на финише не нужно, уровень уже закончен. */
GD.levels[27].objects = GD.levels[27].objects.filter(function (o) { return !(o.t === "g" && Math.abs(o.x - 22764) < 5); });
GD.levels[37].objects = GD.levels[37].objects.filter(function (o) { return !(o.t === "g" && Math.abs(o.x - 26138) < 5); });
