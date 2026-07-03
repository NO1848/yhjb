// ==UserScript==
// @name         视频 21:9 真全屏适配（去黑边）
// @namespace    https://tampermonkey.net/
// @version      1.0
// @description  将被 16:9 容器包裹的 21:9 视频等比放大，适配 21:9 显示器，支持快捷键
// @match        *://*/*
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    let enabled = false;
    let scale = 1.32; // 默认适合 21:9（可调）

    function getVideo() {
        return document.querySelector('video');
    }

    function applyScale() {
        const video = getVideo();
        if (!video) return;

        if (enabled) {
            video.style.transformOrigin = 'center center';
            video.style.transform = `scale(${scale})`;
        } else {
            video.style.transform = '';
        }
    }

    document.addEventListener('keydown', (e) => {
        // Alt + Z：开关
        if (e.altKey && e.key.toLowerCase() === 'z') {
            enabled = !enabled;
            applyScale();
            console.log(`[21:9] ${enabled ? '已开启' : '已关闭'}，scale=${scale}`);
        }

        // Alt + ↑ 放大
        if (e.altKey && e.key === 'ArrowUp') {
            scale += 0.02;
            if (enabled) applyScale();
            console.log(`[21:9] scale=${scale.toFixed(2)}`);
        }

        // Alt + ↓ 缩小
        if (e.altKey && e.key === 'ArrowDown') {
            scale = Math.max(1, scale - 0.02);
            if (enabled) applyScale();
            console.log(`[21:9] scale=${scale.toFixed(2)}`);
        }
    });

})();
