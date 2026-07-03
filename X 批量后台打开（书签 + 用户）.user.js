// ==UserScript==
// @name         X 批量后台打开（书签 + 用户）
// @namespace    https://tampermonkey.net/
// @version      5.6
// @description  删除 Premium、批量打开书签和用户
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        GM_openInTab
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const CONFIG = {
        bookmarksMax: 16,
        usersMax: 15,
        collectDelayMs: 600,
        maxCollectRounds: 20
    };

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // ── 打开 tabs ─────────────────────────────────────────────────────────
    async function openUrls(urls) {
        let failed = 0;
        for (const url of urls) {
            try {
                GM_openInTab(url, { active: false, insert: true, setParent: true });
            } catch {
                failed++;
            }
            await sleep(80);
        }
        if (failed > 0) showToast(`⚠️ ${failed} 条打开失败`);
    }

    // ── Toast ─────────────────────────────────────────────────────────────
    let toast, toastTimer;
    function showToast(text) {
        if (!toast) {
            toast = document.createElement("div");
            toast.style.cssText = [
                "position:fixed", "right:24px", "bottom:120px", "z-index:999999",
                "background:rgba(0,0,0,.85)", "color:#fff", "padding:10px 16px",
                "border-radius:10px", "font-size:14px", "pointer-events:none",
                "transition:opacity .2s"
            ].join(";");
            document.body.appendChild(toast);
        }
        clearTimeout(toastTimer);
        toast.textContent = text;
        toast.style.display = "block";
        toast.style.opacity = "1";
        toastTimer = setTimeout(() => { toast.style.opacity = "0"; }, 2000);
    }

    // ── 书签采集 ──────────────────────────────────────────────────────────
    const isBookmarksPage = () => location.pathname.startsWith("/i/bookmarks");
    const isStatusPath = p => /^\/[A-Za-z0-9_]{1,15}\/status\/\d+$/.test(p);

    async function waitForLoad(timeout = 3000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeout) {
            const spinner = document.querySelector(
                '[data-testid="primaryColumn"] [role="progressbar"]'
            );
            if (!spinner) return;
            await sleep(100);
        }
    }

    function extractTweet(cell) {
        for (const a of cell.querySelectorAll('a[href*="/status/"]')) {
            const href = a.getAttribute("href");
            if (!href) continue;
            try {
                const path = new URL(href, location.origin).pathname;
                if (isStatusPath(path)) return location.origin + path;
            } catch {}
        }
        return null;
    }

    async function collectTweets(limit) {
        const seen = new Set();
        const originalY = window.scrollY;
        let noNewRounds = 0;

        for (let i = 0; i < CONFIG.maxCollectRounds; i++) {
            await waitForLoad();

            document.querySelectorAll('[data-testid="cellInnerDiv"]').forEach(c => {
                const url = extractTweet(c);
                if (url) seen.add(url);
            });

            if (seen.size >= limit) break;

            const prevSize = seen.size;

            const cells = document.querySelectorAll('[data-testid="cellInnerDiv"]');
            const last = cells[cells.length - 1];
            if (last) {
                last.scrollIntoView({ block: "end" });
            } else {
                window.scrollBy(0, 800);
            }

            await sleep(CONFIG.collectDelayMs);

            if (seen.size === prevSize) {
                noNewRounds++;
                if (noNewRounds >= 3) break;
            } else {
                noNewRounds = 0;
            }
        }

        window.scrollTo(0, originalY);
        return [...seen].slice(0, limit);
    }

    async function openBookmarks() {
        if (!isBookmarksPage()) return showToast("不在书签页");
        showToast("正在收集...");
        const urls = await collectTweets(CONFIG.bookmarksMax);
        if (!urls.length) return showToast("没有找到内容");
        showToast(`打开 ${urls.length} 条`);
        await openUrls(urls);
    }

    // ── 用户采集 ──────────────────────────────────────────────────────────
    const SYSTEM_PATHS = new Set([
        "home","explore","notifications","messages",
        "search","settings","i","bookmarks"
    ]);

    function getUserLinks() {
        const seen = new Set();
        const urls = [];
        for (const a of document.querySelectorAll('[data-testid="UserCell"] a[href^="/"]')) {
            const href = a.getAttribute("href")?.replace(/\/+$/, "");
            if (!href || !/^\/[A-Za-z0-9_]{1,15}$/.test(href)) continue;
            const name = href.slice(1).toLowerCase();
            if (seen.has(name) || SYSTEM_PATHS.has(name)) continue;
            seen.add(name);
            urls.push(location.origin + href);
            if (urls.length >= CONFIG.usersMax) break;
        }
        return urls;
    }

    async function openUsers() {
        const urls = getUserLinks();
        if (!urls.length) return showToast("没找到用户");
        showToast(`打开 ${urls.length} 个用户`);
        await openUrls(urls);
    }

    // ── 自建按钮（完整照抄原生 nav 条目结构，含文字标签）────────────────
    function makeBtn(id, label, svgPath, onClick) {
        const a = document.createElement("a");
        a.id = id;
        a.href = "#";
        a.setAttribute("role", "link");
        a.setAttribute("aria-label", label);
        // 与原生条目完全相同的 class（含 r-1habvwh）
        a.className = "css-175oi2r r-6koalj r-eqz5dr r-16y2uox r-1habvwh r-13qz1uu r-1mkv55d r-1ny4l3l r-1loqt21";

        a.innerHTML = `
            <div class="css-175oi2r r-sdzlij r-dnmrzs r-1awozwy r-18u37iz r-1777fci r-xyw6el r-o7ynqc r-6416eg">
                <div class="css-175oi2r">
                    <svg viewBox="0 0 24 24" aria-hidden="true"
                         class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-18jsvk2 r-lwhw9o r-cnnz9e">
                        <g><path d="${svgPath}"></path></g>
                    </svg>
                </div>
                <div dir="ltr" class="css-146c3p1 r-dnmrzs r-1udh08x r-1udbk01 r-3s2u2q r-1ttztb7 r-qvutc0 r-37j5jr r-adyw6z r-135wba7 r-16dba41 r-1wbh5a2 r-1prj4y5 r-uhwcr3 r-bcqeeo" style="color: rgb(15, 20, 25);">
                    <span class="css-1jxf684 r-bcqeeo r-1ttztb7 r-qvutc0 r-poiln3">${label}</span>
                </div>
            </div>`;

        a.onclick = e => { e.preventDefault(); e.stopPropagation(); onClick(); };
        return a;
    }

    // ── 删除 Premium ──────────────────────────────────────────────────────
    function cleanup() {
        document.querySelector('[data-testid="premium-signup-tab"]')?.remove();
        document.querySelector('[href="/i/premium_sign_up"]')
            ?.closest('li, [role="listitem"]')?.remove();
    }

    // ── 挂载 ──────────────────────────────────────────────────────────────
    let mounted = false;

    function tryMount() {
        cleanup();
        if (mounted) return;

        const nav = document.querySelector("nav");
        if (!nav) return;

        // 源码确认：nav 直接子节点就是各 <a>/<button>，书签是其中一个直接子 <a>
        const bookmarkLink = nav.querySelector(':scope > a[href="/i/bookmarks"]');
        if (!bookmarkLink) return;

        if (!document.getElementById("tm-btn-bookmarks")) {
            const btn = makeBtn("tm-btn-bookmarks", "书签16", "M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z", openBookmarks);
            bookmarkLink.after(btn);
        }

        if (!document.getElementById("tm-btn-users")) {
            const prev = document.getElementById("tm-btn-bookmarks") ?? bookmarkLink;
            const btn = makeBtn("tm-btn-users", "用户15", "M5.651 19h12.698c-.337-1.8-1.023-3.21-1.945-4.19C15.318 13.65 13.838 13 12 13s-3.317.65-4.404 1.81c-.922.98-1.608 2.39-1.945 4.19zm.486-5.56C7.627 11.85 9.648 11 12 11s4.373.85 5.863 2.44c1.477 1.58 2.366 3.8 2.632 6.46l.11 1.1H3.395l.11-1.1c.266-2.66 1.155-4.88 2.632-6.46zM12 4c-1.105 0-2 .9-2 2s.895 2 2 2 2-.9 2-2-.895-2-2-2zM8 6c0-2.21 1.791-4 4-4s4 1.79 4 4-1.791 4-4 4-4-1.79-4-4z", openUsers);
            prev.after(btn);
        }

        mounted = true;
    }

    // SPA 路由重置
    const resetMount = () => { mounted = false; };
    window.addEventListener("popstate", resetMount);
    const origPush = history.pushState.bind(history);
    history.pushState = (...args) => { origPush(...args); resetMount(); };

    // Observer
    let timer;
    new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(tryMount, 100);
    }).observe(document.body, { childList: true, subtree: true });

    tryMount();

})();