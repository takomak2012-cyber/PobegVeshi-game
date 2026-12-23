/* ============================================================================
   НАБОРЫ СКИНОВ И ПЯТЬ ОСОБЫХ СКИНОВ (слой данных, грузится сразу после data.js)

   Зачем отдельный файл: skins в data.js лежат в одной огромной строке, любая
   правка там рискованна. Здесь только дополнение — порядок скинов в гардеробе
   не меняется: старые скины остаются первыми, новые идут в конец.

   Важно: в браузере GD — это window.GD. В node-проверках data.js кладёт объект
   в window.GD, а глобальной GD нет, поэтому берём объект явно.
   ============================================================================ */
(function () {
    var G = (typeof window !== 'undefined' && window.GD) ? window.GD
        : (typeof GD !== 'undefined' ? GD : null);
    if (!G || !G.skins) return;

    /* --- НАБОРЫ ------------------------------------------------------------
       Набор закрывается, когда открыты ВСЕ его скины. Каждый закрытый набор
       даёт +5% монет за уровень (считается в Game.onLevelComplete).
       Проценты складываются: 5 наборов = +25%. */
    G.skinSets = [
        {
            id: 'origins', name: 'Истоки', name_en: 'Origins',
            desc: 'С чего всё начиналось.', desc_en: 'Where it all began.',
            skins: ['default', 'electric', 'toxic'], pct: 5
        },
        {
            id: 'elements', name: 'Стихии', name_en: 'Elements',
            desc: 'Огонь, лёд и мороз.', desc_en: 'Fire, ice and frost.',
            skins: ['fire', 'ice', 'frost'], pct: 5
        },
        {
            id: 'spirits', name: 'Духи', name_en: 'Spirits',
            desc: 'Те, кто живёт по ту сторону.', desc_en: 'Those who live on the other side.',
            skins: ['ghost', 'phantom', 'shadow'], pct: 5
        },
        {
            id: 'sky', name: 'Небо и звёзды', name_en: 'Sky and Stars',
            desc: 'Свет, гроза и лунная пыль.', desc_en: 'Light, storm and moon dust.',
            skins: ['neon', 'cyber', 'cosmic', 'lunar'], pct: 5
        },
        {
            id: 'legends', name: 'Легенды', name_en: 'Legends',
            desc: 'То, что стало мифом.', desc_en: 'The ones who became myth.',
            skins: ['dragon', 'royal', 'legend'], pct: 5
        }
    ];

    /* --- ПЯТЬ ОСОБЫХ СКИНОВ ------------------------------------------------
       Условия намеренно тяжёлые: это не «ещё пара скинов», а цель на потом.
       У каждого свой материал (mat) и своя частица (fx) — их рисуют hand.js
       и render.js, поэтому скин видно сразу, а не только в магазине.

       В 1.46 условия переписаны. Прежние (sets 5, perfect 20/40, clean 15)
       для ветерана выполнялись уже имевшимся прогрессом:
         - наборы собраны из СТАРЫХ скинов, поэтому «Сияющий» открывался сам;
         - «3 звезды» начислялись за 20-26% монет (в счёт идут бонусы скина
           «+N монет за монету», сундука и реликвии), и 20-40 таких уровней
           набирались за пару вечеров;
         - «чистый уровень» обнулялся при перезапуске, то есть достаточно
           было дойти до конца с последней попытки.
       Теперь все условия требуют НОВОГО контента 1.45 — лесов (миры 5 и 6,
       sid 61..80) — и считаются честно:
         forestLevels — сколько лесных уровней пройдено;
         forestClean  — сколько из них пройдено без единой смерти: так же,
                        как у достижения «Без единой царапины» (в забеге,
                        который дошёл до конца, игрок не умер). */
    /* --- СЕЗОННЫЕ СКИНЫ ----------------------------------------------------
       Открываются для покупки только в новогоднее окно (1 декабря – 14 января)
       или при vsh_fest=1 — так же, как зимние уровни в newyear.js. Купленные
       скины остаются навсегда и видны в гардеробе вне сезона.
       Цена — в монетах (totalCoins), списывается в ui.js при покупке. */
    G.nySeason = function () {
        try { if (localStorage.getItem('vsh_fest') === '1') return true; } catch (e) { }
        var d = new Date();
        return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14);
    };

    var EXTRA = [
        {
            id: 'ny_santa', name: 'Дед Мороз', name_en: 'Santa Glove',
            rarity: 'legendary', season: 'ny',
            desc: 'Красная шуба, белая опушка и мешок подарков. Борода — на пальцах.',
            desc_en: 'Red coat, white trim and a sack of gifts. The beard is on the fingers.',
            unlock: { type: 'buy', val: 900 },
            bonus: { coin: 20 },
            base: '#d32f2f', light: '#ff8a80', dark: '#8e1010', outline: '#3a0505',
            nail: '#ffffff', glow: '#ffd24a', trail: '#ffffff',
            mat: 'skin', acc: 'santa', fx: 'snow',
            cuff: { a: '#ffffff', b: '#d8d8e8', link: '#ffd24a', kind: 'shirt' }
        },
        {
            id: 'ny_snowman', name: 'Снеговик', name_en: 'Snowman',
            rarity: 'epic', season: 'ny',
            desc: 'Слеплен из первого снега. Морковка прилагается.',
            desc_en: 'Made of the first snow. Carrot included.',
            unlock: { type: 'buy', val: 700 },
            bonus: { coin: 15 },
            base: '#f2f7ff', light: '#ffffff', dark: '#b9c8e8', outline: '#24304a',
            nail: '#ff9a3a', glow: '#bfe4ff', trail: '#ffffff',
            mat: 'frost', acc: 'none', fx: 'snow',
            cuff: { a: '#ffffff', b: '#c8d6f0', link: '#7dffd8', kind: 'shirt' }
        },
        {
            id: 'ny_tree', name: 'Ёлочка', name_en: 'New Year Tree',
            rarity: 'epic', season: 'ny',
            desc: 'Зелёная, колючая и вся в огоньках. Звезда на макушке.',
            desc_en: 'Green, prickly and covered in lights. A star on top.',
            unlock: { type: 'buy', val: 700 },
            bonus: { coin: 15, spring: 4 },
            base: '#1f8a4c', light: '#6fe39a', dark: '#0c4a28', outline: '#04200f',
            nail: '#ffd24a', glow: '#7dff9a', trail: '#ffd24a',
            mat: 'scales', acc: 'ny_star', fx: 'star',
            cuff: { a: '#8e1010', b: '#5a0808', link: '#ffd24a', kind: 'shirt' }
        },
        {
            id: 'ny_gift', name: 'Подарок', name_en: 'Gift Box',
            rarity: 'legendary', season: 'ny',
            desc: 'Завёрнут в бумагу и перевязан лентой. Внутри — ещё одна перчатка.',
            desc_en: 'Wrapped in paper and tied with a ribbon. Inside — another glove.',
            unlock: { type: 'buy', val: 900 },
            bonus: { coin: 20, chest: 2 },
            base: '#c62828', light: '#ff6b6b', dark: '#7f1010', outline: '#2a0505',
            nail: '#ffd24a', glow: '#ffd24a', trail: '#7dff9a',
            mat: 'metal', acc: 'none', fx: 'spark',
            cuff: { a: '#1f8a4c', b: '#0c4a28', link: '#ffd24a', kind: 'shirt' }
        },
        {
            id: 'hero', name: 'Супергеройский', name_en: 'Superhero',
            rarity: 'legendary',
            desc: 'Плащ развевается за спиной. Плащ не летит — он позирует.',
            desc_en: 'A cape streams behind. The cape does not fly — it poses.',
            unlock: { type: 'forestLevels', val: 10 },
            base: '#2f6bff', light: '#7aa8ff', dark: '#123a9e', outline: '#06143a',
            nail: '#ffe14d', glow: '#ffd24a', trail: '#ff4d6a',
            mat: 'hero', acc: 'none', fx: 'hero',
            cuff: { a: '#e8394a', b: '#8f1630', link: '#ffe14d', kind: 'shirt' },
            cape: { a: '#e8394a', b: '#8f1630', inner: '#ffd24a' },
            bonus: { coin: 25, inv: 0.5, spring: 4 }
        },
        {
            id: 'megapixel', name: 'Суперпиксельный', name_en: 'Superpixel',
            rarity: 'mythic',
            desc: 'Собран из крупных пикселей. Каждый пиксель — отдельный герой.',
            desc_en: 'Built from chunky pixels. Every pixel is its own hero.',
            unlock: { type: 'forestClean', val: 4 },
            base: '#7dfbff', light: '#ffffff', dark: '#1a4fd6', outline: '#08123a',
            nail: '#ffe14d', glow: '#5ad8ff', trail: '#ff6df5',
            mat: 'megapixel', acc: 'none', fx: 'pixel',
            cuff: { a: '#1a4fd6', b: '#0b1f6b', link: '#7dfbff', kind: 'shirt' },
            bonus: { coin: 35, chest: 4, dash: 20 }
        },
        {
            id: 'smoke', name: 'Дымный', name_en: 'Smoky',
            rarity: 'legendary',
            desc: 'Оставляет шлейф дыма. Дым помнит каждый прыжок.',
            desc_en: 'Leaves a trail of smoke. The smoke remembers every jump.',
            unlock: { type: 'endless', val: 2500 },
            base: '#5a5a6e', light: '#9aa0b4', dark: '#242434', outline: '#0b0b12',
            nail: '#c8ccda', glow: '#8f97ad', trail: '#aab0c4',
            mat: 'smoke', acc: 'none', fx: 'trail',
            cuff: { a: '#3a3a4a', b: '#1c1c26', link: '#8f97ad', kind: 'wisp' },
            bonus: { coin: 30, magnet: 80, orb: 8 }
        },
        {
            id: 'aurora', name: 'Сияющий', name_en: 'Aurora',
            rarity: 'mythic',
            desc: 'Светится всеми цветами сразу. Носит нимб без спроса.',
            desc_en: 'Glows in every color at once. Wears a halo uninvited.',
            unlock: { type: 'forestClean', val: 6 },
            base: '#3affc8', light: '#c8fff2', dark: '#0d6b8a', outline: '#052030',
            nail: '#ffffff', glow: '#7dffd8', trail: '#b06bff',
            mat: 'aurora', acc: 'halo', fx: 'star',
            cuff: { a: '#0d6b8a', b: '#05303f', link: '#7dffd8', kind: 'shirt' },
            bonus: { coin: 40, orb: 10, magnet: 90, inv: 1 }
        },
        {
            id: 'chrono', name: 'Хроно', name_en: 'Chrono',
            rarity: 'mythic',
            desc: 'Идёт сквозь время. Секунды отстают от него.',
            desc_en: 'Walks through time. The seconds lag behind.',
            unlock: { type: 'endless', val: 3000 },
            base: '#c9a227', light: '#ffe9a0', dark: '#5a3d0b', outline: '#1a1206',
            nail: '#ffffff', glow: '#ffd24a', trail: '#7dfbff',
            mat: 'chrono', acc: 'none', fx: 'time',
            cuff: { a: '#5a3d0b', b: '#2b1c04', link: '#7dfbff', kind: 'shirt' },
            bonus: { coin: 40, dash: 25, inv: 0.7, spring: 8 }
        }
    ];

    /* не дублируем, если файл случайно подключён дважды */
    for (var i = 0; i < EXTRA.length; i++) {
        var id = EXTRA[i].id, exists = false;
        for (var j = 0; j < G.skins.length; j++) if (G.skins[j].id === id) { exists = true; break; }
        if (!exists) G.skins.push(EXTRA[i]);
    }
})();
