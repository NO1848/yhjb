// ==UserScript==
// @name         Bilibili 弹幕顶部空间
// @namespace    http://tampermonkey.net/
// @version      4.0
// @description  将 B站视频画面下移，留出顶部空间显示弹幕。滚轮调整偏移，Alt+/ 开关，全屏内也可用。
// @author       You
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/bangumi/*
// @match        https://www.bilibili.com/anime/*
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    const DEFAULT_OFFSET = 45;
    const STORAGE_KEY = 'bili_danmaku_offset';
    const STEP = 1;

    let currentOffset = GM_getValue(STORAGE_KEY, DEFAULT_OFFSET);
    let enabled = true;
    let btnEl = null;

    // ---------- 视频偏移样式 ----------
    const styleId = 'bili-danmaku-space-style';

    function buildCSS(offset) {
        return `
        .bpx-player-video-wrap,
        .bilibili-player-video-wrap,
        .bpx-player-video-perch {
            transform: translateY(${offset}px) !important;
            transition: transform 0.15s ease !important;
        }
        .bpx-player-dm-wrap,
        .bilibili-player-video-danmaku,
        .bpx-player-video-danmaku {
            transform: translateY(-${offset}px) !important;
            transition: transform 0.15s ease !important;
        }
        .bpx-player-container,
        .bilibili-player-container,
        .bpx-player-video-area,
        .bilibili-player-video-area {
            overflow: visible !important;
        }`;
    }

    function applyStyle(offset) {
        let el = document.getElementById(styleId);
        if (!el) {
            el = document.createElement('style');
            el.id = styleId;
            document.head.appendChild(el);
        }
        el.textContent = buildCSS(offset);
    }

    function removeStyle() {
        const el = document.getElementById(styleId);
        if (el) el.remove();
    }

    function setOffset(val) {
        currentOffset = Math.max(0, Math.min(300, val));
        GM_setValue(STORAGE_KEY, currentOffset);
        if (enabled) applyStyle(currentOffset);
        updateBtn();
    }

    function toggleEnabled() {
        enabled = !enabled;
        if (enabled) applyStyle(currentOffset);
        else removeStyle();
        updateBtn();
    }

    // ---------- 按钮样式（注入到 document，全屏元素内也继承） ----------
    const btnCSS = `
        #bili-dm-btn {
            position: fixed;
            top: 16px;
            right: 16px;
            z-index: 2147483647;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 36px;
            height: 36px;
            background: rgba(18, 18, 28, 0.75);
            border: 1.5px solid rgba(251, 114, 153, 0.4);
            border-radius: 50%;
            box-shadow: 0 2px 10px rgba(0,0,0,0.5);
            font-family: "PingFang SC", "Microsoft YaHei", monospace;
            font-size: 13px;
            font-weight: bold;
            color: #fb7299;
            cursor: ns-resize;
            user-select: none;
            backdrop-filter: blur(4px);
            transition: border-color 0.2s, background 0.2s, color 0.2s;
        }
        #bili-dm-btn.off {
            color: #555;
            border-color: rgba(255,255,255,0.15);
        }
        #bili-dm-btn:hover {
            background: rgba(18, 18, 28, 0.95);
            border-color: rgba(251, 114, 153, 0.8);
        }
        #bili-dm-btn.off:hover {
            border-color: rgba(255,255,255,0.3);
        }
        @keyframes bili-dm-pop {
            0%   { transform: scale(1); }
            45%  { transform: scale(1.32); }
            100% { transform: scale(1); }
        }
        #bili-dm-btn.pop { animation: bili-dm-pop 0.16s ease; }
    `;

    // 把按钮 CSS 同时注入 document 和任何 shadow/全屏容器
    function injectBtnStyle(root) {
        const id = 'bili-dm-btn-style';
        if (root.getElementById ? root.getElementById(id) : root.querySelector('#' + id)) return;
        const s = document.createElement('style');
        s.id = id;
        s.textContent = btnCSS;
        (root.head || root).appendChild(s);
    }

    GM_addStyle(btnCSS); // 主文档

    function updateBtn() {
        if (!btnEl) return;
        btnEl.textContent = currentOffset;
        btnEl.classList.toggle('off', !enabled);
    }

    function popAnim() {
        if (!btnEl) return;
        btnEl.classList.remove('pop');
        void btnEl.offsetWidth;
        btnEl.classList.add('pop');
    }

    // ---------- 挂载按钮到目标容器 ----------
    // 全屏时浏览器把 fullscreenElement 置顶，fixed 子元素在其内才可见。
    // 非全屏时挂在 body 即可。
    function getMount() {
        return document.fullscreenElement ||
               document.webkitFullscreenElement ||
               document.body;
    }

    function mountBtn() {
        const target = getMount();
        if (btnEl && btnEl.parentElement === target) return; // 已在正确位置

        if (btnEl) btnEl.remove();

        btnEl = document.createElement('div');
        btnEl.id = 'bili-dm-btn';
        updateBtn();

        // 滚轮调整
        btnEl.addEventListener('wheel', (e) => {
            e.preventDefault();
            e.stopPropagation();
            setOffset(currentOffset + (e.deltaY < 0 ? STEP : -STEP));
            popAnim();
        }, { passive: false });

        // 拖拽
        let dragging = false, sx, sy, ox, oy;
        btnEl.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            dragging = true;
            sx = e.clientX; sy = e.clientY;
            const r = btnEl.getBoundingClientRect();
            ox = r.left; oy = r.top;
            btnEl.style.right = 'auto';
            btnEl.style.left = ox + 'px';
            btnEl.style.top  = oy + 'px';
            e.preventDefault();
        });
        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            btnEl.style.left = (ox + e.clientX - sx) + 'px';
            btnEl.style.top  = (oy + e.clientY - sy) + 'px';
        });
        document.addEventListener('mouseup', (e) => {
            if (e.button === 0) dragging = false;
        });

        target.appendChild(btnEl);

        // 全屏容器若有独立 document（极少见），也注入样式
        if (target !== document.body) injectBtnStyle(document);
    }

    // ---------- 全屏变化 → 重新挂载按钮 ----------
    function onFullscreenChange() {
        mountBtn();
    }

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    // ---------- 快捷键 Alt+/ ----------
    document.addEventListener('keydown', (e) => {
        if (e.altKey && e.key === '/') {
            e.preventDefault();
            toggleEnabled();
        }
    });

    // ---------- 初始化 ----------
    function init() {
        if (enabled) applyStyle(currentOffset);
        mountBtn();
    }

    if (document.readyState === 'complete') {
        setTimeout(init, 1000);
    } else {
        window.addEventListener('load', () => setTimeout(init, 1000));
    }

    // SPA 路由变化
    let lastUrl = location.href;
    new MutationObserver(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            setTimeout(() => {
                if (enabled) applyStyle(currentOffset);
                mountBtn();
            }, 2000);
        }
    }).observe(document.body, { childList: true, subtree: true });

})();