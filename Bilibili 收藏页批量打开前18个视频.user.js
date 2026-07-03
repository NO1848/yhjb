// ==UserScript==
// @name         Bilibili 收藏页批量打开前18个视频
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  在B站收藏页一键打开前18个视频
// @author       You
// @match        https://space.bilibili.com/*/favlist*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    function addButton() {
        if (document.getElementById("batchOpenBtn")) return;

        const btn = document.createElement("button");
        btn.id = "batchOpenBtn";
        btn.innerText = "打开前18个视频";
        btn.style.position = "fixed";
        btn.style.right = "20px";
        btn.style.bottom = "100px";
        btn.style.zIndex = "9999";
        btn.style.padding = "10px 15px";
        btn.style.background = "#00a1d6";
        btn.style.color = "#fff";
        btn.style.border = "none";
        btn.style.borderRadius = "6px";
        btn.style.cursor = "pointer";
        btn.style.fontSize = "14px";

        btn.onclick = function () {
            batchOpen();
        };

        document.body.appendChild(btn);
    }

    function batchOpen() {
        // 获取视频链接
        const links = Array.from(
            document.querySelectorAll(".items__item a[href*='/video/']")
        ).map(a => a.href);

        // 去重
        const uniqueLinks = [...new Set(links)].slice(0, 18);

        if (uniqueLinks.length === 0) {
            alert("未找到视频链接");
            return;
        }

        uniqueLinks.forEach((url, index) => {
            setTimeout(() => {
                window.open(url, "_blank");
            }, index * 300); // 每300ms打开一个，防止被拦截
        });
    }

    // 等页面加载完成
    window.addEventListener("load", function () {
        setTimeout(addButton, 1500);
    });
})();