// ==UserScript==
// @name         综合视频控制（缩放、进度跳转、14秒、截图、yt-dlp下载）
// @namespace    http://tampermonkey.net/
// @version      2.6
// @description  缩放视频画面、进度跳转、14秒快进退、三格式截图，以及 yt-dlp 下载（Ctrl+m）支持。
// @author       You
// @match        *://*/*
// @grant        none
// @license      MIT
// ==/UserScript==

(function () {
    'use strict';

    let currentScale = 1.0;
    const scaleStep = 0.2;

    function getActiveVideo() {
        return [...document.querySelectorAll('video')].find(v => !v.paused)
            ?? document.querySelector('video');
    }

    function isTyping() {
        const el = document.activeElement;
        if (!el) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    }

    document.addEventListener('keydown', function (event) {
        if (isTyping()) return;

        const video = getActiveVideo();
        if (!video) return;

        if ((event.ctrlKey || event.metaKey) && event.key !== 'm') return;

        if (event.altKey) {
            if (event.key === ',') currentScale -= scaleStep;
            else if (event.key === '.') currentScale += scaleStep;
            else if (event.key === 'c') currentScale = 1.0;

            currentScale = Math.min(2.0, Math.max(0.25, currentScale));
            video.style.transformOrigin = 'center center';
            video.style.transform = 'scale(' + currentScale + ')';
            return;
        }

        if (/^[0-9]$/.test(event.key)) {
            const percentage = Number(event.key) * 10;
            video.currentTime = (percentage / 100) * video.duration;
            return;
        }

        if (event.key === '[' && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            video.currentTime -= 14;
            return;
        }

        if (event.key === ']' && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            video.currentTime += 14;
            return;
        }

        if (event.key === ';' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
            captureVideoScreenshot(video, 'image/jpeg', 1.0);
            return;
        }

        if (event.key === "'" && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
            captureVideoScreenshot(video, 'image/webp', 1.0);
            return;
        }

        if (event.key === ';' && event.shiftKey) {
            captureVideoScreenshot(video, 'image/png', 1.0);
            return;
        }

        if (event.key === 'm' && (event.ctrlKey || event.metaKey)) {
            location.href = 'ytdlp://' + location.href;
            return;
        }

    });

    function bindVideo(video) {
        if (video.dataset.bound) return;
        video.dataset.bound = '1';
        video.setAttribute('tabindex', '-1');
    }

    document.querySelectorAll('video').forEach(bindVideo);

    new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(n => {
            if (n.nodeType !== 1) return;
            if (n.tagName === 'VIDEO') bindVideo(n);
            n.querySelectorAll?.('video').forEach(bindVideo);
        }));
    }).observe(document.body, { childList: true, subtree: true });

    function captureVideoScreenshot(video, type = 'image/jpeg', quality = 1.0) {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10);
        const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
        const titleEl = document.querySelector('title');
        const base = titleEl ? titleEl.textContent.trim() : 'screenshot';
        const ext = type.split('/')[1] || 'png';
        const filename = `${base}_${dateStr}_${timeStr}.${ext}`;

        canvas.toBlob(blob => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, type, quality);
    }

    function onNavigate() {
        currentScale = 1.0;
    }

    const _push = history.pushState;
    history.pushState = function () { _push.apply(this, arguments); onNavigate(); };

    const _replace = history.replaceState;
    history.replaceState = function () { _replace.apply(this, arguments); onNavigate(); };

    window.addEventListener('popstate', onNavigate);

})();