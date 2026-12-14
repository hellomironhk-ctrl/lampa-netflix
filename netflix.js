/*!
 * Netflix Desktop Theme для Lampa v1.1.0
 * ---------------------------------------------------------------
 * Тема в стиле Netflix, адаптированная под ПК (мышь + клавиатура):
 *   - чёрный фон + красные акценты #e50914
 *   - компактный десктопный масштаб (анти-ТВ)
 *   - левая вертикальная рейка с иконками (разворачивается по наведению / фокусу)
 *   - Hero-блок сверху на главной/категориях (обновляется по фокусу/наведению на карточку)
 *   - автодогрузка карточек в строку при уменьшенном десктопном масштабе
 *   - аккуратный тёмный стиль комментариев на странице фильма (без потери логотипа и рейтингов)
 *
 * Чистый JS, без зависимостей (используются только jQuery и API самой Lampa).
 * Подключение: Настройки → Расширения → Добавить плагин → URL этого файла.
 * Диагностика: в консоли браузера выполните NetflixTheme.dump()
 */
(function () {
    'use strict';

    if (window.netflix_theme_plugin) return;
    if (typeof window.Lampa === 'undefined' || typeof window.$ === 'undefined') return;
    window.netflix_theme_plugin = true;

    var VERSION = '1.1.0';
    var STYLE_ID = 'nf-theme-style';

    /* =============================================================
     * 1. КОНФИГУРАЦИЯ И СЕЛЕКТОРЫ
     * ============================================================= */
    var SEL = {
        wrap:          '.wrap',
        wrapLeft:      '.wrap__left',
        wrapContent:   '.wrap__content',
        head:          '.head',
        menu:          '.menu',
        menuList:      '.menu .menu__list',
        menuItem:      '.menu__item',
        activity:      '.activity',
        activityBody:  '.activity__body',
        line:          '.items-line',
        lineTitle:     '.items-line__title',
        lineBody:      '.items-line__body',
        scroll:        '.scroll',
        scrollContent: '.scroll__content',
        card:          '.card',
        cardView:      '.card__view',
        cardVote:      '.card__vote',
        cardQuality:   '.card__quality',
        searchBtn:     '.open--search',
        commentItem:   '.comments__item, .comment-item, .comments-item, .item-comment',
        commentBody:   '.comments__body, .comment__body, .comments-list, .comments'
    };

    var HERO_COMPONENTS = ['main', 'category'];

    var DEF = {
        nf_enabled:     true,
        nf_desktop:     true,
        nf_scale:       'normal', // compact | normal | large
        nf_rail:        true,
        nf_hero:        true,
        nf_hero_logo:   true,
        nf_fill_rows:   true,
        nf_clean_comms: true
    };

    var SCALES = {
        compact: { fs: 13,   card: 136 },
        normal:  { fs: 14.5, card: 156 },
        large:   { fs: 16,   card: 176 }
    };

    /* =============================================================
     * 2. УТИЛИТЫ
     * ============================================================= */
    function noop() {}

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

    function tmdbApi(path) {
        try { if (Lampa.TMDB && Lampa.TMDB.api) return Lampa.TMDB.api(path); } catch (e) {}
        return null;
    }

    function tmdbImg(size, file) {
        if (!file) return '';
        var p = 't/p/' + size + file;
        try { if (Lampa.TMDB && Lampa.TMDB.image) return Lampa.TMDB.image(p); } catch (e) {}
        return 'https://image.tmdb.org/t/p/' + size + file;
    }

    function mediaType(d) {
        if (!d) return 'movie';
        if (d.media_type === 'tv' || d.media_type === 'movie') return d.media_type;
        return (d.name && !d.title) || d.number_of_seasons || d.first_air_date ? 'tv' : 'movie';
    }

    function fmtVotes(n) {
        n = parseInt(n, 10) || 0;
        if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
        return String(n);
    }

    /* =============================================================
     * 3. CSS
     * ============================================================= */
    var CSS = [
        ':root{--nf-red:#e50914;--nf-bg:#0a0a0a;--nf-muted:#9a9a9a;--nf-rail:64px;--nf-rail-open:220px;',
        '--nf-gutter:28px;--nf-hero-h:clamp(250px,37vh,400px);--nf-fs:14.5px;--nf-card-w:156px}',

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

        '@D{font-size:var(--nf-fs)!important}',
        '@D .head{padding-top:.4em!important;padding-bottom:.4em!important;background:transparent!important}',
        '@D .head__action{padding:.35em!important}',
        '@D .head__title{font-size:1.05em!important;opacity:.85}',
        '@D .head__action.focus,@D .head__action:hover{background:var(--nf-red)!important;color:#fff!important}',

        '@D .items-line{padding-bottom:.5em!important;margin-bottom:0!important}',
        '@D .items-line__head{padding:0 var(--nf-gutter)!important;margin-bottom:.4em!important}',
        '@D .items-line__title{font-size:1.3em!important;font-weight:700!important;color:#e5e5e5;letter-spacing:.2px}',
        '@D .items-line__more{font-size:.8em!important;padding:.3em .9em!important;border-radius:999px!important;background:rgba(255,255,255,.1)!important;color:#ddd!important}',
        '@D .items-line__more.focus{background:var(--nf-red)!important;color:#fff!important}',
        '@D .items-line__body{width:100%!important;max-width:100%!important}',
        '@D .items-line__body .scroll,@D .items-line__body .scroll__body{width:100%!important;max-width:100%!important}',
        '@D .items-line__body .scroll__content{padding:10px var(--nf-gutter) 14px!important;min-width:100%!important;box-sizing:border-box}',
        '@D .items-line .card:not(.card--collection):not(.card--wide):not(.card--small){',
        'width:calc(var(--nf-card-w) + 12px)!important;flex:0 0 calc(var(--nf-card-w) + 12px)!important;margin:0 0 .5em!important;padding:0 6px!important;box-sizing:border-box}',
        '@D .card__view{border-radius:6px;transition:transform .18s ease,box-shadow .18s ease}',
        '@D .card__img{border-radius:6px;object-fit:cover}',
        '@D .card__title{font-size:.82em!important;color:#cfcfcf;margin-top:.45em!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '@D .card__age{font-size:.75em!important;color:var(--nf-muted)!important}',
        '@D .card.focus .card__view,@D .card:hover .card__view{transform:scale(1.07);z-index:5;box-shadow:0 12px 32px rgba(0,0,0,.85)}',
        '@D .card.focus .card__view::after{top:-2px!important;left:-2px!important;right:-2px!important;bottom:-2px!important;border:2px solid #fff!important;border-radius:8px!important}',
        '@D .card.focus .card__title{color:#fff}',
        '@D .card__vote{top:.45em!important;right:.45em!important;bottom:auto!important;left:auto!important;background:rgba(0,0,0,.72)!important;',
        'color:#fff!important;border-radius:4px!important;font-size:.72em!important;font-weight:700;padding:.2em .45em!important}',
        '@D .card__vote::before{content:"★ ";color:#f5c518}',
        '@D .card__quality{left:.45em!important;bottom:.45em!important;right:auto!important;top:auto!important;background:none!important;padding:0!important;margin:0!important;color:#fff}',
        '@D .card__quality div{background:var(--nf-red)!important;color:#fff!important;border-radius:3px!important;padding:.15em .45em!important;font-size:.7em!important;font-weight:700;text-transform:uppercase}',
        '@D .card__quality:not(:has(div)){background:var(--nf-red)!important;padding:.15em .45em!important;border-radius:3px;font-size:.7em;font-weight:700}',
        '@D .card__type{top:.45em!important;left:.45em!important;right:auto!important;bottom:auto!important;background:rgba(0,0,0,.72)!important;color:#fff!important;border-radius:4px!important;font-size:.68em!important;padding:.2em .45em!important}',

        '@R .wrap__left{position:fixed!important;left:0!important;top:0!important;bottom:0!important;height:100%!important;width:var(--nf-rail)!important;',
        'transform:none!important;opacity:1!important;visibility:visible!important;z-index:60;background:#000!important;',
        'border-right:1px solid rgba(255,255,255,.06);overflow:hidden;transition:width .22s ease,box-shadow .22s ease}',
        '@R .wrap__left:hover,@R.menu--open .wrap__left,@R .wrap__left:has(.focus){width:var(--nf-rail-open)!important;box-shadow:24px 0 48px rgba(0,0,0,.75)}',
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
        '@R .menu__item.active,@R .menu__item.nf-active{color:#fff!important}',
        '@R .menu__item.active::after,@R .menu__item.nf-active::after{content:"";position:absolute;left:12px;bottom:3px;width:24px;height:3px;border-radius:2px;background:var(--nf-red)}',
        'body:not(.nf-rail) .nf-search,body:not(.nf-on) .nf-search{display:none!important}',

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

        /* Страница фильма: только кнопки и блок комментариев (заголовок и плашки рейтингов не трогаем) */
        '@T .full-start__button,@T .full-start-new__buttons .full-start__button{background:rgba(255,255,255,.14)!important;color:#fff!important;border-radius:6px!important}',
        '@T .full-start__button.view--online,@T .full-start__button.button--play{background:var(--nf-red)!important;color:#fff!important}',
        '@T .full-start__button.focus{background:#fff!important;color:#000!important}',

        'body.nf-on.nf-clean-comms .nf-comm-empty{display:none!important}',
        'body.nf-on.nf-clean-comms .nf-comm-card{background:rgba(20,20,20,.9)!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:8px!important;color:#e5e5e5!important}',
        'body.nf-on.nf-clean-comms .nf-comm-card.focus,body.nf-on.nf-clean-comms .nf-comm-card:hover{border-color:rgba(229,9,20,.65)!important;background:#181818!important}'
    ].join('\n')
        .split('@T').join('body.nf-on')
        .split('@D').join('body.nf-on.nf-desktop')
        .split('@R').join('body.nf-on.nf-rail')
        .split('@H').join('body.nf-on.nf-hero-on');

    function injectCss() {
        if (document.getElementById(STYLE_ID)) return;
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    /* =============================================================
     * 4. ПРИМЕНЕНИЕ НАСТРОЕК
     * ============================================================= */
    function apply() {
        var on = bool('nf_enabled');
        var sc = SCALES[str('nf_scale')] || SCALES.normal;
        var root = document.documentElement.style;
        root.setProperty('--nf-fs', sc.fs + 'px');
        root.setProperty('--nf-card-w', sc.card + 'px');

        $('body')
            .toggleClass('nf-on', on)
            .toggleClass('nf-desktop', on && bool('nf_desktop'))
            .toggleClass('nf-rail', on && bool('nf_rail'))
            .toggleClass('nf-hero-on', on && bool('nf_hero'))
            .toggleClass('nf-fill-rows', on && bool('nf_fill_rows'))
            .toggleClass('nf-clean-comms', on && bool('nf_clean_comms'));

        setTimeout(function () {
            try { window.dispatchEvent(new Event('resize')); } catch (e) {}
            try { if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(); } catch (e) {}
            sync();
        }, 60);
    }

    /* =============================================================
     * 5. НАСТРОЙКИ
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

        trig('nf_enabled',     'Включить тему',             'Чёрный фон, красные акценты, стиль Netflix');
        trig('nf_desktop',     'Десктопный масштаб',        'Уменьшает шрифты, отступы и карточки (анти-ТВ)');

        Lampa.SettingsApi.addParam({
            component: 'netflix_theme',
            param: {
                name: 'nf_scale', type: 'select', default: DEF.nf_scale,
                values: { compact: 'Компактный', normal: 'Обычный', large: 'Крупный' }
            },
            field: { name: 'Плотность интерфейса', description: 'Размер шрифта и постеров при десктопном масштабе' },
            onChange: function () { setTimeout(apply, 30); }
        });

        trig('nf_rail',        'Левая рейка с иконками',    'Компактная панель слева, разворачивается при наведении');
        trig('nf_hero',        'Hero-блок на главной',      'Крупный баннер выбранного тайтла над рядами');
        trig('nf_hero_logo',   'Логотип в Hero-блоке',      'Подгружать логотип тайтла из TMDB вместо текста');
        trig('nf_fill_rows',   'Догрузка карточек в ряд',   'Подталкивает ряды, чтобы лента заполняла ширину экрана');
        trig('nf_clean_comms', 'Чистые комментарии',        'Скрывает пустые заглушки и стилизует карточки комментов');

        Lampa.SettingsApi.addParam({
            component: 'netflix_theme',
            param: { name: 'nf_diag', type: 'button' },
            field: { name: 'Диагностика селекторов', description: 'Выводит в консоль (F12), какие элементы найдены' },
            onChange: function () {
                var r = dump();
                var miss = Object.keys(r).filter(function (k) { return !r[k]; });
                Lampa.Noty.show(miss.length ? 'Не найдены: ' + miss.join(', ') : 'Все селекторы найдены');
            }
        });
    }

    /* =============================================================
     * 6. ЛЕВАЯ РЕЙКА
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
            if (now - last < 350) return;
            last = now;
            openSearch();
        }
        $li.on('hover:enter', go).on('click', go);
        $list.prepend($li);
    }

    function bindMenuActive() {
        $(document).on('hover:enter click', SEL.menuItem, function () {
            var $it = $(this);
            if ($it.hasClass('nf-search')) return;
            $(SEL.menuItem).removeClass('nf-active');
            $it.addClass('nf-active');
        });
    }

    function fixMenuActive() {
        if ($(SEL.menuItem + '.active').length) $(SEL.menuItem).removeClass('nf-active');
        else if (!$(SEL.menuItem + '.nf-active').length) {
            $(SEL.menuItem).not('.nf-search').first().addClass('nf-active');
        }
    }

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
     * ============================================================= */
    function isMovie(o) {
        return o && typeof o === 'object' && o.id &&
            (o.title || o.name || o.original_title || o.original_name) && !o.known_for_department;
    }

    function cardData(el) {
        if (!el) return null;
        if (isMovie(el.card_data)) return el.card_data;
        try {
            var jqDataCard = $(el).data('card');
            if (isMovie(jqDataCard)) return jqDataCard;
        } catch (e) {}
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

    function pickFirstCardData($a) {
        var found = null;
        $a.find(SEL.card).each(function () {
            var d = cardData(this);
            if (d) { found = d; return false; }
        });
        return found;
    }

    /* =============================================================
     * 9. АВТОДОГРУЗКА КАРТОЧЕК В РЯД И ОФОРМЛЕНИЕ КОММЕНТАРИЕВ
     * ============================================================= */
    function nudgeRowLoad($line) {
        if (!$line || !$line.length) return;
        var $scroller = $line.find(SEL.scroll + ', ' + SEL.lineBody).filter(function () {
            var el = this;
            return el.scrollWidth > el.clientWidth + 8 || $(el).find(SEL.card).length > 0;
        });

        $scroller.each(function () {
            var el = this;
            var prevCount = $(el).find(SEL.card).length;
            var targetWidth = (el.clientWidth || window.innerWidth || 1280) + 320;
            var contentWidth = $(el).find(SEL.scrollContent).first()[0]
                ? $(el).find(SEL.scrollContent).first()[0].scrollWidth
                : el.scrollWidth;

            if (prevCount > 0 && contentWidth < targetWidth) {
                var origScroll = el.scrollLeft;
                var maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
                var step = Math.max(220, Math.round((el.clientWidth || 900) * 0.6));

                // Подталкиваем скролл вперёд, чтобы сработал ленивый догрузчик Lampa
                for (var pos = step; pos <= maxScroll + step; pos += step) {
                    el.scrollLeft = Math.min(maxScroll, pos);
                    el.dispatchEvent(new Event('scroll'));
                }

                // Возвращаем в начало с небольшой паузой, чтобы подгрузчик успел зацепиться
                setTimeout(function () {
                    el.scrollLeft = origScroll || 0;
                    el.dispatchEvent(new Event('scroll'));
                }, 120);
            }
        });
    }

    function fillRows($scope) {
        if (!bool('nf_enabled') || !bool('nf_fill_rows')) return;
        var $root = ($scope && $scope.length) ? $scope : $(document);
        $root.find(SEL.line).each(function () {
            nudgeRowLoad($(this));
        });
    }

    function cleanComments($scope) {
        if (!bool('nf_enabled') || !bool('nf_clean_comms')) return;
        var $root = ($scope && $scope.length) ? $scope : $(document);

        $root.find(SEL.commentItem).each(function () {
            var $item = $(this);
            var txt = ($item.text() || '').replace(/\s+/g, ' ').trim();
            var hasImg = $item.find('img').filter(function () {
                var src = this.getAttribute('src') || '';
                return src && !src.startsWith('data:image/gif');
            }).length > 0;
            var hasDashed = false;
            try {
                var st = window.getComputedStyle(this);
                hasDashed = (st.borderStyle && st.borderStyle.indexOf('dashed') >= 0) ||
                            (st.outlineStyle && st.outlineStyle.indexOf('dashed') >= 0);
            } catch (e) {}

            if (!txt && !hasImg && ($item.children().length === 0 || hasDashed)) {
                $item.addClass('nf-comm-empty').removeClass('nf-comm-card');
            } else {
                $item.removeClass('nf-comm-empty').addClass('nf-comm-card');
            }
        });
    }

    /* =============================================================
     * 10. СИНХРОНИЗАЦИЯ, СОБЫТИЯ И ДИАГНОСТИКА
     * ============================================================= */
    function activeRender() {
        try {
            var act = Lampa.Activity.active();
            if (act && act.activity && act.activity.render) return { act: act, $r: act.activity.render() };
        } catch (e) {}
        return null;
    }

    function layoutAct($a) {
        if (!$a || !$a.length) return;
        var $body = $a.find(SEL.activityBody).first();
        if (!$body.length) return;
        var top = $body[0].getBoundingClientRect().top;
        $body[0].style.setProperty('--nf-body-h', Math.max(300, window.innerHeight - Math.max(0, top)) + 'px');
    }

    function sync() {
        ensureRail();
        detectHead();
        fixMenuActive();

        var cur = activeRender();
        if (!cur) return;
        var comp = cur.act.component || '';
        document.body.setAttribute('data-nf-comp', comp);

        cleanComments(cur.$r);

        $('.nf-hero-act').not(cur.$r).removeClass('nf-hero-act');

        var heroOn = bool('nf_enabled') && bool('nf_hero') && HERO_COMPONENTS.indexOf(comp) >= 0;
        var $a = cur.$r;
        if (!heroOn || !$a || !$a.length) {
            if ($a) $a.removeClass('nf-hero-act');
            if ($a && $a.find(SEL.line).length) fillRows($a);
            return;
        }
        if (!$a.find(SEL.line).length) return;

        var $body = $a.find(SEL.activityBody).first();
        if (!$body.length) $body = $a;
        var $hero = $body.children('.nf-hero');
        if (!$hero.length) {
            $hero = buildHero();
            $body.prepend($hero);
        }

        $a.addClass('nf-hero-act');
        layoutAct($a);
        fillRows($a);

        if (!$hero.data('card')) {
            var first = pickFirstCardData($a);
            if (first) setHero($hero, first);
        }
    }

    function bindEvents() {
        $(document).on('hover:focus mouseenter', SEL.card, function () {
            var cur = activeRender();
            if (!cur || !cur.$r || !cur.$r.hasClass('nf-hero-act')) return;
            var $hero = cur.$r.find('.nf-hero').first();
            if (!$hero.length) return;
            var d = cardData(this);
            if (d) setHero($hero, d);
        });

        if (Lampa.Listener && Lampa.Listener.follow) {
            Lampa.Listener.follow('activity', function () {
                setTimeout(sync, 80);
                setTimeout(sync, 350);
                setTimeout(sync, 900);
            });
            Lampa.Listener.follow('full', function (e) {
                if (e && e.type === 'complite') {
                    setTimeout(function () {
                        var cur = activeRender();
                        cleanComments(cur && cur.$r);
                    }, 120);
                }
            });
        }

        $(window).on('resize', function () {
            var cur = activeRender();
            if (cur && cur.$r) {
                if (cur.$r.hasClass('nf-hero-act')) layoutAct(cur.$r);
                fillRows(cur.$r);
            }
        });
    }

    function dump() {
        var res = {};
        Object.keys(SEL).forEach(function (k) {
            res[k] = $(SEL[k]).length;
        });
        console.log('[NetflixTheme ' + VERSION + '] selectors:', res);
        return res;
    }

    window.NetflixTheme = {
        version: VERSION,
        apply: apply,
        sync: sync,
        fillRows: fillRows,
        cleanComments: cleanComments,
        dump: dump
    };

    function init() {
        injectCss();
        registerSettings();
        bindMenuActive();
        bindEvents();
        apply();
    }

    if (window.appready) init();
    else if (Lampa.Listener && Lampa.Listener.follow) {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') init();
        });
    } else {
        $(document).ready(function () { setTimeout(init, 300); });
    }
})();