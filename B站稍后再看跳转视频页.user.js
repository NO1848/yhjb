// ==UserScript==
// @name         B站稍后再看跳转视频页
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  自动将B站稍后再看页面跳转到普通视频页
// @author       You
// @match        https://www.bilibili.com/list/watchlater/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    const url = new URL(window.location.href);
    const bvid = url.searchParams.get('bvid');

    if (bvid) {
        const newUrl = `https://www.bilibili.com/video/${bvid}/`;
        window.location.replace(newUrl);
    }
})();
