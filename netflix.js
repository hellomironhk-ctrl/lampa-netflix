/*!
 * Netflix Desktop Theme для Lampa  v1.1.0
 * ---------------------------------------------------------------
 * Тема в стиле Netflix, адаптированная под ПК (мышь + клавиатура):
 *   - чёрный фон + красные акценты #e50914
 *   - компактный десктопный масштаб (анти-ТВ)
 *   - левая вертикальная рейка с иконками (разворачивается по наведению / фокусу)
 *   - Hero-блок сверху на главной (обновляется по фокусу карточки)
 *   - компактные карточки с hover/focus-эффектом и бейджами
 *   - [1.1] догрузка карточек горизонтальных рядов до правого края (+ запас)
 *   - [1.1] блок «Комментарии» на странице фильма: тёмные карточки, скрытие пустой плитки «+»
 *
 * Чистый JS, без зависимостей (используются только jQuery и API самой Lampa).
 * Совместим с плагином «логотип вместо названия» на странице фильма:
 * на странице `full` мы НЕ трогаем заголовок, логотип и плашки рейтингов.
 *
 * Подключение: Настройки → Расширения → Добавить плагин → URL этого файла.
 * Диагностика: в консоли браузера выполните  NetflixTheme.dump()
 *
 * ---------------------------------------------------------------
 * КАК УСТРОЕНА ДОГРУЗКА РЯДОВ (по исходникам Lampa, interaction/items/line):
 *   - Line при создании рисует только params.items.view карточек (7 штук);
 *   - дальше Items.onScroll() добавляет ещё порцию, но только когда Scroll вызовет onScroll
 *     (при движении фокуса). На ПК Platform.screen('tv') === true (desktop() его не сбрасывает),
 *     поэтому порция = (round(active/view)+1)*view+1, а не «все сразу»;
 *   - наш плагин ловит Lampa.Listener 'line' (create/visible/toggle), запоминает экземпляр
 *     линии и сам досоздаёт карточки штатным способом (line.emit('createAndAppend') в новых
 *     сборках / line.append() в старых), пока ширина содержимого < ширина ряда * запас.
 *   - затем вызывается штатный scroll.onScroll() (кнопка «Ещё», Layer.visible) — Lampa
 *     продолжает работать как обычно.
 */
