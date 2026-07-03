// ==UserScript==
// @name         一键搜索（进阶优化版）
// @namespace    http://tampermonkey.net/
// @version      2.0.0
// @description  双击键搜索 + Alt弹窗 + 更强扩展性 + 性能优化
// @match        http://*/*
// @match        https://*/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
  'use strict';

  // ─────────────────────────────────────────────
  // 配置
  // ─────────────────────────────────────────────
  const ENGINES = {
    g: { name: 'Google',   url: 'https://www.google.com/search?q=' },
    b: { name: 'Bilibili', url: 'https://search.bilibili.com/all?keyword=' },
    y: { name: 'YouTube',  url: 'https://www.youtube.com/results?search_query=' },
    s: { name: '百度',      url: 'https://www.baidu.com/s?wd=' },
    t: { name: '淘宝',      url: 'https://s.taobao.com/search?q=' },
    j: { name: '京东',      url: 'https://search.jd.com/Search?keyword=' },
    w: { name: '微博',      url: 'https://s.weibo.com/weibo?q=' },
    d: { name: '抖音',      url: 'https://www.douyin.com/search/' },
    x: { name: 'X',        url: 'https://twitter.com/search?q=' },
    h: { name: '小红书',    url: 'https://www.xiaohongshu.com/search_result?keyword=' },
  };

  const DOUBLE_DELAY = 240;

  // ─────────────────────────────────────────────
  // 工具函数
  // ─────────────────────────────────────────────
  function openSearch(url, query) {
    GM_openInTab(url + encodeURIComponent(query), { active: false });
  }

  function openMultiple(query) {
    Object.values(ENGINES).forEach((e, i) => {
      setTimeout(() => openSearch(e.url, query), i * 120);
    });
  }

  function getSelection() {
    return window.getSelection().toString().trim();
  }

  function isInputActive() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  // ─────────────────────────────────────────────
  // 双击检测器（复用）
  // ─────────────────────────────────────────────
  function createDoubleDetector(delay) {
    let lastKey = '';
    let lastTime = 0;

    return function (key) {
      const now = Date.now();
      const isDouble = key === lastKey && (now - lastTime) < delay;

      lastKey = key;
      lastTime = now;

      return isDouble;
    };
  }

  const normalDetector = createDoubleDetector(DOUBLE_DELAY);
  const altDetector = createDoubleDetector(DOUBLE_DELAY);

  // ─────────────────────────────────────────────
  // 主事件入口（统一）
  // ─────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (isInputActive()) return;

    const key = e.key.toLowerCase();
    const isAlt = e.altKey;

    if (isAlt) {
      if (!ENGINES[key]) return;
      if (!altDetector(key)) return;

      e.preventDefault();
      showPopup(ENGINES[key]);
      return;
    }

    if (e.ctrlKey || e.metaKey) return;

    if (!normalDetector(key)) return;

    const isAll = key === 'a';
    if (!isAll && !ENGINES[key]) return;

    e.preventDefault();

    const query = getSelection() || prompt(isAll ? '全平台搜索:' : `搜索 ${ENGINES[key].name}:`);
    if (!query) return;

    isAll ? openMultiple(query) : openSearch(ENGINES[key].url, query);
  });

  // ─────────────────────────────────────────────
  // 样式（只注入一次）
  // ─────────────────────────────────────────────
  function injectStyle() {
    if (document.getElementById('qs-style')) return;

    const style = document.createElement('style');
    style.id = 'qs-style';
    style.textContent = `
      #qs-overlay {
        position: fixed;
        inset: 0;
        z-index: 999998;
      }
      #qs-popup {
        position: fixed;
        top: 22%;
        left: 50%;
        transform: translateX(-50%);
        background: #fff;
        padding: 14px 16px;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.18);
        z-index: 999999;
        min-width: 300px;
        font-family: system-ui, sans-serif;
      }
      #qs-header {
        display: flex;
        justify-content: space-between;
        cursor: move;
        font-weight: 600;
        margin-bottom: 10px;
      }
      #qs-close {
        border: none;
        background: none;
        cursor: pointer;
      }
      #qs-input {
        width: 100%;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid #ddd;
        outline: none;
      }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────
  // Popup
  // ─────────────────────────────────────────────
  function showPopup(engine) {
    removePopup();
    injectStyle();

    const overlay = document.createElement('div');
    overlay.id = 'qs-overlay';

    const box = document.createElement('div');
    box.id = 'qs-popup';

    box.innerHTML = `
      <div id="qs-header">
        <span>🔍 ${engine.name}</span>
        <button id="qs-close">✕</button>
      </div>
      <input id="qs-input" placeholder="输入关键词回车搜索">
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(box);

    const input = box.querySelector('#qs-input');
    const header = box.querySelector('#qs-header');

    // 填充选中内容
    const selected = getSelection();
    if (selected) {
      input.value = selected;
      input.select();
    }

    input.focus();

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && input.value.trim()) {
        openSearch(engine.url, input.value.trim());
        removePopup();
      }
      if (e.key === 'Escape') removePopup();
      e.stopPropagation();
    });

    box.querySelector('#qs-close').onclick = removePopup;
    overlay.onclick = removePopup;

    enableDrag(box, header);
  }

  function removePopup() {
    document.getElementById('qs-popup')?.remove();
    document.getElementById('qs-overlay')?.remove();
  }

  // ─────────────────────────────────────────────
  // 拖拽（升级 Pointer）
  // ─────────────────────────────────────────────
  function enableDrag(box, handle) {
    handle.addEventListener('pointerdown', e => {
      const rect = box.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;

      const onMove = ev => {
        box.style.left = rect.left + ev.clientX - startX + 'px';
        box.style.top  = rect.top + ev.clientY - startY + 'px';
        box.style.transform = 'none';
      };

      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  }

})();