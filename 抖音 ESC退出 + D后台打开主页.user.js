
// ==UserScript==
// @name         抖音 ESC退出 + D后台打开主页
// @namespace    http://tampermonkey.net/
// @version      1.5
// @description  ESC关闭作品/直播，D后台打开主页
// @match        *://*.douyin.com/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    'use strict';

    // ---------- 模拟点击 ----------
    function click(el) {
        if (!el) return false;

        ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
            el.dispatchEvent(new MouseEvent(type, {
                bubbles: true,
                cancelable: true,
                view: window
            }));
        });

        if (typeof el.click === 'function') {
            el.click();
        }

        return true;
    }

    // ---------- 左上角扫描关闭按钮 ----------
    function clickTopLeftClose() {

        const checked = new Set();

        for (let y = 10; y <= 120; y += 5) {

            for (let x = 10; x <= 120; x += 5) {

                let el = document.elementFromPoint(x, y);

                if (!el) continue;

                // SVG、PATH 往上找真正可点击元素
                if (el.tagName === 'svg' || el.tagName === 'path') {
                    el = el.closest('button,div');
                }

                if (!el || checked.has(el)) continue;
                checked.add(el);

                const style = getComputedStyle(el);

                if (
                    style.pointerEvents === 'none' ||
                    style.display === 'none' ||
                    style.visibility === 'hidden'
                ) {
                    continue;
                }

                click(el);
                return true;
            }
        }

        return false;
    }

    // ---------- 查找作者主页 ----------
    function findAuthorLink() {

        return document.querySelector('a.LiveLinkA[href]')
            || document.querySelector('a[href*="/user/"]')
            || document.querySelector('a[href*="/profile/"]');
    }

    // ---------- 是否正在输入 ----------
    function isTyping() {

        const el = document.activeElement;

        return !!el && (
            el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.isContentEditable
        );
    }

    // ---------- 键盘监听 ----------
    document.addEventListener('keydown', function (e) {

        if (isTyping()) return;
        if (e.ctrlKey || e.altKey || e.metaKey) return;

        // ===== ESC =====
        if (e.key === 'Escape') {

            // 先尝试点击关闭按钮
            const ok = clickTopLeftClose();

            // 如果没找到，再尝试返回上一页
            if (!ok) {
                history.back();
            }

            e.preventDefault();
            e.stopPropagation();
            return;
        }

        // ===== D 后台打开主页 =====
        if (e.key === 'd' || e.key === 'D') {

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
        }

    }, true);

})();

