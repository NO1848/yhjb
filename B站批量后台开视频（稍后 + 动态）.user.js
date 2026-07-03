// ==UserScript==
// @name         B站批量后台开视频（稍后 + 动态）
// @namespace    http://tampermonkey.net/
// @version      1.1
// @match        *://www.bilibili.com/watchlater/*
// @match        *://t.bilibili.com/*
// @grant        GM_openInTab
// ==/UserScript==
(function () {
    'use strict';

    // 两页唯一的差异：卡片选择器 + 链接选择器 + 默认数量
    const cfg = location.hostname === 't.bilibili.com'
        ? { card: '.bili-dyn-list__item',       link: 'a.bili-dyn-card-video',                   n: 18 }
        : { card: '.video-card.video-card--list', link: '.bili-video-card__cover a.bili-cover-card', n: 20 };

    let idx = 0, n = cfg.n;

    function open() {
        const items = document.querySelectorAll(cfg.card);
        if (idx >= items.length) idx = 0;
        const end = Math.min(idx + n, items.length);
        for (let i = idx; i < end; i++) {
            const a = items[i].querySelector(cfg.link);
            if (a?.href) GM_openInTab(a.href, { active: false, insert: true });
        }
        idx = end;
        const p = document.getElementById('bv-p');
        if (p) p.textContent = items.length ? `${idx}/${items.length}` : '';
    }

    function inject() {
        const li = document.querySelector('a.download-client-trigger')?.closest('li');
        if (!li) return false;
        document.head.insertAdjacentHTML('beforeend', `<style>
            #bv{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;
                gap:1px;padding:0 12px;height:48px;min-width:64px;
                background:rgba(251,114,153,.1);border:1px solid rgba(251,114,153,.35);
                border-radius:8px;cursor:pointer;font-family:inherit;
                transition:background .2s,border-color .2s,color .2s;user-select:none;}
            #bv:hover{background:rgba(251,114,153,.18);border-color:#FB7299;color:#FB7299;}
            #bv:active{transform:scale(.96);}
            #bv-n{font-weight:700;font-size:20px;color:#FB7299;line-height:1;
                transition:transform .15s cubic-bezier(.34,1.56,.64,1);}
            #bv-n.bump{transform:scale(1.4);}
            #bv-p{font-size:10px;color:#c0c4cc;line-height:1;}
        </style>`);
        const wrap = document.createElement('li');
        wrap.style.cssText = 'list-style:none;display:flex;align-items:center;';
        wrap.innerHTML = `<button id="bv" title="点击开视频·滚轮调数量">
            <span id="bv-n">${n}</span><span id="bv-p"></span>
        </button>`;
        li.replaceWith(wrap);
        document.getElementById('bv').addEventListener('click', open);
        document.getElementById('bv').addEventListener('wheel', e => {
            e.preventDefault();
            n = Math.min(50, Math.max(1, n + (e.deltaY < 0 ? 1 : -1)));
            const el = document.getElementById('bv-n');
            el.textContent = n;
            el.classList.remove('bump');
            void el.offsetWidth;
            el.classList.add('bump');
            setTimeout(() => el.classList.remove('bump'), 200);
        }, { passive: false });
        return true;
    }

    function tryInject() { inject() || setTimeout(tryInject, 400); }
    document.readyState === 'loading'
        ? document.addEventListener('DOMContentLoaded', tryInject)
        : tryInject();
})();