// ==UserScript==
// @name         Double c Open ChatGPT
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  Press g twice to open ChatGPT with input, auto submit
// @author       you
// @match        *://*/*
// @match        *://chatgpt.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

(function () {
    'use strict';

    // ── 在 ChatGPT 页面：读取待发文字并自动填入发送 ──
    if (location.hostname === 'chatgpt.com') {
        const pending = GM_getValue('pendingPrompt', '');
        if (pending) {
            GM_setValue('pendingPrompt', '');
            waitAndSend(pending);
        }
        return;
    }

    // ── 在其他页面：监听双击 c ──
    let lastPress = 0;
    const delay = 400;

    document.addEventListener('keydown', function (e) {
        if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;

        if (e.key.toLowerCase() === 'c') {
            const now = Date.now();
            if (now - lastPress < delay) {
                openPrompt();
                lastPress = 0;
            } else {
                lastPress = now;
            }
        }
    });

    function openPrompt() {
        const text = prompt('输入要在 ChatGPT 打开的内容:');
        if (!text) return;
        GM_setValue('pendingPrompt', text);
        window.open('https://chatgpt.com/', '_blank');
    }

    // ── 等待输入框出现后填入并发送 ──
    function waitAndSend(text) {
        const maxWait = 10000;
        const interval = 300;
        let waited = 0;

        const timer = setInterval(() => {
            waited += interval;

            // ChatGPT 的输入框是 contenteditable 的 div 或 textarea
            const editor =
                document.querySelector('#prompt-textarea') ||
                document.querySelector('div[contenteditable="true"]');

            if (editor) {
                clearInterval(timer);

                // 聚焦并填入内容
                editor.focus();

                if (editor.tagName === 'TEXTAREA') {
                    const nativeInput = Object.getOwnPropertyDescriptor(
                        window.HTMLTextAreaElement.prototype, 'value'
                    ).set;
                    nativeInput.call(editor, text);
                    editor.dispatchEvent(new Event('input', { bubbles: true }));
                } else {
                    // contenteditable div
                    document.execCommand('insertText', false, text);
                }

                // 稍等 React 更新后点击发送
                setTimeout(() => {
                    const btn =
                        document.querySelector('button[data-testid="send-button"]') ||
                        document.querySelector('button[aria-label="Send prompt"]') ||
                        document.querySelector('button[aria-label="发送提示"]');
                    if (btn) btn.click();
                }, 600);
            }

            if (waited >= maxWait) clearInterval(timer);
        }, interval);
    }
})();