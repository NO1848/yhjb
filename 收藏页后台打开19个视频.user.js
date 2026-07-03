// ==UserScript==
// @name         收藏页后台打开19个视频
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  在B站收藏页分批后台打开视频，每次19个
// @author       You
// @match        https://space.bilibili.com/*/favlist*
// @grant        GM_openInTab
// @license      MIT
// ==/UserScript==

(function () {
    'use strict';

    let startIndex = 0; // 当前批次起始索引
    const BATCH_SIZE = 19; // 每批打开数量

    function openVideos() {

        // 选取当前页面所有视频卡片
        let items = document.querySelectorAll('.items__item');

        if (!items.length) {
            alert("未找到视频列表");
            return;
        }

        let end = Math.min(startIndex + BATCH_SIZE, items.length);

        for (let i = startIndex; i < end; i++) {

            let link = items[i].querySelector(
                '.bili-video-card__cover a.bili-cover-card'
            );

            if (link && link.href.includes('/video/')) {
                GM_openInTab(link.href, {
                    active: false,  // 后台打开
                    insert: true
                });
            }
        }

        startIndex += BATCH_SIZE;

        console.log(`已打开 ${startIndex} 个视频`);
    }

    function addButton() {

        let button = document.createElement('button');
        button.innerHTML = '后台打开19个';
        button.style.position = 'fixed';
        button.style.right = '20px';
        button.style.top = '50%';
        button.style.transform = 'translateY(-50%)';
        button.style.zIndex = '9999';
        button.style.padding = '10px 14px';
        button.style.background = '#00a1d6';
        button.style.color = '#fff';
        button.style.border = 'none';
        button.style.borderRadius = '6px';
        button.style.cursor = 'pointer';

        button.addEventListener('click', openVideos);

        document.body.appendChild(button);
    }

    window.addEventListener('load', function () {
        setTimeout(addButton, 1500);
    }, false);

})();