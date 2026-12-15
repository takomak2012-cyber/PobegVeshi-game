/* КОНСТРУКТОР УРОВНЕЙ.
   Игрок расставляет блоки на полосе, жмёт «Проверить» — бот реально
   проходит уровень и показывает, где не хватило зазора. Это главная ценность:
   конструктор без проверки честности превращается в генератор непроходимого.
   Уровни хранятся в localStorage и обмениваются кодом. */
(function () {
    var KEY = 'butch_editor_v1';
    var BLOCKS_W = 60;          // ширина клетки в мировых координатах
    var GRID = 24;              // сколько клеток в ряду палитры

    /* Каталог блоков. y — высота над землёй в клетках (вниз положительный).
       width — сколько клеток занимает. */
    var CATALOG = [
        { id: 'gap', icon: '⬜', name: 'w.gap', w: 1, solid: false, y: 0 },
        { id: 's', icon: '▲', name: 'w.spike', w: 1, solid: true, hazard: true, y: 0 },
        { id: 's2', icon: '▲▲', name: 'w.spike2', w: 2, solid: true, hazard: true, y: 0 },
        { id: 'p', icon: '🟦', name: 'w.plat', w: 3, solid: true, y: -1 },
        { id: 'p4', icon: '🟦', name: 'w.plat4', w: 4, solid: true, y: -1 },
        { id: 'cs', icon: '🔻', name: 'w.ceilSpike', w: 1, solid: true, hazard: true, y: -3 },
        { id: 'j', icon: '🟩', name: 'w.spring', w: 1, solid: true, y: 0 },
        { id: 'b', icon: '🟨', name: 'w.tramp', w: 1, solid: true, y: 0 },
        { id: 'o', icon: '💍', name: 'w.ring', w: 1, solid: false, y: -2 },
        { id: 'coin', icon: '🪙', name: 'w.coin', w: 1, solid: false, y: -2 },
        { id: 'tw', icon: '✳️', name: 'w.valve', w: 1, solid: true, hazard: true, y: 0 },
        { id: 'g', icon: '⬛', name: 'w.pit', w: 4, solid: false, pit: true, y: 0 }
    ];
    function cat(id) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i]; return null; }

    /* ---- состояние ---- */
    var S = null;
    function newLevel(theme) {
        return {
            name: 'Мой уровень',
            theme: theme || 'meadow',
            rows: 5,                 // рядов по вертикали
            len: 40,                 // клеток в длину
            speed: 320,
            cells: [],               // cells[y][x] = id блока
            ver: 1
        };
    }
    function ensure() {
        if (S) return S;
        try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
        if (!S || !S.cells) S = { cur: newLevel(), all: {} };
        return S;
    }
    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(ensure())); } catch (e) { }
    }

    function cellAt(y, x) {
        var L = ensure().cur;
        if (y < 0 || y >= L.rows || x < 0 || x >= L.len) return null;
        return L.cells[y] && L.cells[y][x] || null;
    }
    function setCell(y, x, id) {
        var L = ensure().cur;
        if (y < 0 || y >= L.rows || x < 0 || x >= L.len) return false;
        if (!L.cells[y]) L.cells[y] = [];
        /* блок шириной N занимает N клеток; при удалении снимаем все его клетки */
        if (!id) {
            var here = cat(cellAt(y, x));
            if (here) {
                for (var k = 0; k < here.w; k++) if (L.cells[y][x + k]) delete L.cells[y][x + k];
            } else delete L.cells[y][x];
            return true;
        }
        var b = cat(id);
        /* не даём блокам наезжать друг на друга */
        for (var i = 0; i < b.w; i++) {
            if (x + i >= L.len) return false;                     /* блок не влезает */
            if (L.cells[y][x + i] && L.cells[y][x + i] !== id) return false;
        }
        for (var j = 0; j < b.w; j++) L.cells[y][x + j] = id;
        return true;
    }

    /* ---- превращаем поле в настоящий уровень ---- */
    function toLevel() {
        var L = ensure().cur;
        var objects = [], coins = [];
        /* наземный ряд — это y = L.rows - 1; чем ниже, тем ниже на экране */
        var groundRow = L.rows - 1;
        for (var y = 0; y < L.rows; y++) {
            var row = L.cells[y] || {};
            for (var x = 0; x < L.len; x++) {
                if (!row[x]) continue;
                var id = row[x], b = cat(id);
                if (!b) continue;
                /* Объект создаём только на НАЧАЛЕ блока, иначе широкие
                   задвоятся. Но одиночные клетки (ширина 1) — каждый
                   сам по себе: иначе ряд из 14 шипов схлопнется в один. */
                if (b.w > 1 && x > 0 && row[x - 1] === id) continue;
                var wx = 700 + x * BLOCKS_W;
                var dy = (groundRow - y) * 34;      // + вверх по экрану = минус
                if (id === 'coin') { coins.push({ x: wx + BLOCKS_W / 2, y: dy - 30 }); continue; }
                if (id === 'o') { coins.push({ x: wx + BLOCKS_W / 2, y: dy - 60 }); objects.push({ t: 'o', x: wx + BLOCKS_W / 2, y: dy - 60 }); continue; }
                if (id === 'g') {
                    objects.push({ t: 'g', x: wx, w: b.w * BLOCKS_W - 12 });
                    continue;
                }
                if (id === 'p' || id === 'p4') { objects.push({ t: 'p', x: wx, y: dy - 90, w: b.w * BLOCKS_W - 10 }); continue; }
                if (id === 'cs') { objects.push({ t: 'cs', x: wx, y: dy - 170 }); continue; }
                if (id === 's2') {
                    objects.push({ t: 's', x: wx, y: dy });
                    objects.push({ t: 's', x: wx + BLOCKS_W, y: dy });
                    continue;
                }
                if (id === 'coin') continue;
                objects.push({ t: id, x: wx, y: dy });
            }
        }
        objects.sort(function (a, b) { return a.x - b.x; });
        coins.sort(function (a, b) { return a.x - b.x; });
        var length = 700 + L.len * BLOCKS_W + 900;
        var base = GD.levels[0];
        return {
            id: 'user', name: L.name, name_en: L.name, world: 0, theme: L.theme,
            mode: 'run', d: 1, diff: 30, speed: L.speed, bpm: base.bpm,
            length: length, pal: base.pal, music: base.music,
            objects: objects, coins: coins, userMade: true
        };
    }

    /* ---- проверка честности реальным ботом ---- */
    /* Бот прост��й, поэтому прыгает он по эвристике: за ~0.5с до препятствия.
       Если窗口 слишком широкой, он прыгает рано и приземляется в яму —
       поэтому окно подобрано по реальной дальности прыжка (1.5с × скорость). */
    var HAZ_TYPES = { s: 1, cs: 1, rk: 1, bo: 1, wk: 1, mn: 1, pd: 1, dr: 1, tw: 1, sn: 1, ar: 1, bzf: 1, bzr: 1, g: 1 };

    function check(level) {
        var saved = GD.levels;
        GD.levels = [level];
        try {
            Game.level = null;
            var res = { ok: true, deaths: 0, reached: 0, stuck: [], notes: [] };
            var MAX_DEATHS = 12;                 // страховка от бесконечного цикла
            var startX = 300;
            Game.loadLevel(0, {});
            Game.state = 'playing';
            Game.scrollX = startX; Game._gatherNear();
            Game.player.x = GD.PLAYER_X;
            Game.player.y = Game.terrainAt(startX);
            Game.player.vy = 0; Game.player.grounded = true;
            Game.player.dead = false; Game.player.jbuf = 0; Game.player.coyote = 0;

            var maxX = startX, lastX = startX, still = 0;
            for (var f = 0; f < 6000; f++) {
                var jumpRange = Math.max(120, level.speed * 0.55);  // ~0.35с до препятствия
                var danger = false;
                for (var i = 0; i < level.objects.length; i++) {
                    var o = level.objects[i];
                    if (!HAZ_TYPES[o.t]) continue;
                    var d = o.x - Game.scrollX;
                    if (d > 60 && d < jumpRange) { danger = true; break; }
                }
                /* Кнопку держим не только в момент взлёта, но пока препятствие
                   не осталось ПОЗАДИ: если отпустить сразу после отталкивания,
                   прыжок выходит «щипком» и падает вдвое короче. */
                var behind = false;
                for (var i2 = 0; i2 < level.objects.length; i2++) {
                    var o2 = level.objects[i2];
                    if (!HAZ_TYPES[o2.t]) continue;
                    if (o2.x - Game.scrollX > -80) { behind = true; break; }
                }
                if (behind) Input.press(); else Input.release();
                Game.update(1 / 60); Input.endFrame();

                if (Game.scrollX > maxX) maxX = Game.scrollX;
                if (Game.state === 'complete') { maxX = level.length; break; }

                if (Game.player.dead) {
                    res.deaths++;
                    if (res.deaths >= MAX_DEATHS) break;
                    if (res.stuck.indexOf(Math.round(Game.scrollX / 100) * 100) < 0 && res.stuck.length < 8) {
                        res.stuck.push(Math.round(Game.scrollX / 100) * 100);
                    }
                    /* Возрождаем ПЕРЕД местом смерти, а не через findSafeSpot:
                       findSafeSpot переносит за препятствие, и настоящий затык
                       становится незаметным — бот просто «проходит» стену. */
                    var safe = Math.max(300, Math.round((Game.deathX || Game.scrollX) - 260));
                    Game.loadLevel(0, {});
                    Game.state = 'playing';
                    Game.scrollX = safe; Game._gatherNear();
                    Game.player.x = GD.PLAYER_X;
                    Game.player.y = Game.terrainAt(safe);
                    Game.player.vy = 0; Game.player.grounded = true;
                    Game.player.dead = false; Game.player.jbuf = 0; Game.player.coyote = 0;
                    lastX = safe; still = 0;
                    continue;
                }
                if (Math.abs(Game.scrollX - lastX) < 0.3) { still++; if (still > 240) break; } else still = 0;
                lastX = Game.scrollX;
            }
            Input.release();
            res.reached = Math.max(0, Math.min(1, maxX / level.length));
            if (res.reached < 0.98) res.ok = false;
            if (res.stuck.length) res.notes.push('level.stuck');
            if (!res.ok) res.notes.push('level.incomplete');
            return res;
        } finally { GD.levels = saved; Game.level = null; }
    }

    /* ---- код уровня (обмен с друзьями) ----
   3 байта -> 5 символов base-32 (старший бит не используем).
   JSON из латиницы и цифр, поэтому многобайтных символов не бывает. */
    var B32 = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz-_';
    function encode(level) {
        var L = level || ensure().cur;
        /* JSON сначала в escape-последовательности: так в коде остаются
           только ASCII-символы, иначе кириллица в имени ломает байтовую
           упаковку (charCode > 255) */
        var s = encodeURIComponent(JSON.stringify({ n: L.name, t: L.theme, r: L.rows, l: L.len, s: L.speed, c: L.cells || [] }));
        var bytes = [];
        for (var i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i) & 255);
        var out = '';
        for (var j = 0; j < bytes.length; j += 3) {
            var v = (bytes[j] << 16) | ((bytes[j + 1] || 0) << 8) | (bytes[j + 2] || 0);
            var part = '';
            for (var k = 0; k < 5; k++) { part = B32[v % 32] + part; v = Math.floor(v / 32); }
            out += part;
        }
        return out;
    }
    function decode(code) {
        code = (code || '').trim().replace(/[^A-Za-z0-9\-_]/g, '');
        if (!code || code.length % 5 !== 0) return null;
        var bytes = [];
        for (var i = 0; i < code.length; i += 5) {
            var v = 0, ok = true;
            for (var k = 0; k < 5; k++) {
                var d = B32.indexOf(code[i + k]);
                if (d < 0) { ok = false; break; }
                v = v * 32 + d;
            }
            if (!ok) return null;
            bytes.push((v >> 16) & 255);
            bytes.push((v >> 8) & 255);
            bytes.push(v & 255);
        }
        var s = '';
        for (var q = 0; q < bytes.length; q++) {
            if (bytes[q] === 0) break;                 // хвост заполнен нулями
            s += String.fromCharCode(bytes[q]);
        }
        try {
            /* В коде ключи короткие: n,t,r,l,s,c — читаем именно их */
            var o = JSON.parse(decodeURIComponent(s));
            if (!o || !o.c || !o.r) return null;
            return { name: o.n, theme: o.t, rows: o.r, len: o.l, speed: o.s, cells: o.c, ver: 1 };
        } catch (e) { return null; }
    }

    window.Editor = {
        BLOCKS_W: BLOCKS_W,
        CATALOG: CATALOG,
        KEY: KEY,
        newLevel: newLevel,
        get: function () { return ensure().cur; },
        set: function (L) { ensure().cur = L; save(); },
        cellAt: cellAt,
        setCell: function (y, x, id) { var r = setCell(y, x, id); save(); return r; },
        toLevel: toLevel,
        check: check,
        encode: encode,
        decode: decode,
        reset: function () { ensure().cur = newLevel(); save(); },
        /* сохранить в коллекцию игрока. Список лежит в КОРНЕ состояния,
           а не в текущем уровне — иначе публикация теряется при сбросе. */
        publish: function () {
            var st = ensure();
            var L = st.cur;
            if (!st.all) st.all = {};
            st.all[L.name] = toLevel();
            save();
            return L.name;
        },
        published: function () { return Object.keys(ensure().all || {}); },
        loadPublished: function (name) {
            var all = ensure().all || {};
            return all[name] || null;
        },
        removePublished: function (name) {
            var st = ensure();
            if (st.all) delete st.all[name];
            save();
        }
    };
})();