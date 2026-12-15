/* Пикабу: поля вокруг игры, значки меню на телефоне, шапка мира в списке уровней. */
(function () {
var st = document.createElement('style');
st.textContent =
 'html,body{background:#12062c url(assets/img/menu-bg.webp) center/cover no-repeat}' +
 '#game-canvas{box-shadow:0 0 2.5rem rgba(0,0,0,.7)}' +
 '@media (max-height:519px){#menu-screen .btn-row .ic-slot{width:1.55rem;height:1.55rem;flex:none}#menu-screen .btn-row .ic-slot>*{width:100%;height:100%}}' +
 '#levels-screen .world-title{background:#1c0e3a;padding:.4rem 0;margin-top:0}';
document.head.appendChild(st);
})();
/* Приглушаем засветку фона комнаты: рисуется до объектов, поэтому персонаж и монеты контрастнее. */
(function () {
var R = window.Render;
if (!R || !R.drawBackground) return;
var base = R.drawBackground;
R.drawBackground = function (c) {
    base.apply(this, arguments);
    c.save(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.fillStyle = 'rgba(48,18,84,0.3)'; c.fillRect(-200, -200, 3000, 2000); c.restore();
};
})();
