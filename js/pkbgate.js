/* ВЕЩЬ — стартовый экран версии для Пикабу Игр.
   Показывает возрастную категорию, условия использования и политику
   конфиденциальности до первого запуска. Документ открывается внутри
   игры: сторонних переходов нет, только почта поддержки. Плюс карточка
   «О игре» в настройках с поддержкой и той же политикой. */
(function () {
'use strict';

var CONSENT_KEY = 'vsh_consent';

function T(k) { try { return I18n.t(k); } catch (e) { return k; } }
function $(id) { return document.getElementById(id); }

function closeDoc(d) {
    if (!d || !d.parentNode) return;
    d.parentNode.removeChild(d);
}

/* Документ открывается внутри игры: переходов на внешние площадки нет. */
function showDoc(toSupport) {
    var d = document.createElement('div');
    d.className = 'overlay pkbgate pkb-doc active';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML =
        '<div class="panel modal">' +
            '<button class="pkb-doc-close" type="button" aria-label="Закрыть">×</button>' +
            '<div class="pkb-doc-body scroll" tabindex="0">' + (window.PKB_PRIVACY_HTML || '') + '</div>' +
            '<button class="btn btn-gold pkb-doc-ok" type="button">OK</button>' +
        '</div>';
    document.body.appendChild(d);

    var gateEl = $('pkb-gate');
    var gateWas = gateEl && gateEl.classList.contains('active');
    if (gateWas) gateEl.style.visibility = 'hidden';

    var close = d.querySelector('.pkb-doc-close');
    var ok = d.querySelector('.pkb-doc-ok');
    function hide() {
        if (gateEl) gateEl.style.visibility = '';
        closeDoc(d);
    }
    close.addEventListener('click', hide);
    ok.addEventListener('click', hide);
    d.addEventListener('click', function (e) { if (e.target === d) hide(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    if (toSupport) {
        var heads = d.querySelectorAll('h2');
        for (var i = 0; i < heads.length; i++) {
            if (/^7\./.test(heads[i].textContent.trim())) {
                heads[i].scrollIntoView({ block: 'start' });
                heads[i].classList.add('pkb-doc-hit');
                break;
            }
        }
    }
    try { close.focus({ preventScroll: true }); } catch (e) { close.focus(); }
}

function agreed() { try { return localStorage.getItem(CONSENT_KEY) === '1'; } catch (e) { return false; } }
function remember() { try { localStorage.setItem(CONSENT_KEY, '1'); } catch (e) {} }

var CSS = ''
    + '.pkbgate{background:radial-gradient(ellipse at center,rgba(20,8,48,.72),rgba(8,2,20,.93))}'
    + '.pkbgate .modal{width:min(34rem,94vw);max-height:calc(100dvh - 1rem);overflow-y:auto;overscroll-behavior:contain}'
    + '.pkb-doc{z-index:999;background:rgba(8,2,20,.985);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}'
    + '.pkb-doc .modal{width:min(44rem,94vw);max-height:calc(100dvh - 1rem);display:flex;flex-direction:column;gap:.6rem;padding-top:2.5rem;background:linear-gradient(180deg,#2a1454,#13062a)}'
    + '.pkb-doc-body{overflow-y:auto;min-height:0;flex:1;text-align:left;font-size:1rem;line-height:1.45;touch-action:pan-y;user-select:text;padding-right:.35rem}'
    + '.pkb-doc-body h1{font-size:1.35rem;margin:0 0 .6rem}.pkb-doc-body h2{font-size:1.12rem;color:#ffcf4a;margin:1rem 0 .35rem}.pkb-doc-body p{margin:.35rem 0}.pkb-doc-body ul{margin:.35rem 0;padding-left:1.2rem}'
    + '.pkb-doc-body table{width:100%;border-collapse:collapse;font-size:.92rem}.pkb-doc-body td,.pkb-doc-body th{border:1px solid #ffffff33;padding:.25rem;vertical-align:top}'
    + '.pkb-doc-close{position:absolute;top:.25rem;right:.35rem;z-index:2;width:2.5rem;height:2.5rem;border-radius:50%;border:.15rem solid var(--gold-2);background:rgba(20,8,48,.9);color:#ffcf4a;font:900 1.45rem/1 var(--font);cursor:pointer}'
    + '.pkb-doc-ok{align-self:center;min-width:9rem}'
    + '.pkb-doc-body .pkb-doc-hit{outline:.15rem solid #ffcf4a;outline-offset:.15rem;border-radius:.35rem}'
    + '.pkbgate-lead{margin:.4rem 0 .8rem;font-size:1.25rem;line-height:1.45}'
    + '.pkbgate-list{list-style:none;margin:0 0 .9rem;padding:0;display:flex;flex-direction:column;gap:.45rem;font-size:1.12rem}'
    + '.pkbgate-list li{display:flex;align-items:center;gap:.55rem}'
    + '.pkbgate-age{display:inline-flex;align-items:center;justify-content:center;min-width:3.2rem;padding:.1rem .5rem;border-radius:.6rem;'
    + 'background:linear-gradient(180deg,#4a2a86,#2a1554);border:.15rem solid var(--gold-2);font:900 1.05rem var(--font);color:#ffcf4a}'
    + '.pkbgate-legal{font-size:.98rem;opacity:.8;line-height:1.4;margin:0 0 1rem}'
    + '.pkbgate-links{display:flex;flex-wrap:wrap;gap:.6rem;justify-content:center}'
    + '.pkbgate-about .key-row b{color:#ffcf4a}'
    + '.pkbgate-about .btn{margin-top:.55rem;width:100%}'
    /* Низкий экран: убираем лишние отступы, чтобы кнопки оставались доступны. */
    + '@media (max-height:560px){.pkbgate .modal{padding-top:2.25rem;padding-bottom:.75rem;gap:.35rem}'
    + '.pkbgate-lead{font-size:1rem;line-height:1.3;margin:.15rem 0 .45rem}.pkbgate-list{font-size:1rem;gap:.25rem;margin-bottom:.5rem}'
    + '.pkbgate-legal{font-size:.86rem;line-height:1.3;margin-bottom:.55rem}.pkbgate .modal-buttons{gap:.4rem}.pkbgate-links{gap:.4rem}}'
    + '@media (max-height:400px){.pkbgate .modal{padding-top:1.9rem;padding-left:.8rem;padding-right:.8rem}'
    + '.pkbgate-lead{font-size:.9rem}.pkbgate-list{font-size:.92rem}.pkbgate-legal{font-size:.78rem}'
    + '.pkbgate .btn-lg{min-height:40px}.pkbgate .btn-sm{min-height:38px}}';

function style() {
    if ($('pkb-gate-style')) return;
    var st = document.createElement('style');
    st.id = 'pkb-gate-style';
    st.textContent = CSS;
    document.head.appendChild(st);
}

/* ---- экран приветствия ---- */
function gate() {
    var d = document.createElement('div');
    d.id = 'pkb-gate';
    d.className = 'overlay pkbgate';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML =
        '<div class="panel modal">' +
            '<h2 class="ribbon"><span>' + T('gate.title') + '</span></h2>' +
            '<p class="pkbgate-lead">' + T('gate.lead') + '</p>' +
            '<ul class="pkbgate-list">' +
                '<li><span class="pkbgate-age">0+</span><span>' + T('gate.age') + '</span></li>' +
            '</ul>' +
            '<p class="pkbgate-legal">' + T('gate.legal') + '</p>' +
            '<div class="modal-buttons">' +
                '<button class="btn btn-gold btn-lg" id="pkb-gate-play" type="button">' + T('gate.play') + '</button>' +
                '<div class="pkbgate-links">' +
                    '<button class="btn btn-teal btn-sm" id="pkb-gate-privacy" type="button">' + T('gate.privacy') + '</button>' +
                    '<button class="btn btn-dark btn-sm" id="pkb-gate-support" type="button">' + T('gate.support') + '</button>' +
                '</div>' +
            '</div>' +
        '</div>';
    document.body.appendChild(d);

    $('pkb-gate-play').addEventListener('click', function () {
        remember();
        d.classList.remove('active');
        try { Sound.unlock(); Sound.click(); } catch (e) {}
    });
    $('pkb-gate-privacy').addEventListener('click', function () { showDoc(); });
    $('pkb-gate-support').addEventListener('click', function () { showDoc(true); });
    return d;
}

/* ---- карточка «О игре» в настройках ---- */
function aboutCard() {
    var grid = document.querySelector('#settings-screen .settings-grid');
    if (!grid || $('pkb-about-privacy')) return;
    var card = document.createElement('div');
    card.className = 'panel set-card pkbgate-about';
    card.innerHTML =
        '<h3><span data-i18n="set.about">' + T('set.about') + '</span></h3>' +
        '<div class="key-row"><span>' + T('set.version') + '</span><b>' + (window.GD && GD.VERSION ? GD.VERSION : '') + '</b></div>' +
        '<div class="key-row"><span>' + T('set.age') + '</span><b>0+</b></div>' +
        '<button class="btn btn-teal btn-sm" id="pkb-about-privacy" type="button">' + T('set.privacy') + '</button>' +
        '<button class="btn btn-dark btn-sm" id="pkb-about-support" type="button">' + T('set.support') + '</button>';
    grid.appendChild(card);
    $('pkb-about-privacy').addEventListener('click', function () { showDoc(); });
    $('pkb-about-support').addEventListener('click', function () { showDoc(true); });
}

function start() {
    style();
    var g = gate();
    if (!agreed()) g.classList.add('active');
    aboutCard();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();

})();
