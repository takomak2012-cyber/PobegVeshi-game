/* ВЕЩЬ — интерфейс: меню, уровни, скины, награды, настройки, оверлеи */
(function () {
'use strict';

function $(id) { return document.getElementById(id); }
function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

function diffOf(lv) { var d = lv.d === undefined ? 0.5 : lv.d; return d < 0.2 ? 'd1' : d < 0.4 ? 'd2' : d < 0.62 ? 'd3' : d < 0.82 ? 'd4' : 'd5'; }
function keyName(code) { var k = 'key.' + code; var v = I18n.t(k); if (v !== k) return v; if (/^Key/.test(code)) return code.slice(3); if (/^Digit/.test(code)) return code.slice(5); if (/^Arrow/.test(code)) return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[code]; return code; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }

var UI = window.UI = {
    currentScreen: 'loading', overlay: null, loops: {}, previewSkin: null, pendingCb: null, cutIdx: 0, cutLines: null, cutDone: null, dailyMode: false, lastLevelReq: 0, rebind: null,

    /* ============================ запуск ============================ */
    init: function () {
        Icons.inject();
        this.fillIcons(document);
        I18n.apply(document);
        Save.load(); Sound.init();
        this.bind();
        this.refreshAll();
    },
    fillIcons: function (root) {
        qsa('.ic-slot', root).forEach(function (el) { if (!el.firstChild) el.innerHTML = Icons.svg(el.getAttribute('data-ic')); });
    },
    onCloudLoaded: function () { Sound.init(); this.refreshAll(); },
    onPlatformPause: function () { if (Game.state === 'playing' || Game.state === 'countdown') this.pause(); },
    onCrash: function () { this.toast(T('err.crash'), 'star'); this.toMenu(); },

    refreshAll: function () {
        this.renderStats();
        this.renderSettings();
        this.renderDailyDot();
    },
    /* проверка наград/скинов после покупок, взносов и получения монет */
    grantCheck: function () {
        var na = (Save.checkAchievements ? Save.checkAchievements() : []) || [];
        var ns = (Save.checkSkinUnlocks ? Save.checkSkinUnlocks() : []) || [];
        if (na.length || ns.length) {
            Save.commit();
            var names = na.concat(ns).map(function (x) { return I18n.d(x, 'name'); });
            this.toast(T('cmp.newach') + ': ' + names.join(', '));
        }
        return { ach: na, skins: ns };
    },

    /* ============================ экраны ============================ */
    show: function (name) {
        var prev = this.currentScreen;
        qsa('.screen').forEach(function (s) { s.classList.remove('active'); });
        var el = $(name + '-screen'); if (el) el.classList.add('active');
        this.currentScreen = name;
        document.body.setAttribute('data-screen', name);
        this.stopLoops();
        if (name === 'menu') { this.renderStats(); this.renderDailyDot(); this.startMenuHero(); }
        else if (name === 'levels') this.renderLevels();
        else if (name === 'skins') this.renderSkins();
        else if (name === 'ach') this.renderAch();
        else if (name === 'records') this.renderRecords('mine');
        else if (name === 'workshop') this.renderWorkshop();
        else if (name === 'contracts') this.renderContracts();
        else if (name === 'weekly') this.renderWeekly();
        else if (name === 'daily') this.renderDailyChallenge();
        else if (name === 'editor') this.renderEditor();
        else if (name === 'settings') this.renderSettings();
        var sc = document.querySelector('.screen.active .scroll'); if (sc) sc.scrollTop = 0;
        if (name === 'levels') { var cur = document.querySelector('.lvl.current'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' }); }
    },
    showOverlay: function (id) {
        this.hideOverlays(id);
        $(id).classList.add('active'); this.overlay = id;
    },
    hideOverlays: function (except) {
        qsa('.overlay').forEach(function (o) { if (o.id !== except) o.classList.remove('active'); });
        if (!except) this.overlay = null;
    },
    toMenu: function () {
        this.hideOverlays();
        if (window.Endless) Endless.cleanup();
        Game.stop(); Game.state = 'idle';
        Sound.stopMusic();
        if (window.YSDK) YSDK.gameplayStop();
        Input.reset();
        Save.commit();
        this.show('menu');
    },

    /* ============================ привязка событий ============================ */
    bind: function () {
        var self = this;
        function on(id, fn) { var e = $(id); if (e) e.addEventListener('click', function (ev) { Sound.unlock(); Sound.click(); fn.call(self, ev); }); }
        on('play-btn', function () { this.show('levels'); });
        on('daily-btn', function () { this.openDaily(); });
        on('skins-btn', function () { this.show('skins'); });
        on('ach-btn', function () { this.show('ach'); });
        on('records-btn', function () { this.show('records'); });
        on('workshop-btn', function () { this.show('workshop'); });
        on('contracts-btn', function () { this.show('contracts'); });
        on('weekly-btn', function () { this.show('weekly'); });
        on('day-btn', function () { this.show('daily'); });
        on('editor-btn', function () { this.show('editor'); });

        /* --- конструктор: кнопки и клики по полю --- */
        on('ed-check', function () { this.edRunCheck(); });
        on('ed-test', function () {
            var lv = Editor.toLevel();
            if (!lv.objects.length && !lv.coins.length) { this.toast(T('ed.empty')); return; }
            this.startLevel(0, { custom: true, customLevel: lv });
        });
        on('ed-clear', function () {
            Editor.reset(); Sound.click();
            $('ed-result').innerHTML = '';
            this.renderEditor();
        });
        on('ed-share', function () {
            var code = Editor.encode();
            var inp = document.createElement('textarea');
            inp.value = code;
            inp.style.position = 'fixed'; inp.style.opacity = '0';
            document.body.appendChild(inp);
            inp.select();
            var okCopy = false;
            try { okCopy = document.execCommand('copy'); } catch (e) { }
            document.body.removeChild(inp);
            this.toast(okCopy ? T('ed.copied') + ': ' + code.slice(0, 16) + '…' : code);
        });
        var edName = $('ed-name');
        if (edName) edName.addEventListener('input', function () {
            var L = Editor.get(); L.name = this.value; Editor.set(L);
        });
        var edCv = $('ed-canvas');
        if (edCv) {
            var selfE = this;
            var painting = false, eraseMode = false;
            edCv.addEventListener('pointerdown', function (ev) {
                ev.preventDefault();
                painting = true; eraseMode = false;
                edCv.setPointerCapture && edCv.setPointerCapture(ev.pointerId);
                var cc = selfE.edCellFromEvent(ev, edCv);
                var cur = Editor.cellAt(cc.y, cc.x);
                eraseMode = (cur !== null);
                Editor.setCell(cc.y, cc.x, eraseMode ? null : selfE.edBrush);
                selfE.drawEditorCanvas();
            });
            edCv.addEventListener('pointermove', function (ev) {
                if (!painting) return;
                var cc2 = selfE.edCellFromEvent(ev, edCv);
                Editor.setCell(cc2.y, cc2.x, eraseMode ? null : selfE.edBrush);
                selfE.drawEditorCanvas();
            });
            edCv.addEventListener('pointerup', function () { painting = false; });
            edCv.addEventListener('pointercancel', function () { painting = false; });
        }

        var tm = $('tab-mine'), tt = $('tab-top'), tp = $('tab-perfect');
        var tt2 = $('tab-time');
        if (tt2) tt2.addEventListener('click', function () { Sound.click(); self.renderRecords('time'); });
        tm.addEventListener('click', function () { Sound.click(); self.renderRecords('mine'); });
        tt.addEventListener('click', function () { Sound.click(); self.renderRecords('top'); });
        tp.addEventListener('click', function () { Sound.click(); self.renderRecords('perfect'); });
        if (tt2) tt2.addEventListener('click', function () { Sound.click(); self.renderRecords('time'); });
        on('rec-login', function () { YSDK.openAuth().then(function (ok) { self.renderRecords(self.recTab || 'mine'); if (ok) self.refreshAll(); }); });
        on('settings-btn', function () { this.show('settings'); });
        qsa('[data-back]').forEach(function (b) { b.addEventListener('click', function () { Sound.click(); self.show('menu'); }); });

        on('resume-btn', function () { this.resume(); });
        on('pause-restart', function () { this.hideOverlays(); Game.retry(); });
        on('pause-menu', function () { this.toMenu(); });
        on('retry-btn', function () { this.retryAfterDeath(); });
        on('revive-btn', function () { this.watchRevive(); });
        on('hint-btn', function () { this.showHint(); });
        on('double-btn', function () { this.watchDouble(); });
        on('dead-menu', function () { this.maybeAd(function () { self.toMenu(); }); });
        on('next-btn', function () { this.goNext(); });
        on('cmp-retry', function () { this.maybeAd(function () { self.restartLevel(); }); });
        on('cmp-menu', function () { this.maybeAd(function () { self.toMenu(); }); });
        on('daily-play', function () { this.hideOverlays(); this.startLevel(Game.dailyLevel(), { daily: true }); });
        on('daily-close', function () { this.hideOverlays(); });
        on('confirm-no', function () { this.hideOverlays(); });
        on('cut-skip', function () { this.endCutscene(); });
        var cut = $('cutscene-overlay'); cut.addEventListener('click', function (e) { if (e.target.id !== 'cut-skip' && !e.target.closest('#cut-skip')) self.nextCutLine(); });

        // настройки
        $('set-music').addEventListener('input', function (e) { Sound.unlock(); Sound.setMusicVol(e.target.value / 100); });
        $('set-music').addEventListener('change', function (e) { Save.get().settings.music = +e.target.value; Save.commit(); });
        $('set-sfx').addEventListener('input', function (e) { Sound.unlock(); Sound.setSfxVol(e.target.value / 100); });
        $('set-sfx').addEventListener('change', function (e) { Save.get().settings.sfx = +e.target.value; Save.commit(); Sound.coin(0); });
        $('premium-toggle').addEventListener('change', function (e) {
            Save.get().settings.premium = e.target.checked ? 1 : 0; Save.commit();
            if (window.Render) Render.premium = !!e.target.checked;
            Sound.click();
        });
        $('assist-toggle').addEventListener('change', function (e) {
            Save.get().settings.assist = e.target.checked ? 1 : 0; Save.commit();
            Game.assist = e.target.checked ? 1 : 0;
            Sound.click();
            if (e.target.checked) self.toast(T('set.assist.on'), 'hand');
        });
        $('key-jump').addEventListener('click', function () { Sound.click(); self.startRebind('jumpKey', this); });
        $('key-pause').addEventListener('click', function () { Sound.click(); self.startRebind('pauseKey', this); });
        on('reset-btn', function () {
            this.confirm(T('reset.title'), T('reset.text'), function () {
                try { localStorage.removeItem(Save.KEY); } catch (e) {}
                Save.data = null; Save.load(); Save.commit(); Sound.init(); self.hideOverlays(); self.refreshAll(); self.toast(T('reset.done'), 'trash');
            });
        });

        // экран паузы/поражения — клавиши
        document.addEventListener('keydown', function (e) { self.onKey(e); });
        qsa('.btn').forEach(function (b) { b.addEventListener('pointerenter', function () { if (Sound.ctx) Sound.hover(); }); });
    },

    /* предлагаем мягкий режим после серии смертей на одном уровне (один раз за игру) */
    onAssistSuggested: function () {
        var self = this;
        this.confirm(T('assist.suggest'), T('assist.suggest.tip'), function () {
            var sd = Save.get();
            sd.settings.assist = 1; Save.commit();
            Game.assist = 1;
            self.toast(T('set.assist.on'), 'hand');
        });
    },

    onKey: function (e) {
        var sd = Save.get();
        if (this.rebind) {
            e.preventDefault();
            if (e.code !== 'Escape') { var other = this.rebind.key === 'jumpKey' ? 'pauseKey' : 'jumpKey'; if (sd[other] === e.code) sd[other] = sd[this.rebind.key]; sd[this.rebind.key] = e.code; Save.commit(); }
            this.rebind = null; this.renderSettings(); return;
        }
        if (this.overlay === 'dead-overlay' && (e.code === 'Space' || e.code === 'Enter' || e.code === sd.jumpKey)) { e.preventDefault(); this.retryAfterDeath(); return; }
        if (this.overlay === 'complete-overlay' && e.code === 'Enter') { e.preventDefault(); this.goNext(); return; }
        if (this.overlay === 'cutscene-overlay' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); this.nextCutLine(); return; }
        if (e.code === 'Escape' || e.code === 'Backspace') {
            if (this.overlay === 'confirm-overlay' || this.overlay === 'daily-overlay') { this.hideOverlays(); return; }
            if (this.overlay === 'pause-overlay') return;
            if (this.currentScreen === 'levels' || this.currentScreen === 'skins' || this.currentScreen === 'ach' || this.currentScreen === 'settings' || this.currentScreen === 'records') { e.preventDefault(); this.show('menu'); }
        }
    },

    startRebind: function (key, btn) { this.rebind = { key: key }; btn.textContent = T('set.press'); btn.classList.add('listening'); },

    /* ============================ уведомления / подтверждение ============================ */
    toast: function (text, icon, cls) {
        var t = document.createElement('div'); t.className = 'toast' + (cls ? ' ' + cls : '');
        t.innerHTML = (icon ? Icons.svg(icon) : '') + '<span>' + esc(text) + '</span>';
        $('toasts').appendChild(t);
        setTimeout(function () { t.classList.add('out'); }, 2600);
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3100);
    },
    confirm: function (title, text, yes) {
        $('confirm-title').textContent = title; $('confirm-text').textContent = text;
        var y = $('confirm-yes'), n = y.cloneNode(true); y.parentNode.replaceChild(n, y);
        n.addEventListener('click', function () { Sound.click(); yes(); });
        this.showOverlay('confirm-overlay');
    },

    /* плавный «пересчёт» числа: элемент .count-counted получает анимацию значения.
       Числа в статистике «докручиваются» — ощущение премиальности. */
    countUp: function (el, to, dur) {
        if (!el) return;
        var from = parseInt(el.textContent, 10) || 0;
        if (from === to) { el.textContent = to; return; }
        dur = dur || 480;
        var t0 = performance.now();
        el.classList.remove('count-roll'); void el.offsetWidth; el.classList.add('count-roll');
        function tick(now) {
            var k = Math.min(1, (now - t0) / dur);
            var e = 1 - Math.pow(1 - k, 3);   // easeOutCubic
            el.textContent = Math.round(from + (to - from) * e);
            if (k < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    },

    /* ============================ главное меню ============================ */
    renderStats: function () {
        var sd = Save.get(), stars = Save.totalStars(), total = GD.levels.length;
        var relics = this.relicCount(), relicTotal = GD.levels.filter(function (l) { return l.secret; }).length;
        var coins = sd.totalCoins || 0, done = Save.completedCount();
        var prevStars = this._shownStars, prevCoins = this._shownCoins, prevRelics = this._shownRelics, prevDone = this._shownDone;
        $('menu-stats').innerHTML =
            '<div class="chip">' + Icons.svg('star') + '<b>' + stars + '</b><small>/' + total * 3 + '</small></div>' +
            '<div class="chip">' + Icons.svg('coin') + '<b>' + coins + '</b></div>' +
            '<div class="chip">' + Icons.svg('gem') + '<b>' + relics + '</b><small>/' + relicTotal + '</small></div>' +
            '<div class="chip">' + Icons.svg('trophy') + '<b>' + done + '</b><small>/' + total + '</small></div>';
        // «докрутка» чисел при первом показе / после победы (прирост от предыдущего значения)
        if (prevStars === undefined) { this._shownStars = stars; this._shownCoins = coins; this._shownRelics = relics; this._shownDone = done; }
        else {
            var self = this, bs = $('menu-stats').querySelectorAll('.chip b');
            var roll = function (i, from, to) { if (to > from) { self.countUp(bs[i], to); var chip = bs[i].parentNode; chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); } };
            roll(0, prevStars, stars); roll(1, prevCoins, coins); roll(2, prevRelics, relics); roll(3, prevDone, done);
            this._shownStars = stars; this._shownCoins = coins; this._shownRelics = relics; this._shownDone = done;
        }
        var nm = (window.YSDK && YSDK.playerName) || (sd.playerName && sd.playerName !== 'Игрок' ? sd.playerName : T('player.default'));
        $('menu-foot').textContent = nm + ' · ' + T('menu.version', { v: GD.VERSION });
    },
    relicCount: function () {
        var sc = Save.get().secretCoins || {};
        return Object.keys(sc).filter(function (k) { return sc[k]; }).length;
    },
    renderDailyDot: function () {
        // точка горит, пока выполнены не все три задания дня
        var t = Game.dailyTasks();
        $('daily-dot').style.display = t.every(function (x) { return x.done; }) ? 'none' : 'block';
    },
    startMenuHero: function () {
        var cv = $('menu-hero'), c = cv.getContext('2d'), t0 = performance.now(), self = this, lastDraw = 0;
        var tc = $('menu-tree'), tcx = tc && tc.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
        /* ёлка живёт в отдельном canvas на всю левую часть меню: так она может
           быть крупной и не упираться в размер канваса персонажа. */
        function fitTree() {
            var col = document.querySelector('#menu-screen .menu-col');
            var w = Math.max(180, Math.round(col ? col.getBoundingClientRect().left : window.innerWidth * 0.5));
            var h = window.innerHeight;
            if (tc._w !== w || tc._h !== h) {
                tc._w = w; tc._h = h;
                tc.width = Math.round(w * dpr); tc.height = Math.round(h * dpr);
                tc.style.width = w + 'px'; tc.style.height = h + 'px';
            }
        }
        function loop(now) {
            if (self.currentScreen !== 'menu') return;
            self.loops.menu = requestAnimationFrame(loop);
            /* Меню не требует 60 кадров: 30 достаточно, а нагрузка вдвое ниже —
               на средних устройствах именно заставка меню «грела» телефон. */
            if (now - lastDraw < 33) return;
            lastDraw = now;
            var t = (now - t0) / 1000, sk = Render.currentSkin(), ph = t % 6, mode = 'stand', vy = 0, run = 0, y = 312, sq = 0;
            if (ph > 3.4 && ph < 4.4) { mode = 'cheer'; }
            else if (ph >= 4.4 && ph < 5.3) { mode = 'air'; var k = (ph - 4.4) / 0.9; vy = -700 + k * 1400; y = 312 - Math.sin(k * Math.PI) * 60; }
            else if (ph >= 5.3) { sq = 0.16 * Math.max(0, 1 - (ph - 5.3) / 0.25); }
            c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
            /* сезонная ёлка — за персонажем, только зимой или при vsh_fest=1 */
            if (tcx) {
                if (window.NYTree && GD.nySeason && GD.nySeason()) {
                    fitTree();
                    tcx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    tcx.clearRect(0, 0, tc._w, tc._h);
                    NYTree.draw(tcx, t, tc._w, tc._h);
                } else if (tc._w) {
                    tcx.setTransform(1, 0, 0, 1, 0, 0);
                    tcx.clearRect(0, 0, tc.width, tc.height);
                    tc._w = 0;
                }
            }
            Hand.glow(c, 240, 190, 210, sk.glow, 0.28);
            c.save(); c.globalAlpha = 0.35; c.fillStyle = '#000'; c.beginPath(); c.ellipse(246, 316, 120 - (312 - y) * 0.6, 17, 0, 0, Math.PI * 2); c.fill(); c.restore();
            Hand.draw(c, { x: 236, y: y, scale: 4.7, t: t, mode: mode, run: run, vy: vy, skin: sk, res: 1, sq: sq });
        }
        this.loops.menu = requestAnimationFrame(loop);
    },
    stopLoops: function () { for (var k in this.loops) { cancelAnimationFrame(this.loops[k]); } this.loops = {}; },

    /* ============================ уровни ============================ */
    renderLevels: function () {
        /* временный уровень «Прорыва» не должен попасть в список */
        if (window.Endless) Endless.cleanup();
        var sd = Save.get(), grid = $('levels-grid'), html = '', self = this, cur = -1;
        var lastWorld = -1;
        GD.levels.forEach(function (lv, i) {
            if (lv.world !== lastWorld) {
                lastWorld = lv.world;
                html += '<h2 class="world-title"><span>' + esc(GD.worlds[lv.world][I18n.lang] || GD.worlds[lv.world].ru) + '</span></h2>';
            }
            var sv = lv.sid, unlocked = sd.unlockedLevels.indexOf(i) >= 0, done = sd.bestProgress[sv] !== undefined, stars = sd.stars[sv] || 0, dk = diffOf(lv);
            if (unlocked && !done && cur < 0) cur = i;
            var best = sd['bestTime_' + sv];
            var dLvl = (sd.deathsByLevel && sd.deathsByLevel[sv]) || 0;
            var isPerfect = !!(sd.perfect && sd.perfect[sv]);
            var st = ''; for (var s2 = 0; s2 < 3; s2++) st += Icons.svg(s2 < stars ? 'star' : 'starOff');
            html += '<button class="lvl ' + (unlocked ? '' : 'locked ') + (done ? 'done ' : '') + (dLvl >= 10 ? 'struggle ' : '') + (isPerfect ? 'perfect-lvl ' : '') + '" data-i="' + i + '" style="--acc:' + lv.pal.lip + '">' +
                '<span class="lvl-art"><img loading="lazy" alt="" src="' + (lv.thumb || 'assets/img/thumb/' + pad2(i + 1) + '.webp') + '"></span>' +
                '<span class="lvl-num">' + (i + 1) + '</span>' +
                (lv.tut ? '<span class="lvl-tag">' + esc(T('level.tutorial')) + '</span>' : '') +
                (lv.mode === 'swim' ? '<span class="lvl-tag">' + esc(T('level.swim')) + '</span>' : '') +
                (isPerfect ? '<span class="lvl-perfect" title="' + esc(T('cmp.perfect.note')) + '">' + Icons.svg('star') + '</span>' : '') +
                (done ? '<span class="lvl-check">' + Icons.svg('check') + '</span>' : '') +
                '<span class="lvl-info"><span class="lvl-name">' + esc(I18n.d(lv, 'name')) + '</span>' +
                '<span class="lvl-meta"><span class="diff ' + dk + '">' + T('diff.' + dk) + '</span>' + (best ? '<span class="lvl-time">' + Icons.svg('clock') + Utils.formatTime(best, I18n.lang) + '</span>' : '') +
                (dLvl >= 10 ? '<span class="lvl-deaths" title="' + esc(T('assist.suggest.tip')) + '">' + Icons.svg('hand') + dLvl + '</span>' : '') + '</span>' +
                '<span class="lvl-stars">' + st + '</span></span>' +
                (unlocked ? '' : '<span class="lvl-lock">' + Icons.svg('lock') + '</span>') + '</button>';
        });
        /* бесконечный режим — отдельной карточкой в самом конце карты */
        var eb = sd.endlessBest || 0;
        html += '<h2 class="world-title endless-world"><span>' + esc(T('endless.title')) + '</span></h2>' +
            '<button class="lvl endless" data-endless="1" style="--acc:#ff4d6a">' +
            '<span class="lvl-art endless-art"><span class="endless-inf">∞</span></span>' +
            '<span class="lvl-num">∞</span>' +
            '<span class="lvl-info"><span class="lvl-name">' + esc(T('endless.title')) + '</span>' +
            '<span class="lvl-meta"><span class="diff d5">' + esc(T('diff.d5')) + '</span>' +
            (eb ? '<span class="lvl-time">' + Icons.svg('bolt') + eb + ' ' + esc(T('endless.m')) + '</span>' : '') +
            '</span><span class="lvl-stars"></span></span></button>';
grid.innerHTML = html;
        qsa('[data-endless]', grid).forEach(function (b) {
            b.addEventListener('click', function () { Sound.unlock(); Sound.click(); Endless.start(); });
        });
        qsa('.lvl', grid).forEach(function (b) {
            if (b.hasAttribute('data-endless')) return;
            var i = +b.getAttribute('data-i');
            if (i === cur) b.classList.add('current');
            b.addEventListener('click', function () {
                Sound.unlock();
                if (b.classList.contains('locked')) { Sound.die(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); self.toast(T('levels.locked'), 'lock'); return; }
                if (i === cur) b.classList.add('current');
                Sound.click(); self.startLevel(i);
            });
        });
    },

    /* ============================ запуск уровня ============================ */
    startLevel: function (i, opts) {
        opts = opts || {};
        if (window.Endless) Endless.cleanup();
        var self = this, customLevel = opts.customLevel || null, lv = customLevel || GD.levels[i], sd = Save.get();
        Sound.unlock();
        var go = function () {
            var bg = lv.bg || (i + 1), need = !Render.themeCache[bg];
            var ld = $('loader'); if (need) { ld.classList.add('level'); ld.classList.remove('hide'); $('loader-text').textContent = T('loading.level'); $('loader-fill').style.width = '60%'; }
            Render.loadTheme(bg).then(function () {
                ld.classList.add('hide'); ld.classList.remove('level');
                self.hideOverlays(); self.show('game');
                sd.lastLevel = i; self.lastLevelReq = i; self.lastOpts = opts;
                Game.loadLevel(i, { daily: !!opts.daily, dailyChallenge: opts.dailyCode || null, customLevel: customLevel, practice: !!opts.custom });
                Game.start();
            });
        };
        var lines = I18n.lang === 'en' ? lv.cutscene_en : lv.cutscene;
        if (lines && lines.length && (sd.seenCut || []).indexOf(i) < 0) {
            sd.seenCut = (sd.seenCut || []).concat([i]); Save.commit();
            this.showCutscene(lines, go);
        } else go();
    },
    restartLevel: function () { this.hideOverlays(); if (Game.endless && window.Endless) Endless.start(); else Game.retry(); },

    /* ============================ пауза ============================ */
    pause: function () {
        if (!Game.pause()) return;
        var lv = Game.level;
        $('pause-info').innerHTML = '<div class="stat">' + Icons.svg('flame') + '<span>' + esc(T('pause.level', { n: Game.levelIndex + 1 })) + '</span><b>' + esc(I18n.d(lv, 'name')) + '</b></div>' +
            '<div class="stat">' + Icons.svg('star') + '<span>' + T('pause.progress') + '</span><b>' + Math.floor(Game.progress * 100) + '%</b></div>' +
            '<div class="stat">' + Icons.svg('coin') + '<span>' + T('pause.coins') + '</span><b>' + Game.collectedCoins + ' / ' + Game.coinTotal() + (Game.bonusCoins ? ' (+' + Game.bonusCoins + ')' : '') + '</b></div>';
        Save.commit();
        this.showOverlay('pause-overlay');
    },
    resume: function () { this.hideOverlays(); Game.resume(); },
    togglePause: function () {
        if (this.overlay === 'pause-overlay') this.resume();
        else if (Game.state === 'playing' || Game.state === 'countdown') this.pause();
    },

    /* ============================ поражение ============================ */
    showDead: function () {
        var sd = Save.get(), i = Game.levelIndex, pct = Math.floor(Game.progress * 100);
        /* «Прорыв»: результат — метры, а не проценты уровня */
        var endlessM = 0, endlessBest = 0;
        if (Game.endless && window.Endless) {
            endlessM = Endless.dist();
            if (!sd.endlessBest || endlessM > sd.endlessBest) sd.endlessBest = endlessM;
            endlessBest = sd.endlessBest || 0;
            /* особая награда за рекорд дальности: скины с условием endless */
            try { if (Save.checkSkinUnlocks) Save.checkSkinUnlocks(); } catch (e) {}
        }
        /* прогресс пишем по постоянному номеру уровня, а не по индексу */
        var sv = GD.levels[i] ? GD.levels[i].sid : (i + 1);
        sd.bestRun = sd.bestRun || {};
        var prevBest = sd.bestRun[sv] || 0, isBest = pct > prevBest;
        if (!Game.endless && isBest) sd.bestRun[sv] = pct;
        Save.commit();
        $('dead-title').textContent = T('dead.t' + (1 + Math.floor(Math.random() * 5)));
        $('dead-pct').textContent = Game.endless ? (endlessM + ' ' + T('endless.m')) : (pct + '%');
        /* Причина смерти. Движок её уже знает (Game.deathCause), но на экран
           выводилось одно слово «Поражение» — игрок не понимал, что произошло.
           Показываем понятное объяснение: это заменяет обучающий уровень. */
        var cause = Game.deathCause || 'pit';
        var cd = UI.causeText(cause);
        if (cd.t) {
            $('dead-title').textContent = cd.t;
            $('dead-cause').innerHTML = cd.d;
            $('dead-cause').style.display = '';
        } else { $('dead-cause').style.display = 'none'; }
        $('dead-fill').style.width = '0%';
        $('dead-info').innerHTML = '<div class="stat">' + Icons.svg('retry') + '<span>' + T('dead.attempt') + '</span><b>' + Game.attempt + '</b></div>' +
            '<div class="stat">' + Icons.svg('star') + '<span>' + T('dead.record') + '</span><b>' + Math.max(pct, prevBest) + '%</b></div>' +
            '<div class="stat">' + Icons.svg('coin') + '<span>' + T('dead.coins') + '</span><b>' + (Game.collectedCoins + Game.bonusCoins) + '</b></div>';
        if (Game.endless) {
            $('dead-info').innerHTML = '<div class="stat">' + Icons.svg('bolt') + '<span>' + T('endless.dist') + '</span><b>' + endlessM + ' ' + T('endless.m') + '</b></div>' +
                '<div class="stat">' + Icons.svg('star') + '<span>' + T('endless.best') + '</span><b>' + endlessBest + ' ' + T('endless.m') + '</b></div>' +
                '<div class="stat">' + Icons.svg('coin') + '<span>' + T('dead.coins') + '</span><b>' + (Game.collectedCoins + Game.bonusCoins) + '</b></div>';
        }
        $('dead-tip').innerHTML = '<span class="tip-pre">' + esc(T('dead.tip')) + '</span>' + esc(T('tip.' + (1 + Math.floor(Math.random() * 9))));
        // воскрешение: бесплатные из мастерской → щит реликвии → реклама.
        // Реклама по-прежнему не чаще одного раза за попытку, а бесплатные
        // и щиты не ставят флаг revivedThisRun — иначе они блокировали бы рекламу.
        var freeLeft = Math.max(0, Game.wsBonus('revive') - (Game.freeRevivesUsed || 0));
        var relicLeft = (Save.relicChargesLeft ? Save.relicChargesLeft() : 0);
        var canRevive = freeLeft > 0 || relicLeft > 0 || !Game.revivedThisRun;
        $('revive-btn').style.display = canRevive ? '' : 'none';
        if (canRevive) {
            var rv = $('revive-btn').querySelector('[data-i18n]');
            if (rv) rv.textContent = freeLeft > 0 ? T('dead.reviveFree', { n: freeLeft })
                : relicLeft > 0 ? T('dead.reviveRelic', { n: relicLeft }) : T('dead.revive');
        }
        // подсказка: доступна после 5+ смертей, если есть эталонная попытка.
        // В APK (флаг __POBEG_NO_HINT) функция не нужна — кнопку не показываем.
        $('hint-btn').style.display = (!window.__POBEG_NO_HINT && Game.hintAvailable()) ? '' : 'none';
        this.showOverlay('dead-overlay');
        setTimeout(function () { $('dead-fill').style.width = pct + '%'; }, 60);
    },
    /* воскрешение: сначала бесплатные из мастерской, потом щит реликвии,
       и только затем реклама. Бесплатные и щиты не расходуют лимит рекламы. */
    watchRevive: function () {
        var self = this;
        if (this.overlay !== 'dead-overlay') return;
        if (this._adBusy) return;   /* рекламная операция уже идёт */
        var freeLeft = Math.max(0, Game.wsBonus('revive') - (Game.freeRevivesUsed || 0));
        if (freeLeft > 0) {
            Game.freeRevivesUsed = (Game.freeRevivesUsed || 0) + 1;
            Game.revive('revive.free');
            this.toast(T('revive.free'));
            return;
        }
        /* ЩИТ ОТ РЕЛИКВИЙ: каждая десятая найденная самоцвет даёт одно
           бесплатное воскрешение без рекламы. */
        if (Save.useRelicCharge && Save.useRelicCharge()) {
            Game.revive('relic.shield');
            this.toast(T('relic.shield'));
            return;
        }
        if (!window.YSDK || !YSDK.showRewarded) { self.toast(T('ad.fail')); return; }
        this._adBusy = true;
        $('ad-overlay').classList.add('active');
        YSDK.showRewarded(function (ok) {
            self._adBusy = false;
            $('ad-overlay').classList.remove('active');
            if (!ok) { self.toast(T('ad.fail')); return; }
            Game.revivedThisRun = true;
            Game.revive();
        });
    },
    retryAfterDeath: function () {
        var self = this;
        if (this.overlay !== 'dead-overlay') return;
        this.maybeAd(function () { self.hideOverlays(); Game.retry(); });
    },
    /* показать подсказку: замедленный повтор лучшей попытки */
    showHint: function () {
        if (window.__POBEG_NO_HINT) return;
        if (this.overlay !== 'dead-overlay') return;
        this.hideOverlays();
        if (!Game.playHint()) this.toast(T('hint.none'));
    },
    onHintEnd: function () {
        this.toast(T('hint.end'));
    },

    /* ---- реклама: после каждой 4-й попытки (смерть или прохождение уровня), только в логической паузе ---- */
    maybeAd: function (fn) {
        var sd = Save.get(), n = sd._rsyaCount || 0;
        var now = Date.now(), MIN_GAP = 60000;
        /* Кулдаун: платформа сама режет частоту, но «пустые» вызовы только
           вредят. Если 4-я попытка пришла слишком рано, показ откладывается
           (adPending) и случится на следующей паузе после кулдауна. */
        var due = (n > 0 && n % 4 === 0 && sd._adDoneFor !== n) || sd._adPending;
        if (due && now - (sd._adLast || 0) >= MIN_GAP) {
            sd._adDoneFor = n; sd._adLast = now; sd._adPending = 0;
            Save.commit();
            /* Событие засчитываем только после РЕАЛЬНОГО показа. Если рекламы
               не было (пустой слот, ошибка показа, частотный кап площадки),
               возвращаем попытку на место — иначе четвёртая попытка сгорает
               впустую и показ теряется до восьмой. */
            this.withAd(function (shown) {
                if (shown === false) {
                    sd._adDoneFor = -1; sd._adPending = 1;
                    Save.commit();
                }
                fn();
            });
        } else {
            if (due) { sd._adPending = 1; Save.commit(); }
            fn();
        }
    },
    withAd: function (fn) {
        $('ad-overlay').classList.add('active');
        YSDK.showFullscreen(function (shown) {
            $('ad-overlay').classList.remove('active');
            fn(shown);
        });
    },

    /* ============================ победа ============================ */
    completeRows: function (res) {
        var rows = '';
        if (res.endless) {
            rows += '<div class="stat">' + Icons.svg('planet') + '<span>' + T('endless.dist') + '</span><b>' + res.distance + ' ' + T('endless.m') + '</b></div>' +
                '<div class="stat">' + Icons.svg('coin') + '<span>' + T('cmp.coins') + '</span><b>' + res.coins + '</b></div>' +
                '<div class="stat">' + Icons.svg('clock') + '<span>' + T('cmp.time') + '</span><b>' + Utils.formatTime(res.time, I18n.lang) + '</b></div>' +
                '<div class="stat">' + Icons.svg('bolt') + '<span>' + T('cmp.combo') + '</span><b>x' + res.combo + '</b></div>';
            if (res.adBonus) rows += '<div class="stat gold wide">' + Icons.svg('coin') + '<span>' + T('cmp.adBonus') + '</span><b>+' + res.adBonus + '</b></div>';
            return rows;
        }
        rows += '<div class="stat">' + Icons.svg('coin') + '<span>' + T('cmp.coins') + '</span><b>' + res.coins + ' / ' + res.total + '</b></div>' +
            '<div class="stat">' + Icons.svg('clock') + '<span>' + T('cmp.time') + '</span><b>' + Utils.formatTime(res.time, I18n.lang) + (res.bestTime ? ' <em>' + T('cmp.record') + '</em>' : '') + '</b></div>' +
'<div class="stat">' + Icons.svg('bolt') + '<span>' + T('cmp.combo') + '</span><b>x' + res.combo + '</b></div>' +
            '<div class="stat">' + Icons.svg('bolt') + '<span>' + T('cmp.nearMiss') + '</span><b>' + (res.nearMiss || 0) + '</b></div>' +
            '<div class="stat">' + Icons.svg('retry') + '<span>' + T('cmp.attempts') + '</span><b>' + res.attempt + '</b></div>';
        if (res.dailyChallenge) rows += '<div class="stat gold wide">' + Icons.svg('star') + '<span>' + T('cmp.coins') + '</span><b>' + res.dayPct + '%</b></div>';
        if (res.adBonus) rows += '<div class="stat gold wide">' + Icons.svg('coin') + '<span>' + T('cmp.adBonus') + '</span><b>+' + res.adBonus + '</b></div>';
        if (res.dailyBonus) rows += '<div class="stat gold wide">' + Icons.svg('calendar') + '<span>' + T('cmp.daily') + '</span><b>+' + res.dailyBonus + ' ' + I18n.pl(res.dailyBonus, 'pl.coinN') + '</b></div>';
        if (res.comboBonus) rows += '<div class="stat gold wide">' + Icons.svg('bolt') + '<span>' + T('cmp.comboBonus') + ' \u00d7' + (res.comboMult || 1) + '</span><b>+' + res.comboBonus + ' ' + I18n.pl(res.comboBonus, 'pl.coinN') + '</b></div>';
        if (res.gotRelic) rows += '<div class="stat gold wide">' + Icons.svg('gem') + '<span>' + T('cmp.relic') + '</span><b>+5 ' + I18n.pl(5, 'pl.coinN') + '</b></div>';
        if (res.stars >= 3 && !res.dailyChallenge) rows += '<div class="stat gold wide">' + Icons.svg('star') + '<span>' + T('cmp.perfect') + '</span><b>' + (res.perfectCount || 0) + '/' + GD.levels.length + '</b></div>';
        if (res.relicBonus) rows += '<div class="stat gold wide">' + Icons.svg('gem') + '<span>' + T('cmp.relicBonus') + ' +' + res.relicPct + '%</span><b>+' + res.relicBonus + ' ' + I18n.pl(res.relicBonus, 'pl.coinN') + '</b></div>';
        if (res.portalBonus) rows += '<div class="stat gold wide">' + Icons.svg('planet') + '<span>' + T('cmp.portalBonus') + '</span><b>+' + res.portalBonus + ' ' + I18n.pl(res.portalBonus, 'pl.coinN') + '</b></div>';
        if (res.setBonus) rows += '<div class="stat gold wide">' + Icons.svg('gem') + '<span>' + T('cmp.setBonus') + ' +' + res.setPct + '%</span><b>+' + res.setBonus + ' ' + I18n.pl(res.setBonus, 'pl.coinN') + '</b></div>';
        if (res.greedyPenalty) rows += '<div class="stat wide">' + Icons.svg('coin') + '<span>' + T('cmp.greedyPenalty') + '</span><b>-' + res.greedyPenalty + ' ' + I18n.pl(res.greedyPenalty, 'pl.coinN') + '</b></div>';
        if (res.warp >= 0) rows += '<div class="stat gold wide">' + Icons.svg('planet') + '<span>' + esc(T('cmp.portalnote', { n: res.warp + 1, d: ((res.warp - res.index) > 0 ? '+' : '') + (res.warp - res.index), name: I18n.d(GD.levels[res.warp] || {}, 'name') })) + '</span></div>';
        return rows;
    },
    showComplete: function (res) {
        /* после третьего уровня игрок уже понял игру — самое время предложить ярлык */
        if (Save.completedCount() >= 3 && window.YSDK && YSDK.shortcutAsk) YSDK.shortcutAsk();
        var lv = Game.level, total = GD.levels.length, isLast = res.index + 1 >= total && res.warp < 0;
        var custom = !!res.endless || !!res.dailyChallenge || !!res.practice;
        $('cmp-title').textContent = res.practice ? T('cmp.practice') : res.endless ? T('cmp.endless') : res.dailyChallenge ? T('cmp.dayDone') : (res.warp >= 0 ? T('cmp.portal') : (isLast ? T('cmp.final') : T('cmp.title')));
        if (res.endless) $('cmp-level').innerHTML = '<span>' + esc(T('endless.title')) + ' \u00b7 ' + res.distance + ' ' + T('endless.m') + '</span>';
        else if (res.dailyChallenge) $('cmp-level').innerHTML = '<span>' + esc(T('day.code', { c: res.dailyChallenge })) + '</span>';
        else $('cmp-level').innerHTML = '<span class="badge-num">' + (res.index + 1) + '</span><span>' + esc(I18n.d(lv, 'name')) + '</span>';
        var st = ''; for (var s2 = 0; s2 < 3; s2++) st += '<span class="cs ' + (s2 < res.stars ? 'want' : '') + '">' + Icons.svg(s2 < res.stars ? 'star' : 'starOff') + '</span>';
        $('cmp-stars').innerHTML = st;
        $('cmp-stars').style.display = (res.endless || res.dailyChallenge) ? 'none' : '';
        var rows = this.completeRows(res);
        $('cmp-rows').innerHTML = rows;
        var un = '';
        res.newSkins.forEach(function (sk) { un += '<div class="unl"><canvas class="mini-skin" data-skin="' + sk.id + '" width="120" height="96"></canvas><span><small>' + T('cmp.newskin') + '</small><b>' + esc(I18n.d(sk, 'name')) + '</b></span></div>'; });
        res.newAch.forEach(function (a) { un += '<div class="unl">' + Icons.svg(a.icon, 'unl-ic') + '<span><small>' + T('cmp.newach') + '</small><b>' + esc(I18n.d(a, 'name')) + '</b></span></div>'; });
        $('cmp-unlocks').innerHTML = un;
        $('next-btn').style.display = (isLast || custom) ? 'none' : '';
        $('next-btn').querySelector('span:last-child').textContent = T('cmp.next');
        // удвоение монет за рекламу: только в обычном режиме и если есть что удваивать
        $('double-btn').style.display = (res.coins > 0 && !res.practice && !res.doubled) ? '' : 'none';
        this.showOverlay('complete-overlay');
        qsa('.mini-skin', $('cmp-unlocks')).forEach(function (cv) { var sk = GD.skins.filter(function (x) { return x.id === cv.getAttribute('data-skin'); })[0]; Hand.portrait(cv, sk, 0, { mode: 'stand' }); });
        qsa('.cs', $('cmp-stars')).forEach(function (el, k) {
            if (!el.classList.contains('want')) return;
            setTimeout(function () { el.classList.add('pop'); Sound.star(k); }, 350 + k * 380);
        });
        if (res.newSkins.length || res.newAch.length) setTimeout(function () { Sound.win(); }, 1500);
        this.renderStats();
    },
    goNext: function () {
        var self = this, res = Game.lastResult; if (!res) return;
        this.maybeAd(function () {
            var ni = res.warp >= 0 ? res.warp : res.index + 1;
            if (ni >= GD.levels.length) { self.toMenu(); return; }
            self.startLevel(ni);
        });
    },

    /* поощряемая реклама: удвоение монет за уровень */
    watchDouble: function () {
        var self = this, res = Game.lastResult;
        if (this.overlay !== 'complete-overlay' || !res || res.coins <= 0) return;
        if (res.doubled || this._adBusy) return;
        var btn = $('double-btn');
        function done(ok) {
            self._adBusy = false;
            $('ad-overlay').classList.remove('active');
            if (!ok) { btn.style.display = ''; self.toast(T('ad.fail')); return; }
            res.doubled = true;
            var sd = Save.get(), add = res.coins;
            sd.totalCoins += add;
            sd.totalEarned = (sd.totalEarned || 0) + add;
            res.adBonus = (res.adBonus || 0) + add;
            Save.commit();
            self.grantCheck();
            $('double-btn').style.display = 'none';
            $('cmp-rows').innerHTML = self.completeRows(res);
            self.toast(T('cmp.doubled'), 'coin');
            Sound.coin(5);
            self.renderStats();
            if (window.YSDK) YSDK.reportProgress(sd, res.index, res);
        }
        $('ad-overlay').classList.add('active');
        if (!window.YSDK || !YSDK.showRewarded) { done(false); return; }
        this._adBusy = true;
        YSDK.showRewarded(done);
    },

    /* ============================ задание дня ============================ */
    /* текст задания: «Собрать 40 монет  12/40» */
    taskText: function (t) {
        var icons = { level: 'trophy', coins: 'coin', perfect: 'star', relic: 'gem' };
        var label = t.type === 'level' ? T('task.level') : t.type === 'coins' ? T('task.coins', { n: t.val }) : t.type === 'perfect' ? T('task.perfect') : T('task.relic');
        return '<div class="task' + (t.done ? ' done' : '') + '">' + Icons.svg(icons[t.type] || 'check') +
            '<span class="task-l">' + label + '</span>' +
            (t.val > 1 ? '<span class="task-p">' + t.prog + '/' + t.val + '</span>' : '') +
            '<span class="task-r">' + Icons.svg('coin') + t.reward + '</span></div>';
    },
    openDaily: function () {
        var sd = Save.get(), i = Game.dailyLevel(), lv = GD.levels[i], done = sd.dailyDone === Game.dailySeed(), dk = diffOf(lv);
        $('daily-card').innerHTML = '<div class="dc-art"><img alt="" src="' + (lv.thumb || 'assets/img/thumb/' + pad2(i + 1) + '.webp') + '"><span class="lvl-num">' + (i + 1) + '</span></div><div class="dc-info"><b>' + esc(I18n.d(lv, 'name')) + '</b><span class="diff ' + dk + '">' + T('diff.' + dk) + '</span></div>';
        // три задания дня: показываем весь список, награды отдаём за только что закрытые
        Game.dailyClaim();
        var tasks = Game.dailyTasks(), tl = '';
        for (var q = 0; q < tasks.length; q++) tl += this.taskText(tasks[q]);
        var allDone = tasks.every(function (t) { return t.done; });
        var streak = (sd.dailyDone === Game.dailySeed(-1) ? (sd.dailyStreak || 0) : 0);
        $('daily-info').innerHTML = '<div class="tasks">' + tl + '</div>' +
            '<div class="stat">' + Icons.svg('flame') + '<span>' + T('daily.streak') + '</span><b>' + streak + '</b></div>' +
            (allDone ? '<div class="stat gold">' + Icons.svg('check') + '<span>' + T('daily.done') + '</span></div>' : '<div class="stat"><span class="note">' + T('daily.note') + '</span></div>');
        var pl = $('daily-play'); pl.disabled = false;
        pl.querySelector('span:last-child').textContent = done ? T('daily.again') : T('daily.play');
        $('daily-dot').style.display = allDone ? 'none' : 'block';
        this.showOverlay('daily-overlay');
    },

    /* ============================ скины ============================ */
    /* текст бонусов скина: «+3 монеты · 8% сильное кольцо · +0.5с щит» */
    bonusText: function (b) {
        if (!b) return '';
        var p = [];
        if (b.coin) p.push(T('bonus.coinPct', { n: b.coin }));
        if (b.orb) p.push(T('bonus.orbShort', { n: b.orb }));
        if (b.inv) p.push(T('bonus.invShort', { n: b.inv }));
        if (b.magnet) p.push(T('bonus.magnetPx', { n: 100 + b.magnet * 2 }));
        if (b.spring) p.push(T('bonus.spring', { n: b.spring }));
        if (b.dash) p.push(T('bonus.dash', { n: b.dash }));
        if (b.chest) p.push(T('bonus.chestShort', { n: b.chest }));
        return p.join(' · ');
    },
    needText: function (sk) {
        var u = sk.unlock, sd = Save.get(); if (!u) return '';
        var stars = Save.totalStars(), done = Save.baseCompletedCount();
        if (u.type === 'stars') return T('need.stars', { n: u.val, u: I18n.pl(u.val, 'pl.star'), c: Math.min(stars, u.val) });
        if (u.type === 'totalCoins') return T('need.coins', { n: u.val, u: I18n.pl(u.val, 'pl.coin'), c: Math.min(Save.totalEarned(), u.val) });
        if (u.type === 'levels') return T('need.levels', { n: u.val, u: I18n.pl(u.val, 'pl.level'), c: Math.min(done, u.val) });
        if (u.type === 'allLevels') {
            var an = GD.levels.filter(function (l) { return !l.ny; }).length;
            return T('need.all', { n: an, c: Math.min(done, an) });
        }
        if (u.type === 'portals') return T('need.portals', { n: u.val, u: I18n.pl(u.val, 'pl.portal'), c: Math.min(sd.portalsFound || 0, u.val) });
        if (u.type === 'perfect') return T('need.perfect', { n: u.val, c: Math.min(Save.perfectCount(), u.val) });
        if (u.type === 'clean') return T('need.clean', { n: u.val, c: Math.min(Save.cleanCount(), u.val) });
        if (u.type === 'bosses') return T('need.bosses', { n: u.val, c: Math.min(Save.bossCount(), u.val) });
        if (u.type === 'endless') return T('need.endless', { n: u.val, c: Math.min(sd.endlessBest || 0, u.val) });
        if (u.type === 'sets') return T('need.sets', { n: u.val, c: Math.min(Save.completeSetCount(), u.val) });
        if (u.type === 'forestLevels') return T('need.forestLevels', { n: u.val, c: Math.min(Save.forestCount(), u.val) });
        if (u.type === 'forestClean') return T('need.forestClean', { n: u.val, c: Math.min(Save.forestCleanCount(), u.val) });
        return '';
    },
    /* ============================ КОНСТРУКТОР ============================ */
    edBrush: 's',
    renderEditor: function () {
        var self = this, L = Editor.get();
        var nm = $('ed-name');
        if (nm && document.activeElement !== nm) nm.value = L.name;

        /* палитра */
        var pal = '';
        Editor.CATALOG.forEach(function (c) {
            pal += '<button class="ed-blk' + (self.edBrush === c.id ? ' on' : '') + '" data-blk="' + c.id + '">' +
                '<i>' + c.icon + '</i><span>' + T(c.name) + '</span></button>';
        });
        $('ed-palette').innerHTML = pal;
        var blks = $('ed-palette').querySelectorAll('.ed-blk');
        for (var i = 0; i < blks.length; i++) {
            blks[i].addEventListener('click', function (ev) {
                self.edBrush = ev.currentTarget.getAttribute('data-blk');
                Sound.click();
                self.renderEditor();
            });
        }
        this.drawEditorCanvas();

        /* сохранённые уровни */
        var names = Editor.published();
        var sv = '';
        if (names.length) {
            sv = '<h3 class="sec-title">' + T('ed.mine') + '</h3><div class="ws-grid">';
            names.forEach(function (n2) {
                sv += '<div class="ws-card"><div class="ws-icon">🗺</div><div class="ws-body"><h3>' + esc(n2) + '</h3>'
                    + '<button class="btn btn-gold btn-sm ws-buy" data-play="' + esc(n2) + '">' + T('ed.play') + '</button>'
                    + '<button class="btn btn-red btn-sm ws-buy" data-del="' + esc(n2) + '">' + T('ed.del') + '</button>'
                    + '</div></div>';
            });
            sv += '</div>';
        }
        $('ed-saved').innerHTML = sv;
        var plays = $('ed-saved').querySelectorAll('[data-play]');
        for (var p2 = 0; p2 < plays.length; p2++) {
            plays[p2].addEventListener('click', function (ev) {
                var lv = Editor.loadPublished(ev.currentTarget.getAttribute('data-play'));
                if (!lv) return;
                self.toast(T('ed.loading'));
                var saved = GD.levels;
                GD.levels = [lv];
                try { self.startLevel(0, { custom: true }); } finally { /* уровень остаётся активным до финиша */ }
            });
        }
        var dels = $('ed-saved').querySelectorAll('[data-del]');
        for (var d = 0; d < dels.length; d++) {
            dels[d].addEventListener('click', function (ev) {
                Editor.removePublished(ev.currentTarget.getAttribute('data-del'));
                self.renderEditor();
            });
        }
    },

    drawEditorCanvas: function () {
        var cv = $('ed-canvas');
        if (!cv || !cv.getContext) return;
        var c = cv.getContext('2d'), L = Editor.get();
        var CW = Math.floor(cv.width / L.len), CH = Math.floor(cv.height / L.rows);
        if (CW < 4) CW = 4;
        c.clearRect(0, 0, cv.width, cv.height);
        /* земля — нижний ряд */
        var gy = (L.rows - 1) * CH;
        c.fillStyle = 'rgba(120,90,60,.45)';
        c.fillRect(0, gy, cv.width, cv.height - gy);
        for (var y = 0; y < L.rows; y++) {
            for (var x = 0; x < L.len; x++) {
                var id = Editor.cellAt(y, x);
                var x0 = x * CW, y0 = cv.height - (y + 1) * CH;
                if (!id) {
                    c.strokeStyle = 'rgba(255,255,255,.06)';
                    c.strokeRect(x0 + .5, y0 + .5, CW - 1, CH - 1);
                    continue;
                }
                c.fillStyle = y === L.rows - 1 ? 'rgba(255,210,120,.85)' : 'rgba(140,200,255,.85)';
                c.fillRect(x0 + 1, y0 + 1, CW - 2, CH - 2);
            }
        }
    },

    edCellFromEvent: function (ev, cv) {
        var L = Editor.get();
        var r = cv.getBoundingClientRect();
        var x = Math.floor((ev.clientX - r.left) / r.width * L.len);
        /* мышь выше поля = верхний ряд: переворачиваем вертикаль */
        var yFromTop = Math.floor((ev.clientY - r.top) / r.height * L.rows);
        var y = L.rows - 1 - yFromTop;
        return { x: x, y: y };
    },

    edRunCheck: function () {
        var self = this;
        var lv = Editor.toLevel();
        if (!lv.objects.length && !lv.coins.length) { this.toast(T('ed.empty')); return; }
        var res = Editor.check(lv);
        var box = $('ed-result');
        var h = '<div class="ws-card ct-active' + (res.ok ? ' done' : '') + '"><div class="ws-icon">' + (res.ok ? '✅' : '⚠️') + '</div>'
            + '<div class="ws-body"><h3>' + (res.ok ? T('ed.ok') : T('ed.bad')) + '</h3>'
            + '<p class="ws-desc">' + T('ed.reached') + ': ' + Math.round(res.reached * 100) + '% · ' + T('ed.deaths') + ': ' + res.deaths + '</p>';
        if (res.stuck.length) h += '<p class="ws-note">' + T('ed.stuckAt') + ': ' + res.stuck.join(', ') + '</p>';
        h += '</div></div>';
        box.innerHTML = h;
    },

    /* ============================ ИСПЫТАНИЕ ДНЯ ============================ */
    renderDailyChallenge: function () {
        var sd = Save.get(), self = this, body = $('day-body');
        if (!body) return;
        var code = Daily.todayCode();
        $('day-code').textContent = code;
        var lv = Daily.levelFor(code);
        var rec = sd.dayResults && sd.dayResults[code];

        var h = '<div class="ws-card ct-active">'
            + '<div class="ws-icon">🔥</div>'
            + '<div class="ws-body"><h3>' + T('day.challenge') + '</h3>'
            + '<p class="ws-desc">' + T('day.info') + '</p>'
            + '<p class="ws-note">' + T('day.params', {
                len: Math.round(lv.length / 100) / 10 + 'k',
                spd: lv.speed,
                obj: lv.objects.length,
                pit: lv.objects.filter(function (o) { return o.t === 'g'; }).length
            }) + '</p>'
            + (lv.mod ? '<p class="ws-note"><b>' + T('day.mod') + ':</b> ' +
                esc(I18n.lang === 'en' ? lv.mod.name_en : lv.mod.name) + '</p>' : '')
            + '</div></div>';
        h += '<p class="ws-lead">' + T('day.code', { c: code }) + '</p>';

        if (rec) {
            h += '<h3 class="sec-title">' + T('day.yourResult') + '</h3>';
            h += '<div class="ws-grid"><div class="ws-card maxed"><div class="ws-icon">📈</div>'
                + '<div class="ws-body"><h3>' + rec.coinsPct + '%</h3>'
                + '<p class="ws-note">' + T('cmp.coins') + ': ' + rec.coinsPct + '% \u00b7 ' + T('day.time') + ': ' + Utils.formatTime(rec.time, I18n.lang) + (rec.perfect ? ' \u00b7 ★' : '') + '</p>'
                + '</div></div>';
            h += '<div class="ws-card"><div class="ws-icon">🔑</div>'
                + '<div class="ws-body"><h3>' + esc(rec.code || '') + '</h3>'
                + '<p class="ws-note">' + T('day.shareHint') + '</p>'
                + '<button class="btn btn-gold btn-sm ws-buy" id="day-copy">' + T('day.copy') + '</button>'
                + '</div></div></div>';
        } else {
            h += '<p class="ws-lead">' + T('day.notPlayed') + '</p>';
        }
        /* поле для чужого кода */
        h += '<h3 class="sec-title">' + T('day.playCode') + '</h3>';
        h += '<div class="ws-card"><div class="ws-icon">⌨️</div><div class="ws-body">'
            + '<p class="ws-note">' + T('day.playCodeHint') + '</p>'
            + '<button class="btn btn-dark btn-sm ws-buy" id="day-enter">' + T('day.open') + '</button>'
            + '</div></div>';

        body.innerHTML = h;

        var go = function (c) {
            var l2 = Daily.levelFor(c);
            l2.sid = 'day_' + c; l2.bg = l2.theme;
            self.startLevel(0, { dailyCode: c, customLevel: l2 });
        };
        var b2 = document.createElement('button');
        b2.className = 'btn btn-gold btn-lg';
        b2.id = 'day-play';
        b2.innerHTML = '<span>' + T('day.play') + '</span>';
        b2.addEventListener('click', function () { go(code); });
        body.insertBefore(b2, body.firstChild);

        var cp = $('day-copy');
        if (cp) cp.addEventListener('click', function () {
            var txt = 'Вещь — ' + T('day.challenge') + ' ' + code + ': ' + rec.coinsPct + '%';
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(function () { self.toast(T('day.copied')); },
                    function () { self.toast(txt); });
            } else self.toast(txt);
        });
        $('day-enter').addEventListener('click', function () {
            var inp = $('day-code-input');
            var c = (inp ? inp.value : '').trim().toUpperCase();
            if (!c || c.length < 4 || c.split('').some(function (ch) { return Daily.ALPHA.indexOf(ch) < 0; })) {
                self.toast(T('day.badCode'));
                return;
            }
            go(c);
        });
    },

    /* ============================ ЗАДАНИЕ НЕДЕЛИ ============================ */
    renderWeekly: function () {
        var sd = Save.get(), self = this, body = $('wk-body');
        if (!body) return;
        var c = Weekly.current(sd);
        $('wk-coins').innerHTML = Icons.svg('coin') + '<b>' + sd.totalCoins + '</b>';

        var pct = Math.min(100, Math.round(c.prog / c.need * 100));
        var can = c.done && !c.claimed;
        var h = '<div class="ws-card ct-active' + (c.done ? ' done' : '') + '">'
            + '<div class="ws-icon">' + c.icon + '</div>'
            + '<div class="ws-body"><h3>' + T(c.name) + '</h3>'
            + '<p class="ws-desc">' + T(c.desc, { n: c.need }) + '</p>'
            + '<div class="ct-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="ws-note">' + c.prog + ' / ' + c.need + '</p></div>'
            + (can ? '<button class="btn btn-gold btn-sm ws-buy" id="wk-claim">' + T('wk.claim') + '</button>'
                : (c.claimed ? '<span class="ws-note">' + T('wk.claimed') + '</span>' : ''))
            + '</div>';
        h += '<p class="ws-lead">' + T('wk.info', { s: c.season, w: c.week, left: c.weeksLeft }) + '</p>';

        /* сезонные ступени */
        var pts = Weekly.seasonPoints(sd);
        h += '<h3 class="sec-title">' + T('wk.seasonPts') + ': <b>' + pts + '</b></h3>';
        h += '<div class="ws-grid">';
        Weekly.SEASON_STEPS.forEach(function (s, si) {
            var got = pts >= s.at, claimed = Weekly.stepClaimed ? Weekly.stepClaimed(sd, si) : false;
            h += '<div class="ws-card' + (got ? ' maxed' : '') + '"><div class="ws-icon">' + (got ? '✅' : '🔒') + '</div>'
                + '<div class="ws-body"><h3>' + T('wk.step') + '</h3>'
                + '<p class="ws-desc">' + T('wk.stepDesc', { n: s.at }) + '</p>'
                + '<p class="ws-note">+' + s.reward + '</p></div>'
                + (got && !claimed ? '<button class="btn btn-gold btn-sm ws-buy wk-step" data-step="' + si + '">' + T('wk.claim') + '</button>'
                    : claimed ? '<span class="ws-note">' + T('wk.claimed') + '</span>' : '')
                + '</div>';
        });
        h += '</div>';

        body.innerHTML = h;
        qsa('.wk-step', body).forEach(function (btn) {
            btn.addEventListener('click', function () {
                var s2 = Save.get(), si = +btn.getAttribute('data-step');
                var got2 = Weekly.claimStep ? Weekly.claimStep(s2, si) : 0;
                if (got2) {
                    Save.commit(); Sound.coin(5);
                    self.toast(T('wk.done', { n: got2 }));
                    self.grantCheck();
                    self.renderWeekly(); self.refreshAll();
                }
            });
        });
        var claim = $('wk-claim');
        if (claim) claim.addEventListener('click', function () {
            var s2 = Save.get();
            var got2 = Weekly.claim(s2);
            if (got2) {
                Save.commit(); Sound.coin(5);
                self.toast(T('wk.done', { n: got2 }));
                self.grantCheck();
                self.renderWeekly(); self.refreshAll();
            }
        });
    },

    /* ============================ КОНТРАКТЫ ============================ */
    renderContracts: function () {
        var sd = Save.get(), self = this, grid = $('ct-grid'), actBox = $('ct-active');
        if (!grid) return;
        $('ct-coins').innerHTML = Icons.svg('coin') + '<b>' + sd.totalCoins + '</b>';

        var act = Contracts.active(sd);
        if (act) {
            var pct = Math.min(100, Math.round(act.prog / act.def.need * 100));
            var done = act.prog >= act.def.need;
            actBox.innerHTML = '<div class="ws-card ct-active' + (done ? ' done' : '') + '">'
                + '<div class="ws-icon">' + act.def.icon + '</div>'
                + '<div class="ws-body"><h3>' + T(act.def.name) + '</h3>'
                + '<p class="ws-desc">' + T(act.def.desc, { n: act.def.need }) + '</p>'
                + '<div class="ct-bar"><i style="width:' + pct + '%"></i></div>'
                + '<p class="ws-note">' + act.prog + ' / ' + act.def.need + '</p></div>'
                + (done ? '<button class="btn btn-gold btn-sm ws-buy" id="ct-claim">' + T('ct.claim') + ' +' + act.def.reward + '</button>' : '')
                + '</div>';
            var claim = $('ct-claim');
            if (claim) claim.addEventListener('click', function () {
                var s2 = Save.get();
                var got = Contracts.claim(s2);
                if (got) {
                    Save.commit(); Sound.coin(5);
                    self.toast(T('ct.done', { n: got }));
                    self.grantCheck();
                    self.renderContracts(); self.refreshAll();
                }
            });
        } else {
            actBox.innerHTML = '<p class="ws-lead" data-i18n="ct.pick">' + T('ct.pick') + '</p>';
        }

        var html = '';
        Contracts.offers(sd).forEach(function (o) {
            var busy = !!act;
            html += '<div class="ws-card' + (busy ? '' : ' can') + '">'
                + '<div class="ws-icon">' + o.icon + '</div>'
                + '<div class="ws-body"><h3>' + T(o.name) + '</h3>'
                + '<p class="ws-desc">' + T(o.desc, { n: o.need }) + '</p>'
                + '<p class="ws-note">' + T('ct.reward') + ': +' + o.reward + '</p></div>'
                + '<button class="btn ' + (busy ? 'btn-dark' : 'btn-gold') + ' btn-sm ws-buy ct-take" data-ct="' + o.id + '"'
                + (busy ? ' disabled' : '') + '>' + T('ct.take') + '</button></div>';
        });
        grid.innerHTML = html;
        var btns = grid.querySelectorAll('.ct-take');
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener('click', function (ev) {
                var id = ev.currentTarget.getAttribute('data-ct');
                var s3 = Save.get();
                if (Contracts.take(s3, id)) {
                    Save.commit(); Sound.click();
                    self.toast(T('ct.taken'));
                    self.renderContracts();
                }
            });
        }
    },

    /* ============================ МАСТЕРСКАЯ ============================ */
    renderWorkshop: function () {
        var sd = Save.get(), self = this, grid = $('ws-grid');
        if (!grid) return;
        $('ws-coins').innerHTML = Icons.svg('coin') + '<b>' + sd.totalCoins + '</b>';
        var html = '';
        Workshop.UPGRADES.forEach(function (u) {
            var lv = Workshop.level(sd, u.id);
            var maxed = lv >= u.max;
            var cost = maxed ? null : Workshop.nextCost(sd, u.id);
            var afford = !maxed && (sd.totalCoins || 0) >= cost;
            var nextVal = maxed ? null : Workshop.valAt(sd, u.id, 1);
            var descVal = maxed ? u.val(u.max) : nextVal;
            if (u.id === 'greedy') descVal = Math.abs(descVal);
            html += '<div class="ws-card' + (maxed ? ' maxed' : '') + (afford ? ' can' : '') + '">'
                + '<div class="ws-icon">' + u.icon + '</div>'
                + '<div class="ws-body">'
                + '<h3>' + T(u.name) + '</h3>'
                + '<p class="ws-desc">' + T(u.desc, { n: descVal }) + '</p>'
                + '<p class="ws-note">' + T(u.note) + '</p>'
                + '<div class="ws-pips">' + (function () {
                    var p = '';
                    for (var i = 0; i < u.max; i++) p += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
                    return p;
                })() + '<span class="ws-lv">' + (maxed ? T('ws.max') : (T('ws.next') + ': ' + Workshop.effectText(sd, u.id))) + '</span></div>'
                + '</div>'
                + '<button class="btn ' + (afford ? 'btn-gold' : 'btn-dark') + ' btn-sm ws-buy" data-up="' + u.id + '"'
                + (maxed || !afford ? ' disabled' : '') + '>'
                + (maxed ? T('ws.maxBtn') : (cost + ' ' + I18n.pl(cost, 'pl.coinN'))) + '</button>'
                + '</div>';
        });
        grid.innerHTML = html;
        var btns = grid.querySelectorAll('.ws-buy');
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener('click', function (ev) {
                var id = ev.currentTarget.getAttribute('data-up');
                var s2 = Save.get();
                if (!Workshop.canBuy(s2, id)) { self.toast(T('ws.noCoins')); Sound.coin(0); return; }
                var before = Workshop.level(s2, id);
                if (Workshop.buy(s2, id)) {
                    Save.commit();
                    Sound.coin(5);
                    self.toast(T('ws.bought', { n: before + 1 }));
                    self.grantCheck();
                    self.renderWorkshop();
                    self.refreshAll();
                }
            });
        }
    },

    /* полоса наборов над гардеробом: видно, какие скины нужны и что даёт набор */
    renderSets: function () {
        var el = $('skin-sets'); if (!el || !GD.skinSets) return;
        var sd = Save.get(), html = '';
        GD.skinSets.forEach(function (st) {
            var own = 0, lack = [];
            st.skins.forEach(function (id) {
                if (sd.unlockedSkins.indexOf(id) >= 0) own++;
                else { var k = GD.skins.filter(function (x) { return x.id === id; })[0]; if (k) lack.push(I18n.d(k, 'name')); }
            });
            var done = own >= st.skins.length;
            html += '<div class="set ' + (done ? 'on' : '') + '">' +
                '<b>' + esc(I18n.d(st, 'name')) + '</b>' +
                '<small>' + esc(done ? T('sets.done') : T('sets.progress', { c: own, n: st.skins.length })) + '</small>' +
                '<div class="set-bar"><i style="width:' + Math.round(own / st.skins.length * 100) + '%"></i></div>' +
                (done ? '<small class="set-on">' + esc(T('sets.bonus', { p: st.pct })) + '</small>'
                      : '<small>' + esc(T('sets.need', { n: lack.slice(0, 2).join(', ') })) + '</small>') +
                '</div>';
        });
        el.innerHTML = html;
    },
    /* Портреты скинов в сетке: Hand.portrait — это полная отрисовка руки
       (десятки путей, градиенты). 29 портретов при каждом входе на экран —
       это стоп-кадр на слабом устройстве, поэтому рисуем каждый один раз,
       а при повторной отрисовке сетки просто копируем готовый холст. */
    portraitCache: {},
    paintPortrait: function (cv, sk) {
        var key = sk.id + '|' + cv.width + 'x' + cv.height, src = this.portraitCache[key];
        if (!src) {
            src = document.createElement('canvas');
            src.width = cv.width; src.height = cv.height;
            Hand.portrait(src, sk, 0.5, { mode: 'stand', noDetail: true });
            this.portraitCache[key] = src;
        }
        var c = cv.getContext('2d');
        c.clearRect(0, 0, cv.width, cv.height);
        c.drawImage(src, 0, 0);
    },

    /* Портреты в сетке рисуем по одному за кадр: даже с кэшем первый проход
       строит 29 холстов, и на слабом устройстве это заметный стоп-кадр. */
    pumpPortraits: function () {
        var q = this.paintQueue;
        if (!q || !q.length) return;
        var n = 0, lim = 1;
        while (q.length && n < lim) {
            var it = q.shift();
            if (!it || !it.sk) continue;
            if (it.cv && !it.cv.isConnected) continue;   /* сетку уже пересобрали */
            this.paintPortrait(it.cv, it.sk);
            n++;
        }
    },

    renderSkins: function () {
        var sd = Save.get(), self = this, grid = $('skins-grid'), html = '';
        /* Новогодние скины показываем только в сезон (1 дек – 14 янв) или если
           они уже куплены: вне сезона чужие сезонные карточки не нужны. */
        var season = GD.nySeason ? GD.nySeason() : false;
        var list = GD.skins.filter(function (sk) {
            return !sk.season || season || sd.unlockedSkins.indexOf(sk.id) >= 0;
        });
        this.renderSets();
        $('skins-count').innerHTML = Icons.svg('hand') + '<b>' + sd.unlockedSkins.length + '</b><small>/' + list.length + '</small>';
        /* Сетку строим только когда изменились данные: пересборка innerHTML
           создаёт 29 новых канвасов, а каждый новый канвас — аллокация
           поверхности (~2 мс на слабом устройстве), то есть заметный стоп-кадр. */
        var sig = list.length + '|' + sd.unlockedSkins.length + '|' + sd.selectedSkin + '|' + I18n.lang + '|' + (season ? 1 : 0);
        if (grid.getAttribute('data-sig') !== sig) {
            grid.setAttribute('data-sig', sig);
            /* На самом слабом профиле портрет рисуем в уменьшенном буфере:
               карточка всё равно показывается ~110 px шириной, а пикселей
               вчетверо меньше — значит и рисовать вчетверо дешевле. */
            var pcw = (window.Render && Render.lowFx2) ? 132 : (window.innerWidth < 900 ? 200 : 240), pch = Math.round(pcw * 0.8);
            list.forEach(function (sk) {
                var own = sd.unlockedSkins.indexOf(sk.id) >= 0, sel = sd.selectedSkin === sk.id, col = GD.rarityColors[sk.rarity];
                var bonusTxt = self.bonusText(sk.bonus);
                html += '<button class="skin ' + (own ? '' : 'locked ') + (sel ? 'selected ' : '') + '" data-id="' + sk.id + '" style="--rc:' + col + '">' +
                    '<canvas width="' + pcw + '" height="' + pch + '"></canvas><span class="skin-name">' + esc(I18n.d(sk, 'name')) + '</span>' +
                    (bonusTxt ? '<span class="skin-bonus">' + bonusTxt + '</span>' : '') +
                    '<span class="skin-rar">' + GD.rarityNames[I18n.lang][sk.rarity] + '</span>' + (own ? '' : '<span class="skin-lock">' + Icons.svg('lock') + '</span>') + (sel ? '<span class="skin-sel">' + Icons.svg('check') + '</span>' : '') + '</button>';
            });
            grid.innerHTML = html;
            this.paintQueue = [];
            qsa('.skin', grid).forEach(function (b) {
                var sk = list.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
                self.paintQueue.push({ cv: b.querySelector('canvas'), sk: sk });
                b.addEventListener('click', function () { Sound.unlock(); Sound.click(); self.previewSkin = sk; self.updateSkinPreview(); qsa('.skin.preview', grid).forEach(function (e) { e.classList.remove('preview'); }); b.classList.add('preview'); });
            });
        }
        this.pumpPortraits();
        this.previewSkin = list.filter(function (x) { return x.id === sd.selectedSkin; })[0] || list[0];
        qsa('.skin', grid).forEach(function (e) { e.classList.toggle('preview', e.getAttribute('data-id') === self.previewSkin.id); });
        this.updateSkinPreview();
        $('sp-select').onclick = function () {
            var sk = self.previewSkin, s = Save.get();
            if (s.unlockedSkins.indexOf(sk.id) < 0) {
                /* Покупка сезонного скина: списываем монеты и сразу надеваем. */
                if (!(sk.unlock && sk.unlock.type === 'buy')) return;
                var price = sk.unlock.val || 0;
                if ((s.totalCoins || 0) < price) return;
                s.totalCoins -= price;
                s.unlockedSkins.push(sk.id);
                s.selectedSkin = sk.id;
                Save.commit(); Sound.coin(3);
                self.grantCheck();
                self.renderSkins();
                return;
            }
            s.selectedSkin = sk.id; Save.commit(); Sound.coin(2);
            /* Раньше здесь вызывался полный renderSkins(): 29 портретов
               перерисовывались заново прямо по нажатию — экран «замирал».
               Достаточно переставить классы. */
            qsa('.skin', grid).forEach(function (e) {
                e.classList.toggle('selected', e.getAttribute('data-id') === sk.id);
            });
            self.updateSkinPreview();
        };
        var cv = $('sp-canvas');
        /* На телефоне превью показывается ~170 px шириной: буфер 420 px —
           лишняя работа. 300 px хватает с запасом, а пикселей вдвое меньше. */
        var pw = (window.innerWidth < 900 || Render.lowFx) ? 300 : 420;
        if (cv.width !== pw) { cv.width = pw; cv.height = Math.round(pw * 330 / 420); }
        var c = cv.getContext('2d'), t0 = performance.now(), lastDraw = -1e9;
        function loop(now) {
            if (self.currentScreen !== 'skins') return;
            self.loops.skins = requestAnimationFrame(loop);
            /* портреты сетки догружаем порциями — до троттлинга превью */
            self.pumpPortraits();
            /* 30 fps хватает: превью — фон, а не игровой процесс */
            if (now - lastDraw < (Render.lowFx2 ? 50 : 33)) return;
            lastDraw = now;
            var t = (now - t0) / 1000, sk = self.previewSkin, ph = t % 5, mode = 'run', vy = 0, run = (t * 1.9) % 1, y = 268;
            if (ph > 3.3 && ph < 4.3) { mode = 'air'; var k = ph - 3.3; vy = -700 + k * 1400; y = 268 - Math.sin(k * Math.PI) * 55; }
            else if (ph >= 4.3) { mode = 'stand'; }
            c.setTransform(cv.width / 420, 0, 0, cv.height / 330, 0, 0);
            c.clearRect(0, 0, 420, 330);
            Hand.glow(c, 210, 170, 190, sk.glow, 0.3);
            c.save(); c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); c.ellipse(216, 272, 100 - (268 - y) * 0.5, 14, 0, 0, Math.PI * 2); c.fill(); c.restore();
            Hand.draw(c, { x: 206, y: y, scale: 4.3, t: t, mode: mode, run: run, vy: vy, skin: sk, res: 1, noDetail: !!Render.lowFx });
        }
        this.loops.skins = requestAnimationFrame(loop);
    },
    updateSkinPreview: function () {
        var sk = this.previewSkin, sd = Save.get(), own = sd.unlockedSkins.indexOf(sk.id) >= 0, sel = sd.selectedSkin === sk.id;
        $('sp-name').textContent = I18n.d(sk, 'name');
        $('sp-desc').textContent = I18n.d(sk, 'desc');
        var r = $('sp-rarity'); r.textContent = GD.rarityNames[I18n.lang][sk.rarity]; r.style.setProperty('--rc', GD.rarityColors[sk.rarity]);
        $('skin-preview').style.setProperty('--rc', GD.rarityColors[sk.rarity]);
        var btn = $('sp-select'), need = $('sp-need');
        var buy = !own && sk.unlock && sk.unlock.type === 'buy';
        var slot = btn.querySelector('.ic-slot');
        if (buy) {
            var price = sk.unlock.val || 0, have = sd.totalCoins || 0, enough = have >= price;
            if (slot) slot.innerHTML = Icons.svg('coin');
            need.innerHTML = Icons.svg('coin') + '<span>' + esc(T('skins.price', { n: price, c: have })) + '</span>';
            need.style.display = 'flex';
            btn.style.display = '';
            btn.disabled = !enough;
            btn.querySelector('span:last-child').textContent = enough ? T('skins.buy', { n: price }) : T('skins.nocoins', { n: price - have });
        } else if (!own) {
            if (slot) slot.innerHTML = Icons.svg('check');
            need.innerHTML = Icons.svg('lock') + '<span>' + esc(this.needText(sk)) + '</span>'; need.style.display = 'flex'; btn.style.display = 'none';
        } else {
            if (slot) slot.innerHTML = Icons.svg('check');
            need.style.display = 'none'; btn.style.display = ''; btn.disabled = sel; btn.querySelector('span:last-child').textContent = sel ? T('skins.applied') : T('skins.apply');
        }
    },

    /* ============================ награды ============================ */
    renderAch: function () {
        var sd = Save.get(), html = '', got = 0, stars = Save.totalStars(), done = Save.completedCount();
        GD.achievements.forEach(function (a) {
            var own = sd.achievements.indexOf(a.id) >= 0; if (own) got++;
            var u = a.unlock, cur = 0, need = 0;
            var binary = u.type === 'clean' || u.type === 'zone' || u.type === 'boss' || u.type === 'bossAll';
            if (binary) { /* u.val = номер уровня или число боссов: шкала бессмысленна */
                if (u.type === 'bossAll') { need = u.val; cur = Save.bossCount ? Save.bossCount() : 0; }
            }
            else if (u.type === 'relics') { need = u.val; cur = Save.relicCount(); }
            else if (u.type === 'relicWorld') {
                need = u.val; cur = 0;
                for (var rk in (sd.secretCoins || {})) {
                    if (!sd.secretCoins[rk]) continue;
                    for (var li = 0; li < GD.levels.length; li++) {
                        if (GD.levels[li].sid === +rk && GD.levels[li].world === u.world) { cur++; break; }
                    }
                }
            }
            else if (u.type === 'upgrade') { need = u.val; var upSum = 0; for (var uk in (sd.up || {})) upSum += sd.up[uk]; cur = upSum; }
            else if (u.type === 'contracts') { need = u.val; cur = sd.contractsDone || 0; }
            else if (u.val) { need = u.val; cur = u.type === 'totalCoins' ? Save.totalEarned() : u.type === 'levels' ? done : u.type === 'totalStars' ? stars : u.type === 'totalAttempts' ? sd.totalAttempts || 0 : u.type === 'totalJumps' ? sd.totalJumps || 0 : u.type === 'portals' ? sd.portalsFound || 0 : u.type === 'combo' ? sd.bestCombo || 0 : 0; }
            else if (u.type === 'allLevels') { need = GD.levels.filter(function (l) { return !l.ny; }).length; cur = done; }
            else if (u.type === 'level') { need = 1; cur = done ? 1 : 0; }
            cur = Math.min(cur, need);
            html += '<div class="ach ' + (own ? 'own' : '') + '"><div class="ach-ic">' + Icons.svg(a.icon) + '</div><div class="ach-body"><b>' + esc(I18n.d(a, 'name')) + '</b><span>' + esc(I18n.d(a, 'desc')) + '</span>' +
                (need > 1 && !own ? '<div class="bar"><i style="width:' + Math.round(cur / need * 100) + '%"></i><em>' + cur + ' / ' + need + '</em></div>' : '') + '</div>' + (own ? '<div class="ach-ok">' + Icons.svg('check') + '</div>' : '') + '</div>';
        });
        $('ach-grid').innerHTML = html;
        $('ach-count').innerHTML = Icons.svg('trophy') + '<b>' + got + '</b><small>/' + GD.achievements.length + '</small>';
    },

    /* ============================ рекорды (локальные + рейтинг Яндекса) ============================ */
    renderRecords: function (tab) {
        var self = this, sd = Save.get(), body = $('rec-body');
        this.recTab = tab;
        /* Удалённые таблицы рекордов есть только на платформах с ними (Яндекс).
           Там, где их нет (VK), вкладка «Рейтинг» и блок входа не показываются. */
        var remote = !window.YSDK || YSDK.remoteTop !== false;
        if (tab === 'top' && !remote) { tab = 'mine'; this.recTab = 'mine'; }
        $('tab-mine').classList.toggle('active', tab === 'mine'); $('tab-top').classList.toggle('active', tab === 'top');
        if ($('tab-top')) $('tab-top').style.display = remote ? '' : 'none';
        $('tab-perfect').classList.toggle('active', tab === 'perfect');
        var tb = $('tab-time'); if (tb) tb.classList.toggle('active', tab === 'time');
        $('rec-total').innerHTML = Icons.svg('star') + '<b>' + Save.totalStars() + '</b><small>/' + GD.levels.length * 3 + '</small>' +
            '<i class="sep"></i>' + Icons.svg('gem') + '<b>' + Save.perfectCount() + '</b><small>/' + GD.levels.length + '</small>';
        var authed = YSDK.isAuthorized(), auth = $('rec-auth');
        auth.style.display = (authed || !remote) ? 'none' : 'flex';
        $('rec-auth-text').textContent = authed ? '' : T('rec.auth');
        $('rec-login').parentNode.querySelector('#rec-login').style.display = authed ? 'none' : '';
        if (tab === 'mine') {
            var rows = '<div class="rec-row head"><span>' + T('rec.level') + '</span><span>' + T('rec.time') + '</span><span>' + T('rec.stars') + '</span></div>', any = false;
            GD.levels.forEach(function (lv, i) {
                if (sd.bestProgress[lv.sid] === undefined) return; any = true;
                var st = ''; for (var s2 = 0; s2 < 3; s2++) st += Icons.svg(s2 < (sd.stars[lv.sid] || 0) ? 'star' : 'starOff');
                rows += '<div class="rec-row"><span><b>' + (i + 1) + '</b> ' + esc(I18n.d(lv, 'name')) + '</span><span>' + (sd['bestTime_' + lv.sid] ? Utils.formatTime(sd['bestTime_' + lv.sid], I18n.lang) : '—') + '</span><span class="rs">' + st + '</span></div>';
            });
            body.innerHTML = any ? rows : '<p class="rec-empty">' + T('rec.empty') + '</p>';
        } else if (tab === 'perfect') {
            // идеальные прохождения: локальный список + рейтинг perfectlevels
            var pc = Save.perfectCount();
            var ph = '<div class="stat wide gold">' + Icons.svg('star') + '<span>' + T('cmp.perfect') + '</span><b>' + pc + ' / ' + GD.levels.length + '</b></div>';
            ph += '<p class="rec-empty note">' + esc(T('cmp.perfect.note')) + '</p>';
            var pl2 = '';
            GD.levels.forEach(function (lv, i) {
                if (!(sd.perfect && sd.perfect[lv.sid])) return;
                pl2 += '<div class="rec-row"><span><b>' + (i + 1) + '</b> ' + esc(I18n.d(lv, 'name')) + '</span><span>' + (sd['bestTime_' + lv.sid] ? Utils.formatTime(sd['bestTime_' + lv.sid], I18n.lang) : '—') + '</span><span class="rs">' + Icons.svg('star') + Icons.svg('star') + Icons.svg('star') + '</span></div>';
            });
            body.innerHTML = ph + pl2;
            // удалённый рейтинг идеальных прохождений (таблица perfectlevels)
            if (remote && window.YSDK && YSDK.getPerfectTop) {
                var ph2 = document.createElement('div');
                ph2.className = 'rec-remote';
                ph2.innerHTML = '<p class="rec-empty note">' + esc(T('rec.loading')) + '</p>';
                body.appendChild(ph2);
                YSDK.getPerfectTop().then(function (r) {
                    if (self.recTab !== 'perfect' || !ph2.parentNode) return;
                    if (!r || !r.entries || !r.entries.length) { ph2.innerHTML = '<p class="rec-empty">' + esc(T('rec.unavailable')) + '</p>'; return; }
                    var h2 = '<div class="rec-row head"><span>' + T('rec.rank') + ' · ' + T('rec.player') + '</span><span></span><span>' + T('rec.perfect') + '</span></div>';
                    r.entries.forEach(function (e) { h2 += '<div class="rec-row ' + (e.me ? 'me' : '') + '"><span><b>' + e.rank + '</b> ' + esc(e.name || T('player.default')) + (e.me ? ' (' + T('rec.you') + ')' : '') + '</span><span></span><span>' + e.score + '</span></div>'; });
                    ph2.innerHTML = h2;
                });
            }
            /* --- рейтинг по времени (локально + удалённая таблица besttime) --- */
        } else if (tab === 'time') {
            var times = [], anyT = false;
            GD.levels.forEach(function (lv, i) {
                var t = sd['bestTime_' + lv.sid];
                if (typeof t === 'number' && t > 0) { times.push({ i: i, t: t, lv: lv }); anyT = true; }
            });
            times.sort(function (a, b) { return a.t - b.t; });
            var th = '<div class="rec-row head"><span>' + T('rec.level') + '</span><span>' + T('rec.time') + '</span><span></span></div>';
            if (!anyT) th += '<p class="rec-empty">' + esc(T('rec.noTimes')) + '</p>';
            times.slice(0, 20).forEach(function (r) {
                th += '<div class="rec-row"><span><b>' + (r.i + 1) + '</b> ' + esc(I18n.d(r.lv, 'name')) + '</span><span>' + Utils.formatTime(r.t, I18n.lang) + '</span><span class="rs">' +
                    (r.lv.boss ? Icons.svg('crown') : '') + '</span></div>';
            });
            var sum = 0; times.forEach(function (r) { sum += r.t; });
            if (anyT) th += '<p class="rec-empty note">' + T('rec.totalTime') + ': ' + Utils.formatTime(sum, I18n.lang) + '</p>';
            body.innerHTML = th;
            if (remote && window.YSDK && YSDK.getTimeTop) {
                var pth = document.createElement('div');
                pth.className = 'rec-remote';
                pth.innerHTML = '<p class="rec-empty note">' + esc(T('rec.loading')) + '</p>';
                body.appendChild(pth);
                YSDK.getTimeTop().then(function (r) {
                    if (self.recTab !== 'time' || !pth.parentNode) return;
                    if (!r || !r.entries || !r.entries.length) { pth.innerHTML = '<p class="rec-empty">' + esc(T('rec.unavailable')) + '</p>'; return; }
                    var hh = '<div class="rec-row head"><span>' + T('rec.rank') + ' · ' + T('rec.player') + '</span><span></span><span>' + T('rec.totalTime') + '</span></div>';
                    r.entries.forEach(function (e) {
                        hh += '<div class="rec-row' + (e.me ? ' me' : '') + '"><span>' + e.rank + '. ' + esc(e.name || '—') + '</span><span></span><span>' +
                            (e.time > 0 ? Utils.formatTime(e.time, I18n.lang) : e.score) + '</span></div>';
                    });
                    pth.innerHTML = hh;
                });
            }
        } else {
            body.innerHTML = '<p class="rec-empty">' + T('rec.loading') + '</p>';
            YSDK.getTop().then(function (r) {
                if (self.recTab !== 'top') return;
                if (!r) { body.innerHTML = '<p class="rec-empty">' + T('rec.unavailable') + '</p>'; return; }
                var h = '<div class="rec-row head"><span>' + T('rec.rank') + ' · ' + T('rec.player') + '</span><span></span><span>' + T('rec.score') + '</span></div>';
                r.entries.forEach(function (e) { h += '<div class="rec-row ' + (e.me ? 'me' : '') + '"><span><b>' + e.rank + '</b> ' + esc(e.name || T('player.default')) + (e.me ? ' (' + T('rec.you') + ')' : '') + '</span><span></span><span>' + e.score + '</span></div>'; });
                body.innerHTML = r.entries.length ? h : '<p class="rec-empty">' + T('rec.empty') + '</p>';
            });
        }
    },

    /* ============================ настройки ============================ */
    renderSettings: function () {
        var sd = Save.get();
        $('set-music').value = sd.settings.music; $('set-sfx').value = sd.settings.sfx;
        $('premium-toggle').checked = sd.settings.premium !== 0;
        $('assist-toggle').checked = !!sd.settings.assist;
        if (window.Render) Render.premium = sd.settings.premium !== 0;
        var jb = $('key-jump'), pb = $('key-pause');
        jb.textContent = keyName(sd.jumpKey); pb.textContent = keyName(sd.pauseKey);
        jb.classList.remove('listening'); pb.classList.remove('listening');
    },

    /* ============================ катсцена ============================ */
    showCutscene: function (lines, done) {
        this.cutLines = lines; this.cutIdx = -1; this.cutDone = done;
        this.showOverlay('cutscene-overlay');
        var cv = $('cut-hero'), c = cv.getContext('2d'), self = this, t0 = performance.now(), sk = Render.currentSkin();
        function loop(now) {
            if (self.overlay !== 'cutscene-overlay') return;
            var t = (now - t0) / 1000, ph = t % 3.2, mode = ph > 2.2 && ph < 3 ? 'cheer' : 'stand';
            c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
            Hand.glow(c, 150, 130, 130, sk.glow, 0.3);
            Hand.draw(c, { x: 146, y: 200, scale: 3.4, t: t, mode: mode, skin: sk, res: 1 });
            self.loops.cut = requestAnimationFrame(loop);
        }
        this.loops.cut = requestAnimationFrame(loop);
        this.nextCutLine();
    },
    nextCutLine: function () {
        if (this.overlay !== 'cutscene-overlay') return;
        this.cutIdx++;
        if (this.cutIdx >= this.cutLines.length) { this.endCutscene(); return; }
        var p = $('cut-text'); p.classList.remove('in'); void p.offsetWidth; p.textContent = this.cutLines[this.cutIdx]; p.classList.add('in');
        Sound.click();
    },
    endCutscene: function () {
        if (this.overlay !== 'cutscene-overlay') return;
        this.hideOverlays(); cancelAnimationFrame(this.loops.cut);
        var d = this.cutDone; this.cutDone = null; if (d) d();
    }
};

/* ---------- объяснение причины смерти ----------
   Движок передаёт код причины ('spike', 'pit', 'jelly'...), а игроку
   нужен ответ на вопрос «почему я умер». Здесь код переводится в фразу
   и подсказку, что делать в следующий раз. */
/* Тексты причин лежат в i18n (cause.*), а не здесь: раньше они были только
   по-русски, и английский игрок видел русский совет на экране гибели.
   Функция, а не объект, — чтобы подхватывать смену языка. Список причин
   сверяется с тем, что реально передаёт Game.die() (проверка
   test_death_causes.js). */
UI.causeList = ['spike', 'pit', 'block', 'jelly', 'mine', 'saw', 'fire', 'enemy', 'pend',
    'lava', 'fly', 'rock', 'drone', 'steam', 'collapse', 'boss',
    'thorn', 'cat', 'wisp', 'spore', 'teacup', 'hedge', 'rose', 'statue', 'carriage', 'shard'];
UI.causeText = function (cause) {
    if (UI.causeList.indexOf(cause) < 0) return { ic: 'home', t: '', d: '' };
    return { ic: 'skull', t: T('cause.' + cause + '.t'), d: T('cause.' + cause + '.d') };
};

})();
