// ==UserScript==
// @name         一键搜索 + AI 快开（合并版）
// @namespace    http://tampermonkey.net/
// @version      3.0.0
// @description  双击键搜索 + Alt弹窗 + 双击c→ChatGPT + 双击f→Claude
// @match        http://*/*
// @match        https://*/*
// @match        *://chatgpt.com/*
// @match        *://claude.ai/*
// @grant        GM_openInTab
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

(function () {
  'use strict';

  // ─────────────────────────────────────────────
  // ChatGPT 页面
  // ─────────────────────────────────────────────
  if (location.hostname === 'chatgpt.com') {
    const pending = GM_getValue('pendingChatGPT', '');
    if (pending) {
      GM_setValue('pendingChatGPT', '');
      waitAndSendChatGPT(pending);
    }
    return;
  }

  // ─────────────────────────────────────────────
  // Claude 页面
  // ─────────────────────────────────────────────
  if (location.hostname === 'claude.ai') {
    const pending = GM_getValue('pendingClaude', '');
    if (pending) {
      GM_setValue('pendingClaude', '');
      waitAndSendClaude(pending);
    }
    return;
  }

  // ─────────────────────────────────────────────
  // 搜索引擎配置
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

  const DOUBLE_DELAY = 400;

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

  function getSelectedText() {
    return window.getSelection().toString().trim();
  }

  function isInputActive() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  // ─────────────────────────────────────────────
  // 双击检测器
  // ─────────────────────────────────────────────
  function createDoubleDetector(delay) {
    const lastMap = {};
    return function (key) {
      const now = Date.now();
      const isDouble = (now - (lastMap[key] || 0)) < delay;
      lastMap[key] = isDouble ? 0 : now;
      return isDouble;
    };
  }

  const normalDetector = createDoubleDetector(DOUBLE_DELAY);
  const altDetector    = createDoubleDetector(DOUBLE_DELAY);

  // ─────────────────────────────────────────────
  // 主事件
  // ─────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (isInputActive()) return;

    const key = e.key.toLowerCase();

    // ── Alt 双击：弹窗搜索 ──
    if (e.altKey) {
      if (!ENGINES[key]) return;
      if (!altDetector(key)) return;
      e.preventDefault();
      showPopup(ENGINES[key]);
      return;
    }

    if (e.ctrlKey || e.metaKey) return;
    if (!normalDetector(key)) return;

    // ── 双击 c：打开 ChatGPT ──
    if (key === 'c') {
      e.preventDefault();
      const query = getSelectedText() || prompt('[ChatGPT] 输入内容:');
      if (!query) return;
      GM_setValue('pendingChatGPT', query);
      window.open('https://chatgpt.com/', '_blank');
      return;
    }

    // ── 双击 f：打开 Claude ──
    if (key === 'f') {
      e.preventDefault();
      const query = getSelectedText() || prompt('[Claude] 输入内容:');
      if (!query) return;
      GM_setValue('pendingClaude', query);
      window.open('https://claude.ai/new', '_blank');
      return;
    }

    // ── 双击 a：全平台搜索 ──
    if (key === 'a') {
      e.preventDefault();
      const query = getSelectedText() || prompt('全平台搜索:');
      if (!query) return;
      openMultiple(query);
      return;
    }

    // ── 双击其他搜索键 ──
    if (!ENGINES[key]) return;
    e.preventDefault();
    const query = getSelectedText() || prompt(`搜索 ${ENGINES[key].name}:`);
    if (!query) return;
    openSearch(ENGINES[key].url, query);
  });

  // ─────────────────────────────────────────────
  // 样式
  // ─────────────────────────────────────────────
  function injectStyle() {
    if (document.getElementById('qs-style')) return;
    const style = document.createElement('style');
    style.id = 'qs-style';
    style.textContent = `
      #qs-overlay {
        position: fixed; inset: 0; z-index: 999998;
      }
      #qs-popup {
        position: fixed; top: 22%; left: 50%;
        transform: translateX(-50%);
        background: #fff; padding: 14px 16px;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.18);
        z-index: 999999; min-width: 300px;
        font-family: system-ui, sans-serif;
      }
      #qs-header {
        display: flex; justify-content: space-between;
        cursor: move; font-weight: 600; margin-bottom: 10px;
      }
      #qs-close { border: none; background: none; cursor: pointer; }
      #qs-input {
        width: 100%; padding: 8px; border-radius: 8px;
        border: 1px solid #ddd; outline: none;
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
    const selected = getSelectedText();
    if (selected) { input.value = selected; input.select(); }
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
    enableDrag(box, box.querySelector('#qs-header'));
  }

  function removePopup() {
    document.getElementById('qs-popup')?.remove();
    document.getElementById('qs-overlay')?.remove();
  }

  // ─────────────────────────────────────────────
  // 拖拽
  // ─────────────────────────────────────────────
  function enableDrag(box, handle) {
    handle.addEventListener('pointerdown', e => {
      const rect = box.getBoundingClientRect();
      const startX = e.clientX, startY = e.clientY;
      const onMove = ev => {
        box.style.left = rect.left + ev.clientX - startX + 'px';
        box.style.top  = rect.top  + ev.clientY - startY + 'px';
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

  // ─────────────────────────────────────────────
  // ChatGPT 填入
  // ─────────────────────────────────────────────
  function waitAndSendChatGPT(text) {
    const maxWait = 10000, interval = 300;
    let waited = 0;
    const timer = setInterval(() => {
      waited += interval;
      const editor =
        document.querySelector('#prompt-textarea') ||
        document.querySelector('div[contenteditable="true"]');
      if (editor) {
        clearInterval(timer);
        editor.focus();
        if (editor.tagName === 'TEXTAREA') {
          const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLTextAreaElement.prototype, 'value'
          ).set;
          nativeSetter.call(editor, text);
          editor.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('insertText', false, text);
        }
        setTimeout(() => {
          const btn =
            document.querySelector('button[data-testid="send-button"]') ||
            document.querySelector('button[aria-label="Send prompt"]') ||
            document.querySelector('button[aria-label="发送提示"]');
          if (btn) btn.click();
        }, 600);
      }
      if (waited >= maxWait) clearInterval(timer);
    }, interval);
  }

  // ─────────────────────────────────────────────
  // Claude 填入
  // ─────────────────────────────────────────────
  function waitAndSendClaude(text) {
    const maxWait = 15000, interval = 300;
    let waited = 0;
    const timer = setInterval(() => {
      waited += interval;
      const editor =
        document.querySelector('div.ProseMirror[contenteditable="true"]') ||
        document.querySelector('[data-testid="chat-input"]') ||
        document.querySelector('div[contenteditable="true"]');
      if (editor) {
        clearInterval(timer);
        editor.focus();
        document.execCommand('insertText', false, text);
        setTimeout(() => {
          editor.focus();
          editor.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', code: 'Enter', keyCode: 13,
            bubbles: true, cancelable: true
          }));
          setTimeout(() => {
            const btn = [...document.querySelectorAll('button')]
              .find(b => !b.disabled && (
                b.getAttribute('aria-label')?.toLowerCase().includes('send') ||
                (b.querySelector('svg') && b.closest('form'))
              ));
            if (btn) btn.click();
          }, 100);
        }, 800);
      }
      if (waited >= maxWait) clearInterval(timer);
    }, interval);
  }

})();