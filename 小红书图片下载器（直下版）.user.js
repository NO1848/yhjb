// ==UserScript==
// @name         小红书图片下载器（直下版）
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  小红书图片下载器：基于 MD5 去重，图片直接下载（不打包 ZIP）
// @author       pleia
// @match        https://www.xiaohongshu.com/*
// @grant        GM_download
// @grant        GM_addStyle
// @grant        unsafeWindow
// @connect      *
// @license      MIT
// ==/UserScript==

(function () {
    'use strict';

    /* ========= 仅保留 SparkMD5 ========= */
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/spark-md5/3.0.2/spark-md5.min.js';
    script.onload = init;
    document.head.appendChild(script);

    /* ========= 样式 ========= */
    GM_addStyle(`
        .xhs-download-btn {
            position: fixed;
            bottom: 50px;
            right: 50px;
            width: 60px;
            height: 60px;
            border-radius: 50%;
            background: linear-gradient(135deg, #ff2442, #ff768a);
            color: #fff;
            border: none;
            cursor: pointer;
            z-index: 9999;
            font-size: 18px;
            box-shadow: 0 4px 20px rgba(255,36,66,.4);
        }
        .download-progress {
            position: fixed;
            bottom: 120px;
            right: 50px;
            background: rgba(0,0,0,.7);
            color: #fff;
            padding: 8px 14px;
            border-radius: 20px;
            font-size: 14px;
            display: none;
            z-index: 9998;
        }
        .download-progress.show {
            display: block;
        }
    `);

    /* ========= 初始化 ========= */
    function init() {
        const btn = document.createElement('button');
        btn.className = 'xhs-download-btn';
        btn.textContent = '↓';
        document.body.appendChild(btn);

        const progress = document.createElement('div');
        progress.className = 'download-progress';
        document.body.appendChild(progress);

        btn.addEventListener('click', async () => {
            const title = getSafeFileName(document.title);
            const containers = document.querySelectorAll('.img-container');
            if (!containers.length) {
                alert('未找到图片');
                return;
            }

            const imgs = getVisibleImages(containers);
            if (!imgs.length) {
                alert('未找到可见图片');
                return;
            }

            progress.classList.add('show');
            progress.textContent = '计算图片哈希中...';

            const uniqueImages = await getUniqueImagesByHash(imgs, progress);

            progress.textContent = `开始下载 ${uniqueImages.length} 张图片`;

            await downloadMultipleImagesDirectly(uniqueImages, title, progress);

            progress.textContent = '下载完成';
            setTimeout(() => progress.classList.remove('show'), 2500);
        });
    }

    /* ========= 工具函数 ========= */

    function getVisibleImages(containers) {
        const list = [];
        containers.forEach(c =>
            c.querySelectorAll('img').forEach(img => {
                const r = img.getBoundingClientRect();
                if (r.width && r.height) list.push(img);
            })
        );
        return list;
    }

    async function getUniqueImagesByHash(images, progress) {
        const set = new Set();
        const result = [];

        for (let i = 0; i < images.length; i++) {
            progress.textContent = `计算哈希 ${i + 1}/${images.length}`;
            try {
                const hash = await getImageHash(images[i]);
                if (!set.has(hash)) {
                    set.add(hash);
                    result.push({ element: images[i], hash });
                }
            } catch {
                result.push({ element: images[i], hash: null });
            }
        }
        return result;
    }

    async function getImageHash(img) {
        let url = img.src || img.dataset.src;
        if (!url) throw 'no src';
        if (url.startsWith('//')) url = 'https:' + url;

        const buf = await (await fetch(url)).arrayBuffer();
        return SparkMD5.ArrayBuffer.hash(buf);
    }

    async function downloadMultipleImagesDirectly(images, title, progress) {
        for (let i = 0; i < images.length; i++) {
            const img = images[i].element;
            let url = img.src || img.dataset.src;
            if (!url) continue;
            if (url.startsWith('//')) url = 'https:' + url;

            const ext = getExt(url);
            const name = images[i].hash
                ? `${title}_${i + 1}_${images[i].hash.slice(0, 8)}.${ext}`
                : `${title}_${i + 1}.${ext}`;

            progress.textContent = `下载 ${i + 1}/${images.length}`;

            await new Promise((res, rej) =>
                GM_download({ url, name, onload: res, onerror: rej })
            );
        }
    }

    function getExt(url) {
        const m = url.match(/\.(jpg|jpeg|png|webp)/i);
        return m ? m[1] : 'jpg';
    }

    function getSafeFileName(name) {
        return name
            .replace(/[<>:"/\\|?*]/g, '_')
            .replace(/\s+/g, '_')
            .slice(0, 80);
    }
})();
