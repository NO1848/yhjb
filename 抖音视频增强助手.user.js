// ==UserScript==
// @name         抖音视频增强助手
// @namespace    https://www.douyin.com/
// @version      1.0.2
// @description  自动取消静音、取消收藏、网页全屏、清屏、1.25倍速；支持 -/= 调速，J 切换清屏；用户手动操作后不再强制恢复；F 打开博主主页防重复
// @author       OpenAI / 改进版
// @match        https://www.douyin.com/video/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const DEBUG = false;
  const DEFAULT_RATE = 1.25;
  const RATE_STEPS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 3.0];
  const URL_RE = /^https:\/\/www\.douyin\.com\/video\/.+/i;
  const RETRY_DELAYS = [250, 700, 1300, 2200, 3500, 5000];

  // F 键打开博主主页去重：只影响“真实按 F 后短时间内重复打开同一个主页”的情况
  const F_OPEN_WATCH_MS = 1600;
  const PROFILE_OPEN_DEDUPE_MS = 1200;

  let initialized = false;
  let lastHandledUrl = '';
  let mutationTimer = null;

  let lastVideoKey = '';
  let userRateOverride = null;
  let autoRateAppliedForVideo = '';

  // 用户手动操作标记：null = 自动管理，有值 = 用户已接管，不再强制恢复
  let userClearScreenOverride = null;
  let userFullscreenOverride  = null;

  let toastTimer = null;

  // F 键去重状态
  let lastTrustedFKeyAt = 0;
  let lastProfileOpenUrl = '';
  let lastProfileOpenAt = 0;
  let lastProfileOpenResult = null;

  function log(...args) {
    if (DEBUG) console.log('[抖音增强助手]', ...args);
  }

  function isVideoPage(url = location.href) {
    return URL_RE.test(url);
  }

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = target.tagName?.toLowerCase();
    return tag === 'input' || tag === 'textarea' || target.isContentEditable;
  }

  function isVisible(el) {
    if (!el || !(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function formatRate(rate) {
    return `${Number(rate).toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1')}x`;
  }

  // 只判断抖音用户主页，不影响其他 window.open
  function normalizeOpenUrl(url) {
    if (!url) return '';
    try {
      return new URL(String(url), location.href).href;
    } catch (e) {
      return '';
    }
  }

  function isDouyinProfileUrl(url) {
    const normalized = normalizeOpenUrl(url);
    if (!normalized) return false;

    try {
      const u = new URL(normalized);
      if (!/(^|\.)douyin\.com$/i.test(u.hostname)) return false;

      // 常见博主主页路径：
      // https://www.douyin.com/user/...
      // https://www.douyin.com/share/user/...
      return /^\/user\//i.test(u.pathname) || /^\/share\/user\//i.test(u.pathname);
    } catch (e) {
      return false;
    }
  }

  function installFProfileOpenDedupe() {
    // 记录真实用户按下 F 的时间；脚本 dispatchShortcut 生成的键盘事件 isTrusted 为 false，不会触发这里
    document.addEventListener('keydown', (e) => {
      if (!isVideoPage()) return;
      if (!e.isTrusted) return;
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if ((e.key || '').toLowerCase() === 'f') {
        lastTrustedFKeyAt = Date.now();
        log('记录真实 F 键');
      }
    }, true);

    const rawOpen = window.open;

    window.open = function (url, target, features) {
      const now = Date.now();
      const normalized = normalizeOpenUrl(url);

      const isRecentF = now - lastTrustedFKeyAt <= F_OPEN_WATCH_MS;
      const isProfile = isDouyinProfileUrl(normalized);

      if (isRecentF && isProfile) {
        const isDuplicate =
          normalized === lastProfileOpenUrl &&
          now - lastProfileOpenAt <= PROFILE_OPEN_DEDUPE_MS;

        if (isDuplicate) {
          log('已拦截重复打开博主主页:', normalized);
          return lastProfileOpenResult || null;
        }

        lastProfileOpenUrl = normalized;
        lastProfileOpenAt = now;

        const result = rawOpen.apply(this, arguments);
        lastProfileOpenResult = result || null;
        return result;
      }

      return rawOpen.apply(this, arguments);
    };
  }

  function findMainVideo() {
    const videos = Array.from(document.querySelectorAll('video')).filter(v => {
      const rect = v.getBoundingClientRect();
      return rect.width > 120 && rect.height > 120;
    });

    if (!videos.length) return null;

    videos.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });

    return videos[0];
  }

  function getVideoKey(video) {
    if (!video) return '';
    return [
      location.pathname,
      video.currentSrc || '',
      video.src || ''
    ].join(' | ');
  }

  function getNearestSupportedRate(rate) {
    let nearest = RATE_STEPS[0];
    let minDiff = Math.abs(rate - nearest);

    for (const item of RATE_STEPS) {
      const diff = Math.abs(rate - item);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = item;
      }
    }
    return nearest;
  }

  function dispatchShortcut(key) {
    const active = document.activeElement;
    if (isEditableTarget(active)) {
      try { active.blur(); } catch (e) {}
    }

    const upper = key.toUpperCase();
    const code = upper.length === 1 && /[A-Z]/.test(upper) ? 'Key' + upper : '';
    const keyCode = upper.length === 1 ? upper.charCodeAt(0) : 0;

    const init = {
      key,
      code,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
      composed: true,
    };

    document.dispatchEvent(new KeyboardEvent('keydown', init));
    document.dispatchEvent(new KeyboardEvent('keypress', init));
    document.dispatchEvent(new KeyboardEvent('keyup', init));
    log('快捷键:', key);
  }

  function safeClick(el) {
    if (!el) return false;

    try {
      el.dispatchEvent(new MouseEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
      }));
      el.dispatchEvent(new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
      }));
      el.dispatchEvent(new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
      }));
      el.click();
      return true;
    } catch (e) {
      log('safeClick 错误:', e);
      try {
        el.click();
        return true;
      } catch (err) {
        log('fallback click 错误:', err);
        return false;
      }
    }
  }

  function ensureUnmuted(video) {
    if (!video) return false;
    let changed = false;

    try {
      if (video.muted) {
        video.muted = false;
        changed = true;
      }
      if (video.defaultMuted) {
        video.defaultMuted = false;
        changed = true;
      }
      if (video.volume === 0) {
        video.volume = 1;
        changed = true;
      }
    } catch (e) {
      log('ensureUnmuted 错误:', e);
    }

    return changed;
  }

  function ensureToastStyle() {
    if (document.getElementById('dy-rate-toast-style')) return;

    const style = document.createElement('style');
    style.id = 'dy-rate-toast-style';
    style.textContent = `
      #dy-rate-toast {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        z-index: 2147483647;
        padding: 16px 22px;
        border-radius: 14px;
        background: rgba(20, 20, 28, 0.78);
        color: #fff;
        font-size: 28px;
        font-weight: 700;
        line-height: 1;
        letter-spacing: 0.5px;
        pointer-events: none;
        opacity: 0;
        transition: opacity 160ms ease;
        backdrop-filter: blur(6px);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
      }
      #dy-rate-toast.dy-rate-toast-show {
        opacity: 1;
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(text) {
    ensureToastStyle();

    let toast = document.getElementById('dy-rate-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'dy-rate-toast';
      document.body.appendChild(toast);
    }

    toast.textContent = text;
    toast.classList.add('dy-rate-toast-show');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('dy-rate-toast-show');
    }, 900);
  }

  function showRateToast(rate) {
    showToast(formatRate(rate));
  }

  function syncRateUIText(rate) {
    const text = formatRate(rate);

    const settingLabel = document.querySelector('.xgplayer-setting-playbackRatio');
    if (settingLabel) {
      settingLabel.textContent = '倍速';
    }

    const candidates = Array.from(document.querySelectorAll('div, span'))
      .filter(el => {
        if (!isVisible(el)) return false;
        const t = (el.textContent || '').trim();
        return /^(0\.75|1\.0|1\.25|1\.5|1\.75|2\.0|3\.0)x$/.test(t);
      });

    for (const el of candidates) {
      el.textContent = text;
    }

    const items = Array.from(document.querySelectorAll('.xgplayer-playratio-item[data-id]'));
    if (items.length) {
      const targetId = String(rate);
      for (const item of items) {
        const id = item.getAttribute('data-id');
        if (id === targetId) {
          item.classList.add('select');
        } else {
          item.classList.remove('select');
        }
      }
    }
  }

  function setPlaybackRateDirect(video, rate, showToastFlag = false) {
    if (!video) return false;

    const targetRate = getNearestSupportedRate(rate);
    let changed = false;

    try {
      if (Math.abs(Number(video.playbackRate || 1) - targetRate) > 0.001) {
        video.playbackRate = targetRate;
        changed = true;
      }
    } catch (e) {
      log('setPlaybackRateDirect 错误:', e);
    }

    [80, 200, 400].forEach(delay => {
      setTimeout(() => {
        try {
          if (!video.isConnected) return;
          if (Math.abs(Number(video.playbackRate || 1) - targetRate) > 0.001) {
            video.playbackRate = targetRate;
          }
        } catch (e) {}
      }, delay);
    });

    syncRateUIText(targetRate);

    if (showToastFlag) {
      showRateToast(targetRate);
    }

    return changed;
  }

  function ensureDesiredPlaybackRate(video) {
    if (!video) return false;

    const videoKey = getVideoKey(video);
    const targetRate = userRateOverride ?? DEFAULT_RATE;

    if (autoRateAppliedForVideo === `${videoKey}@@${targetRate}`) {
      return false;
    }

    const changed = setPlaybackRateDirect(video, targetRate, false);
    autoRateAppliedForVideo = `${videoKey}@@${targetRate}`;
    return changed;
  }

  function getCurrentSupportedRate(video) {
    const actual = Number(video?.playbackRate || 1);
    return getNearestSupportedRate(actual);
  }

  function adjustPlaybackRateByStep(stepDelta) {
    if (!isVideoPage()) return;

    const video = findMainVideo();
    if (!video) return;

    const current = getCurrentSupportedRate(video);
    const currentIndex = RATE_STEPS.indexOf(current);
    if (currentIndex === -1) return;

    const nextIndex = Math.max(0, Math.min(RATE_STEPS.length - 1, currentIndex + stepDelta));
    const nextRate = RATE_STEPS[nextIndex];

    if (nextRate === current) return;

    userRateOverride = nextRate;
    setPlaybackRateDirect(video, nextRate, true);

    const videoKey = getVideoKey(video);
    autoRateAppliedForVideo = `${videoKey}@@${nextRate}`;

    log(`播放速度 ${current} -> ${nextRate}`);
  }

  function getCollectButton() {
    return document.querySelector('[data-e2e="video-player-collect"]');
  }

  function isFavorited() {
    const btn = getCollectButton();
    if (!btn) return null;

    const state = btn.getAttribute('data-e2e-state') || '';
    if (state === 'video-player-no-collect') return false;
    return true;
  }

  function ensureUnfavorited() {
    const favorited = isFavorited();
    if (favorited === null) return false;
    if (!favorited) return false;

    dispatchShortcut('c');
    return true;
  }

  function getPageFullscreenButton() {
    return document.querySelector('[data-e2e="xgplayer-page-full-screen"]');
  }

  function isPageFullscreen() {
    const btn = getPageFullscreenButton();
    if (!btn) return null;

    const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (/退出网页全屏/.test(text)) return true;
    if (/网页全屏/.test(text) && !/退出网页全屏/.test(text)) return false;

    const state = btn.getAttribute('data-state');
    if (state === 'active') return true;
    if (state === 'normal') return false;

    return null;
  }

  function ensurePageFullscreen() {
    // 用户已手动操作过全屏，不再强制恢复
    if (userFullscreenOverride !== null) return false;

    const full = isPageFullscreen();
    if (full === true) return false;

    dispatchShortcut('y');
    return true;
  }

  function getClearScreenIcon() {
    const direct = document.querySelector('.xgplayer-immersive-switch-setting.immersive-switch');
    if (direct) return direct;

    const icons = Array.from(document.querySelectorAll('xg-icon, .xgplayer-immersive-switch-setting, .immersive-switch'));
    return icons.find(icon => {
      const text = (icon.textContent || '').replace(/\s+/g, ' ').trim();
      return text.includes('清屏');
    }) || null;
  }

  function getClearScreenSwitchButton() {
    const icon = getClearScreenIcon();
    if (icon) {
      const btn = icon.querySelector('button.xg-switch');
      if (btn) return btn;
    }

    const labels = Array.from(document.querySelectorAll('.xgplayer-setting-label'));
    for (const label of labels) {
      const title = label.querySelector('.xgplayer-setting-title');
      const titleText = (title?.textContent || '').replace(/\s+/g, '').trim();
      if (titleText === '清屏') {
        const btn = label.querySelector('button.xg-switch');
        if (btn) return btn;
      }
    }

    const buttons = Array.from(document.querySelectorAll('button.xg-switch'));
    return buttons.find(btn => {
      const container = btn.closest('xg-icon, .xgplayer-immersive-switch-setting, .immersive-switch, .xgplayer-setting-label');
      const text = (container?.textContent || '').replace(/\s+/g, ' ').trim();
      return text.includes('清屏');
    }) || null;
  }

  function isClearScreenEnabled() {
    const btn = getClearScreenSwitchButton();
    if (!btn) return null;

    if (btn.classList.contains('xg-switch-checked')) return true;

    const icon = btn.closest('.xgplayer-immersive-switch-setting, .immersive-switch, xg-icon');
    const iconState = icon?.getAttribute('data-state');
    if (iconState === 'active' || iconState === 'checked') return true;

    return false;
  }

  function clickClearScreenSwitch(showToastFlag = false) {
    const btn = getClearScreenSwitchButton();
    if (!btn) return false;

    const ok = safeClick(btn);

    if (ok && showToastFlag) {
      setTimeout(() => {
        const enabled = isClearScreenEnabled();
        if (enabled === true) {
          showToast('清屏开');
        } else if (enabled === false) {
          showToast('清屏关');
        } else {
          showToast('清屏');
        }
      }, 80);
    }

    log('点击清屏开关');
    return ok;
  }

  function ensureClearScreenEnabled() {
    // 用户已手动操作过清屏，不再强制恢复
    if (userClearScreenOverride !== null) return false;

    const enabled = isClearScreenEnabled();
    if (enabled === true) return false;
    if (enabled === null) {
      log('清屏开关未找到');
      return false;
    }

    return clickClearScreenSwitch(false);
  }

  function toggleClearScreenByHotkey() {
    if (!isVideoPage()) return;

    if (clickClearScreenSwitch(false)) {
      // 点击后延迟读取实际状态，记录为用户 override
      setTimeout(() => {
        const enabled = isClearScreenEnabled();
        userClearScreenOverride = enabled ?? !(userClearScreenOverride ?? false);

        if (enabled === true)       showToast('清屏开');
        else if (enabled === false) showToast('清屏关');
        else                        showToast('清屏');
      }, 80);
      return;
    }

    // 找不到开关时 fallback 到快捷键
    dispatchShortcut('j');
    userClearScreenOverride = !(userClearScreenOverride ?? false);
    showToast('清屏');
  }

  function maybeResetForNewVideo(video) {
    const key = getVideoKey(video);
    if (!key) return;

    if (key !== lastVideoKey) {
      lastVideoKey = key;
      autoRateAppliedForVideo = '';
      // 如需切换新视频时恢复默认 1.25 倍速，可取消下一行注释：
      // userRateOverride = null;
    }
  }

  function adjustOnce() {
    if (!isVideoPage()) return;

    const video = findMainVideo();
    if (!video) {
      log('未找到主视频');
      return;
    }

    maybeResetForNewVideo(video);

    const result = {
      unmuted:        ensureUnmuted(video),
      rate:           ensureDesiredPlaybackRate(video),
      unfavorited:    ensureUnfavorited(),
      pageFullscreen: ensurePageFullscreen(),
      clearScreen:    ensureClearScreenEnabled(),
    };

    log('adjustOnce 结果', result, {
      playbackRate:          video.playbackRate,
      muted:                 video.muted,
      volume:                video.volume,
      url:                   location.href,
      userRateOverride,
      userFullscreenOverride,
      userClearScreenOverride,
    });
  }

  function scheduleAdjustSeries() {
    adjustOnce();
    for (const delay of RETRY_DELAYS) {
      setTimeout(() => {
        if (isVideoPage()) adjustOnce();
      }, delay);
    }
  }

  function onRouteChange() {
    if (!isVideoPage()) return;
    if (location.href === lastHandledUrl) return;

    lastHandledUrl = location.href;

    // 新页面重置用户 override，恢复自动管理
    userClearScreenOverride = null;
    userFullscreenOverride  = null;

    scheduleAdjustSeries();
  }

  function patchHistory() {
    const rawPushState = history.pushState;
    const rawReplaceState = history.replaceState;

    history.pushState = function (...args) {
      const ret = rawPushState.apply(this, args);
      setTimeout(onRouteChange, 0);
      return ret;
    };

    history.replaceState = function (...args) {
      const ret = rawReplaceState.apply(this, args);
      setTimeout(onRouteChange, 0);
      return ret;
    };

    window.addEventListener('popstate', () => {
      setTimeout(onRouteChange, 0);
    });
  }

  function watchDom() {
    const observer = new MutationObserver(() => {
      if (!isVideoPage()) return;
      if (mutationTimer) clearTimeout(mutationTimer);
      mutationTimer = setTimeout(() => adjustOnce(), 250);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  function watchVideoPlay() {
    document.addEventListener('play', (e) => {
      const target = e.target;
      if (target && target.tagName === 'VIDEO') {
        setTimeout(() => {
          maybeResetForNewVideo(target);
          ensureUnmuted(target);
          ensureDesiredPlaybackRate(target);
          ensureClearScreenEnabled();
        }, 120);
      }
    }, true);
  }

  function bindSpeedHotkeys() {
    document.addEventListener('keydown', (e) => {
      if (!isVideoPage()) return;
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        e.stopPropagation();
        adjustPlaybackRateByStep(1);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        e.stopPropagation();
        adjustPlaybackRateByStep(-1);
      }
    }, true);
  }

  function bindClearScreenHotkey() {
    document.addEventListener('keydown', (e) => {
      if (!isVideoPage()) return;
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        e.stopPropagation();
        toggleClearScreenByHotkey();
      }
    }, true);
  }

  // 监听 Y 键，用户手动切换全屏后记录 override，不再自动恢复
  function bindFullscreenHotkey() {
    document.addEventListener('keydown', (e) => {
      if (!isVideoPage()) return;
      if (isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'y' || e.key === 'Y') {
        // 不拦截事件，让网站原生逻辑正常执行
        setTimeout(() => {
          userFullscreenOverride = isPageFullscreen() ?? !(userFullscreenOverride ?? false);
          log('全屏 override 记录:', userFullscreenOverride);
        }, 150);
      }
    }, true);
  }

  function init() {
    if (initialized) return;
    initialized = true;

    installFProfileOpenDedupe();

    patchHistory();
    watchDom();
    watchVideoPlay();
    bindSpeedHotkeys();
    bindClearScreenHotkey();
    bindFullscreenHotkey();

    if (isVideoPage()) {
      lastHandledUrl = location.href;
      scheduleAdjustSeries();
    }
  }

  init();
})();