// ==UserScript==
// @name         京东移动端跳转到电脑端商品页
// @namespace    https://jd.com/
// @version      1.1
// @description  自动将京东移动端商品链接跳转到电脑端链接
// @match        https://item.m.jd.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    let skuId = null;

    // 兼容旧版路径：
    // https://item.m.jd.com/product/123456.html
    const pathMatch = location.pathname.match(/\/product\/(\d+)\.html/);

    if (pathMatch) {
        skuId = pathMatch[1];
    }

    // 兼容新版：
    // https://item.m.jd.com/ware/view.action?wareId=123456
    if (!skuId) {
        skuId = new URLSearchParams(location.search).get('wareId');
    }

    if (skuId) {
        location.replace(`https://item.jd.com/${skuId}.html`);
    }
})();