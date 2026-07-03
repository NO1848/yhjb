// ==UserScript==
// @name         抖音 D后台打开作者主页
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  按 D 后台打开作者主页
// @match        *://*.douyin.com/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    'use strict';

    function findAuthorLink() {

        return document.querySelector('a.LiveLinkA[href]')
            || document.querySelector('a[href*="/user/"]')
            || document.querySelector('a[href*="/profile/"]');
    }

    function isTyping() {

        const el = document.activeElement;

        return !!el && (
            el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.isContentEditable
        );
    }

    document.addEventListener('keydown', function (e) {

        if (isTyping()) return;
        if (e.ctrlKey || e.altKey || e.metaKey) return;

        if (e.key !== 'd' && e.key !== 'D') return;

        const link = findAuthorLink();

        if (!link || !link.href) return;

        let url = link.href;

        if (url.startsWith('//')) {
            url = location.protocol + url;
        }

        GM_openInTab(url, {
            active: false,
            insert: true,
            setParent: true
        });

        console.log('[D] 后台打开:', url);

        e.preventDefault();
        e.stopPropagation();

    }, true);

})();