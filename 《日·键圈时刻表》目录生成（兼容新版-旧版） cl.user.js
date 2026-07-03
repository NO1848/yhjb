// ==UserScript==
// @name         《日·键圈时刻表》目录生成（兼容新版/旧版） cl
// @namespace    http://tampermonkey.net/
// @version      4.5
// @description  支持新版 opus 页面和旧版 read 页面，自动生成目录，支持评论区跳转，滚动隐藏头部，多区块高亮，美化目录样式
// @match        https://www.bilibili.com/opus/*
// @match        https://www.bilibili.com/read/*
// @grant        none
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/517774/%E3%80%8A%E6%97%A5%C2%B7%E9%94%AE%E5%9C%88%E6%97%B6%E5%88%BB%E8%A1%A8%E3%80%8B%E7%9B%AE%E5%BD%95%E7%94%9F%E6%88%90%EF%BC%88%E5%85%BC%E5%AE%B9%E6%96%B0%E7%89%88%E6%97%A7%E7%89%88%EF%BC%89.user.js
// @updateURL https://update.greasyfork.org/scripts/517774/%E3%80%8A%E6%97%A5%C2%B7%E9%94%AE%E5%9C%88%E6%97%B6%E5%88%BB%E8%A1%A8%E3%80%8B%E7%9B%AE%E5%BD%95%E7%94%9F%E6%88%90%EF%BC%88%E5%85%BC%E5%AE%B9%E6%96%B0%E7%89%88%E6%97%A7%E7%89%88%EF%BC%89.meta.js
// ==/UserScript==

