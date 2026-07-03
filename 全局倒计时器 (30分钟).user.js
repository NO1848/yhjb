// ==UserScript==
// @name         全局倒计时器 (30分钟)
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  Alt+C 开始 30分钟倒计时，全局共享，刷新/切换页面不消失
// @author       You
// @match        *://*/*
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// ==/UserScript==

(function () {
  'use strict';

  // 样式
  GM_addStyle(`
  .cd-timer {
    position: fixed;
    top: 20px;
    left: 20px;
    background: linear-gradient(135deg, #1e293b, #0f172a);
    padding: 12px 18px;
    border-radius: 12px;
    color: #f1f5f9;
    z-index: 999999;
    font-family: 'Segoe UI', Roboto, Arial, sans-serif;
    font-size: 28px;
    font-weight: bold;
    letter-spacing: 2px;
    box-shadow: 0 6px 24px rgba(0,0,0,0.5);
    border: 1px solid rgba(255,255,255,0.1);
    animation: fadeIn 0.4s ease;
  }
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(-10px);}
    to { opacity: 1; transform: translateY(0);}
  }
  `);

  // 创建显示容器
  const container = document.createElement('div');
  container.className = 'cd-timer';
  container.style.display = 'none';
  document.body.appendChild(container);

  const TOTAL = 30 * 60; // 30 分钟

  // 渲染函数
  function render(remain) {
    if (remain <= 0) {
      container.textContent = "⏰ 时间到！";
      return;
    }
    let m = String(Math.floor(remain / 60)).padStart(2, '0');
    let s = String(remain % 60).padStart(2, '0');
    container.textContent = `${m}:${s}`;
  }

  // 每秒更新显示
  function updateLoop() {
    const end = GM_getValue("countdown_end", 0);
    if (!end) {
      container.style.display = 'none';
      return;
    }
    const remain = Math.max(0, Math.floor((end - Date.now()) / 1000));
    container.style.display = 'block';
    render(remain);

    if (remain <= 0) {
      // 倒计时结束，清除存储
      GM_setValue("countdown_end", 0);
      setTimeout(() => { container.style.display = 'none'; }, 5000);
    }
  }
  setInterval(updateLoop, 1000);
  updateLoop();

  // 快捷键 Alt+C 开始倒计时
  document.addEventListener('keydown', e => {
    if (e.altKey && e.code === 'KeyC') {
      const endTime = Date.now() + TOTAL * 1000;
      GM_setValue("countdown_end", endTime);
    }
  });

  // 跨页面同步
  GM_addValueChangeListener("countdown_end", () => {
    updateLoop();
  });
})();
