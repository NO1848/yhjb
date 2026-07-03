// ==UserScript==
// @name         X 推文工具箱（后台打开 + 图片合成 JPG）
// @namespace    https://tampermonkey.net/
// @version      3.0
// @description  在推文操作栏中添加「后台打开推文」和「合成图片（JPG）」按钮
// @match        https://x.com/*
// @match        https://mobile.x.com/*
// @match        https://twitter.com/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
    'use strict';

    /* ========= Toast ========= */
    function showToast(text) {
        const toast = document.createElement('div');
        toast.textContent = text;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 100000;
            padding: 10px 16px;
            background: rgba(0,0,0,.75);
            color: #fff;
            font-size: 14px;
            border-radius: 8px;
            opacity: 0;
            transition: opacity .25s ease;
            pointer-events: none;
        `;
        document.body.appendChild(toast);
        requestAnimationFrame(() => toast.style.opacity = '1');
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 250);
        }, 1600);
    }

    /* ========= Tweet Helpers ========= */
    function getTweetInfo(article) {
        const link = article.querySelector('a[href*="/status/"]');
        if (!link) return null;
        const match = link.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
        if (!match) return null;
        return { username: match[1], tweetId: match[2], url: link.href };
    }

    function getImageUrls(article) {
        const urls = [];
        article.querySelectorAll('img').forEach(img => {
            if (!img.src?.includes('pbs.twimg.com/media/')) return;
            const u = new URL(img.src);
            u.searchParams.set('name', 'orig');
            if (!urls.includes(u.toString())) urls.push(u.toString());
        });
        return urls;
    }

    /* ========= Image Merge ========= */
    async function mergeImages(article) {
        const urls = getImageUrls(article);
        const info = getTweetInfo(article);

        if (!urls.length || !info) {
            showToast('未检测到可合成的图片');
            return;
        }

        showToast('正在合成图片…');

        const images = await Promise.all(
            urls.map(u => new Promise((res, rej) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => res(img);
                img.onerror = rej;
                img.src = u;
            }))
        );

        const width = Math.max(...images.map(i => i.width));
        const height = images.reduce((sum, i) => sum + i.height, 0);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        let y = 0;
        images.forEach(img => {
            ctx.drawImage(img, 0, y);
            y += img.height;
        });

        const blob = await new Promise(resolve =>
            canvas.toBlob(resolve, 'image/jpeg', 1)
        );

        const filename = `x_${info.username}_${info.tweetId}.jpg`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);

        showToast('合成完成，已下载');
    }

    /* ========= UI ========= */
    function addButtons(article) {
        if (article.dataset.toolboxAdded) return;
        article.dataset.toolboxAdded = 'true';

        const btnGroup = article.querySelector('div[role="group"]:last-of-type');
        if (!btnGroup) return;

        const shareBtn = Array.from(btnGroup.querySelectorAll(':scope>div>div')).pop();
        if (!shareBtn) return;

        const info = getTweetInfo(article);
        if (!info) return;

        /* --- 后台打开按钮 --- */
        const openBtn = shareBtn.cloneNode(true);
        openBtn.querySelector('svg').innerHTML = `
            <g>
                <path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14
                c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7z
                M14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/>
            </g>
        `;
        openBtn.setAttribute('aria-label', '后台打开推文');
        openBtn.title = '后台打开推文';
        openBtn.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            GM_openInTab(info.url, { active: false, insert: true, setParent: true });
        };

        /* --- 合成图片按钮 --- */
        const mergeBtn = shareBtn.cloneNode(true);
        mergeBtn.querySelector('svg').innerHTML = `
            <g>
                <path d="M3 3h18v2H3V3zm0 7h18v2H3v-2zm0 7h18v2H3v-2z"/>
            </g>
        `;
        mergeBtn.setAttribute('aria-label', '合成图片');
        mergeBtn.title = '合成图片';
        mergeBtn.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            mergeImages(article);
        };

        btnGroup.appendChild(openBtn);
        btnGroup.appendChild(mergeBtn);

        openBtn.style.marginLeft = '10px';
        mergeBtn.style.marginLeft = '10px';
    }

    /* ========= Observer ========= */
    function observeTimeline() {
        const observer = new MutationObserver(mutations => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    const articles = node.tagName === 'ARTICLE'
                        ? [node]
                        : node.querySelectorAll?.('article');
                    articles && articles.forEach(addButtons);
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    document.querySelectorAll('article').forEach(addButtons);
    observeTimeline();
})();
