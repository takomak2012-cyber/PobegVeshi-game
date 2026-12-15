/* ИСПРАВЛЕНИЕ ШИРИНЫ ЯМ — сгенерировано (fix_pits.js).
   Прыжок покрывает примерно 0.71*скорость px, а генератор ставил
   ямы шириной до 584 px. Такие ямы невозможно перепрыгнуть, и уровни
   11, 30, 36, 38, 40, 42, 46, 47 были непроходимы. Ширина приведена
   к наибольшей, которую реально перепрыгивает движок. */
GD.levels[10].objects = (function (ob) { var set = {'3886':300}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[10].objects);
GD.levels[27].objects = (function (ob) { var set = {'7788':425}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[27].objects);
GD.levels[33].objects = (function (ob) { var set = {'6852':443,'22390':149}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[33].objects);
GD.levels[35].objects = (function (ob) { var set = {'13724':395}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[35].objects);
GD.levels[37].objects = (function (ob) { var set = {'10891':485}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[37].objects);
GD.levels[38].objects = (function (ob) { var set = {'9268':473}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[38].objects);
GD.levels[42].objects = (function (ob) { var set = {'9995':494,'11181':494,'12367':494,'23249':187}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[42].objects);
GD.levels[43].objects = (function (ob) { var set = {'6503':496}; ob.forEach(function (o) { if (o.t === "g" && set[Math.round(o.x)]) o.w = set[Math.round(o.x)]; }); return ob; })(GD.levels[43].objects);
