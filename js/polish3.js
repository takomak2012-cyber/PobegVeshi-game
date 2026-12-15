/* Пикабу: мебель на заднем плане комнат и усиленные эффекты. Физику и уровни не меняет. */
(function () {
var R = window.Render, G = window.Game;
function box(c, x, y, w, h, col, r) {
    c.fillStyle = col; c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r || 6); else c.rect(x, y, w, h);
    c.fill();
}
var D = 'rgba(52,24,70,.62)', L = 'rgba(255,214,150,.30)', E = 'rgba(30,10,48,.45)';
var ITEMS = [
 function (c, x) { /* окно с луной */
    box(c, x, 90, 130, 150, D, 60); box(c, x + 10, 100, 110, 130, 'rgba(80,110,190,.55)', 52);
    c.fillStyle = 'rgba(255,245,200,.85)'; c.beginPath(); c.arc(x + 85, 140, 18, 0, 6.283); c.fill();
    box(c, x + 61, 100, 8, 130, D, 2); box(c, x + 10, 170, 110, 8, D, 2); box(c, x - 14, 84, 26, 170, E, 12); box(c, x + 118, 84, 26, 170, E, 12); },
 function (c, x) { /* шкаф с книгами */
    box(c, x, 150, 120, 230, D);
    for (var s = 0; s < 4; s++) { box(c, x + 8, 162 + s * 50, 104, 40, E, 3);
        for (var b = 0; b < 8; b++) box(c, x + 12 + b * 12, 172 + s * 50 + (b * 7 + s * 5) % 11, 9, 28 - (b * 7 + s * 5) % 11, b % 3 ? 'rgba(190,120,150,.45)' : L, 2); } },
 function (c, x) { /* картины и торшер */
    box(c, x, 130, 74, 92, D); box(c, x + 8, 138, 58, 76, L, 3); box(c, x + 88, 160, 60, 50, D); box(c, x + 95, 167, 46, 36, L, 3);
    box(c, x + 182, 190, 7, 190, D, 3); c.fillStyle = 'rgba(255,205,120,.55)'; c.beginPath();
    c.moveTo(x + 165, 160); c.lineTo(x + 206, 160); c.lineTo(x + 222, 200); c.lineTo(x + 149, 200); c.fill(); },
 function (c, x) { /* комод с часами */
    box(c, x, 265, 170, 115, D);
    for (var i = 0; i < 2; i++) { box(c, x + 10, 277 + i * 34, 150, 26, E, 4); box(c, x + 74, 287 + i * 34, 22, 6, L, 3); }
    box(c, x + 55, 205, 60, 60, D, 30); box(c, x + 63, 213, 44, 44, L, 22); box(c, x + 83, 220, 4, 17, E, 2); box(c, x + 85, 233, 14, 4, E, 2); }
];
if (R && R.drawBackground) {
    var base = R.drawBackground, STEP = 310;
    R.drawBackground = function (c, g, lv) {
        base.apply(this, arguments);
        if (!lv.tut) return; /* в остальных комнатах мебель уже есть */
        var off = g.scrollX * 0.3, i = Math.floor(off / STEP) - 1, x;
        c.save();
        for (; (x = i * STEP - off) < g.W + 40; i++) ITEMS[((i % 4) + 4) % 4](c, x + 40);
        c.restore();
    };
}
if (G && G.coinFx) {
    var coin = G.coinFx;
    G.coinFx = function (x, y) { coin.apply(this, arguments); if (!this.lowFx2) this.burst(x, y, 6, '#ffe27a'); };
}
if (G && G.onJump) {
    var jump = G.onJump;
    G.onJump = function () { jump.apply(this, arguments); var p = this.player; if (!this.lowFx2) this.burst(p.x, p.y - 6, 5, '#fff2d0'); };
}
})();
