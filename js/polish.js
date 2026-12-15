/* Пикабу: косметика меню, отклик интерфейса и мягкий звук. Игровую логику не меняет. */
(function () {
'use strict';
var st = document.createElement('style');
st.textContent =
 /* Меню: крупные кнопки-плитки на нормальной высоте. */
 '@media (min-height:520px){#menu-screen .btn-row{display:grid;grid-template-columns:repeat(3,1fr);gap:.45rem}#menu-screen .logo{max-height:22vh;object-fit:contain;margin-top:7vh}' +
 '#menu-screen .btn-row .btn{flex-direction:column;justify-content:center;gap:.2rem;width:auto;height:auto;min-height:3.7rem;padding:.4rem .2rem;font-size:.95rem}' +
 '#menu-screen .btn-row .ic-slot{width:1.9rem;height:1.9rem}#menu-screen .btn-row .ic-slot>*{width:100%;height:100%}}' +
 '#menu-screen .btn-row .btn{--c1:var(--purple-1);--c2:var(--purple-2);--c3:var(--purple-3);--edge:#1a0c5a;--txt:#fff;text-shadow:0 .1rem 0 rgba(0,0,0,.4)}' +
 '.btn{transition:transform .12s,filter .12s;touch-action:manipulation}.btn:active{transform:scale(.95)}@media (hover:hover){.btn:hover{filter:brightness(1.12)}}' +
 '.screen.active{animation:vkin .22s ease-out}.overlay.active .modal{animation:vkpop .25s cubic-bezier(.2,1.4,.4,1)}' +
 '#play-btn{animation:vkpulse 2.4s ease-in-out infinite}' +
 '@keyframes vkin{from{opacity:0}}@keyframes vkpop{from{opacity:0;transform:scale(.88)}}' +
 '@keyframes vkpulse{50%{box-shadow:0 0 1.6rem rgba(255,207,74,.75)}}' +
 '@media (prefers-reduced-motion:reduce){.screen.active,.overlay.active .modal,#play-btn{animation:none}}' +
 /* Заголовок подэкрана больше не уезжает вправо, если справа нет счётчика. */
 '.topbar{position:relative}.topbar .ribbon{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;max-width:calc(100% - 9rem);text-align:center}' +
 '.topbar .chip{position:relative;z-index:2;margin-left:auto}.topbar [data-back]{position:relative;z-index:2}' +
 /* Название мира остаётся под шапкой, даже когда список прокручен к текущему уровню. */
 '#levels-screen .world-title{position:sticky;top:0;z-index:3;background:linear-gradient(180deg,rgba(26,12,54,.98) 60%,rgba(26,12,54,0));padding-top:.15rem}' +
 /* Наборы скинов: на телефоне не прячем в горизонтальную прокрутку, а переносим. */
 '@media (max-width:900px),(max-height:560px){.skin-sets{flex-wrap:wrap;overflow:visible}.skin-sets .set{flex:1 1 calc(50% - 8px);min-width:0;max-width:none}}' +
 '@media (min-width:700px) and (max-width:1100px),(min-width:700px) and (max-height:560px){.skin-sets .set{flex:1 1 calc(33.333% - 8px)}}' +
 '@media (max-height:560px){#levels-screen .scroll{padding-top:2rem}}' +
 /* Катсцена: убираем ощущение пустого чёрного экрана, сохраняя читаемый текст. */
 '.cut{background:radial-gradient(ellipse at 50% 35%,#3a1a78 0%,#1b083a 48%,#060110 100%)}' +
 '.cut-card{width:min(64rem,94vw);max-width:64rem;padding:2.2rem 2.4rem 2.8rem;border-radius:2rem;background:linear-gradient(180deg,rgba(58,30,108,.42),rgba(18,6,40,.18));border:1px solid rgba(255,207,74,.20);box-shadow:inset 0 0 4rem rgba(120,70,200,.14),0 1.5rem 4rem rgba(0,0,0,.35);z-index:0}' +
 '.cut-card::before{content:"";position:absolute;inset:-3rem;z-index:-1;pointer-events:none;background:radial-gradient(circle at 18% 30%,rgba(255,207,74,.16),transparent 38%),radial-gradient(circle at 82% 72%,rgba(125,251,228,.12),transparent 42%);filter:blur(1.4rem)}' +
 '#cut-hero{filter:drop-shadow(0 1rem 1.4rem rgba(0,0,0,.55))}' +
 '.cut-bubble{min-height:10rem}.cut-skip{top:.55rem;right:1rem}' +
 '@media (max-height:460px){.cut-card{padding:1rem 1.2rem 1.6rem;gap:1rem}.cut-bubble{min-height:0;padding:1rem 1.2rem 1.7rem}.cut-bubble p{font-size:1.3rem}#cut-hero{width:min(13rem,30vw)}.cut-skip{top:.35rem}}';
document.head.appendChild(st);

var S = window.Sound;
if (!S) return;
/* Мягкий двухтоновый щелчок вместо одиночного писка. */
S.click = function () {
    this._note(620, 0.07, 'sine', 0.09, 0, null, { slideTo: 880 });
    this._note(1240, 0.06, 'sine', 0.03, 0.025);
};
/* Срезаем резкие верха у эффектов. */
var unlock = S.unlock;
S.unlock = function () {
    var r = unlock.apply(this, arguments);
    if (!this._soft && this.ctx && this.sfxBus && this.master) {
        var f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 5200;
        this.sfxBus.disconnect(); this.sfxBus.connect(f); f.connect(this.master);
        this._soft = true;
    }
    return r;
};
})();
