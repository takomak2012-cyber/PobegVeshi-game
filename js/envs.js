/* ОКРУЖЕНИЯ И ЗОНЫ
   Уровень может задать общий эффект (lv.env) и локальные зоны (lv.envZones).
   Зона важнее общего эффекта. Всё, что влияет на физику или на рисунок,
   считается ОДНИМ И ТЕМ ЖЕ способом в collide() и в render — иначе игрок
   умирает от того, чего не видно (см. историю с краем ямы). */
(function () {
    var TAU = Math.PI * 2;

    /* Описания для подсказок в интерфейсе */
    var INFO = {
        ice: { icon: '❄', name: 'ice', desc: 'envDesc.ice' },
        wind: { icon: '💨', name: 'wind', desc: 'envDesc.wind' },
        lowg: { icon: '🪶', name: 'lowg', desc: 'envDesc.lowg' },
        sand: { icon: '🏜', name: 'sand', desc: 'envDesc.sand' },
        fog: { icon: '🌫', name: 'fog', desc: 'envDesc.fog' },
        flip: { icon: '🔃', name: 'flip', desc: 'envDesc.flip' },
        crumble: { icon: '🕳', name: 'crumble', desc: 'envDesc.crumble' },
        magnet: { icon: '🧲', name: 'magnet', desc: 'envDesc.magnet' },
        phase: { icon: '👻', name: 'phase', desc: 'envDesc.phase' }
    };

    /* Поля зоны: x0,x1 — мировые координаты; p — доп. параметры */
    function zoneAt(lv, wx) {
        var zs = lv.envZones;
        if (!zs || !zs.length) return null;
        for (var i = 0; i < zs.length; i++) {
            if (wx >= zs[i].x0 && wx < zs[i].x1) return zs[i];
        }
        return null;
    }
    function envAt(lv, wx) {
        var z = zoneAt(lv, wx);
        return z ? z.env : (lv.env || '');
    }

    /* ---- магнит: тянет к центру зоны или в сторону dir ---- */
    function magnetPull(z, wx) {
        var mid = (z.x0 + z.x1) / 2, half = (z.x1 - z.x0) / 2;
        if (half <= 0) return 0;
        var t = (wx - mid) / half;                       // -1..1
        if (z.dir) return (z.dir > 0 ? 1 : -1) * (z.p || 260);
        return -t * (z.p || 260);                       // к центру
    }

    /* ---- phase: объект мигает по такту уровня.
       Возвращает 1 = опасен/виден, 0 = прозрачен/нетронут.
       ОБЯЗАТЕЛЬНО используется и в collide, и в render. */
    function phaseOn(o, levelTime, bpm) {
        var beat = 60 / (bpm || 120);
        var par = (o.phaseBeat || 0);                   // сдвиг фазы
        var duty = o.duty || 0.55;                      // доля «опасного» времени
        var t = ((levelTime / beat) + par) % 1;
        if (t < 0) t += 1;
        return t < duty ? 1 : 0;
    }

    /* ---- лесные «мигалки» (кот Чешира и подобные).
       Возвращает 0..1: 1 — враг виден полностью, 0 — не виден совсем,
       между — плавное проявление. Видимость и смертельность считаются
       ОДНОЙ функцией: иначе кот таял бы на глазах, а убивал бы всё равно
       (старая подсказка обещала, что кот исчезает, но не исчезал).
       Читается и в collide, и в render. */
    function forestBlink(o, levelTime) {
        var per = o.blinkPer || 2.6;        // полный цикл, с
        var duty = o.blinkDuty || o.duty || 0.55;   // доля «видимого» времени
        var ph = o.blinkPh !== undefined ? o.blinkPh : (o.ph || 0);   // сдвиг фазы
        var fade = 0.12;                    // доля периода на проявление/затухание
        var t = ((levelTime / per) + ph) % 1;
        if (t < 0) t += 1;
        if (t < fade) return t / fade;
        if (t < duty) return 1;
        if (t < duty + fade) return 1 - (t - duty) / fade;
        return 0;
    }

    /* Порог «враг виден». Ниже него объект не рисуется и не убивает —
       иначе игрок погибал бы от того, чего уже не видно. Порог 0.5 означает:
       опасен ровно тогда, когда нарисован хотя бы наполовину. */
    var FOREST_BLINK_MIN = 0.5;
    function blinkOn(o, levelTime) {
        return forestBlink(o, levelTime) > FOREST_BLINK_MIN ? 1 : 0;
    }

    /* ---- crumble: земля проваливается корзинами по X.
       Корзина считается рухнувшей и возвращается через recover секунд. */
    var CRUMB_W = 90;                                   // ширина корзины, px
    var CRUMB_DELAY = 0.28, CRUMB_HOLD = 2.6;

    function crumbKey(wx) { return Math.floor(wx / CRUMB_W); }
    function crumbHold(g, k) { return (g.crumbSet && g.crumbSet[k] !== undefined) ? g.crumbSet[k] : -1; }
    /* 1 = земля на месте, 0 = провалилась */
    function crumbSolid(g, k) {
        var t = crumbHold(g, k);
        if (t < 0) return 1;
        var a = g.levelTime - t;
        if (a < CRUMB_DELAY) return 1;
        if (a < CRUMB_DELAY + CRUMB_HOLD) return 0;
        return 1;
    }
    /* насколько «просел» кусок — для рисунка */
    function crumbDrop(g, k) {
        var t = crumbHold(g, k);
        if (t < 0) return 0;
        var a = g.levelTime - t;
        if (a < CRUMB_DELAY) return 0;
        if (a > CRUMB_DELAY + CRUMB_HOLD) return 0;
        var u = (a - CRUMB_DELAY) / 0.16;               // обвал за 0.16с
        if (u > 1) u = 1;
        return u;
    }
    function tickCrumb(g, h) {
        /* гасим старые записи, чтобы не разрастался объект */
        if (!g.crumbSet) return;
        for (var k in g.crumbSet) {
            if (g.levelTime - g.crumbSet[k] > CRUMB_DELAY + CRUMB_HOLD + 0.5) delete g.crumbSet[k];
        }
    }

    window.Envs = {
        INFO: INFO,
        ZONE_W: CRUMB_W,
        zoneAt: zoneAt,
        envAt: envAt,
        magnetPull: magnetPull,
        phaseOn: phaseOn,
        forestBlink: forestBlink,
        blinkOn: blinkOn,
        FOREST_BLINK_MIN: FOREST_BLINK_MIN,
        crumbKey: crumbKey,
        crumbSolid: crumbSolid,
        crumbDrop: crumbDrop,
        crumbHold: crumbHold,
        crumbDelay: CRUMB_DELAY,
        crumbHoldTime: CRUMB_HOLD,
        tickCrumb: tickCrumb,
        TAU: TAU
    };
})();