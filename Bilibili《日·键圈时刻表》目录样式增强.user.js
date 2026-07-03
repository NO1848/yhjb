// ==UserScript==
// @name         Bilibili《日·键圈时刻表》目录样式增强
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  美化
// @match        https://www.bilibili.com/opus/*
// @grant        GM_addStyle
// @license      MIT
// ==/UserScript==

// 调整 Bilibili 图文目录面板样式
(function adjustToc() {
  const toc = document.querySelector('.opus-toc');
  if (!toc) {
    console.warn('未找到目录元素 .opus-toc');
    return;
  }

  // 修改内联样式（覆盖原有的 left: -84px / width: 240px）
  toc.style.left = '10px';
  toc.style.width = '360px';

  // 让目录条目文字可以换行
  const style = document.createElement('style');
  style.textContent = `
    .opus-toc {
      left: 10px !important;
      width: 360px !important;
    }
    .opus-toc .opus-toc__panel,
    .opus-toc .opus-toc__panel * {
      white-space: normal !important;
      word-break: break-word !important;
      overflow-wrap: break-word !important;
    }
  `;
  document.head.appendChild(style);

  console.log('✅ 目录样式已调整：left=10px, width=360px, 文字换行已开启');
})();