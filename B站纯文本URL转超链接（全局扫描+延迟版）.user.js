// ==UserScript==
// @name         B站纯文本URL转超链接（全局扫描+延迟版）
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  将页面所有可见文本节点中的纯文本URL转为可点击链接，延迟到页面渲染完成后再执行，防止被覆盖
// @match        *://www.bilibili.com/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const urlRegex = /(https?:\/\/[^\s<>"']+)/g;

    function isVisible(el) {
        return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    }

    function processTextNode(node) {
        if (node.nodeType !== Node.TEXT_NODE) return;
        if (!node.nodeValue || !urlRegex.test(node.nodeValue)) return;
        if (!isVisible(node.parentElement)) return;
        if (node.parentNode.closest('a')) return; // 已经在链接里
        if (node.parentNode.dataset.linkified) return; // 已处理

        const span = document.createElement('span');
        span.dataset.linkified = "1";
        span.innerHTML = node.nodeValue.replace(urlRegex, url => {
            const safeUrl = url
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
            return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#06c;text-decoration:underline;">${safeUrl}</a>`;
        });
        node.parentNode.replaceChild(span, node);
    }

    function walkAndLinkify(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
        let node;
        while ((node = walker.nextNode())) {
            processTextNode(node);
        }
    }

    function scan() {
        walkAndLinkify(document.body);
    }

    // 延迟执行，确保页面渲染完成
    window.addEventListener('load', () => {
        // 再延迟一会，等B站前端替换完内容
        setTimeout(() => {
            scan();

            // 监听后续变化
            let timer;
            const observer = new MutationObserver(() => {
                clearTimeout(timer);
                timer = setTimeout(scan, 300);
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }, 1000); // 1秒延迟，可根据需要调整
    });
})();
