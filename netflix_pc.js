(function () {
    'use strict';

    var pluginKey = '__netflixPcThemeStarted__';
    if (window[pluginKey]) return;
    window[pluginKey] = true;

    function start() {
        if (start.done) return;
        start.done = true;

        var styleId = 'netflix-pc-theme';
        var existingStyle = document.getElementById(styleId);
        if (existingStyle) existingStyle.remove();

        var style = document.createElement('style');
        style.id = styleId;
        style.type = 'text/css';
        style.textContent = `
            :root {
                --netflix-red: #E50914;
                --netflix-black: #000000;
                --netflix-panel: #0a0a0a;
                --netflix-muted: rgba(109, 109, 110, 0.7);
            }

            html,
            body {
                min-height: 100%;
                background: var(--netflix-black) !important;
                color: #fff;
            }

            @media (min-width: 1200px) {
                body {
                    font-size: 14px !important;
                    overflow-x: hidden;
                }

                .head {
                    min-height: 4.2em;
                    padding-left: 5.2em;
                    padding-right: 1.5em;
                    background: linear-gradient(180deg, rgba(0, 0, 0, 0.96), rgba(0, 0, 0, 0.72)) !important;
                    border: 0 !important;
                }

                .head__time,
                .head__date,
                .head__platform,
                .head__status,
                .head__online,
                .head__clock {
                    display: none !important;
                }

                .head__search,
                .head__action,
                .head__profile,
                .head__user {
                    color: #fff !important;
                }

                .menu {
                    position: fixed !important;
                    z-index: 1000 !important;
                    top: 0 !important;
                    bottom: 0 !important;
                    left: 0 !important;
                    width: 4.6em !important;
                    max-width: 4.6em !important;
                    padding: 4.8em 0.45em 1em !important;
                    overflow: visible !important;
                    background: rgba(0, 0, 0, 0.98) !important;
                    border-right: 1px solid rgba(255, 255, 255, 0.08);
                    transition: width 180ms ease, max-width 180ms ease;
                }

                .menu:hover,
                .menu.focus,
                .menu:focus-within {
                    width: 15em !important;
                    max-width: 15em !important;
                }

                .menu .menu__list {
                    padding: 0 0.25em !important;
                }

                .menu .menu__item {
                    min-height: 3.25em;
                    margin: 0.25em 0 !important;
                    padding: 0.7em 0.75em !important;
                    overflow: hidden;
                    white-space: nowrap;
                    color: rgba(255, 255, 255, 0.82) !important;
                    background: transparent !important;
                    border-radius: 0.45em !important;
                    transition: color 140ms ease, background 140ms ease;
                }

                .menu .menu__ico {
                    width: 1.55em !important;
                    height: 1.55em !important;
                    margin-right: 0.85em !important;
                }

                .menu .menu__ico img,
                .menu .menu__ico svg {
                    width: 1.45em !important;
                    height: 1.45em !important;
                }

                .menu .menu__text {
                    display: block !important;
                    opacity: 0;
                    font-size: 1em !important;
                    line-height: 1.2 !important;
                    transition: opacity 120ms ease;
                }

                .menu:hover .menu__text,
                .menu.focus .menu__text,
                .menu:focus-within .menu__text {
                    opacity: 1;
                }

                .menu .menu__item.active,
                .menu .menu__item.focus,
                .menu .menu__item.hover,
                .menu .menu__item.traverse {
                    color: #fff !important;
                    background: rgba(229, 9, 20, 0.18) !important;
                }

                .menu .menu__item.active::before,
                .menu .menu__item.focus::before {
                    position: absolute;
                    top: 20%;
                    bottom: 20%;
                    left: 0;
                    width: 3px;
                    content: '';
                    background: var(--netflix-red);
                    border-radius: 0 3px 3px 0;
                }

                .menu .menu__item.active .menu__ico,
                .menu .menu__item.focus .menu__ico,
                .menu .menu__item.hover .menu__ico,
                .menu .menu__item.traverse .menu__ico {
                    filter: none !important;
                }

                .menu .menu__item.active .menu__ico svg [stroke],
                .menu .menu__item.focus .menu__ico svg [stroke],
                .menu .menu__item.active .menu__ico svg [fill],
                .menu .menu__item.focus .menu__ico svg [fill] {
                    stroke: var(--netflix-red) !important;
                    fill: var(--netflix-red) !important;
                }

                .items-line {
                    margin-bottom: 1.2em;
                }

                .items-line__body,
                .scroll__body {
                    scroll-behavior: smooth;
                    scrollbar-width: none;
                }

                .items-line__body::-webkit-scrollbar,
                .scroll__body::-webkit-scrollbar {
                    display: none;
                }

                .items-line__body .card,
                .scroll__body .card {
                    width: 13.3em !important;
                    min-width: 13.3em !important;
                    margin-right: 0.8em !important;
                    border-radius: 6px !important;
                    transition: transform 180ms ease, box-shadow 180ms ease;
                    transform-origin: center center;
                    will-change: transform;
                }

                .items-line__body .card__view,
                .scroll__body .card__view,
                .items-line__body .card__img,
                .scroll__body .card__img {
                    border-radius: 6px !important;
                    overflow: hidden;
                }

                .items-line__body .card:hover,
                .items-line__body .card.hover,
                .scroll__body .card:hover,
                .scroll__body .card.hover {
                    z-index: 5;
                    box-shadow: 0 0 0 2px var(--netflix-red), 0 10px 28px rgba(0, 0, 0, 0.72);
                    transform: scale(1.06);
                }

                .items-line__body .card:hover .card__view::after,
                .scroll__body .card:hover .card__view::after {
                    border-color: var(--netflix-red) !important;
                    border-radius: 6px !important;
                }

                .full-start,
                .full-start-new {
                    color: #fff;
                }

                .full-start__background {
                    z-index: -1;
                    overflow: hidden;
                }

                .full-start__background::after {
                    position: absolute;
                    inset: 0;
                    content: '';
                    pointer-events: none;
                    background: linear-gradient(90deg, #000 0%, rgba(0, 0, 0, 0.94) 27%, rgba(0, 0, 0, 0.48) 61%, rgba(0, 0, 0, 0.08) 100%), linear-gradient(0deg, #000 0%, rgba(0, 0, 0, 0.72) 24%, transparent 68%);
                }

                .button--play,
                .full-start__button.view--online,
                .full-start-new .view--online {
                    color: #fff !important;
                    font-weight: 700 !important;
                    background: var(--netflix-red) !important;
                    border: 0 !important;
                    border-radius: 999px !important;
                    transition: background 140ms ease, transform 140ms ease;
                }

                .button--play:hover,
                .full-start__button.view--online:hover,
                .full-start-new .view--online:hover {
                    background: #f6121d !important;
                    transform: translateY(-1px);
                }

                .view--torrent,
                .button--book,
                .button--reaction,
                .full-start__button:not(.view--online):not(.button--play) {
                    color: #fff !important;
                    background: var(--netflix-muted) !important;
                    border: 0 !important;
                    border-radius: 999px !important;
                }

                .head,
                .items-line,
                .full-start,
                .full-start-new {
                    box-sizing: border-box;
                }
            }

            @media (min-width: 1200px) and (max-width: 1500px) {
                .items-line__body .card,
                .scroll__body .card {
                    width: 12.2em !important;
                    min-width: 12.2em !important;
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .menu,
                .menu .menu__item,
                .items-line__body .card,
                .scroll__body .card,
                .button--play,
                .full-start__button.view--online {
                    transition-duration: 0.01ms !important;
                }
            }
        `;

        document.head.appendChild(style);
        installMouseWheelScroll();
    }

    function installMouseWheelScroll() {
        if (window.__netflixPcWheelInstalled__) return;
        window.__netflixPcWheelInstalled__ = true;

        document.addEventListener('wheel', function (event) {
            if (!window.matchMedia || !window.matchMedia('(min-width: 1200px)').matches) return;
            if (event.ctrlKey || event.shiftKey) return;

            var target = event.target;
            if (!target || !target.closest) return;

            var lane = target.closest('.scroll__body, .items-line__body');
            if (!lane || lane.scrollWidth <= lane.clientWidth + 1) return;

            var delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
            if (!delta) return;

            event.preventDefault();
            lane.scrollBy({ left: delta, behavior: 'smooth' });
        }, { passive: false });
    }

    if (window.appready) {
        start();
    } else if (window.Lampa && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') start();
        });
    }
})();
