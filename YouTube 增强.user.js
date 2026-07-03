// ==UserScript==
// @name         YouTube 增强
// @namespace    https://tampermonkey.net/
// @version      2.0
// @description  自动剧场模式、详细统计、自动点赞、强制1080p、-/= 键调速、自动关闭直播聊天
// @match        https://www.youtube.com/*
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    /* ============================================================
       配置项 — 按需开关
    ============================================================ */
    const CONFIG = {
        autoTheater:   true,
        autoStats:     true,
        autoLike:      true,
        auto1080p:     true,
        closeLiveChat: true,
    };

    /* ============================================================
       常量
    ============================================================ */
    const SPEED_STEP = 0.25;
    const SPEED_MIN  = 0.25;
    const SPEED_MAX  = 4.0;

    /* ============================================================
       工具
    ============================================================ */
    const sleep      = ms => new Promise(r => setTimeout(r, ms));
    const getVideoId = () => new URLSearchParams(location.search).get('v');
    const getVideo   = () => document.querySelector('video');

    /** MutationObserver 版 waitForElement，比轮询更快、CPU 更低 */
    function waitForElement(selector, timeout = 5000) {
        return new Promise(resolve => {
            const el = document.querySelector(selector);
            if (el) return resolve(el);

            const observer = new MutationObserver(() => {
                const found = document.querySelector(selector);
                if (found) { observer.disconnect(); resolve(found); }
            });
            observer.observe(document.documentElement, { childList: true, subtree: true });
            setTimeout(() => { observer.disconnect(); resolve(null); }, timeout);
        });
    }

    /* ============================================================
       各功能模块
    ============================================================ */

    /* ---------- 强制 1080p ---------- */
    async function setQuality() {
        const player = document.querySelector('.html5-video-player');
        if (!player) return;

        if (typeof player.setPlaybackQualityRange === 'function') {
            player.setPlaybackQualityRange('hd1080', 'hd1080');
        }
        if (typeof player.setPlaybackQuality === 'function') {
            player.setPlaybackQuality('hd1080');
        }
        await sleep(300);
        console.log('[YT增强] 已设置画质: 1080p');
    }

    /* ---------- 剧场模式 ---------- */
    async function ensureTheaterMode() {
        if (document.querySelector('ytd-watch-flexy[theater]')) return;

        // 优先直接点按钮，比模拟键盘事件更可靠
        const btn = document.querySelector('.ytp-size-button');
        if (btn) {
            btn.click();
        } else {
            document.dispatchEvent(new KeyboardEvent('keydown', {
                key: 't', code: 'KeyT', keyCode: 84,
                bubbles: true, cancelable: true,
            }));
        }
        await sleep(400);
    }

    /* ---------- 详细统计（Stats for Nerds）---------- */
    function openStatsForNerds() {
        const player = document.getElementById('movie_player');
        if (!player) return;

        // 已显示则跳过
        if (player.classList.contains('ytp-sfn-displayed') ||
            document.querySelector('.html5-video-info-panel-content')) return;

        // 尝试直接调用内部 API
        if (typeof player.showVideoInfo === 'function') {
            player.showVideoInfo();
            return;
        }

        // 降级：右键菜单
        player.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true, cancelable: true, view: window, button: 2,
        }));
        setTimeout(() => {
            const item = [...document.querySelectorAll('.ytp-menuitem')]
                .find(i => i.textContent.includes('Stats for nerds') ||
                           i.textContent.includes('详细统计'));
            item?.click();
        }, 300);
    }

    /* ---------- 自动点赞 ---------- */
    async function autoLike() {
        const likeBtn = await waitForElement('like-button-view-model button[aria-pressed]');
        if (!likeBtn) return;
        if (likeBtn.getAttribute('aria-pressed') === 'false') likeBtn.click();
    }

    /* ---------- 关闭直播聊天（仅直播） ---------- */
    async function closeLiveChat() {
        // 非直播不处理，避免误伤首播回放
        if (!document.querySelector('.ytp-live-badge')) return;

        const chatFrame = await waitForElement('ytd-live-chat-frame#chat', 3000);
        if (!chatFrame || chatFrame.hasAttribute('hidden')) return;

        const hideBtn = document.querySelector(
            '[aria-label*="隐藏聊天"], [aria-label*="Hide chat"]'
        );
        if (hideBtn) { hideBtn.click(); return; }

        chatFrame.setAttribute('hidden', '');
        chatFrame.style.display = 'none';
    }

    /* ============================================================
       速度提示 Toast
    ============================================================ */
    function showSpeedToast(speed) {
        let toast = document.getElementById('tm-speed-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'tm-speed-toast';
            Object.assign(toast.style, {
                position:     'fixed',
                bottom:       '12%',
                left:         '50%',
                transform:    'translateX(-50%)',
                background:   'rgba(0,0,0,0.75)',
                color:        '#fff',
                padding:      '8px 16px',
                fontSize:     '16px',
                borderRadius: '6px',
                zIndex:       99999,
                pointerEvents:'none',
                opacity:      '0',            // 初始透明，保证首次 transition 生效
                transition:   'opacity 0.3s',
            });
            document.body.appendChild(toast);
        }
        toast.textContent = `播放速度：${speed}×`;
        toast.style.opacity = '1';
        clearTimeout(toast._t);
        toast._t = setTimeout(() => { toast.style.opacity = '0'; }, 1000);
    }

    /* ============================================================
       -/= 键调速
       不维护独立状态，直接读 video.playbackRate，与 YouTube
       自带快捷键、其他插件天然同步
    ============================================================ */
    document.addEventListener('keydown', e => {
        const key = e.key;
        if (key !== '-' && key !== '=') return;

        const active = document.activeElement;
        if (active?.closest('input, textarea, [contenteditable="true"]') ||
            active?.tagName === 'IFRAME') return;

        const video = getVideo();
        if (!video) return;

        const next = key === '='
            ? Math.min(SPEED_MAX, +(video.playbackRate + SPEED_STEP).toFixed(2))
            : Math.max(SPEED_MIN, +(video.playbackRate - SPEED_STEP).toFixed(2));

        video.playbackRate = next;
        showSpeedToast(next);
    });

    /* ============================================================
       视频切换主流程
       使用 token/cancel 模式：每次导航递增 token，
       异步步骤中途检测 token 是否仍有效，旧任务自动作废。
       无阻塞、无 pending 队列、天然支持快速连续切换。
    ============================================================ */
    let lastVideoId = null;
    let runToken    = 0;

    async function onVideoChange(token) {
        await sleep(1200);
        if (token !== runToken) return;

        const steps = [
            CONFIG.autoTheater   && ['剧场模式',  ensureTheaterMode],
            CONFIG.autoStats     && ['详细统计',  openStatsForNerds],
            CONFIG.autoLike      && ['自动点赞',  autoLike],
            CONFIG.closeLiveChat && ['关闭聊天',  closeLiveChat],
            CONFIG.auto1080p     && ['强制1080p', setQuality],
        ].filter(Boolean);

        for (const [label, fn] of steps) {
            if (token !== runToken) return;   // 中途取消
            try { await fn(); }
            catch (e) { console.warn(`[YT增强] ${label} 出错:`, e); }
        }
    }

    function handleNavigate() {
        // 只在视频页面运行
        if (!location.pathname.startsWith('/watch')) return;

        const vid = getVideoId();
        if (!vid || vid === lastVideoId) return;

        lastVideoId = vid;
        const token = ++runToken;
        onVideoChange(token).catch(e => console.error('[YT增强]', e));
    }

    /* ============================================================
       路由监听
       - yt-navigate-finish：YouTube SPA 官方导航事件（最可靠）
       - yt-page-data-updated：页面数据更新补充
       - load：兼容首次加载
       - setInterval 低频兜底（应对少数边缘场景）
    ============================================================ */
    window.addEventListener('yt-navigate-finish',   handleNavigate);
    window.addEventListener('yt-page-data-updated', handleNavigate);
    window.addEventListener('load', handleNavigate);
    setInterval(handleNavigate, 3000);   // 低频兜底，不依赖它作为主触发
    handleNavigate();

})();