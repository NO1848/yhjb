// ==UserScript==
// @name         抖音收藏页后台打开18个
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  在抖音收藏页面点击按钮后，每次后台打开18个视频
// @match        https://www.douyin.com/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    'use strict';

    let startIndex = 0;
    let btn = null;

    function openVideos() {
        const links = [...new Set(
            Array.from(document.querySelectorAll('a[href^="/video/"]')).map(a => a.href)
        )];

        for (let i = startIndex; i < Math.min(startIndex + 18, links.length); i++) {
            GM_openInTab(links[i], true);
        }

        startIndex += 18;
    }

    function createButton() {
        if (btn) return;

        btn = document.createElement('button');
        btn.textContent = '后台打开18个';

        Object.assign(btn.style, {
            position: 'fixed',
            right: '400px',
            top: '60px',
            zIndex: '999999',
            padding: '10px 16px',
            background: '#fe2c55',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: 'bold',
            boxShadow: '0 2px 10px rgba(0,0,0,0.2)'
        });

        btn.addEventListener('mouseenter', () => btn.style.opacity = '0.9');
        btn.addEventListener('mouseleave', () => btn.style.opacity = '1');
        btn.addEventListener('click', openVideos);

        document.body.appendChild(btn);
    }

    function updateVisibility() {
        const isUserPage = location.pathname.startsWith('/user/self');

        if (isUserPage) {
            createButton();
            btn.style.display = 'block';
        } else if (btn) {
            btn.style.display = 'none';
        }
    }

    // 监听 URL 变化（抖音是 SPA）
    function hookHistory() {
        const pushState = history.pushState;
        const replaceState = history.replaceState;

        history.pushState = function () {
            pushState.apply(this, arguments);
            setTimeout(updateVisibility, 300);
        };

        history.replaceState = function () {
            replaceState.apply(this, arguments);
            setTimeout(updateVisibility, 300);
        };

        window.addEventListener('popstate', () => {
            setTimeout(updateVisibility, 300);
        });
    }

    window.addEventListener('load', () => {
        hookHistory();
        updateVisibility();
    });

})();