// ==UserScript==
// @name         x取消关注快捷键Q（先点媒体）
// @match        https://x.com/*
// ==/UserScript==

(function() {
    'use strict';

    function clickMediaTab() {
        // 更稳的方式：通过 href 或文本定位
        const mediaTab = document.querySelector('a[href$="/media"]');
        if (mediaTab) {
            mediaTab.click();
            console.log('已点击 媒体 标签');
            return true;
        }
        console.log('未找到 媒体 标签');
        return false;
    }

    function clickUnfollowButton() {
        const btn = document.querySelector('[data-testid$="-unfollow"]');
        if (btn) {
            btn.click();
            console.log('已点击 取消关注 按钮');
            return true;
        }
        return false;
    }

    function clickConfirm() {
        const confirmBtn = document.querySelector('[data-testid="confirmationSheetConfirm"]');
        if (confirmBtn) {
            confirmBtn.click();
            console.log('已确认取消关注');
            return true;
        }
        return false;
    }

    document.addEventListener('keydown', (e) => {
        const tag = document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        if (e.key.toLowerCase() === 'q') {

            // 第一步：点媒体
            const mediaClicked = clickMediaTab();

            // 第二步：等页面切换后再点 unfollow
            setTimeout(() => {
                const clicked = clickUnfollowButton();

                if (clicked) {
                    setTimeout(() => {
                        clickConfirm();
                    }, 600);
                }
            }, mediaClicked ? 800 : 0); // 点了媒体就多等一点
        }
    });

})();