/* ============================================================================
   ОТРИСОВКА ОБЪЕКТОВ НОВЫХ МИРОВ (1.44)
   Подключается после actors.js. Все функции — дополнение к window.Actors,
   старые не переопределяются.

   Мир «Чеширский лес»: th терновник, cm кот Чешира, gr гриб-батут.
   Мир «Сказочный лес»:  wl волк, lg болотный огонёк.

   Координаты: наземные объекты рисуются от `ox` (экранный x) и
   `g.terrainAt(worldX)`; летающие получают готовую экранную точку из
   `Game.posOf` / `Game.wkPos`, как дрон и ходок.
   ============================================================================ */
(function () {
    var A = window.Actors;
    if (!A) return;

    /* Полоса опасности на земле: ровно та ширина, которая убивает.
       Раньше рисунок лесного врага и его зона удара расходились (у волка
       рисовали 62 px, а убивало 36), и игрок не видел, где кончается
       опасность. Теперь границы подписаны прямо на земле. */
    function dangerStrip(c, x, w) {
        c.save();
        c.globalAlpha = 0.20; c.fillStyle = '#ff4d6d';
        c.fillRect(x, -2.5, w, 2.5);
        c.globalAlpha = 0.08;
        c.fillRect(x, -7, w, 4.5);
        c.restore();
    }

    /* ---------------- терновник: широкий куст с шипами ---------------- */
    A.thorn = function (c, o, ox, t, g) {
        var B = g.FOREST_BOX.th;
        var gy = g.terrainAt(o.x + 22), sway = Math.sin(t * 2.2 + o.x * 0.01) * 2.4;
        c.save();
        c.translate(ox, gy);
        dangerStrip(c, B.x, B.w);
        /* тень */
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(23, 1, 22, 5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        /* стебли: высоту и ширину берём из зоны удара */
        for (var i = 0; i < 4; i++) {
            var bx = B.x + 6 + i * 10, top = -B.top + (i % 2) * 5;
            c.strokeStyle = '#241031'; c.lineWidth = 4.4; c.lineCap = 'round';
            c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx - 5, top * 0.55, bx + sway * 0.4 + 2, top); c.stroke();
            /* шипы по стеблю */
            c.strokeStyle = '#b06bff'; c.lineWidth = 2;
            for (var k = 1; k <= 4; k++) {
                var yy = -k * (Math.abs(top) / 5.2);
                c.beginPath(); c.moveTo(bx, yy); c.lineTo(bx - 6, yy - 4);
                c.moveTo(bx, yy); c.lineTo(bx + 6, yy - 3); c.stroke();
            }
        }
        /* ягоды */
        c.fillStyle = '#ff5cc8';
        for (var j = 0; j < 3; j++) {
            c.beginPath(); c.arc(12 + j * 12, -20 - (j % 2) * 7, 2.6, 0, Math.PI * 2); c.fill();
        }
        c.restore();
    };

    /* ---------------- кот Чешира: улыбка и глаза без тела ----------------
       Кот МИГАЕТ по своему ритму (Envs.forestBlink): пока улыбка видима —
       он смертелен, исчез — можно проскочить. Так и обещает подсказка
       cause.cat. Раньше `phase` работал только в «фазовых» зонах, которых
       в лесу нет, и кот был всегда виден и всегда убивал.

       Опасный круг — Game.FOREST_BOX.cm.r (16): в него вписаны глаза,
       улыбка и зубы. Ореол — свечение, не опасная зона. */
    A.cat = function (c, o, pos, t, g) {
        var R = g.FOREST_BOX.cm.r;
        var bl = Envs.forestBlink(o, g.levelTime);
        if (bl <= Envs.FOREST_BLINK_MIN) return;      // невидим — не рисуем
        var ph = (o.ph || 0) * 6.28;
        var a = bl * (0.82 + 0.18 * Math.sin(t * 3.4 + ph));
        c.save();
        c.translate(pos.x, pos.y);
        c.globalCompositeOperation = 'lighter';
        /* ореол */
        var gr = c.createRadialGradient(0, 0, 2, 0, 0, 42);
        gr.addColorStop(0, 'rgba(255,92,200,' + (0.32 * a).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(255,92,200,0)');
        c.fillStyle = gr; c.fillRect(-44, -44, 88, 88);
        /* глаза */
        c.globalAlpha = a;
        c.fillStyle = '#ffe14d';
        for (var s = -1; s <= 1; s += 2) {
            c.beginPath();
            c.ellipse(s * 9, -6, 3.4, 5.2, s * 0.22, 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = '#241031';
        for (var s2 = -1; s2 <= 1; s2 += 2) {
            c.beginPath(); c.ellipse(s2 * 9, -6, 1.2, 2.6, 0, 0, Math.PI * 2); c.fill();
        }
        /* улыбка */
        c.strokeStyle = '#ff5cc8'; c.lineWidth = 3.2; c.lineCap = 'round';
        c.beginPath(); c.arc(0, 1, 14, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
        /* зубы */
        c.strokeStyle = '#fff'; c.lineWidth = 1.4;
        for (var k = -2; k <= 2; k++) {
            var ang = Math.PI * 0.5 + k * 0.16;
            c.beginPath();
            c.moveTo(Math.cos(ang) * 13, 1 + Math.sin(ang) * 13);
            c.lineTo(Math.cos(ang) * 17, 1 + Math.sin(ang) * 17); c.stroke();
        }
        /* усы */
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.3;
        for (var w = -1; w <= 1; w += 2) {
            c.beginPath(); c.moveTo(w * 12, 2); c.quadraticCurveTo(w * 22, 0, w * 28, -3); c.stroke();
        }
        c.restore();
    };

    /* ---------------- гриб-батут: безопасный, подбрасывает ---------------- */
    A.mushroom = function (c, o, ox, t, g) {
        var gy = g.terrainAt(o.x + 18);
        var sq = 1 + Math.sin(t * 4 + o.x * 0.02) * 0.06;
        c.save();
        c.translate(ox, gy);
        /* тень */
        c.globalAlpha = 0.28; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(18, 1, 22, 4.5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        /* ножка */
        c.fillStyle = '#e8dcff';
        c.beginPath(); c.moveTo(11, 0); c.quadraticCurveTo(9, -12, 12, -18); c.lineTo(24, -18); c.quadraticCurveTo(27, -12, 25, 0); c.closePath(); c.fill();
        /* шляпка */
        c.save(); c.scale(1 / sq, sq);
        var grd = c.createLinearGradient(0, -34, 0, -16);
        grd.addColorStop(0, '#ff8ae0'); grd.addColorStop(1, '#b02a8c');
        c.fillStyle = grd;
        c.beginPath(); c.ellipse(18, -20, 22, 13, 0, Math.PI, 0); c.closePath(); c.fill();
        c.fillStyle = '#ffe9ff';
        [[10, -26, 3], [22, -29, 3.6], [29, -23, 2.4]].forEach(function (p) {
            c.beginPath(); c.arc(p[0], p[1], p[2], 0, Math.PI * 2); c.fill();
        });
        c.restore();
        /* свечение */
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + 0.15 * Math.sin(t * 5);
        var gl = c.createRadialGradient(18, -22, 2, 18, -22, 32);
        gl.addColorStop(0, 'rgba(255,120,220,0.55)'); gl.addColorStop(1, 'rgba(255,120,220,0)');
        c.fillStyle = gl; c.fillRect(-16, -56, 70, 70);
        c.restore();
    };

    /* ---------------- волк: быстрый наземный враг ----------------
       Опасная зона — Game.FOREST_BOX.wl (js/game.js): 36 x 30 от земли
       вверх. Рисунок вписан РОВНО в эту зону, а тень на земле равна её
       ширине, поэтому игрок видит, где границы. Раньше волк выглядел
       шире зоны удара (рисунок 62 px, хитбокс 36 px) — «границы» не
       читались.

       Направление — из pos.dirR ( Game.wkPos ): раньше читалось
       o._dir, которого в данных нет, и волк всегда смотрел вправо.
       Лапы — по часам, как у ходков базовой игры: фаза Game.ph
       привязана к прокрутке, и от неё лапы замирали, когда игрок стоял. */
    A.wolf = function (c, o, pos, t, g) {
        var B = g.FOREST_BOX.wl;
        var dir = pos.dirR === false ? -1 : 1;
        var step = Math.sin(t * 9 + o.x * 0.01);        // шаг
        c.save();
        c.translate(pos.x, pos.y);
        /* тень = ширина опасной зоны: подсказка «здесь опасно» */
        c.globalAlpha = 0.34; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(0, 0, B.w / 2, 4.2, 0, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        c.scale(dir, 1);
        /* лапы */
        c.strokeStyle = '#463a63'; c.lineWidth = 3.4; c.lineCap = 'round';
        for (var i = 0; i < 4; i++) {
            var lx = -10 + i * 6.5, sw = step * (i % 2 ? -1 : 1) * 2.8;
            c.beginPath(); c.moveTo(lx, -9); c.lineTo(lx + sw, -1); c.stroke();
        }
        /* хвост */
        c.strokeStyle = '#5c4d82'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(-13, -16); c.quadraticCurveTo(-16, -14 + step * 2, -16, -9 + step * 2); c.stroke();
        /* тело */
        var fur = c.createLinearGradient(0, -23, 0, -7);
        fur.addColorStop(0, '#7d6fab'); fur.addColorStop(1, '#4d4070');
        c.fillStyle = fur;
        c.beginPath(); c.ellipse(-1, -15, 13.5, 7.5, -0.05, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#24112e'; c.lineWidth = 2.2; c.stroke();
        /* голова */
        c.fillStyle = '#8b7cb8';
        c.beginPath(); c.ellipse(12, -20, 5.5, 5, 0.15, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#24112e'; c.lineWidth = 2; c.stroke();
        /* уши */
        c.fillStyle = '#5c4d82';
        c.beginPath(); c.moveTo(8, -23); c.lineTo(9, -27); c.lineTo(12, -23); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(14, -23); c.lineTo(16, -26.5); c.lineTo(17, -22.5); c.closePath(); c.fill(); c.stroke();
        /* морда */
        c.fillStyle = '#4d4070';
        c.beginPath(); c.ellipse(15.5, -19, 2.4, 1.8, 0.1, 0, Math.PI * 2); c.fill();
        /* глаз */
        c.fillStyle = '#ffe14d';
        c.beginPath(); c.ellipse(13.5, -21, 1.7, 1.9, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#1a0f22';
        c.beginPath(); c.arc(13.8, -20.8, 0.8, 0, Math.PI * 2); c.fill();
        /* пасть */
        c.strokeStyle = '#ff6a8a'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(16.5, -17.4); c.lineTo(18.5, -17); c.stroke();
        c.restore();
    };

    /* ---------------- болотный огонёк: светящийся шар ----------------
       Опасный круг — Game.FOREST_BOX.lg.r (14): в него вписан светящийся
       шар. Внешнее свечение — ореол, а не зона удара. */
    A.wisp = function (c, o, pos, t, g) {
        var R = g.FOREST_BOX.lg.r;
        var pulse = 0.75 + 0.25 * Math.sin(t * 4.2 + (o.ph || 0) * 6.28);
        c.save();
        c.globalCompositeOperation = 'lighter';
        /* шлейф */
        for (var i = 1; i <= 3; i++) {
            c.globalAlpha = 0.14 * pulse * (4 - i) / 3;
            c.fillStyle = '#9ad0ff';
            c.beginPath(); c.arc(pos.x - i * 6, pos.y + Math.sin(t * 5 + i) * 3, 7 - i * 1.4, 0, Math.PI * 2); c.fill();
        }
        /* ядро = зона удара */
        var gr = c.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, R);
        gr.addColorStop(0, 'rgba(255,255,230,' + (0.95 * pulse).toFixed(3) + ')');
        gr.addColorStop(0.5, 'rgba(154,208,255,' + (0.75 * pulse).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(120,160,255,0)');
        c.globalAlpha = 1;
        c.fillStyle = gr; c.fillRect(pos.x - R, pos.y - R, R * 2, R * 2);
        /* ореол — мягкое свечение вокруг, за границей зоны удара */
        c.globalAlpha = 0.18 * pulse;
        var og = c.createRadialGradient(pos.x, pos.y, R * 0.6, pos.x, pos.y, R * 2.2);
        og.addColorStop(0, 'rgba(120,170,255,0.5)'); og.addColorStop(1, 'rgba(120,170,255,0)');
        c.fillStyle = og; c.fillRect(pos.x - R * 2.2, pos.y - R * 2.2, R * 4.4, R * 4.4);
        c.restore();
    };
    /* ============================================================
       НОВЫЕ ОПАСНОСТИ 1.45
       ============================================================ */

    /* ---------------- споровая шапка: пульсирует и сыплет спорами ----------------
       Опасная зона — Game.FOREST_BOX.hc: шляпка шириной 34 и высотой 30
       от земли. Рисунок вписан в неё, облако спор над шапкой — только
       предупреждение, оно не убивает (облако выше зоны удара). */
    A.sporeCap = function (c, o, ox, t, g) {
        var B = g.FOREST_BOX.hc;
        var gy = g.terrainAt(o.x + 20), ph = (o.ph || 0) * 6.283;
        var pulse = 0.5 + 0.5 * Math.sin(t * 3.1 + ph);
        var open = Math.max(0, Math.sin(t * 2.2 + ph));
        var cx = 20;                                  // центр шляпки
        c.save();
        c.translate(ox, gy);
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(cx, 1, 17, 4.5, 0, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        /* ножка */
        var stem = c.createLinearGradient(14, 0, 26, 0);
        stem.addColorStop(0, '#c9b7e8'); stem.addColorStop(0.5, '#f1e6ff'); stem.addColorStop(1, '#a88ec9');
        c.fillStyle = stem;
        c.beginPath(); c.moveTo(14, 0); c.quadraticCurveTo(12, -10, 15, -18); c.lineTo(25, -18); c.quadraticCurveTo(28, -10, 26, 0); c.closePath(); c.fill();
        /* шляпка: ровно по границам зоны удара */
        var cap = c.createLinearGradient(0, -32, 0, -12);
        cap.addColorStop(0, '#8affe0'); cap.addColorStop(0.55, '#2fbfa0'); cap.addColorStop(1, '#146b62');
        c.fillStyle = cap;
        c.beginPath(); c.ellipse(cx, -22, 17 - open, 10 + open * 2, 0, Math.PI, 0); c.closePath(); c.fill();
        c.strokeStyle = '#0c4a44'; c.lineWidth = 1.4; c.stroke();
        /* пятна */
        c.fillStyle = 'rgba(255,255,235,' + (0.55 + pulse * 0.35).toFixed(2) + ')';
        [[12, -24, 2.4], [20, -27, 3], [28, -22, 2], [16, -19, 1.6]].forEach(function (p) {
            c.beginPath(); c.arc(p[0], p[1], p[2], 0, Math.PI * 2); c.fill();
        });
        /* облако спор над шапкой — предупреждение, а не зона удара */
        c.save(); c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.18 + pulse * 0.3;
        var sg = c.createRadialGradient(cx, -44, 2, cx, -44, 16);
        sg.addColorStop(0, 'rgba(160,255,225,0.7)'); sg.addColorStop(1, 'rgba(80,255,200,0)');
        c.fillStyle = sg; c.fillRect(cx - 18, -62, 36, 36);
        for (var s = 0; s < 5; s++) {
            var a = t * 1.6 + s * 1.7 + ph;
            var rr = 6 + ((t * 16 + s * 9) % 26);
            c.globalAlpha = (0.45 - rr / 90) * (0.5 + pulse * 0.5);
            c.fillStyle = '#d8fff2';
            c.beginPath(); c.arc(cx + Math.cos(a) * rr * 0.5, -44 + Math.sin(a) * rr * 0.3, 1.8 + (s % 2), 0, Math.PI * 2); c.fill();
        }
        c.restore();
        c.restore();
    };

    /* ---------------- катящаяся чашка Шляпника ----------------
       Опасная зона — Game.FOREST_BOX.tc: 32 x 28 от земли. Блюдце и
       чашка вписаны в эти 32 px, и на земле под ней горит полоса
       опасности, поэтому видно, какую ширину надо перепрыгнуть. */
    A.teacup = function (c, o, pos, t, g) {
        var B = g.FOREST_BOX.tc;
        var dir = pos.dirR === false ? -1 : 1;
        var bob = Math.sin(t * 10 + (o.ph || 0) * 6.28) * 1.4;
        c.save();
        c.translate(pos.x, pos.y + bob);
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.28; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(0, 1, 17, 4, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        c.scale(dir, 1); c.rotate(Math.sin(t * 8) * 0.06);
        /* блюдце */
        var sau = c.createLinearGradient(0, -8, 0, 2);
        sau.addColorStop(0, '#ffe9ff'); sau.addColorStop(1, '#b07ab0');
        c.fillStyle = sau;
        c.beginPath(); c.ellipse(0, -5, 16, 5, 0, 0, Math.PI * 2); c.fill();
        /* чашка */
        var cup = c.createLinearGradient(-11, -24, 11, -9);
        cup.addColorStop(0, '#ff8ae0'); cup.addColorStop(1, '#8c2a78');
        c.fillStyle = cup;
        c.beginPath(); c.moveTo(-11, -23); c.quadraticCurveTo(-12, -11, -7, -10); c.lineTo(7, -10); c.quadraticCurveTo(12, -11, 11, -23); c.closePath(); c.fill();
        /* ручка */
        c.strokeStyle = '#ff8ae0'; c.lineWidth = 3.2;
        c.beginPath(); c.arc(9, -17, 5, -1.2, 1.5); c.stroke();
        /* чай и пар */
        c.fillStyle = '#4a1030';
        c.beginPath(); c.ellipse(0, -23, 10, 3.2, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,220,255,0.5)'; c.lineWidth = 1.6; c.lineCap = 'round';
        for (var k = -1; k <= 1; k += 2) {
            c.beginPath(); c.moveTo(k * 5, -26);
            c.quadraticCurveTo(k * 9 + Math.sin(t * 3 + k) * 3, -33, k * 4, -38); c.stroke();
        }
        /* злые глаза на чашке */
        c.fillStyle = '#ffe14d';
        [-4, 4].forEach(function (ex) {
            c.beginPath(); c.ellipse(ex, -17, 2.2, 3, 0, 0, Math.PI * 2); c.fill();
        });
        c.fillStyle = '#2a0820';
        [-4, 4].forEach(function (ex) {
            c.beginPath(); c.arc(ex + Math.sin(t * 4) * 0.6, -17, 1, 0, Math.PI * 2); c.fill();
        });
        c.restore();
    };

    /* ---------------- живая изгородь ----------------
       Опасная зона — Game.FOREST_BOX.hd: 44 x 56 от земли. Масса
       изгороди нарисована ровно по этим границам, а на земле горит
       полоса опасности, поэтому видно, какую ширину надо перепрыгнуть. */
    A.hedge = function (c, o, ox, t, g) {
        var B = g.FOREST_BOX.hd;
        var h = B.top, x0 = B.x, x1 = B.x + B.w, sway = Math.sin(t * 1.7 + o.x * 0.01) * 1.5;
        var blink = Math.sin(t * 2.3 + o.x * 0.02) > 0.86 ? 0.15 : 1;
        var cx = (x0 + x1) / 2;
        c.save();
        c.translate(ox, g.terrainAt(o.x + 23));
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(cx, 1, B.w / 2, 5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        /* масса изгороди: от x0 до x1, гребень ровно на h */
        c.fillStyle = '#102a25';
        c.beginPath();
        c.moveTo(x0, 0); c.quadraticCurveTo(x0 - 3, -h * 0.6, x0 + 5, -h);
        c.quadraticCurveTo(cx, -h - 3, x1 - 5, -h);
        c.quadraticCurveTo(x1 + 3, -h * 0.6, x1, 0); c.closePath(); c.fill();
        /* листья */
        c.fillStyle = '#1b4538';
        for (var i = 0; i < 12; i++) {
            var lx = x0 + 4 + (i * 37) % (B.w - 8), ly = -8 - (i * 29) % (h - 12);
            c.beginPath(); c.ellipse(lx, ly, 5.5, 3.2, (i % 2 ? 0.5 : -0.5) + sway * 0.02, 0, Math.PI * 2); c.fill();
        }
        /* шипы */
        c.strokeStyle = '#9a5cff'; c.lineWidth = 2; c.lineCap = 'round';
        for (var k = 0; k < 5; k++) {
            var sy = -10 - k * (h - 16) / 4;
            c.beginPath(); c.moveTo(x0 + 4, sy); c.lineTo(x0, sy - 5);
            c.moveTo(x1 - 4, sy + 3); c.lineTo(x1, sy - 2); c.stroke();
        }
        /* глаза */
        c.globalAlpha = blink;
        c.fillStyle = '#ffe14d';
        [-6, 6].forEach(function (ex) {
            c.beginPath(); c.ellipse(cx + ex + sway, -h * 0.62, 3, 4.2, 0, 0, Math.PI * 2); c.fill();
        });
        c.fillStyle = '#1a0a20';
        [-6, 6].forEach(function (ex) {
            c.beginPath(); c.arc(cx + ex + sway, -h * 0.62, 1.3, 0, Math.PI * 2); c.fill();
        });
        c.globalAlpha = 1;
        /* свечение глаз */
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.22 * blink;
        var eg = c.createRadialGradient(cx, -h * 0.62, 2, cx, -h * 0.62, 30);
        eg.addColorStop(0, 'rgba(255,220,90,0.8)'); eg.addColorStop(1, 'rgba(255,220,90,0)');
        c.fillStyle = eg; c.fillRect(cx - 32, -h * 0.62 - 30, 64, 60); c.restore();
        c.restore();
    };

    /* ---------------- шипастая роза ----------------
       Опасная зона — Game.FOREST_BOX.rs: 42 x 37 от земли. Куст нарисован
       по этим границам, на земле горит полоса опасности. */
    A.roseBramble = function (c, o, ox, t, g) {
        var B = g.FOREST_BOX.rs;
        var h = B.top, x0 = B.x, x1 = B.x + B.w, sway = Math.sin(t * 2 + o.x * 0.013) * 2;
        c.save();
        c.translate(ox, g.terrainAt(o.x + 22));
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse((x0 + x1) / 2, 1, B.w / 2, 4.5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        c.strokeStyle = '#2a1030'; c.lineWidth = 4; c.lineCap = 'round';
        for (var i = 0; i < 4; i++) {
            var bx = x0 + 6 + i * 10, top = -h + (i % 2) * 6;
            c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx - 8, top * 0.5, bx + sway * 0.6, top); c.stroke();
            c.strokeStyle = '#c98aff'; c.lineWidth = 1.8;
            for (var k = 1; k <= 3; k++) {
                var yy = -k * (h - 8) / 4;
                c.beginPath(); c.moveTo(bx, yy); c.lineTo(bx - 5, yy - 4); c.stroke();
            }
            c.strokeStyle = '#2a1030'; c.lineWidth = 4;
        }
        /* розы */
        for (var r = 0; r < 3; r++) {
            var rx = x0 + 8 + r * 12 + sway * 0.4, ry = -h + 6 + (r % 2) * 8;
            var gr = c.createRadialGradient(rx - 2, ry - 2, 1, rx, ry, 7);
            gr.addColorStop(0, '#ffd9ef'); gr.addColorStop(0.5, '#ff7ac8'); gr.addColorStop(1, '#a01f72');
            c.fillStyle = gr;
            c.beginPath(); c.arc(rx, ry, 6.2, 0, Math.PI * 2); c.fill();
            c.strokeStyle = '#7a1456'; c.lineWidth = 1.2;
            c.beginPath(); c.arc(rx, ry, 3.4, 0.4, 5.2); c.stroke();
        }
        c.restore();
    };

    /* ---------------- ожившая статуя ----------------
       Опасная зона — Game.FOREST_BOX.sg: 32 x 52 от земли (точка
       отсчёта — центр постамента). Фигура нарисована по этим границам. */
    A.statue = function (c, o, pos, t, g) {
        var B = g.FOREST_BOX.sg;
        var h = B.top, hw = B.w / 2;
        var near = Math.max(0, Math.min(1, 1 - Math.abs(o.x - g.scrollX + GD.PLAYER_X - GD.PLAYER_X) / 340));
        var wake = near * near;
        var lean = Math.sin(t * 1.8) * 0.02 * wake;
        c.save();
        c.translate(pos.x, pos.y);
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(0, 1, hw, 4.5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        c.rotate(lean);
        /* постамент */
        c.fillStyle = '#2a2c42';
        c.fillRect(-hw, -12, B.w, 12);
        c.fillStyle = '#3a3d5a'; c.fillRect(-hw + 3, -14, B.w - 6, 3);
        /* фигура в плаще */
        var st = c.createLinearGradient(-hw, -h, hw, -12);
        st.addColorStop(0, '#8a8fb4'); st.addColorStop(0.5, '#5a5f82'); st.addColorStop(1, '#33364e');
        c.fillStyle = st;
        c.beginPath(); c.moveTo(-hw + 5, -12); c.lineTo(-hw + 2, -h * 0.62); c.quadraticCurveTo(-hw + 7, -h * 0.78, 0, -h * 0.8);
        c.quadraticCurveTo(hw - 7, -h * 0.78, hw - 2, -h * 0.62); c.lineTo(hw - 5, -12); c.closePath(); c.fill();
        /* голова и капюшон */
        c.fillStyle = '#7378a0';
        c.beginPath(); c.arc(0, -h * 0.84, 9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2b2d44';
        c.beginPath(); c.arc(0, -h * 0.86, 8, Math.PI, Math.PI * 2); c.fill();
        /* руки-крылья: не выходят за зону удара */
        c.strokeStyle = '#4a4e70'; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-hw + 4, -h * 0.6); c.quadraticCurveTo(-hw, -h * 0.45, -hw + 2, -h * 0.25); c.stroke();
        c.beginPath(); c.moveTo(hw - 4, -h * 0.6); c.quadraticCurveTo(hw, -h * 0.45, hw - 2, -h * 0.25); c.stroke();
        /* трещины */
        c.strokeStyle = 'rgba(200,170,255,' + (0.25 + wake * 0.65).toFixed(2) + ')'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(-4, -h * 0.7); c.lineTo(2, -h * 0.5); c.lineTo(-2, -h * 0.3); c.stroke();
        /* глаза: чем ближе герой, тем ярче */
        c.save(); c.globalCompositeOperation = 'lighter';
        var eg = c.createRadialGradient(0, -h * 0.85, 1, 0, -h * 0.85, 18);
        eg.addColorStop(0, 'rgba(190,150,255,' + (0.15 + wake * 0.75).toFixed(2) + ')');
        eg.addColorStop(1, 'rgba(190,150,255,0)');
        c.fillStyle = eg; c.fillRect(-20, -h * 0.85 - 18, 40, 36);
        c.fillStyle = 'rgba(240,220,255,' + (0.35 + wake * 0.65).toFixed(2) + ')';
        [-3.5, 3.5].forEach(function (ex) {
            c.beginPath(); c.ellipse(ex, -h * 0.85, 1.7, 2.5, 0, 0, Math.PI * 2); c.fill();
        });
        c.restore();
        c.restore();
    };

    /* ---------------- полночная карета ----------------
       Опасная зона — Game.FOREST_BOX.cg: 48 x 40 от земли. Карета
       нарисована ровно по этим границам (включая крышу, фонарь и
       возницу), а на земле горит полоса опасности — видно, какую
       ширину надо перепрыгнуть. */
    A.carriage = function (c, o, pos, t, g) {
        var B = g.FOREST_BOX.cg;
        var dir = pos.dirR === false ? -1 : 1;
        var roll = t * 7;
        var hw = B.w / 2, top = B.top;
        c.save();
        c.translate(pos.x, pos.y);
        dangerStrip(c, B.x, B.w);
        c.globalAlpha = 0.3; c.fillStyle = '#000';
        c.beginPath(); c.ellipse(0, 1, hw, 5, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        c.scale(dir, 1);
        /* колёса */
        for (var w = -1; w <= 1; w += 2) {
            var wx = w * 13, wy = -11;
            c.save(); c.translate(wx, wy); c.rotate(roll * w);
            c.strokeStyle = '#6a4a7a'; c.lineWidth = 2.4;
            c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.stroke();
            for (var s = 0; s < 4; s++) {
                var a = s * Math.PI / 4;
                c.beginPath(); c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); c.lineTo(-Math.cos(a) * 8, -Math.sin(a) * 8); c.stroke();
            }
            c.restore();
        }
        /* корпус: от -hw до hw, крыша до -top+4 */
        var roof = -(top - 6);
        var body = c.createLinearGradient(0, roof, 0, -10);
        body.addColorStop(0, '#3a2450'); body.addColorStop(1, '#160c24');
        c.fillStyle = body;
        c.beginPath(); c.moveTo(-hw + 1, -12); c.lineTo(-hw + 1, -30); c.quadraticCurveTo(-hw + 5, roof, 0, roof);
        c.quadraticCurveTo(hw - 5, roof, hw - 1, -30); c.lineTo(hw - 1, -12); c.closePath(); c.fill();
        /* окна */
        c.fillStyle = 'rgba(255,224,120,0.9)';
        [-12, 12].forEach(function (wx2) { c.fillRect(wx2 - 5, -30, 10, 11); });
        c.strokeStyle = '#ffe08a'; c.lineWidth = 1.2;
        c.strokeRect(-17, -30, 10, 11); c.strokeRect(7, -30, 10, 11);
        /* фонарь на крыше — в пределах зоны */
        c.fillStyle = '#ffd76a';
        c.beginPath(); c.arc(0, roof - 3, 3, 0, Math.PI * 2); c.fill();
        c.save(); c.globalCompositeOperation = 'lighter';
        var lg = c.createRadialGradient(0, roof - 3, 1, 0, roof - 3, 22);
        lg.addColorStop(0, 'rgba(255,220,120,0.7)'); lg.addColorStop(1, 'rgba(255,220,120,0)');
        c.fillStyle = lg; c.fillRect(-24, roof - 27, 48, 48); c.restore();
        /* силуэт возницы — тоже внутри зоны */
        c.fillStyle = '#0e0818';
        c.beginPath(); c.arc(-hw + 6, roof + 2, 3.4, 0, Math.PI * 2); c.fill();
        c.fillRect(-hw + 3, roof + 4, 7, 10);
        c.restore();
    };

    /* ---------------- зеркальный осколок ----------------
       Опасный круг — Game.FOREST_BOX.sh.r (15). Осколок нарисован так,
       что целиком помещается в этот круг: раньше ромб был 42 px высотой,
       а убивал круг радиусом 15 — осколок выглядел смертоноснее, чем был. */
    A.shard = function (c, o, pos, t, g) {
        var R = g.FOREST_BOX.sh.r;
        var rot = t * 1.3 + (o.ph || 0) * 6.28;
        var tw = 0.6 + 0.4 * Math.sin(t * 5 + (o.ph || 0) * 9);
        c.save();
        c.translate(pos.x, pos.y);
        c.rotate(rot);
        c.globalAlpha = 0.22; c.fillStyle = '#9ad0ff';
        c.beginPath(); c.moveTo(0, -R); c.lineTo(R * 0.62, 0); c.lineTo(0, R * 0.86); c.lineTo(-R * 0.62, 0); c.closePath(); c.fill();
        var gr = c.createLinearGradient(-R * 0.5, -R * 0.8, R * 0.5, R * 0.8);
        gr.addColorStop(0, 'rgba(220,245,255,' + (0.55 + tw * 0.35).toFixed(2) + ')');
        gr.addColorStop(0.5, 'rgba(150,205,255,0.5)');
        gr.addColorStop(1, 'rgba(255,180,240,0.55)');
        c.globalAlpha = 1; c.fillStyle = gr;
        c.beginPath(); c.moveTo(0, -R * 0.9); c.lineTo(R * 0.53, 0); c.lineTo(0, R * 0.77); c.lineTo(-R * 0.53, 0); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.2; c.stroke();
        /* блик */
        c.strokeStyle = 'rgba(255,255,255,' + (0.35 + tw * 0.5).toFixed(2) + ')'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(-4, -7); c.lineTo(4, 6); c.stroke();
        c.save(); c.globalCompositeOperation = 'lighter';
        var gg = c.createRadialGradient(0, 0, 1, 0, 0, R * 1.8);
        gg.addColorStop(0, 'rgba(180,225,255,' + (0.18 + tw * 0.22).toFixed(2) + ')');
        gg.addColorStop(1, 'rgba(180,225,255,0)');
        c.fillStyle = gg; c.fillRect(-R * 1.8, -R * 1.8, R * 3.6, R * 3.6);
        c.restore();
        c.restore();
    };

    /* ---------------- лесная платформа: корень или мрамор ---------------- */
    A.forestPlatform = function (c, o, x, y, g, t, kind, moving) {
        var w = o.w || 100, ch = kind === 'cheshire';
        var sway = Math.sin(t * 1.1 + o.x * 0.01) * 1.2;
        c.save();
        c.translate(x, y + sway);
        /* свет под платформой */
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = moving ? 0.3 : 0.16;
        var gl = c.createRadialGradient(w / 2, 16, 2, w / 2, 16, w * 0.62);
        gl.addColorStop(0, ch ? 'rgba(95,255,208,0.45)' : 'rgba(255,224,138,0.45)');
        gl.addColorStop(1, ch ? 'rgba(95,255,208,0)' : 'rgba(255,224,138,0)');
        c.fillStyle = gl; c.fillRect(-w * 0.2, -12, w * 1.4, 64); c.restore();
        /* лианы/цепи */
        c.strokeStyle = ch ? '#1b4538' : '#5a5470'; c.lineWidth = 2; c.lineCap = 'round';
        var hang = moving ? 26 : 12;
        [w * 0.16, w * 0.84].forEach(function (hx, k) {
            c.beginPath(); c.moveTo(hx, 0);
            c.quadraticCurveTo(hx + Math.sin(t * 1.4 + k) * 4, -hang * 0.5, hx + Math.sin(t * 1.1 + k) * 6, -hang);
            c.stroke();
        });
        /* тело платформы */
        if (ch) {
            var grd = c.createLinearGradient(0, 0, 0, 18);
            grd.addColorStop(0, '#3a6b4a'); grd.addColorStop(0.45, '#1d3a2e'); grd.addColorStop(1, '#0c1c18');
            c.fillStyle = grd;
            c.beginPath(); c.moveTo(-4, 2); c.quadraticCurveTo(w * 0.5, -7, w + 4, 2);
            c.lineTo(w + 1, 13); c.quadraticCurveTo(w * 0.5, 20, -1, 13); c.closePath(); c.fill();
            c.strokeStyle = '#5fffd0'; c.globalAlpha = 0.35; c.lineWidth = 1.8;
            c.beginPath(); c.moveTo(2, 1); c.quadraticCurveTo(w * 0.5, -6, w - 2, 1); c.stroke();
            c.globalAlpha = 1;
            /* мох */
            c.fillStyle = '#2fbf8f'; c.globalAlpha = 0.6;
            for (var m = 0; m < 7; m++) {
                var mx = 6 + (m * 31) % Math.max(10, w - 12);
                c.beginPath(); c.arc(mx, 4 + (m % 2) * 2, 2.4, 0, Math.PI * 2); c.fill();
            }
            c.globalAlpha = 1;
        } else {
            var mg = c.createLinearGradient(0, 0, 0, 16);
            mg.addColorStop(0, '#e8e2f8'); mg.addColorStop(0.5, '#8a86a8'); mg.addColorStop(1, '#3a3450');
            c.fillStyle = mg;
            c.beginPath(); c.moveTo(-4, 2); c.lineTo(w + 4, 2); c.lineTo(w - 2, 14); c.lineTo(2, 14); c.closePath(); c.fill();
            c.strokeStyle = '#ffe08a'; c.globalAlpha = 0.5; c.lineWidth = 1.4;
            c.beginPath(); c.moveTo(4, 4); c.lineTo(w - 4, 4); c.stroke();
            c.globalAlpha = 1;
            /* розы по краю */
            c.fillStyle = '#ff7ac8';
            for (var r = 0; r < 3; r++) {
                c.beginPath(); c.arc(12 + r * (w - 24) / 2, 5, 3.2, 0, Math.PI * 2); c.fill();
            }
        }
        /* свисающие корни */
        c.strokeStyle = ch ? '#123027' : '#4a4460'; c.lineWidth = 1.6;
        for (var v = 0; v < 4; v++) {
            var vx = 10 + (v * 37) % Math.max(12, w - 20);
            var vl = 8 + (v * 13) % 20;
            c.beginPath(); c.moveTo(vx, 13); c.quadraticCurveTo(vx + Math.sin(t + v) * 3, 13 + vl * 0.6, vx + Math.sin(t * 0.7 + v) * 4, 13 + vl); c.stroke();
        }
        c.restore();
    };
})();

