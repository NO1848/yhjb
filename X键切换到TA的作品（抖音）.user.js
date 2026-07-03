// ==UserScript==
// @name         X键切换到TA的作品（抖音）
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  按 x 后自动进入“TA的作品”
// @match        https://www.douyin.com/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'x' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;

        const target = e.target;
        if (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable
        ) {
            return;
        }

        // 等待 tab 出现
        waitForTabAndClick();

    }, true);

    function waitForTabAndClick() {
        let retry = 0;
        const maxRetry = 20; // 最多等 2 秒

        const timer = setInterval(() => {
            const tab = document.querySelector('#semiTabauthor_card');

            if (tab) {
                tab.click();
                clearInterval(timer);
                return;
            }

            retry++;
            if (retry > maxRetry) {
                clearInterval(timer);
            }
        }, 100);
    }

})();