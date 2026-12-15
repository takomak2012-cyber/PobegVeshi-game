/* ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ С ЗЕРНОМ.
   Один и тот же уровень у всех игроков дня: seed берётся от даты, поэтому
   уровень одинаковый по всему миру, а код результала можно отправить другу.
   Генерация полностью детерминирована от seed — никакого Math.random. */
(function () {
    var ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // без похожих символов 0/O, 1/I

    function dayIndex() { return Math.floor(Date.now() / 86400000); }
    function todaySeed() { return dayIndex(); }

    /* свой xorshift от seed — детерминированный */
    function rngOf(seed) {
        var x = (seed >>> 0) || 1;
        return function () {
            x ^= x << 13; x >>>= 0;
            x ^= x >> 17;
            return (x >>> 0) / 4294967296;
        };
    }
    /* тот же seed -> та же последовательность (нужно для проверки кода) */
    function rngFromCode(code) {
        var x = 0;
        for (var i = 0; i < code.length; i++) x = (Math.imul(x, 31) + ALPHA.indexOf(code[i])) >>> 0;
        return rngOf(x);
    }

    function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
    function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }

    /* Модификаторы испытания дня. Выбираются детерминированно от кода дня,
       поэтому у всех игроков в один день одинаковые правила. */
    var MODS = [
        { id: 'std', name: 'Стандарт', name_en: 'Standard' },
        { id: 'speed', name: 'Скорость +15%', name_en: 'Speed +15%', speed: 1.15 },
        { id: 'moon', name: 'Низкая гравитация', name_en: 'Low gravity', gravity: 0.72 },
        { id: 'coins', name: 'Монеты ×2', name_en: 'Coins ×2', coins: 2 },
        { id: 'heavy', name: 'Тяжёлый прыжок', name_en: 'Heavy jump', gravity: 1.22 }
    ];
    /* отдельный поток: выбор модификатора не сдвигает генерацию уровня.
       seed сначала перемешивается: у xorshift соседние малые числа дают
       почти одинаковый первый результат (все дни получали один модификатор). */
    function modFor(seed) {
        var x = ((seed >>> 0) ^ 0x9E3779B9) >>> 0;
        x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
        x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
        x = (x ^ (x >>> 16)) >>> 0;
        /* индекс берём прямо из хеша: rngOf() выдаёт только значения < 0.5
           (знаковый сдвиг в его xorshift), и два модификатора были недостижимы */
        return MODS[x % MODS.length];
    }

    /* Собираем уровень дня из готовых кусков:
       берём реальный уровень-базу (у него есть тема, музыка, фон) и
       меняем длину, скорость и часть объектов. Так уровень выглядит как
       настоящий, а не как набор палок. */
    function build(seed) {
        var r = rngOf(seed);
        /* база: уровень из первой половины (не башня, не плавание) */
        var baseIdx = ri(r, 0, 24);
        var base = GD.levels[baseIdx];
        if (base.mode !== 'run') base = GD.levels[0];
        var theme = base.theme, world = base.world, pal = base.pal, music = base.music;
        var diff = base.d;

        var length = 6000 + Math.round(r() * 6000);
        var speed = Math.round(300 + r() * 150);
        var mod = modFor(seed);
        if (mod.speed) speed = Math.round(speed * mod.speed);
        var bpm = base.bpm;
        var d = Math.max(0.2, Math.min(1.3, diff * (0.85 + r() * 0.4)));

        var objects = [], coins = [];
        var x = 900;
        /* плоские начало и финиш */
        while (x < 1400) { x += 40; }
        var pits = [];
        var addPit = function (w) { objects.push({ t: 'g', x: Math.round(x), w: w }); pits.push({ x: x, w: w }); x += w; };
        /* Финиш должен остаться пустым. Раньше секция ставилась «как
           получится»: проверка крутилась вокруг x < length - 900, а сам
           раздел сдвигал x ещё на 260..700 — и яма могла оказаться в
           последних 500 px, где уже некуда разбежаться. Такое бывает
           не каждый день, но игрок в этот день получает непроходимый
           финиш. Поэтому раздел ставим только если он ЦЕЛИКОМ влезает
           до конца ровного участка. */
        var FIN = length - 600;
        var guard = 0;
        while (guard++ < 200) {
            var gap = ri(r, 260, 700);
            if (x + gap + 320 > FIN) break;      // раздел не помещается — финиш оставляем пустым
            x += gap;
            /* секция: опасности появляются пачками */
            var kind = r();
            if (kind < 0.30) {
                var n = ri(r, 2, 5);
                for (var i = 0; i < n; i++) objects.push({ t: 's', x: Math.round(x + i * 30), y: 0 });
                x += n * 30 + 120;
            } else if (kind < 0.50) {
                objects.push({ t: 'p', x: Math.round(x), y: -80, w: ri(r, 100, 160) });
                x += 200;
            } else if (kind < 0.66) {
                objects.push({ t: 'wk', x: Math.round(x), w: ri(r, 180, 240), spd: +(0.8 + r() * 0.5).toFixed(2), st: 'frog' });
                x += 260;
            } else if (kind < 0.80) {
                objects.push({ t: 'rk', x: Math.round(x), y: 0, trig: ri(r, 200, 300) });
                x += 220;
            } else if (kind < 0.92) {
                objects.push({ t: 'tw', x: Math.round(x), reach: ri(r, 20, 26), spd: +(2.4 + r() * 1.6).toFixed(2) });
                x += 200;
            } else {
                addPit(ri(r, 150, 260));
                x += 200;
            }
            /* монеты над дорожкой */
            var cn = ri(r, 2, 5);
            for (var c = 0; c < cn; c++) {
                var cx = x - 260 + c * 34;
                if (cx > 900 && cx < length - 900) coins.push({ x: Math.round(cx), y: -48 - Math.floor(c / 2) * 30 });
            }
        }
        /* добиваем монеты до финиша */
        for (var f = 900; f < length - 900; f += 400) coins.push({ x: f, y: -62 });

        objects.sort(function (a, b) { return a.x - b.x; });
        coins.sort(function (a, b) { return a.x - b.x; });

        /* самоцвет — в труднодоступном месте, как в обычных уровнях */
        var secret = { x: Math.round(length * 0.62), y: -150 };
        /* пара смен скорости, чтобы уровень не был однообразным */
        var spd = [[Math.round(length * 0.35), Math.round(speed * 1.15)],
                   [Math.round(length * 0.68), Math.round(speed * 0.88)]];

        return {
            id: 'daily', name: 'Испытание дня', name_en: 'Daily Challenge',
            world: world, theme: theme, mode: 'run', d: d, diff: Math.round(d * 40),
            speed: speed, bpm: bpm, length: length, pal: pal, music: music,
            objects: objects, coins: coins, pits: pits, secret: secret, spd: spd, daily: true,
            mod: mod, baseIdx: baseIdx
        };
    }

    /* ---- код результата: доля монет + время + флаги ----
   Используем СВОЙ алфавит (без похожих 0/O, 1/I), чтобы код можно было
   переписать с руки. Поэтому и кодируем, и разбираем через ALPHA. */
    function enc32(v, len) {
        var s = '', x = v >>> 0;
        if (x === 0) s = ALPHA[0];
        while (x > 0) { s = ALPHA[x % ALPHA.length] + s; x = Math.floor(x / ALPHA.length); }
        while (s.length < len) s = ALPHA[0] + s;
        return s;
    }
    function dec32(s) {
        if (!s) return 0;
        var x = 0;
        for (var i = 0; i < s.length; i++) {
            var d = ALPHA.indexOf(s[i]);
            if (d < 0) return -1;
            x = x * ALPHA.length + d;
        }
        return x;
    }
    function encodeResult(lv, collected, total, time, perfect) {
        var c = Math.min(100, Math.round(collected * 100 / Math.max(1, total)));
        var t = Math.min(9999, Math.round(time * 10));        // сотые секунды, 4 знака
        return enc32(c, 2) + '-' + enc32(t, 3) + '-' + (perfect ? ALPHA[1] : ALPHA[0]);
    }
    function decodeResult(code) {
        if (!code || typeof code !== 'string') return null;
        var p = code.split('-');
        if (p.length !== 3) return null;
        var c = dec32(p[0]), t = dec32(p[1]);
        if (c < 0 || t < 0) return null;
        return { coinsPct: Math.min(100, c), time: t / 10, perfect: p[2] === ALPHA[1] };
    }

    window.Daily = {
        ALPHA: ALPHA,
        dayIndex: dayIndex,
        rngOf: rngOf,
        rngFromCode: rngFromCode,
        build: build,
        MODS: MODS,
        modFor: modFor,
        encodeResult: encodeResult,
        decodeResult: decodeResult,

        /* код дня — короткий, вводится руками и работает у всех */
        todayCode: function () {
            var s = todaySeed();
            var out = '';
            var x = s >>> 0;
            for (var i = 0; i < 6; i++) { out += ALPHA[x % ALPHA.length]; x = Math.floor(x / ALPHA.length) + 7 * (i + 1); }
            return out;
        },
        /* уровень по коду (свой или сегодняшний) */
        levelFor: function (code) {
            var r = Daily.rngFromCode(code);
            /* код приводим к числу тем же ходом, что и rngFromCode */
            var x = 0;
            for (var i = 0; i < code.length; i++) x = (Math.imul(x, 31) + ALPHA.indexOf(code[i])) >>> 0;
            return Daily.build(x);
        }
    };
})();