(function () {
    'use strict';

    const isOpusPage = location.pathname.startsWith('/opus/');
    const isReadPage = location.pathname.startsWith('/read/');

    let lastScrollTop = 0;
    const headersToHide = [];

    // ── 注入全局样式 ──────────────────────────────────────────────
    const style = document.createElement('style');
    style.textContent = `
        #jqtoc-panel {
            position: fixed;
            left: 14px;
            top: 10px;
            width: 330px;
            max-height: calc(100vh - 28px);
            display: flex;
            flex-direction: column;
            background: linear-gradient(160deg, #fffdf7 0%, #fff8ee 100%);
            border-radius: 14px;
            box-shadow:
                0 2px 8px rgba(180,130,60,0.10),
                0 8px 32px rgba(120,80,20,0.13),
                inset 0 1px 0 rgba(255,255,255,0.9);
            border: 1.5px solid rgba(200,160,80,0.25);
            z-index: 9999;
            overflow: hidden;
           font-family: -apple-system, BlinkMacSystemFont, "Segoe UI",
             "PingFang SC", "Microsoft YaHei",
             "Helvetica Neue", Arial, sans-serif;
        }

        #jqtoc-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px 16px 10px;
            background: linear-gradient(90deg, #c8902a 0%, #e8b84b 60%, #c8902a 100%);
            border-bottom: 1px solid rgba(160,100,20,0.3);
            cursor: move;
            user-select: none;
            flex-shrink: 0;
        }

        #jqtoc-header-title {
            font-size: 14px;
            font-weight: 700;
            color: #fff;
            letter-spacing: 0.12em;
            text-shadow: 0 1px 3px rgba(100,60,0,0.35);
        }

        #jqtoc-header-title::before {
            content: '📋 ';
        }

        #jqtoc-toggle {
            background: rgba(255,255,255,0.25);
            border: 1px solid rgba(255,255,255,0.45);
            border-radius: 6px;
            color: #fff;
            font-size: 12px;
            padding: 2px 8px;
            cursor: pointer;
            transition: background 0.2s;
            line-height: 1.6;
            flex-shrink: 0;
            font-family: inherit;
        }

        #jqtoc-toggle:hover {
            background: rgba(255,255,255,0.40);
        }

        /* 内容区：默认不可滚动，鼠标移入才开启 */
        #jqtoc-body {
            padding: 10px 12px 12px;
            overflow-y: hidden;
            flex: 1 1 auto;
        }

        #jqtoc-body.scrollable {
            overflow-y: auto;
        }

        /* 始终隐藏滚动条视觉 */
        #jqtoc-body::-webkit-scrollbar {
            width: 0px;
            background: transparent;
        }

        .jqtoc-item {
            display: flex;
            align-items: baseline;
            gap: 6px;
            padding: 5px 8px;
            margin-bottom: 2px;
            border-radius: 7px;
            text-decoration: none;
            transition: background 0.15s, padding-left 0.15s;
            cursor: pointer;
        }

        .jqtoc-item:hover {
            background: rgba(200,144,42,0.10);
            padding-left: 12px;
        }

        .jqtoc-item.active {
            background: rgba(200,144,42,0.22);
        }

        .jqtoc-num {
            flex-shrink: 0;
            font-size: 11px;
            font-weight: 700;
            color: #b8781e;
            min-width: 22px;
            text-align: right;
            opacity: 0.85;
        }

        .jqtoc-text {
            font-size: 12.5px;
            color: #3a2a10;
            line-height: 1.55;
            word-break: break-all;
        }

        .jqtoc-item.highlight {
            background: linear-gradient(90deg, rgba(220,80,20,0.08) 0%, transparent 100%);
            border-left: 3px solid #e04a18;
            border-radius: 0 7px 7px 0;
            padding-left: 6px;
            margin-bottom: 4px;
        }

        .jqtoc-item.highlight:hover {
            padding-left: 10px;
        }

        .jqtoc-item.highlight .jqtoc-num {
            color: #c03010;
        }

        .jqtoc-item.highlight .jqtoc-text {
            font-weight: 700;
            font-size: 13px;
            color: #c03010;
        }

        .jqtoc-divider {
            height: 1px;
            background: linear-gradient(90deg, transparent, rgba(200,144,42,0.3), transparent);
            margin: 6px 4px;
        }

        #jqtoc-comment-link {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            margin: 8px 4px 2px;
            padding: 7px 12px;
            background: linear-gradient(90deg, #e04a18, #f07030);
            border-radius: 8px;
            text-decoration: none;
            color: #fff;
            font-size: 13px;
            font-weight: 700;
            letter-spacing: 0.08em;
            box-shadow: 0 2px 8px rgba(200,60,10,0.25);
            transition: opacity 0.2s, transform 0.15s;
        }

        #jqtoc-comment-link:hover {
            opacity: 0.88;
            transform: translateY(-1px);
        }

        #jqtoc-comment-link::before {
            content: '💬';
            font-size: 14px;
        }
    `;
    document.head.appendChild(style);

    // ── 隐藏头部 ──────────────────────────────────────────────────
    function hideHeaders() {
        if (isOpusPage) {
            const h1 = document.querySelector('.bili-header__bar') || document.querySelector('.bili-header__bar.mini-header');
            const h2 = document.querySelector('.fixed-author-header') || document.querySelector('.opus-header-fixed');
            if (h1) headersToHide.push(h1);
            if (h2) headersToHide.push(h2);
        } else if (isReadPage) {
            const h1 = document.querySelector('#bili-header-container');
            const h2 = document.querySelector('.fixed-top-header');
            if (h1) headersToHide.push(h1);
            if (h2) headersToHide.push(h2);
        }
        if (headersToHide.length > 0) {
            window.addEventListener('scroll', () => {
                const cur = window.scrollY || document.documentElement.scrollTop;
                headersToHide.forEach(h => {
                    h.style.transition = 'top 0.3s';
                    h.style.top = cur > lastScrollTop ? '-100px' : '0';
                });
                lastScrollTop = cur <= 0 ? 0 : cur;
            });
        }
    }

    setTimeout(hideHeaders, 1000);

    // ── 构建面板结构 ───────────────────────────────────────────────
    const panel = document.createElement('div');
    panel.id = 'jqtoc-panel';

    // 标题栏
    const header = document.createElement('div');
    header.id = 'jqtoc-header';

    const titleEl = document.createElement('span');
    titleEl.id = 'jqtoc-header-title';
    titleEl.innerText = '目录';

    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'jqtoc-toggle';
    toggleBtn.innerText = '收起';

    header.appendChild(titleEl);
    header.appendChild(toggleBtn);
    panel.appendChild(header);

    // 内容区
    const body = document.createElement('div');
    body.id = 'jqtoc-body';
    panel.appendChild(body);

    // 鼠标移入才允许滚动，移出恢复隐藏
    body.addEventListener('mouseenter', () => {
        body.classList.add('scrollable');
    });
    body.addEventListener('mouseleave', () => {
        body.classList.remove('scrollable');
    });

    // 收起 / 展开
    let collapsed = false;
    toggleBtn.addEventListener('click', () => {
        collapsed = !collapsed;
        body.style.display = collapsed ? 'none' : '';
        toggleBtn.innerText = collapsed ? '展开' : '收起';
    });

    // ── 拖拽移动 ──────────────────────────────────────────────────
    let dragOffsetX = 0, dragOffsetY = 0, isDragging = false;
    header.addEventListener('mousedown', e => {
        isDragging = true;
        dragOffsetX = e.clientX - panel.getBoundingClientRect().left;
        dragOffsetY = e.clientY - panel.getBoundingClientRect().top;
        document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', e => {
        if (!isDragging) return;
        panel.style.left = (e.clientX - dragOffsetX) + 'px';
        panel.style.top  = (e.clientY - dragOffsetY) + 'px';
    });
    document.addEventListener('mouseup', () => {
        isDragging = false;
        document.body.style.userSelect = '';
    });

    // ── 工具：向前查找汉字数字 ────────────────────────────────────
    function getPrecedingChineseNumber(node) {
        let sibling = node.previousElementSibling;
        let count = 0;
        while (sibling && count < 2) {
            if (sibling.tagName === 'P') {
                const text = sibling.innerText.trim();
                // 仅由汉字数字 + 可选标点组成的 <p>
                const match = text.match(/^([一二三四五六七八九十百千]+[、。．.：:\s]?)\s*$/);
                if (match) return match[1].replace(/[、。．.：:\s]+$/, '、');
            }
            sibling = sibling.previousElementSibling;
            count++;
        }
        return '';
    }

    // ── 高亮关键词 ────────────────────────────────────────────────
    const highlightKeywords = ["置顶区", "消息区", "日常区", "常驻区"];

    // ── 创建目录条目 ──────────────────────────────────────────────
    function createTocItem(text, id, prefix, isHighlight) {
        const a = document.createElement('a');
        a.href = '#' + id;
        a.className = 'jqtoc-item' + (isHighlight ? ' highlight' : '');

        const numSpan = document.createElement('span');
        numSpan.className = 'jqtoc-num';
        numSpan.innerText = prefix || '';

        const textSpan = document.createElement('span');
        textSpan.className = 'jqtoc-text';
        textSpan.innerText = text;

        a.appendChild(numSpan);
        a.appendChild(textSpan);

        // 平滑滚动
        a.addEventListener('click', e => {
            e.preventDefault();

            body.querySelectorAll('.jqtoc-item.active').forEach(item => {
                item.classList.remove('active');
            });
            a.classList.add('active');

            const target = document.getElementById(id);
            if (target) target.scrollIntoView({ block: 'start' });;
        });

        return a;
    }

    // ── 生成目录 ──────────────────────────────────────────────────
    function generateTOC() {
        if (isOpusPage) {
            const contentRoot = document.querySelector('.opus-detail') || document.body;

            // 候选节点：h1/h2/h3、p strong、以及 p 本身（用于兜底大字体 p 标题）
            const candidates = contentRoot.querySelectorAll('h1, h2, h3, p');

            // 已处理过的 DOM 节点（防止 p > strong 和 p 本身重复计入）
            const seen = new Set();
            let tocIndex = 0;

            candidates.forEach(node => {
                // 先尝试内部的 strong（原有逻辑）
                const strongs = node.tagName === 'P' ? node.querySelectorAll('strong') : [];
                let handled = false;

                strongs.forEach(strong => {
                    if (seen.has(strong)) return;
                    const text = strong.innerText.trim();
                    if (!text) return;
                    const fontSize = parseFloat(window.getComputedStyle(strong).fontSize);
                    if (fontSize < 18) return;

                    seen.add(strong);
                    seen.add(node); // 父 p 已处理，不再重复
                    handled = true;

                    const id = 'toc-header-' + tocIndex++;
                    strong.id = id;

                    let prefix = getPrecedingChineseNumber(node); // strong 的父 p
                    if (!prefix) prefix = getPrecedingChineseNumber(node.parentElement);

                    const isHighlight = highlightKeywords.some(k => text.includes(k));
                    body.appendChild(createTocItem(text, id, prefix, isHighlight));
                });

                if (handled || seen.has(node)) return;

                // p 本身没有 strong 子节点，直接检测 p 的字号
                const text = node.innerText.trim();
                if (!text) return;
                const fontSize = parseFloat(window.getComputedStyle(node).fontSize);
                if (fontSize < 18) return;

                // 排除纯图片/空白段落
                if (node.querySelector('img') && text.length === 0) return;

                seen.add(node);
                const id = 'toc-header-' + tocIndex++;
                node.id = id;

                let prefix = getPrecedingChineseNumber(node);
                if (!prefix && node.parentElement) {
                    prefix = getPrecedingChineseNumber(node.parentElement);
                }

                const isHighlight = highlightKeywords.some(k => text.includes(k));
                body.appendChild(createTocItem(text, id, prefix, isHighlight));
            });

        } else if (isReadPage) {
            const h1Tags = document.querySelectorAll('h1');
            h1Tags.forEach((h1, index) => {
                const text = h1.textContent.trim();
                if (!text) return;

                const id = 'toc-header-' + index;
                h1.id = id;

                let prefix = getPrecedingChineseNumber(h1);
                if (!prefix && h1.parentElement) {
                    prefix = getPrecedingChineseNumber(h1.parentElement);
                }

                const isHighlight = highlightKeywords.some(k => text.includes(k));
                body.appendChild(createTocItem(text, id, prefix, isHighlight));
            });
        }
    }

    // ── 评论区入口 ────────────────────────────────────────────────
    function addCommentLink() {
        let targetId = null;

        if (isReadPage) {
            const el = document.querySelector('#comment-wrapper.comment-wrapper');
            if (el) targetId = 'comment-wrapper';
        } else if (isOpusPage) {
            const el = document.querySelector('#commentapp') ||
                       document.querySelector('.opus-comment') ||
                       document.querySelector('.bili-tabs.opus-tabs');
            if (el) {
                el.id = 'opus-comment-section';
                targetId = 'opus-comment-section';
            }
        }

        if (!targetId) return;

        // 分隔线
        const divider = document.createElement('div');
        divider.className = 'jqtoc-divider';
        body.appendChild(divider);

        const link = document.createElement('a');
        link.id = 'jqtoc-comment-link';
        link.href = '#' + targetId;
        link.innerText = '跳转评论区';
        link.addEventListener('click', e => {
            e.preventDefault();
            const target = document.getElementById(targetId);
            if (target) target.scrollIntoView({ block: 'start' });;
        });
        body.appendChild(link);
    }

    // ── 挂载 ──────────────────────────────────────────────────────
    setTimeout(() => {
        generateTOC();
        addCommentLink();
        if (body.childElementCount > 0) {
            document.body.appendChild(panel);
        }
    }, 1500);

})();