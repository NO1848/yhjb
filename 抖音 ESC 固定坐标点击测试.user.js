// ==UserScript==
// @name         抖音 ESC 固定坐标点击测试
// @namespace    http://tampermonkey.net/
// @version      1.0
// @match        *://*.douyin.com/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // 修改这里即可
    const X = 64;
    const Y = 64;

    function clickAt(x, y) {

        const el = document.elementFromPoint(x, y);

        console.log("坐标:", x, y);
        console.log("命中元素:", el);

        if (!el) {
            console.log("没有命中任何元素");
            return;
        }

        ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(type => {
            el.dispatchEvent(new MouseEvent(type, {
                bubbles: true,
                cancelable: true,
                clientX: x,
                clientY: y,
                view: window
            }));
        });

        if (typeof el.click === 'function') {
            el.click();
        }
    }

    document.addEventListener('keydown', function(e){

        if(e.key !== 'Escape') return;

        e.preventDefault();
        e.stopPropagation();

        clickAt(X, Y);

    }, true);

})();