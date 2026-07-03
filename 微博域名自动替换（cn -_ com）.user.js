// ==UserScript==
// @name         微博域名自动替换（cn -> com）
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  自动把 m.weibo.cn 改成 m.weibo.com
// @author       ChatGPT
// @match        *://m.weibo.cn/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // 当前地址
    const currentUrl = window.location.href;

    // 如果域名是 m.weibo.cn，替换成 m.weibo.com
    if (currentUrl.includes('m.weibo.cn')) {
        const newUrl = currentUrl.replace('m.weibo.cn', 'm.weibo.com');
        window.location.replace(newUrl);
    }
})();
