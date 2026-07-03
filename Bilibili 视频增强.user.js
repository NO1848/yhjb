// ==UserScript==
// @name         Bilibili 视频增强
// @namespace    https://github.com/s0urcelab/userscripts
// @version      4.2.1
// @description  自动网页全屏、自动点赞、去追踪、快捷键、截图、yt-dlp、进度条加粗
// @author       s0urce / Gemini / Grok
// @match        *://www.bilibili.com/video/*
// @run-at       document-start
// @grant        none
// @license      MIT
// @icon         https://www.bilibili.com/favicon.ico
// ==/UserScript==

;(function () {
  'use strict';

  // ==================== 进度条加粗样式 ====================
  const injectStyle = () => {
    const style = document.createElement('style');
    style.textContent = `
      .bpx-player-shadow-progress-area { height: 6px !important; }
      .bpx-player-shadow-progress-schedule-wrap { height: 6px !important; }
      .bpx-player-shadow-progress-area .bpx-player-progress-schedule { height: 6px !important; }
    `;
    (document.head || document.documentElement).appendChild(style);
  };

  if (document.head) {
    injectStyle();
  } else {
    new MutationObserver((_, obs) => {
      if (document.head) { injectStyle(); obs.disconnect(); }
    }).observe(document.documentElement, { childList: true });
  }

  // ==================== 追踪参数列表 ====================
  const SPAM_PARAMS = new Set([
    'spm_id_from', 'from_source', 'msource', 'bsource', 'seid', 'source', 'session_id',
    'visit_id', 'sourceFrom', 'from_spmid', 'share_source', 'share_medium', 'share_plat',
    'share_session_id', 'share_tag', 'unique_k', 'csource', 'vd_source', 'tab',
    'is_story_h5', 'share_from', 'plat_id', '-Arouter', 'launch_id', 'live_from',
    'hotRank', 'broadcast_type', 'trackid'
  ]);

  // ==================== 状态 ====================
  const state = { speed: 1.0, scale: 1.0 };
  let navId = 0;
  let currentPath = '';

  // ==================== 工具 ====================
  const $ = s => document.querySelector(s);

  // 单例 Toast
  let toastEl = null;
  let toastTimer = null;
  const showToast = (msg, duration = 1500) => {
    const wrap = $('.bpx-player-video-wrap') || document.body;
    if (!wrap) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = `position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
        background:rgba(0,0,0,0.85);color:#fff;padding:8px 16px;border-radius:6px;
        z-index:99999;pointer-events:none;font-size:15px;font-weight:bold;
        white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.3);`;
    }
    toastEl.textContent = msg;
    if (!toastEl.isConnected) wrap.appendChild(toastEl);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.remove(), duration);
  };

  // 导航时强制清理 Toast，避免残留在旧节点
  const clearToast = () => {
    clearTimeout(toastTimer);
    toastEl?.remove();
  };

  const cleanUrl = url => {
    if (!url) return url;
    try {
      const u = new URL(url, location.href);
      let changed = false;
      for (const k of [...u.searchParams.keys()]) {
        if (SPAM_PARAMS.has(k)) { u.searchParams.delete(k); changed = true; }
      }
      return changed ? u.toString() : url;
    } catch { return url; }
  };

  const getVideo = () =>
    $('.bpx-player-video-wrap video') ??
    $('.bpx-player-video-wrap bwp-video') ??
    $('video') ??
    null;

  // ==================== 模块一：被动增强 ====================

  // A. 自动网页全屏（等待时间拉到 8s，与点赞随机延迟对齐）
  const autoWebFullscreen = (id, tries = 16) => {
    if (id !== navId) return;
    const btn = $('.bpx-player-ctrl-web');
    if (btn) {
      if (!btn.classList.contains('bpx-state-entered')) btn.click();
      return;
    }
    if (tries > 0) setTimeout(() => autoWebFullscreen(id, tries - 1), 500);
  };

  // B. 自动点赞（随机延迟）
  const LIKE_SELECTORS = [
    '.video-like',
    '.like-btn',
    'button[aria-label*="点赞"]',
    '.bpx-player-video-info-like',
  ];

  const autoLike = (id, tries = 20) => {
    if (id !== navId) return;
    for (const sel of LIKE_SELECTORS) {
      const btn = $(sel);
      if (!btn) continue;
      if (btn.classList.contains('on') || btn.classList.contains('liked')) return;
      if (!btn.disabled) { btn.click(); showToast('已自动点赞', 1200); return; }
    }
    if (tries > 0) setTimeout(() => autoLike(id, tries - 1), 800);
  };

  // ==================== 倍速守护 ====================
  const applySpeed = v => {
    if (Math.abs(v.playbackRate - state.speed) > 0.008) v.playbackRate = state.speed;
  };

  const watchVideo = v => {
    v.addEventListener('loadedmetadata', () => applySpeed(v));
    v.addEventListener('canplay',        () => applySpeed(v));
  };

  // 仅匹配 VIDEO / BWP-VIDEO，命中即 break，减少无效遍历
  new MutationObserver(mutations => {
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (n.nodeName === 'VIDEO' || n.nodeName === 'BWP-VIDEO') {
          watchVideo(n);
          break;
        }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ==================== 路由变化 ====================

  // 提前 bind，避免后续 override 时 context 不确定
  const origPushState    = history.pushState.bind(history);
  const origReplaceState = history.replaceState.bind(history);

  let pendingNavId = -1;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pendingNavId === navId) {
      autoWebFullscreen(navId);
      autoLike(navId);
      pendingNavId = -1;
    }
  });

  const onNavigate = () => {
    const newPath = location.pathname + location.search;
    if (newPath === currentPath) return;
    currentPath = newPath;

    const id = ++navId;

    clearToast();

    const cleaned = cleanUrl(location.href);
    if (cleaned !== location.href) origReplaceState(null, '', cleaned);

    const video = getVideo();
    if (video) video.style.transform = '';
    state.speed = 1.0;
    state.scale = 1.0;

    if (document.hidden) {
      pendingNavId = id;
    } else {
      const delay = 1500 + Math.random() * 1200;
      autoWebFullscreen(id);
      setTimeout(() => autoLike(id), delay);
    }
  };

  history.pushState = function (...args) {
    if (args[2]) args[2] = cleanUrl(args[2]);
    const result = origPushState(...args);
    onNavigate();
    return result;
  };

  history.replaceState = function (...args) {
    if (args[2]) args[2] = cleanUrl(args[2]);
    return origReplaceState(...args);
  };

  window.addEventListener('popstate', onNavigate);

  // ==================== 模块二：快捷键 ====================

  const seek = delta => {
    const v = getVideo();
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 99999, v.currentTime + delta));
  };

  const adjustSpeed = delta => {
    const v = getVideo();
    if (!v) return;
    state.speed = Math.max(0.25, Math.min(8, state.speed + delta));
    v.playbackRate = state.speed;
    showToast(`${state.speed.toFixed(2)}x`);
  };

  const adjustScale = delta => {
    const v = getVideo();
    if (!v) return;
    state.scale = delta === 0 ? 1.0 : Math.max(0.25, Math.min(3.0, state.scale + delta));
    v.style.transformOrigin = 'center center';
    v.style.transform = state.scale === 1 ? '' : `scale(${state.scale})`;
    showToast(`缩放 ${state.scale.toFixed(2)}x`);
  };

  const takeScreenshot = () => {
    const v = getVideo();
    if (!v) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext('2d').drawImage(v, 0, 0);
      canvas.toBlob(blob => {
        if (!blob) return showToast('截图生成失败');
        const a = Object.assign(document.createElement('a'), {
          href: URL.createObjectURL(blob),
          download: `${document.title.replace(/[\/\\?%*:|"<>]/g, '').trim() || 'bilibili'}.jpg`,
        });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      }, 'image/jpeg');
    } catch { showToast('截图失败：视频受保护或跨域限制'); }
  };

  const toggleWebFullscreen = () => $('.bpx-player-ctrl-web')?.click();
  const manualLike = () => {
    for (const sel of LIKE_SELECTORS) {
      const btn = $(sel);
      if (btn) { btn.click(); return; }
    }
  };

  // 注：以下快捷键基于美式键盘布局（QWERTY），非英语布局下部分键位可能漂移
  const KEY_MAP = {
    'j': () => seek(-14),          // 后退 14 秒
    'l': () => seek(14),           // 前进 14 秒
    'v': toggleWebFullscreen,      // 切换网页全屏
    'q': manualLike,               // 手动点赞
    ';': takeScreenshot,           // 截图（分号键）
    '-': () => adjustSpeed(-0.25), // 减速
    '=': () => adjustSpeed(0.25),  // 加速
  };

  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) ||
        document.activeElement?.isContentEditable) return;

    // Ctrl/Cmd + M → yt-dlp 下载
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      window.open('ytdlp://' + location.href);
      return;
    }
    if (e.ctrlKey || e.metaKey) return;

    // Alt + , / . / C → 缩放
    if (e.altKey) {
      e.preventDefault();
      if (e.key === ',')                    adjustScale(-0.2);
      else if (e.key === '.')               adjustScale(0.2);
      else if (e.key.toLowerCase() === 'c') adjustScale(0);
      return;
    }

    // 0~9 → 跳转进度百分比
    if (/^[0-9]$/.test(e.key)) {
      const v = getVideo();
      if (v && isFinite(v.duration)) v.currentTime = +e.key * 0.1 * v.duration;
      return;
    }

    KEY_MAP[e.key.toLowerCase()]?.();
  });

  // ==================== 启动 ====================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onNavigate);
  } else {
    onNavigate();
  }

  console.log('%c[Bili增强 v4.2.1] 已就绪', 'color:#00a1d6;font-weight:bold');
})();