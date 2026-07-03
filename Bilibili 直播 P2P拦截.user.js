// ==UserScript==
// @name         Bilibili 直播 P2P拦截
// @namespace    https://www.kookxiang.com/
// @version      1.0
// @description  仅拦截 B 站直播网页 P2P 上传流量（WebRTC + sendBeacon）
// @author       You
// @match        https://live.bilibili.com/*
// @run-at       document-start
// @grant        unsafeWindow
// ==/UserScript==

(function () {
    'use strict';

    // ------------------------------
    // Block WebRTC
    // ------------------------------
    try {
        Object.defineProperty(unsafeWindow, 'RTCPeerConnection', { value: undefined });
        Object.defineProperty(unsafeWindow, 'webkitRTCPeerConnection', { value: undefined });
        Object.defineProperty(unsafeWindow, 'RTCDataChannel', { value: undefined });
        Object.defineProperty(unsafeWindow, 'webkitRTCDataChannel', { value: undefined });
        console.log('[P2P Block] WebRTC blocked');
    } catch (e) {}

    // ------------------------------
    // Block sendBeacon
    // ------------------------------
    try {
        unsafeWindow.navigator.sendBeacon = () => true;
        console.log('[P2P Block] sendBeacon blocked');
    } catch (e) {}

})();