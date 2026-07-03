// ==UserScript==
// @name         Chaturbate 批量后台开房间
// @namespace    http://tampermonkey.net/
// @version      1.1
// @match        https://chaturbate.com/followed-cams/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
  'use strict';

  let idx = 0, n = 14;

  function open() {
    const container = document.querySelector('.HomepagePaginatedRoomlist');
    if (!container) return;

    const cards = [...container.querySelectorAll('.RoomCard')];
    if (idx >= cards.length) idx = 0;

    const end = Math.min(idx + n, cards.length);
    for (let i = idx; i < end; i++) {
      const a = cards[i].querySelector('a[data-room]');
      if (a?.href) GM_openInTab(a.href, { active: false, insert: true });
    }
    idx = end;

    const p = document.getElementById('cb-p');
    if (p) p.textContent = cards.length ? `${idx}/${cards.length}` : '';
  }

  document.head.insertAdjacentHTML('beforeend', `<style>
    #cb-btn {
      position: fixed; top: 60px; right: 16px; z-index: 9999;
      display: inline-flex; flex-direction: column; align-items: center;
      justify-content: center; gap: 1px; padding: 0 12px;
      height: 48px; min-width: 64px;
      background: rgba(244,115,33,.1); border: 1px solid rgba(244,115,33,.35);
      border-radius: 8px; cursor: pointer; font-family: inherit;
      transition: background .2s, border-color .2s; user-select: none;
    }
    #cb-btn:hover { background: rgba(244,115,33,.2); border-color: #f47321; }
    #cb-btn:active { transform: scale(.96); }
    #cb-n {
      font-weight: 700; font-size: 20px; color: #f47321; line-height: 1;
      transition: transform .15s cubic-bezier(.34,1.56,.64,1);
    }
    #cb-n.bump { transform: scale(1.4); }
    #cb-p { font-size: 10px; color: #aaa; line-height: 1; }
  </style>`);

  const btn = document.createElement('button');
  btn.id = 'cb-btn';
  btn.title = '点击批量开房间 · 滚轮调数量';
  btn.innerHTML = `<span id="cb-n">${n}</span><span id="cb-p"></span>`;
  document.body.appendChild(btn);

  btn.addEventListener('click', open);
  btn.addEventListener('wheel', e => {
    e.preventDefault();
    n = Math.min(50, Math.max(1, n + (e.deltaY < 0 ? 1 : -1)));
    const el = document.getElementById('cb-n');
    el.textContent = n;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 200);
  }, { passive: false });

})();