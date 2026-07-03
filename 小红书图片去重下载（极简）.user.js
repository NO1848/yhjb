// ==UserScript==
// @name         小红书图片去重下载（极简）
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  下载当前页面所有可见图片，自动去掉重复 URL，快捷键 M 触发
// @match        https://www.xiaohongshu.com/*
// @grant        GM_download
// @grant        GM_addStyle
// ==/UserScript==
(function () {
    'use strict';
    /* ========= 按钮样式 ========= */
    GM_addStyle(`
        .xhs-simple-download {
            position: fixed;
            right: 40px;
            bottom: 40px;
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: #ff2442;
            color: #fff;
            font-size: 22px;
            border: none;
            cursor: pointer;
            z-index: 9999;
            box-shadow: 0 4px 12px rgba(0,0,0,.3);
        }
    `);
    /* ========= 创建按钮 ========= */
    const btn = document.createElement('button');
    btn.className = 'xhs-simple-download';
    btn.textContent = '↓';
    document.body.appendChild(btn);
    /* ========= 点击下载 ========= */
    btn.addEventListener('click', () => {
        const imgs = Array.from(document.querySelectorAll('.img-container img'))
            .filter(img => {
                const r = img.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
            });
        if (!imgs.length) {
            alert('未找到可下载的图片');
            return;
        }
        const baseName = getSafeFileName(document.title);
        const urlSet = new Set();
        let counter = 1;
        imgs.forEach(img => {
            let url = img.src || img.dataset.src;
            if (!url) return;
            if (url.startsWith('//')) url = 'https:' + url;
            if (urlSet.has(url)) return;
            urlSet.add(url);
            const ext = getExt(url);
            const name = `${baseName}_${counter}.${ext}`;
            counter++;
            GM_download({ url, name });
        });
    });
    /* ========= 快捷键 M ========= */
    document.addEventListener('keydown', (e) => {
        if (e.key === 'm' || e.key === 'M') {
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
            btn.click();
        }
    });
    /* ========= 工具函数 ========= */
    function getExt(url) {
        const m = url.match(/\.(jpg|jpeg|png|webp)/i);
        return m ? m[1] : 'jpg';
    }
    function getSafeFileName(name) {
        return name
            .replace(/[<>:"/\\|?*]/g, '_')
            .replace(/\s+/g, '_')
            .slice(0, 60);
    }
})();