// ==UserScript==
// @name         Bilibili直播 自动网页全屏
// @namespace    https://greasyfork.org/
// @version      1.2.0
// @description  自动进入直播网页全屏，支持刷新恢复、后台标签恢复、SPA切换房间恢复、V键切换网页全屏
// @author       ChatGPT
// @match        *://live.bilibili.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // =========================
    // 配置
    // =========================
    const HOTKEY = 'KeyV';
    const CHECK_INTERVAL = 1200;

    // =========================
    // 状态
    // =========================
    let userClosed = false;
    let lastUrl = location.href;
    let programmaticExit = false;
    let programmaticExitTimer = null;

    // 缓存全屏状态，由 Observer 维护，避免高频 DOM 查询
    let _cachedIsFullscreen = false;

    // =========================
    // 工具：防抖
    // =========================
    function debounce(fn, delay) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }

    // =========================
    // 获取视频/播放器区域
    // =========================
    function getPlayerArea() {
        return (
            document.querySelector('.live-player-mounter video') ||
            document.querySelector('video') ||
            document.querySelector('.web-player-module-area') ||
            document.querySelector('.live-player-mounter')
        );
    }

    // =========================
    // 获取网页全屏按钮（拆开选择器，明确优先级）
    // =========================
    function getWebFullscreenBtn() {
        return (
            document.querySelector('.web-fullscreen-btn button') ||
            document.querySelector('.web-fullscreen-btn') ||
            document.querySelector('.blpui-web-fullscreen-btn') ||
            document.querySelector('.bpx-player-ctrl-web')
        );
    }

    // =========================
    // 实时检测全屏状态（仅用于 Observer 更新缓存）
    // =========================
    function checkFullscreenDOM() {
        return (
            document.body.classList.contains('player-full-win') ||
            document.body.classList.contains('web-fullscreen') ||
            !!document.querySelector('.web-fullscreen-btn.closed') ||
            !!document.querySelector('.bpx-state-webfullscreen')
        );
    }

    // =========================
    // 读取全屏状态（使用缓存，减少 DOM 查询）
    // =========================
    function isWebFullscreen() {
        return _cachedIsFullscreen;
    }

    // =========================
    // 模拟双击视频区域
    // =========================
    function triggerDoubleClick() {
        const target = getPlayerArea();
        if (!target) return false;

        const rect = target.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };

        target.dispatchEvent(new MouseEvent('mousedown', opts));
        target.dispatchEvent(new MouseEvent('mouseup',   opts));
        target.dispatchEvent(new MouseEvent('click',     opts));
        target.dispatchEvent(new MouseEvent('mousedown', opts));
        target.dispatchEvent(new MouseEvent('mouseup',   opts));
        target.dispatchEvent(new MouseEvent('click',     opts));
        target.dispatchEvent(new MouseEvent('dblclick',  opts));
        return true;
    }

    // =========================
    // 进入网页全屏（内部实现）
    // =========================
    function _enterWebFullscreen() {
        if (userClosed) return;
        if (isWebFullscreen()) return;

        const btn = getWebFullscreenBtn();
        if (btn) { btn.click(); return; }
        triggerDoubleClick();
    }

    // =========================
    // 进入网页全屏（防抖包装，避免短时间多次触发）
    // =========================
    const enterWebFullscreen = debounce(_enterWebFullscreen, 200);

    // =========================
    // 退出网页全屏
    // =========================
    function exitWebFullscreen() {
        // 标记为代码主动退出
        programmaticExit = true;

        // 兜底：300ms 内若 Observer 未响应则自动清除标记，
        // 防止标记悬挂导致后续用户手动退出被误判
        clearTimeout(programmaticExitTimer);
        programmaticExitTimer = setTimeout(() => {
            programmaticExit = false;
        }, 300);

        const btn = getWebFullscreenBtn();
        if (btn) { btn.click(); return; }
        triggerDoubleClick();
    }

    // =========================
    // 监听全屏状态变化（核心）
    // 只监听 body 的 class，不做 subtree 全局扫描
    // =========================
    function watchFullscreenState() {
        // 初始化缓存
        _cachedIsFullscreen = checkFullscreenDOM();

        const observer = new MutationObserver(() => {
            const nowFullscreen = checkFullscreenDOM();
            if (nowFullscreen === _cachedIsFullscreen) return; // 无实质变化，跳过

            const wasFullscreen = _cachedIsFullscreen;
            _cachedIsFullscreen = nowFullscreen;

            if (wasFullscreen && !nowFullscreen) {
                // 全屏 → 非全屏
                if (programmaticExit) {
                    // 代码主动退出：清除标记即可
                    clearTimeout(programmaticExitTimer);
                    programmaticExit = false;
                } else {
                    // 用户手动退出（双击、点按钮等）：停止自动恢复
                    userClosed = true;
                }
            }
        });

        // 只监听 body class，精确且轻量
        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['class']
        });
    }

    // =========================
    // V键切换
    // =========================
    document.addEventListener('keydown', (e) => {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;

        if (e.code === HOTKEY) {
            e.preventDefault();
            if (isWebFullscreen()) {
                userClosed = true;
                exitWebFullscreen();
            } else {
                userClosed = false;
                enterWebFullscreen();
            }
        }
    }, true);

    // =========================
    // 后台标签切回时恢复
    // （visibilitychange 已覆盖 focus 的场景，不重复监听 focus）
    // =========================
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            setTimeout(enterWebFullscreen, 500);
        }
    });

    // =========================
    // SPA 切换直播间恢复
    // =========================
    setInterval(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            userClosed = false;
            programmaticExit = false; // 同步清理悬挂标记
            clearTimeout(programmaticExitTimer);
            setTimeout(enterWebFullscreen, 1500);
        }
    }, 1000);

    // =========================
    // 定时维持网页全屏
    // =========================
    setInterval(() => {
        if (!document.hidden) enterWebFullscreen();
    }, CHECK_INTERVAL);

    // =========================
    // 初始进入
    // =========================
    function init() {
        let retry = 0;
        const timer = setInterval(() => {
            retry++;
            const player = getPlayerArea();
            if (player) {
                clearInterval(timer);
                watchFullscreenState();          // 播放器就绪后启动 Observer
                setTimeout(enterWebFullscreen, 1000);
            }
            if (retry > 60) clearInterval(timer); // 最多等 30s
        }, 500);
    }

    init();
})();