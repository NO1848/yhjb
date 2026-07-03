// ==UserScript==
// @name         Bilibili 进度条颜色随进度变化
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  网页全屏进度条加粗 + 已播放颜色随进度变化
// @match        *://www.bilibili.com/video/*
// @run-at       document-end
// ==/UserScript==

(function () {
  // 在两个颜色之间插值
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);

  const getColor = (p) => {
    // 0% 蓝色 → 50% 绿色 → 100% 红色
    const colors = [
      [33, 150, 243],   // 蓝
      [76, 175, 80],    // 绿
      [244, 67, 54],    // 红
    ];
    const seg = (colors.length - 1) * p;
    const i = Math.min(Math.floor(seg), colors.length - 2);
    const t = seg - i;
    const [r, g, b] = [0, 1, 2].map(c => lerp(colors[i][c], colors[i + 1][c], t));
    return `rgb(${r},${g},${b})`;
  };

  const init = () => {
    const video = document.querySelector('video');
    if (!video) { setTimeout(init, 500); return; }

    const style = document.createElement('style');
    style.textContent = `
      .bpx-player-shadow-progress-area { height: 10px !important; }
      .bpx-player-shadow-progress-schedule-wrap { height: 10px !important; }
      .bpx-player-shadow-progress-area .bpx-player-progress-schedule { height: 10px !important; }
    `;
    document.head.appendChild(style);

    const update = () => {
      if (!video.duration) return;
      const p = video.currentTime / video.duration;
      const color = getColor(p);
      document.querySelectorAll('.bpx-player-progress-schedule-current').forEach(el => {
        el.style.setProperty('background', color, 'important');
      });
    };

    video.addEventListener('timeupdate', update);
  };

  setTimeout(init, 1000);
})();