(function () {
    'use strict';

    // Защита от двойной загрузки и от запуска вне Lampa
    if (window.netflix_theme_plugin) return;
    if (typeof window.Lampa === 'undefined' || typeof window.$ === 'undefined') return;
    window.netflix_theme_plugin = true;

    var VERSION = '1.1.0';
    var STYLE_ID = 'nf-theme-style';

    /* =============================================================
     * 1. КОНФИГУРАЦИЯ И СЕЛЕКТОРЫ
     *    Если в вашей сборке Lampa классы отличаются — правьте только тут.
     * ============================================================= */
    var SEL = {
        wrap:        '.wrap',
        wrapLeft:    '.wrap__left',
        wrapContent: '.wrap__content',
        head:        '.head',
        menu:        '.menu',
        menuList:    '.menu .menu__list',
        menuItem:    '.menu__item',
        activity:    '.activity',
        activityBody:'.activity__body',
        line:        '.items-line',
        lineTitle:   '.items-line__title',
        scroll:      '.items-line .scroll',
        card:        '.card',
        cardView:    '.card__view',
        cardVote:    '.card__vote',
        cardQuality: '.card__quality',
        searchBtn:   '.open--search',
        review:      '.full-review',
        reviewAdd:   '.full-review-add'
    };

    // Экраны (component), на которых показывается Hero-блок
    var HERO_COMPONENTS = ['main', 'category'];

    // Значения настроек по умолчанию
    var DEF = {
        nf_enabled:      true,     // тема целиком
        nf_desktop:      true,     // десктопный масштаб
        nf_scale:        'normal', // compact | normal | large
        nf_rail:         true,     // левая рейка
        nf_hero:         true,     // Hero-блок
        nf_hero_logo:    true,     // логотип (TMDB) вместо текста в Hero
        nf_fill:         true,     // догрузка карточек до правого края ряда
        nf_fill_reserve: '1.5',    // запас: во сколько раз «шире экрана» держим карточки
        nf_comments:     true,     // тёмное оформление комментариев
        nf_comm_add:     'hide'    // плитка «+ комментарий»: hide | auto | style | native
    };

    // Пресеты масштаба: размер шрифта (всё в Lampa в em) и ширина постера
    var SCALES = {
        compact: { fs: 13,   card: 136 },
        normal:  { fs: 14.5, card: 156 },
        large:   { fs: 16,   card: 176 }
    };

    var MAX_ROW_CARDS = 60; // защита: больше этого числа карточек в одном ряду не создаём

    /* =============================================================
     * 2. УТИЛИТЫ
     * ============================================================= */
    function noop() {}

    // Чтение булевой настройки (Lampa хранит trigger как true/'true')
    function bool(key) {
        var v = Lampa.Storage.get(key, DEF[key]);
        if (v === undefined || v === null || v === '') return DEF[key];
        return v === true || v === 'true';
    }
    function str(key) {
        var v = Lampa.Storage.get(key, DEF[key]);
        return (v === undefined || v === null || v === '') ? DEF[key] : String(v);
    }
    function esc(s) {
        return $('<div>').text(s == null ? '' : String(s)).html();
    }
    function getJSON(url, ok, fail) {
        fail = fail || noop;
        try {
            if (window.fetch) {
                fetch(url).then(function (r) { return r.json(); }).then(ok).catch(fail);
            } else {
                $.getJSON(url).done(ok).fail(fail);
            }
        } catch (e) { fail(e); }
    }
    // Ссылка на TMDB API через штатный метод Lampa (подставит ключ/прокси)
    function tmdbApi(path) {
        try { if (Lampa.TMDB && Lampa.TMDB.api) return Lampa.TMDB.api(path); } catch (e) {}
        return null;
    }
    // Ссылка на картинку TMDB
    function tmdbImg(size, file) {
        if (!file) return '';
        var p = 't/p/' + size + file;
        try { if (Lampa.TMDB && Lampa.TMDB.image) return Lampa.TMDB.image(p); } catch (e) {}
        return 'https://image.tmdb.org/t/p/' + size + file;
    }
    function mediaType(d) {
        if (d.media_type === 'tv' || d.media_type === 'movie') return d.media_type;
        return (d.name && !d.title) || d.number_of_seasons || d.first_air_date ? 'tv' : 'movie';
    }
    function fmtVotes(n) {
        n = parseInt(n, 10) || 0;
        if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
        return String(n);
    }
    function layerVisible(el) {
        try { if (Lampa.Layer && Lampa.Layer.visible) Lampa.Layer.visible(el); } catch (e) {}
    }

    /* =============================================================
     * 3. CSS (модульно: каждый блок включается классом на <body>)
     *    @T = body.nf-on                  (тема включена)
     *    @D = body.nf-on.nf-desktop       (десктопный масштаб)
     *    @R = body.nf-on.nf-rail          (левая рейка)
     *    @H = body.nf-on.nf-hero-on       (Hero-блок)
     *    @C = body.nf-on.nf-comm          (оформление комментариев)
     * ============================================================= */
    var CSS = [
        /* ---------- Переменные ---------- */
        ':root{--nf-red:#e50914;--nf-bg:#0a0a0a;--nf-muted:#9a9a9a;--nf-rail:64px;--nf-rail-open:220px;',
        '--nf-gutter:28px;--nf-hero-h:clamp(250px,37vh,400px);--nf-fs:14.5px;--nf-card-w:156px}',

        /* ---------- A. Цвета и фон ---------- */
        '@T{background:#0a0a0a!important;color:#fff}',
        '@T .wrap{background:none!important}',
        '@T .background{background:#0a0a0a!important}',
        '@T[data-nf-comp="main"] .background,@T[data-nf-comp="category"] .background{opacity:0!important}',
        '@T ::selection{background:var(--nf-red);color:#fff}',
        '@T .settings__content,@T .selectbox__content,@T .modal__content,@T .settings-input__content,@T .settings-input__links{background:#141414!important}',
        '@T .settings-folder.focus,@T .settings-param.focus,@T .selectbox-item.focus,@T .simple-button.focus,',
        '@T .settings-param-title.focus,@T .navigation-tabs__button.focus,@T .torrent-item.focus,@T .online.focus,@T .full-person.focus{',
        'background:var(--nf-red)!important;color:#fff!important;border-radius:6px}',
        '@T .settings-param__value,@T .settings-param__descr{color:var(--nf-muted)}',

        /* ---------- B. Десктопная плотность (анти-ТВ) ---------- */
        // Lampa задаёт font-size у body через JS (inline), поэтому !important
        '@D,html:has(@D){font-size:var(--nf-fs)!important}',
        '@D .head{padding-top:.4em!important;padding-bottom:.4em!important;background:transparent!important}',
        '@D .head__action{padding:.35em!important}',
        '@D .head__title{font-size:1.05em!important;opacity:.85}',
        '@D .head__action.focus,@D .head__action:hover{background:var(--nf-red)!important;color:#fff!important}',

        /* ---------- C. Ряды и карточки ---------- */
        '@D .items-line{padding-bottom:.5em!important;margin-bottom:0!important}',
        '@D .items-line__head{padding:0 var(--nf-gutter)!important;margin-bottom:.4em!important}',
        '@D .items-line__title{font-size:1.3em!important;font-weight:700!important;color:#e5e5e5;letter-spacing:.2px}',
        '@D .items-line__more{font-size:.8em!important;padding:.3em .9em!important;border-radius:999px!important;background:rgba(255,255,255,.1)!important;color:#ddd!important}',
        '@D .items-line__more.focus{background:var(--nf-red)!important;color:#fff!important}',
        '@D .items-line__body .scroll__content{padding:10px var(--nf-gutter) 14px!important}',
        // Размер карточки (кроме широких/коллекций/мелких)
        '@D .items-line .card:not(.card--collection):not(.card--wide):not(.card--small){',
        'width:calc(var(--nf-card-w) + 12px)!important;margin:0 0 .5em!important;padding:0 6px!important;box-sizing:border-box}',
        '@D .card__view{border-radius:6px;transition:transform .18s ease,box-shadow .18s ease}',
        '@D .card__img{border-radius:6px;object-fit:cover}',
        '@D .card__title{font-size:.82em!important;color:#cfcfcf;margin-top:.45em!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '@D .card__age{font-size:.75em!important;color:var(--nf-muted)!important}',
        // Hover / focus: рамка + лёгкий масштаб
        '@D .card.focus .card__view,@D .card:hover .card__view{transform:scale(1.07);z-index:5;box-shadow:0 12px 32px rgba(0,0,0,.85)}',
        '@D .card.focus .card__view::after{top:-2px!important;left:-2px!important;right:-2px!important;bottom:-2px!important;border:2px solid #fff!important;border-radius:8px!important}',
        '@D .card.focus .card__title{color:#fff}',
        // Бейджи: оценка, качество, тип
        '@D .card__vote{top:.45em!important;right:.45em!important;bottom:auto!important;left:auto!important;background:rgba(0,0,0,.72)!important;',
        'color:#fff!important;border-radius:4px!important;font-size:.72em!important;font-weight:700;padding:.2em .45em!important}',
        '@D .card__vote::before{content:"★ ";color:#f5c518}',
        '@D .card__quality{left:.45em!important;bottom:.45em!important;right:auto!important;top:auto!important;background:none!important;padding:0!important;margin:0!important;color:#fff}',
        '@D .card__quality div{background:var(--nf-red)!important;color:#fff!important;border-radius:3px!important;padding:.15em .45em!important;font-size:.7em!important;font-weight:700;text-transform:uppercase}',
        '@D .card__quality:not(:has(div)){background:var(--nf-red)!important;padding:.15em .45em!important;border-radius:3px;font-size:.7em;font-weight:700}',
        '@D .card__type{top:.45em!important;left:.45em!important;right:auto!important;bottom:auto!important;background:rgba(0,0,0,.72)!important;color:#fff!important;border-radius:4px!important;font-size:.68em!important;padding:.2em .45em!important}',

        /* ---------- C2. Догрузка рядов: без «прыжков» ---------- */
        // Браузерный scroll-anchoring мог бы сдвинуть scrollLeft при добавлении карточек справа
        '@T .scroll,@T .scroll__content,@T .scroll__body{overflow-anchor:none}',
        '@keyframes nf-pop{from{opacity:0}to{opacity:1}}',
        '.nf-fill-new{animation:nf-pop .35s ease both}',

        /* ---------- D. Левая рейка ---------- */
        '@R .wrap__left{position:fixed!important;left:0!important;top:0!important;bottom:0!important;height:100%!important;width:var(--nf-rail)!important;',
        'transform:none!important;opacity:1!important;visibility:visible!important;display:block!important;z-index:60;background:#000!important;',
        'border-right:1px solid rgba(255,255,255,.06);overflow:hidden;transition:width .22s ease,box-shadow .22s ease}',
        '@R .wrap__left:hover,@R.menu--open .wrap__left,@R .wrap__left:has(.focus){width:var(--nf-rail-open)!important;box-shadow:24px 0 48px rgba(0,0,0,.75)}',
        // Контент сдвигается вправо на ширину рейки (рейка разворачивается поверх него)
        '@R .wrap__content{position:fixed!important;left:var(--nf-rail)!important;right:0!important;top:0!important;bottom:0!important;',
        'width:auto!important;height:auto!important;margin:0!important;padding-left:0!important;transform:none!important}',
        '@R.nf-head-out .head{padding-left:var(--nf-rail)!important}',
        '@R .head__menu-icon{display:none!important}',
        '@R .wrap__left .menu{position:static!important;width:100%!important;height:100%!important;padding:0!important;margin:0!important;background:none!important;',
        'transform:none!important;display:flex;flex-direction:column;justify-content:flex-start;justify-content:safe center;overflow:hidden auto;scrollbar-width:none}',
        '@R .menu__case{margin:0!important;padding:0!important;width:100%}',
        '@R .menu__list{margin:0!important;padding:0!important;list-style:none}',
        '@R .menu__split{height:10px!important;margin:0!important;opacity:0!important}',
        '@R .menu__item{display:flex!important;align-items:center;gap:16px;position:relative;height:44px;margin:2px 8px!important;padding:0 0 0 12px!important;',
        'border-radius:8px!important;color:#b3b3b3!important;background:none!important;white-space:nowrap;overflow:hidden;cursor:pointer}',
        '@R .menu__ico{flex:0 0 24px;width:24px!important;height:24px!important;margin:0!important;display:flex;align-items:center;justify-content:center}',
        '@R .menu__ico svg{width:24px!important;height:24px!important}',
        '@R .menu__text{opacity:0;font-size:.95em!important;font-weight:500;padding:0!important;margin:0!important;transition:opacity .15s ease}',
        '@R .wrap__left:hover .menu__text,@R.menu--open .menu__text,@R .wrap__left:has(.focus) .menu__text{opacity:1}',
        '@R .menu__item:hover,@R .menu__item.focus{background:rgba(255,255,255,.14)!important;color:#fff!important}',
        // Активный раздел: белая иконка + красная линия под ней (как на референсе)
        '@R .menu__item.active,@R .menu__item.nf-active{color:#fff!important}',
        '@R .menu__item.active::after,@R .menu__item.nf-active::after{content:"";position:absolute;left:12px;bottom:3px;width:24px;height:3px;border-radius:2px;background:var(--nf-red)}',
        'body:not(.nf-rail) .nf-search,body:not(.nf-on) .nf-search{display:none!important}',

        /* ---------- E. Hero-блок ---------- */
        '.nf-hero{display:none}',
        '@H .nf-hero-act .activity__body{position:relative!important;height:var(--nf-body-h,calc(100vh - 56px))!important}',
        '@H .nf-hero-act .activity__body>:not(.nf-hero){position:absolute!important;left:0!important;right:0!important;top:var(--nf-hero-h)!important;bottom:0!important;height:auto!important}',
        '@H .nf-hero-act .nf-hero{display:block;position:absolute;left:0;right:0;top:0;height:var(--nf-hero-h);overflow:hidden;z-index:1;background:#0a0a0a;pointer-events:none}',
        '.nf-hero__bg{position:absolute;top:0;right:0;bottom:0;width:70%}',
        '.nf-hero__img{position:absolute;inset:0;background-size:cover;background-position:center 20%;opacity:0;transition:opacity .6s ease}',
        '.nf-hero__img.on{opacity:1}',
        '.nf-hero__shade{position:absolute;inset:0;background:',
        'linear-gradient(90deg,#0a0a0a 0%,#0a0a0a 26%,rgba(10,10,10,.88) 38%,rgba(10,10,10,.4) 60%,rgba(10,10,10,0) 85%),',
        'linear-gradient(0deg,#0a0a0a 0%,rgba(10,10,10,0) 40%)}',
        '.nf-hero__info{position:absolute;left:var(--nf-gutter);bottom:1.4em;width:min(46%,580px);display:flex;flex-direction:column;gap:.55em}',
        '.nf-hero__kicker{display:flex;align-items:center;gap:.6em;font-size:.78em;letter-spacing:.35em;font-weight:600;color:#d0d0d0;text-transform:uppercase}',
        '.nf-hero__kicker i{display:inline-block;width:.35em;height:1.3em;background:var(--nf-red);border-radius:1px}',
        '.nf-hero__title{font-size:2.6em;line-height:1.05;font-weight:800;color:#fff;letter-spacing:-.5px;text-shadow:0 2px 14px rgba(0,0,0,.6);',
        'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
        '.nf-hero__logo{display:none;max-width:85%;max-height:6.2em;object-fit:contain;object-position:left bottom;filter:drop-shadow(0 2px 12px rgba(0,0,0,.6))}',
        '.nf-hero.has-logo .nf-hero__logo{display:block}',
        '.nf-hero.has-logo .nf-hero__title{display:none}',
        '.nf-hero__meta{display:flex;align-items:center;flex-wrap:wrap;gap:.9em;font-size:.95em;color:#e5e5e5}',
        '.nf-hero__tmdb{display:inline-flex;align-items:center;gap:.45em;font-weight:700}',
        '.nf-hero__tmdb b{background:#f5c518;color:#000;border-radius:3px;padding:.05em .4em;font-size:.8em;font-weight:900}',
        '.nf-hero__votes{color:var(--nf-red);font-weight:700}',
        '.nf-hero__votes span{color:#fff;font-weight:500}',
        '.nf-hero__desc{font-size:.92em;line-height:1.45;color:#d2d2d2;max-width:38em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
        '@media (max-height:820px){.nf-hero__desc{-webkit-line-clamp:2}.nf-hero__title{font-size:2.2em}}',
        '.nf-hero__btns{display:flex;gap:.8em;margin-top:.3em;pointer-events:auto}',
        '.nf-btn{display:inline-flex;align-items:center;gap:.5em;height:2.6em;padding:0 1.5em;border:0;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;transition:transform .15s,background .15s,box-shadow .15s}',
        '.nf-btn svg{width:1.1em;height:1.1em;fill:currentColor}',
        '.nf-btn--play{background:var(--nf-red);color:#fff}',
        '.nf-btn--play:hover{background:#f6121d;transform:scale(1.04)}',
        '.nf-btn--sec{background:rgba(220,220,220,.88);color:#111}',
        '.nf-btn--sec:hover{background:#fff;transform:scale(1.04)}',
        '.nf-btn:focus-visible{outline:2px solid #fff;outline-offset:2px}',

        /* ---------- F. Страница фильма/сериала (только кнопки, заголовок/логотип/рейтинги НЕ трогаем) ---------- */
        '@T .full-start__button,@T .full-start-new__buttons .full-start__button{background:rgba(255,255,255,.14)!important;color:#fff!important;border-radius:6px!important}',
        '@T .full-start__button.view--online,@T .full-start__button.button--play{background:var(--nf-red)!important;color:#fff!important}',
        '@T .full-start__button.focus{background:#fff!important;color:#000!important}',

        /* ---------- G. Комментарии на странице фильма ---------- */
        // Карточка комментария (штатный стиль: полупрозрачный чёрный, на фокусе белый с чёрным текстом)
        '@C .items-line .full-review,@C .full-review{background:rgba(20,20,20,.82)!important;border:1px solid rgba(255,255,255,.07);border-radius:10px!important;',
        'padding:1em 1.15em!important;color:#e5e5e5;box-sizing:border-box;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);',
        'transition:background .15s ease,border-color .15s ease,box-shadow .15s ease,transform .15s ease}',
        // Ширина карточки не зависит от «em» (на странице фильма шрифт может отличаться от главной)
        '@C .items-line .full-review{min-width:clamp(250px,16vw,320px);max-width:clamp(300px,21vw,400px)}',
        '@C .full-review__text{font-size:.98em!important;line-height:1.45!important;color:#dedede;margin-bottom:.9em!important;',
        '-webkit-line-clamp:3;line-clamp:3}',
        '@C .full-review__footer{font-size:.95em!important;padding-top:.75em;border-top:1px solid rgba(255,255,255,.07)}',
        '@C .full-review__user{margin-right:1em!important;min-width:0}',
        '@C .full-review__user-icon{width:1.9em!important;height:1.9em!important;margin-right:.7em!important;flex:0 0 auto;border:1px solid rgba(255,255,255,.14);border-radius:50%;overflow:hidden;box-sizing:border-box}',
        '@C .full-review__user-img{width:100%;height:100%;object-fit:cover;display:block}',
        '@C .full-review__user-email{color:#b8b8b8;max-width:8em!important;font-size:.92em}',
        '@C .full-review__like{color:#b8b8b8}',
        '@C .full-review__like-icon{margin-right:.5em!important}',
        '@C .full-review__like-icon svg{width:1em!important;height:1.1em!important}',
        '@C .full-review:hover{border-color:rgba(255,255,255,.18)}',
        '@C .full-review.focus{background:rgba(38,38,38,.97)!important;color:#fff!important;border-color:var(--nf-red);',
        'box-shadow:0 0 0 2px var(--nf-red),0 12px 28px rgba(0,0,0,.65);transform:translateY(-2px)}',
        '@C .full-review.focus .full-review__text{color:#fff}',
        '@C .full-review.focus .full-review__user-email,@C .full-review.focus .full-review__like{color:#fff}',
        '@C .full-review.bad--comment{opacity:.55}',
        // Плитка «+ комментарий» (.full-review-add): скрыть / оформить
        'body.nf-on.nf-comm-add-hide .full-review-add,.nf-hide-add{display:none!important}',
        'body.nf-on.nf-comm-add-style .full-review-add{display:flex;align-items:center;justify-content:center;width:clamp(100px,7vw,140px)!important;min-height:0;',
        'border:1.5px dashed rgba(255,255,255,.3)!important;border-radius:10px!important;background:rgba(255,255,255,.04);transition:border-color .15s,background .15s}',
        'body.nf-on.nf-comm-add-style .full-review-add::before{content:"+";position:static;display:block;width:auto;height:auto;margin:0;background:none;',
        'font-size:2.6em;font-weight:200;line-height:1;color:#fff;opacity:.75}',
        'body.nf-on.nf-comm-add-style .full-review-add.focus{border-color:var(--nf-red)!important;background:rgba(229,9,20,.14)}',
        'body.nf-on.nf-comm-add-style .full-review-add.focus::after{left:-3px!important;top:-3px!important;right:-3px!important;bottom:-3px!important;',
        'border:2px solid var(--nf-red)!important;border-radius:12px!important}'
    ].join('\n')
        .split('@T').join('body.nf-on')
        .split('@D').join('body.nf-on.nf-desktop')
        .split('@R').join('body.nf-on.nf-rail')
        .split('@H').join('body.nf-on.nf-hero-on')
        .split('@C').join('body.nf-on.nf-comm');

    function injectCss() {
        if (document.getElementById(STYLE_ID)) return;
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    /* =============================================================
     * 4. ПРИМЕНЕНИЕ НАСТРОЕК (классы на <body> + CSS-переменные)
     * ============================================================= */
    function apply() {
        var on = bool('nf_enabled');
        var sc = SCALES[str('nf_scale')] || SCALES.normal;
        var root = document.documentElement.style;
        root.setProperty('--nf-fs', sc.fs + 'px');
        root.setProperty('--nf-card-w', sc.card + 'px');

        var addMode = str('nf_comm_add');
        $('body')
            .toggleClass('nf-on', on)
            .toggleClass('nf-desktop', on && bool('nf_desktop'))
            .toggleClass('nf-rail', on && bool('nf_rail'))
            .toggleClass('nf-hero-on', on && bool('nf_hero'))
            .toggleClass('nf-comm', on && bool('nf_comments'))
            .toggleClass('nf-comm-add-hide', on && addMode === 'hide')
            .toggleClass('nf-comm-add-style', on && addMode === 'style');

        // Режим плитки мог смениться — переоценим её заново
        $(SEL.reviewAdd).each(function () { this._nfEmpty = undefined; });

        // Пусть Lampa пересчитает размеры своих слоёв
        setTimeout(function () {
            try { window.dispatchEvent(new Event('resize')); } catch (e) {}
            try { if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(); } catch (e) {}
            sync();
            markLinesDirty();
            sweepLines();
            syncAddTiles();
        }, 60);
    }

    /* =============================================================
     * 5. НАСТРОЙКИ (Lampa.SettingsApi)
     * ============================================================= */
    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';

    function registerSettings() {
        if (!Lampa.SettingsApi) return;
        Lampa.SettingsApi.addComponent({ component: 'netflix_theme', name: 'Netflix тема', icon: ICON });

        function trig(name, title, descr) {
            Lampa.SettingsApi.addParam({
                component: 'netflix_theme',
                param: { name: name, type: 'trigger', default: DEF[name] },
                field: { name: title, description: descr },
                onChange: function () { setTimeout(apply, 30); }
            });
        }
        function select(name, title, descr, values) {
            Lampa.SettingsApi.addParam({
                component: 'netflix_theme',
                param: { name: name, type: 'select', default: DEF[name], values: values },
                field: { name: title, description: descr },
                onChange: function () { setTimeout(apply, 30); }
            });
        }

        trig('nf_enabled',   'Включить тему',             'Чёрный фон, красные акценты, стиль Netflix');
        trig('nf_desktop',   'Десктопный масштаб',        'Уменьшает шрифты, отступы и карточки (анти-ТВ)');
        select('nf_scale',   'Плотность интерфейса',      'Размер шрифта и постеров при десктопном масштабе',
            { compact: 'Компактный', normal: 'Обычный', large: 'Крупный' });
        trig('nf_rail',      'Левая рейка с иконками',    'Компактная панель слева, разворачивается при наведении');
        trig('nf_hero',      'Hero-блок на главной',      'Крупный баннер выбранного тайтла над рядами');
        trig('nf_hero_logo', 'Логотип в Hero-блоке',      'Подгружать логотип тайтла из TMDB вместо текста');
        trig('nf_fill',      'Догружать ряды до края',    'Добавляет карточки в горизонтальные ряды, пока не заполнится вся ширина экрана');
        select('nf_fill_reserve', 'Запас карточек справа', 'Сколько «экранов» карточек держать в ряду заранее',
            { '1.25': 'Минимальный', '1.5': 'Обычный', '2.2': 'Большой' });
        trig('nf_comments',  'Оформление комментариев',   'Тёмные карточки комментариев на странице фильма');
        select('nf_comm_add', 'Плитка «+ комментарий»',   'Пунктирная плитка слева в блоке «Комментарии»',
            { hide: 'Скрыть', auto: 'Скрыть, если пустая', style: 'Оформить (свой «+»)', native: 'Как в Lampa' });

        Lampa.SettingsApi.addParam({
            component: 'netflix_theme',
            param: { name: 'nf_diag', type: 'button' },
            field: { name: 'Диагностика селекторов', description: 'Выводит в консоль (F12), какие элементы найдены' },
            onChange: function () {
                var r = dump();
                var miss = Object.keys(SEL).filter(function (k) { return !r[k]; });
                Lampa.Noty.show(miss.length ? 'Не найдены: ' + miss.join(', ') : 'Все селекторы найдены');
            }
        });
    }

    /* =============================================================
     * 6. ЛЕВАЯ РЕЙКА: кнопка поиска, активный пункт, определение шапки
     * ============================================================= */
    var SEARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

    function openSearch() {
        try {
            if (Lampa.Search && Lampa.Search.open) return Lampa.Search.open();
        } catch (e) {}
        $(SEL.searchBtn).first().trigger('hover:enter').trigger('click');
    }

    function ensureRail() {
        var $list = $(SEL.menuList).first();
        if (!$list.length || $list.find('.nf-search').length) return;
        var $li = $('<li class="menu__item selector nf-search"><div class="menu__ico">' + SEARCH_SVG +
            '</div><div class="menu__text">Поиск</div></li>');
        var last = 0;
        function go() {
            var now = Date.now();
            if (now - last < 350) return; // защита от двойного срабатывания click + hover:enter
            last = now;
            openSearch();
        }
        $li.on('hover:enter', go).on('click', go);
        $list.prepend($li);
    }

    // Запоминаем нажатый пункт меню (запасной вариант, если у сборки нет .active)
    function bindMenuActive() {
        $(document).on('hover:enter click', SEL.menuItem, function () {
            var $it = $(this);
            if ($it.hasClass('nf-search')) return;
            $(SEL.menuItem).removeClass('nf-active');
            $it.addClass('nf-active');
        });
    }

    function fixMenuActive() {
        // Если Lampa сама проставляет .active — наш запасной класс не нужен
        if ($(SEL.menuItem + '.active').length) $(SEL.menuItem).removeClass('nf-active');
        else if (!$(SEL.menuItem + '.nf-active').length) {
            $(SEL.menuItem).not('.nf-search').first().addClass('nf-active');
        }
    }

    // Шапка внутри .wrap__content или снаружи? От этого зависит отступ слева
    function detectHead() {
        var inside = $(SEL.head).closest(SEL.wrapContent).length > 0;
        $('body').toggleClass('nf-head-out', !inside);
    }

    /* =============================================================
     * 7. HERO-БЛОК
     * ============================================================= */
    var PLAY_SVG = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>';
    var logoCache = {};

    function buildHero() {
        var $h = $(
            '<div class="nf-hero">' +
                '<div class="nf-hero__bg"><div class="nf-hero__img"></div><div class="nf-hero__img"></div></div>' +
                '<div class="nf-hero__shade"></div>' +
                '<div class="nf-hero__info">' +
                    '<div class="nf-hero__kicker"><i></i><span></span></div>' +
                    '<div class="nf-hero__title"></div>' +
                    '<img class="nf-hero__logo" alt="">' +
                    '<div class="nf-hero__meta"></div>' +
                    '<div class="nf-hero__desc"></div>' +
                    '<div class="nf-hero__btns">' +
                        '<button type="button" class="nf-btn nf-btn--play">' + PLAY_SVG + '<span>Смотреть</span></button>' +
                        '<button type="button" class="nf-btn nf-btn--sec"><span>Трейлер</span></button>' +
                    '</div>' +
                '</div>' +
            '</div>'
        );
        $h.find('.nf-btn--play').on('click', function () { openCard($h.data('card')); });
        $h.find('.nf-btn--sec').on('click', function () { playTrailer($h.data('card')); });
        return $h;
    }

    // Открыть стандартную карточку (страницу full)
    function openCard(d) {
        if (!d) return;
        Lampa.Activity.push({
            url: '',
            component: 'full',
            id: d.id,
            method: mediaType(d),
            card: d,
            source: d.source || 'tmdb'
        });
    }

    // Трейлер: берём ролик с TMDB и запускаем штатным плеером/YouTube-обёрткой
    function playTrailer(d) {
        if (!d) return;
        var type = mediaType(d);
        var lang = Lampa.Storage.get('language', 'ru');

        function pick(res) {
            var list = (res && res.results) || [];
            var yt = list.filter(function (v) { return v.site === 'YouTube'; });
            return yt.filter(function (v) { return v.type === 'Trailer'; })[0] || yt[0];
        }
        function run(v) {
            try {
                if (Lampa.YouTube && Lampa.YouTube.play) return Lampa.YouTube.play(v.key);
                Lampa.Player.play({ title: d.title || d.name, url: 'https://www.youtube.com/watch?v=' + v.key });
            } catch (e) { window.open('https://www.youtube.com/watch?v=' + v.key, '_blank'); }
        }

        var u1 = tmdbApi(type + '/' + d.id + '/videos?language=' + lang);
        if (!u1) return Lampa.Noty.show('TMDB API недоступен');
        getJSON(u1, function (r) {
            var v = pick(r);
            if (v) return run(v);
            var u2 = tmdbApi(type + '/' + d.id + '/videos?language=en');
            getJSON(u2, function (r2) {
                var v2 = pick(r2);
                v2 ? run(v2) : Lampa.Noty.show('Трейлер не найден');
            }, function () { Lampa.Noty.show('Трейлер не найден'); });
        });
    }

    // Подгрузка логотипа тайтла (только для Hero; страницы full мы не касаемся)
    function loadLogo($h, d, key) {
        if (!bool('nf_hero_logo')) return;
        var type = mediaType(d);
        var ck = type + ':' + d.id;

        function show(url) {
            if ($h.data('key') !== key || !url) return;
            var img = new Image();
            img.onload = function () {
                if ($h.data('key') !== key) return;
                $h.find('.nf-hero__logo').attr('src', url);
                $h.addClass('has-logo');
            };
            img.src = url;
        }

        if (logoCache[ck] !== undefined) return show(logoCache[ck]);

        var lang = Lampa.Storage.get('language', 'ru');
        var url = tmdbApi(type + '/' + d.id + '/images?include_image_language=' + lang + ',en,null');
        if (!url) return;
        getJSON(url, function (r) {
            var logos = ((r && r.logos) || []).filter(function (l) { return l.file_path && !/\.svg$/i.test(l.file_path); });
            var best = logos.filter(function (l) { return l.iso_639_1 === lang; })[0] ||
                       logos.filter(function (l) { return l.iso_639_1 === 'en'; })[0] || logos[0];
            logoCache[ck] = best ? tmdbImg('w500', best.file_path) : '';
            show(logoCache[ck]);
        }, function () { logoCache[ck] = ''; });
    }

    // Заполнить Hero данными тайтла
    function setHero($h, d) {
        if (!$h || !$h.length || !d) return;
        var key = mediaType(d) + ':' + d.id;
        if ($h.data('key') === key) return;
        $h.data('key', key).data('card', d);

        var type = mediaType(d);
        var title = d.title || d.name || d.original_title || d.original_name || '';
        var year = String(d.release_date || d.first_air_date || '').slice(0, 4);
        var vote = parseFloat(d.vote_average) || 0;

        $h.removeClass('has-logo');
        $h.find('.nf-hero__logo').removeAttr('src');
        $h.find('.nf-hero__kicker span').text(type === 'tv' ? 'Сериал' : 'Фильм');
        $h.find('.nf-hero__title').text(title);

        var meta = '';
        if (vote > 0) meta += '<span class="nf-hero__tmdb"><b>TMDB</b>' + vote.toFixed(1) + '</span>';
        if (year) meta += '<span>' + esc(year) + '</span>';
        if (d.vote_count) meta += '<span class="nf-hero__votes">' + fmtVotes(d.vote_count) + '+ <span>оценок</span></span>';
        $h.find('.nf-hero__meta').html(meta);
        $h.find('.nf-hero__desc').text(d.overview || '');

        // Фон: кроссфейд между двумя слоями
        var bg = tmdbImg('w1280', d.backdrop_path || d.poster_path);
        if (bg) {
            var img = new Image();
            img.onload = function () {
                if ($h.data('key') !== key) return;
                var $layers = $h.find('.nf-hero__img');
                var $next = $layers.not('.on').first();
                $next.css('background-image', 'url("' + bg + '")').addClass('on');
                $layers.not($next).removeClass('on');
            };
            img.src = bg;
        }
        loadLogo($h, d, key);
    }

    /* =============================================================
     * 8. ДАННЫЕ КАРТОЧКИ ИЗ DOM
     *    Lampa кладёт объект тайтла на элемент карточки; в разных сборках — по-разному,
     *    поэтому проверяем несколько мест.
     * ============================================================= */
    function isMovie(o) {
        return o && typeof o === 'object' && o.id &&
            (o.title || o.name || o.original_title || o.original_name) && !o.known_for_department;
    }
    function cardData(el) {
        if (isMovie(el.card_data)) return el.card_data;
        try {
            var all = $.data(el);
            if (all) for (var k in all) if (isMovie(all[k])) return all[k];
        } catch (e) {}
        try {
            var keys = Object.keys(el);
            for (var i = 0; i < keys.length; i++) if (isMovie(el[keys[i]])) return el[keys[i]];
        } catch (e) {}
        return null;
    }

    /* =============================================================
     * 9. ДОГРУЗКА КАРТОЧЕК РЯДОВ ДО ПРАВОГО КРАЯ
     *
     *    Реестр линий наполняется из Lampa.Listener 'line' (там приходит сам экземпляр линии).
     *    Подписываемся СРАЗУ при загрузке файла, чтобы не пропустить ряды, созданные до 'app:ready'.
     * ============================================================= */
    var LINES = [];

    function findCtx(line) {
        for (var i = 0; i < LINES.length; i++) if (LINES[i].line === line) return LINES[i];
        return null;
    }

    function registerLine(e) {
        var line = e.line;
        var scroll = e.scroll || line.scroll;
        if (!scroll || typeof scroll.render !== 'function' || typeof scroll.body !== 'function') return null;
        var ctx = {
            line: line,
            scroll: scroll,
            data: e.data || line.data || {},
            items: e.items || line.items || [],
            // новая архитектура: Line extends Emit (есть line.emit и line.components)
            isNew: typeof line.emit === 'function' && Array.isArray(line.components),
            done: false, dead: false, q: 0,
            w: 0, cw: 0, target: 0, appended: 0
        };
        LINES.push(ctx);
        return ctx;
    }

    function onLine(e) {
        try {
            if (!e || !e.line) return;
            var ctx = findCtx(e.line);
            if (e.type === 'destroy') {
                if (ctx) { ctx.dead = true; LINES.splice(LINES.indexOf(ctx), 1); }
                return;
            }
            if (!ctx) ctx = registerLine(e);
            if (!ctx) return;
            // 'append' не слушаем: иначе рекурсия из-за наших же добавлений
            if (e.type === 'create' || e.type === 'visible' || e.type === 'toggle') queueFill(ctx);
        } catch (x) {}
    }

    // Какие результаты ещё не превращены в карточки
    function pendingOf(ctx) {
        var res = (ctx.data && ctx.data.results) || [];
        if (!res.length) return [];
        if (ctx.isNew) {
            var items = ctx.line.items || ctx.items || [];
            var n = items.length - (ctx.line.more ? 1 : 0); // плитка «Ещё» лежит в items последней
            return res.slice(Math.max(0, n));
        }
        return res.filter(function (r) { return !r.ready; });
    }

    function appendOne(ctx, el) {
        try {
            if (ctx.isNew) ctx.line.emit('createAndAppend', el);
            else if (typeof ctx.line.append === 'function') ctx.line.append(el);
        } catch (x) {}
    }

    // Ширина занятого карточками места (от левого края тела скролла до правого края последней карточки)
    function contentWidth(body) {
        var last = body.lastElementChild;
        if (!last || !last.offsetWidth) return -1;
        return last.getBoundingClientRect().right - body.getBoundingClientRect().left;
    }

    function snapshot(scrollEl, body) {
        return {
            left: scrollEl.scrollLeft,
            tr: body.style.webkitTransform || body.style.transform || ''
        };
    }

    // Возвращаем позицию ряда ровно туда, где она была (без анимации — иначе будет «подёргивание»)
    function restore(scrollEl, body, snap) {
        if (scrollEl.scrollLeft !== snap.left) scrollEl.scrollLeft = snap.left;
        var tr = body.style.webkitTransform || body.style.transform || '';
        if (tr !== snap.tr) {
            body.classList.add('notransition');
            body.style.webkitTransform = snap.tr;
            body.style.transform = snap.tr;
            setTimeout(function () { body.classList.remove('notransition'); }, 30);
        }
    }

    function reserveFactor() {
        var r = parseFloat(str('nf_fill_reserve'));
        return (r >= 1 && r <= 4) ? r : 1.5;
    }

    function fillLine(ctx) {
        if (!ctx || ctx.dead) return;
        if (!bool('nf_enabled') || !bool('nf_fill')) return;

        var scrollEl = ctx.scroll.render(true);
        var body = ctx.scroll.body(true);
        if (!scrollEl || !body) return;

        var rowW = scrollEl.getBoundingClientRect().width;
        if (!rowW) return; // ряд скрыт / ещё не в DOM — повторим из sweepLines()

        if (ctx.done && Math.abs(rowW - ctx.w) < 2) return; // уже заполнено для этой ширины

        var results = (ctx.data && ctx.data.results) || [];
        ctx.w = rowW;
        ctx.target = rowW * reserveFactor();

        if (!results.length) { ctx.done = true; return; }

        var snap = snapshot(scrollEl, body);
        var before = body.children.length;
        var added = 0;

        for (var pass = 0; pass < 6; pass++) {
            var pend = pendingOf(ctx);
            if (!pend.length || before + added >= MAX_ROW_CARDS) break;

            var cw = contentWidth(body);
            if (cw < 0) break; // нет размеров — не гадаем
            ctx.cw = cw;
            if (cw >= ctx.target) break;

            var cnt = body.children.length || 1;
            var avg = Math.max(60, cw / cnt);
            var need = Math.ceil((ctx.target - cw) / avg);
            var batch = Math.max(1, Math.min(need, 14, pend.length));

            var prevCount = body.children.length;
            for (var i = 0; i < batch; i++) appendOne(ctx, pend[i]);
            var grown = body.children.length - prevCount;
            added += Math.max(0, grown);
            if (grown <= 0) { ctx.done = true; break; } // append не сработал — не крутимся вечно
        }

        if (added > 0) {
            // Мягкое появление новых карточек
            var kids = body.children;
            var fresh = [];
            for (var k = before; k < kids.length; k++) { kids[k].classList.add('nf-fill-new'); fresh.push(kids[k]); }
            setTimeout(function () { fresh.forEach(function (n) { n.classList.remove('nf-fill-new'); }); }, 600);

            // Штатное продолжение Lampa: плитка «Ещё», регистрация карточек в Navigator, Layer.visible
            try { if (typeof ctx.scroll.onScroll === 'function') ctx.scroll.onScroll(0); } catch (x) {}
            layerVisible(scrollEl);
            restore(scrollEl, body, snap);
        }

        var cw2 = contentWidth(body);
        ctx.cw = cw2;
        ctx.appended = body.children.length;
        ctx.done = pendingOf(ctx).length === 0 || cw2 >= ctx.target;
    }

    function queueFill(ctx) {
        if (ctx.q) return;
        ctx.q = requestAnimationFrame(function () {
            ctx.q = 0;
            try { fillLine(ctx); } catch (x) {}
        });
        // Повторно через 350 мс: к этому моменту применены шрифты/CSS и закончились переходы
        setTimeout(function () { if (!ctx.dead) { try { fillLine(ctx); } catch (x) {} } }, 350);
    }

    function markLinesDirty() {
        LINES.forEach(function (c) { c.done = false; });
    }

    // Периодический проход: ряды, у которых не было ширины (скрыты), и смена ширины окна/рейки
    function sweepLines() {
        if (!LINES.length || !bool('nf_enabled') || !bool('nf_fill')) return;
        var vh = window.innerHeight;
        for (var i = 0; i < LINES.length; i++) {
            var ctx = LINES[i];
            if (ctx.dead) continue;
            var el = ctx.scroll.render(true);
            if (!el || !el.getBoundingClientRect) continue;
            var r = el.getBoundingClientRect();
            if (!r.width) continue;
            if (r.top > vh * 2.5 || r.bottom < -vh * 1.5) continue; // далеко от экрана
            if (!ctx.done || Math.abs(r.width - ctx.w) >= 2) {
                ctx.done = false;
                try { fillLine(ctx); } catch (x) {}
            }
        }
    }

    // Принудительная догрузка вручную: NetflixTheme.fill()
    function fillAll() {
        markLinesDirty();
        LINES.forEach(function (c) { try { fillLine(c); } catch (x) {} });
        return linesInfo();
    }

    function linesInfo() {
        return LINES.map(function (c) {
            var res = (c.data && c.data.results) || [];
            var el = c.scroll.render(true);
            return {
                title: String((c.data && c.data.title) || '').slice(0, 28),
                mode: c.isNew ? 'new' : 'old',
                results: res.length,
                cards: c.scroll.body(true).children.length,
                pending: pendingOf(c).length,
                rowW: Math.round(el.getBoundingClientRect().width),
                contentW: Math.round(c.cw),
                target: Math.round(c.target),
                done: c.done
            };
        });
    }

    /* =============================================================
     * 10. КОММЕНТАРИИ: плитка «+ комментарий» (.full-review-add)
     *
     *     Штатно это <div class="full-review-add selector"> с «+» через ::before (background: url(add.svg)).
     *     Если картинка не загрузилась, плитка пустая — но остаётся фокусируемой (.selector) и
     *     забирает первый фокус в ряду. Поэтому при скрытии мы снимаем .selector (и ставим .hide,
     *     который Controller.collectionFocus пропускает), а не просто display:none.
     * ============================================================= */
    function hideAdd(el) {
        if (el.classList.contains('nf-hide-add')) return;
        var wasFocused = el.classList.contains('focus');
        el.classList.add('nf-hide-add', 'hide');
        if (el.classList.contains('selector')) { el.classList.remove('selector'); el._nfSel = true; }
        el.classList.remove('focus');
        if (wasFocused) {
            // фокус сидел на скрытой плитке — отдаём первому видимому элементу ряда
            try {
                var sc = $(el).closest('.scroll')[0];
                if (sc) { Lampa.Controller.collectionSet(sc); Lampa.Controller.collectionFocus(false, sc); }
            } catch (x) {}
        }
    }

    function showAdd(el) {
        if (!el.classList.contains('nf-hide-add')) return;
        el.classList.remove('nf-hide-add', 'hide');
        if (el._nfSel) { el.classList.add('selector'); el._nfSel = false; }
    }

    // Пустая ли плитка: нет картинки в ::before или она не загрузилась, и нет текста
    function checkAddEmpty(el, cb) {
        if ($.trim(el.textContent || '') || el.querySelector('img,svg')) return cb(false);
        var bg = '';
        try { bg = getComputedStyle(el, '::before').backgroundImage; } catch (x) {}
        if (!bg || bg === 'none') return cb(true);
        var m = /url\((['"]?)(.*?)\1\)/.exec(bg);
        if (!m) return cb(false);
        var img = new Image();
        img.onload = function () { cb(false); };
        img.onerror = function () { cb(true); };
        img.src = m[2];
    }

    function syncAddTiles() {
        var mode = bool('nf_enabled') ? str('nf_comm_add') : 'native';
        $(SEL.reviewAdd).each(function () {
            var el = this;
            if (mode === 'hide') return hideAdd(el);
            if (mode === 'auto') {
                if (el._nfEmpty === undefined) {
                    el._nfEmpty = null; // проверка идёт
                    checkAddEmpty(el, function (empty) { el._nfEmpty = empty; syncAddTiles(); });
                } else if (el._nfEmpty === true) hideAdd(el);
                else if (el._nfEmpty === false) showAdd(el);
                return;
            }
            showAdd(el); // style | native
        });
    }

    /* =============================================================
     * 11. СИНХРОНИЗАЦИЯ С ТЕКУЩИМ ЭКРАНОМ
     * ============================================================= */
    function activeRender() {
        try {
            var act = Lampa.Activity.active();
            if (act && act.activity && act.activity.render) return { act: act, $r: act.activity.render() };
        } catch (e) {}
        return null;
    }

    // Высота области экрана под шапкой (нужна, чтобы Hero + ряды делили её корректно)
    function layoutAct($a) {
        var $body = $a.find(SEL.activityBody).first();
        if (!$body.length) return;
        var top = $body[0].getBoundingClientRect().top;
        $body[0].style.setProperty('--nf-body-h', Math.max(300, window.innerHeight - Math.max(0, top)) + 'px');
    }

    function sync() {
        var cur = activeRender();
        if (!cur) return;
        var comp = cur.act.component || '';
        document.body.setAttribute('data-nf-comp', comp);

        // Снимаем маркер с неактивных экранов
        $('.nf-hero-act').not(cur.$r).removeClass('nf-hero-act');

        var heroOn = bool('nf_enabled') && bool('nf_hero') && HERO_COMPONENTS.indexOf(comp) >= 0;
        var $a = cur.$r;
        if (!heroOn || !$a || !$a.length) { if ($a) $a.removeClass('nf-hero-act'); return; }
        if (!$a.find(SEL.line).length) return; // ряды ещё не загрузились

        var $body = $a.find(SEL.activityBody).first();
        if (!$body.length) $body = $a;

        var $hero = $body.children('.nf-hero');
        if (!$hero.length) { $hero = buildHero(); $body.prepend($hero); }

        $a.addClass('nf-hero-act');
        layoutAct($a);

        // Первичное заполнение: первая карточка первого ряда
        if (!$hero.data('key')) {
            var el = $a.find(SEL.line + ' ' + SEL.card).get(0);
            var d = el && cardData(el);
            if (d) setHero($hero, d);
        }
    }

    function tick() {
        ensureRail();
        fixMenuActive();
        detectHead();
        sync();
        sweepLines();
        syncAddTiles();
    }

    /* =============================================================
     * 12. СОБЫТИЯ: фокус карточек, горизонтальное колесо, горячая клавиша
     * ============================================================= */
    var focusTimer;

    function onCardFocus(el) {
        clearTimeout(focusTimer);
        focusTimer = setTimeout(function () {
            var $a = $(el).closest('.nf-hero-act');
            if (!$a.length) return;
            var d = cardData(el);
            if (d) setHero($a.find('.nf-hero').first(), d);
        }, 140);
    }

    function bindFocusObserver() {
        if (!window.MutationObserver) return;
        new MutationObserver(function (list) {
            if (!bool('nf_enabled') || !bool('nf_hero')) return;
            for (var i = 0; i < list.length; i++) {
                var t = list[i].target;
                if (t.classList && t.classList.contains('focus') && t.classList.contains('card')) {
                    onCardFocus(t);
                    break;
                }
            }
        }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    // Shift + колесо (или горизонтальное колесо/тачпад) над рядом — листаем ряд вбок
    function bindWheel() {
        var last = 0;
        document.addEventListener('wheel', function (e) {
            if (!bool('nf_enabled')) return;
            var horiz = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
            if (!horiz || !e.target || !e.target.closest || !e.target.closest(SEL.line)) return;
            e.preventDefault();
            e.stopPropagation();
            var now = Date.now();
            if (now - last < 90) return;
            last = now;
            var dir = (e.deltaX || e.deltaY) > 0 ? 'right' : 'left';
            try { Lampa.Controller.move(dir); }
            catch (x) { try { Lampa.Navigator.move(dir); } catch (y) {} }
        }, { passive: false, capture: true });
    }

    // Клавиша T — трейлер текущего Hero (не срабатывает при вводе текста)
    function bindHotkeys() {
        document.addEventListener('keydown', function (e) {
            var k = (e.key || '').toLowerCase();
            if (k !== 't' && k !== 'е') return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
            var cur = activeRender();
            if (!cur) return;
            var $h = cur.$r.find('.nf-hero').first();
            if ($h.length && $h.is(':visible')) playTrailer($h.data('card'));
        });
    }

    /* =============================================================
     * 13. ДИАГНОСТИКА
     * ============================================================= */
    function dump() {
        var res = {};
        Object.keys(SEL).forEach(function (k) { res[k] = $(SEL[k]).length; });
        var cur = activeRender();
        res._component = cur ? cur.act.component : null;
        res._hero = $('.nf-hero').length;
        res._bodyClasses = document.body.className;
        try { res._platformTv = Lampa.Platform.screen('tv'); res._platformDesktop = Lampa.Platform.desktop(); } catch (e) {}
        res._trackedLines = LINES.length;
        res._reviewAddHidden = $(SEL.reviewAdd + '.nf-hide-add').length;
        try {
            console.log('[NetflixTheme ' + VERSION + '] найдено элементов по селекторам:');
            console.table(res);
            if (LINES.length) { console.log('[NetflixTheme] ряды (items-line):'); console.table(linesInfo()); }
        } catch (e) {}
        return res;
    }

    /* =============================================================
     * 14. СТАРТ
     * ============================================================= */
    // Слушатель рядов ставим сразу — раньше 'app:ready', чтобы не пропустить уже созданные ряды
    try { Lampa.Listener.follow('line', onLine); } catch (e) {}

    function start() {
        injectCss();
        try { registerSettings(); } catch (e) { console.log('NetflixTheme', 'settings error', e); }
        apply();
        bindMenuActive();
        bindFocusObserver();
        bindWheel();
        bindHotkeys();

        // Смена экрана / открытие карточки фильма
        Lampa.Listener.follow('activity', function (e) {
            if (e.type === 'start' || e.type === 'archive' || e.type === 'create') setTimeout(tick, 80);
        });
        Lampa.Listener.follow('full', function (e) {
            // страницу фильма, заголовок и логотип не трогаем; только комментарии
            if (e.type === 'complite') setTimeout(sync, 50);
            if (e.type === 'complite' || e.type === 'build') {
                setTimeout(syncAddTiles, 0);
                setTimeout(syncAddTiles, 300);
            }
        });
        window.addEventListener('resize', function () {
            setTimeout(function () { markLinesDirty(); sync(); sweepLines(); }, 150);
        });

        setInterval(tick, 700); // страховка для асинхронной подгрузки рядов и меню
        tick();

        window.NetflixTheme = {
            version: VERSION,
            apply: apply,
            sync: sync,
            dump: dump,
            fill: fillAll,        // принудительно догрузить все ряды
            lines: linesInfo,     // таблица по рядам
            selectors: SEL,
            scales: SCALES
        };
        console.log('NetflixTheme', 'v' + VERSION + ' loaded');
    }

    if (window.appready) start();
    else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') start(); });
})();
