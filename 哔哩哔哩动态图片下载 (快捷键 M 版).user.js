// ==UserScript==
// @name         哔哩哔哩动态图片下载 (快捷键 M 版)
// @namespace    https://space.bilibili.com/11768481
// @version      2.1.0
// @description  按 "M" 键下载当前详情页或鼠标悬停的动态图片。无按钮干扰，保留高清原图功能。
// @author       伊墨墨 (Modified)
// @match        https://www.bilibili.com/opus/*
// @match        https://t.bilibili.com/*
// @match        https://space.bilibili.com/*/dynamic*
// @match        https://www.bilibili.com/v/topic/*
// @grant        GM_download
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @license      MIT
// @icon         https://www.bilibili.com/favicon.ico
// ==/UserScript==

/*
 * CHANGELOG:
 * v2.1.0:
 * - 移除所有UI按钮。
 * - 增加快捷键 "M" 触发下载。
 * - 优化响应反馈。
 */

(function () {
    'use strict';

    /**
     * =========================================================================
     * 1. 全局配置与常量 (CONFIG)
     * =========================================================================
     */
    const CONFIG = {
        API: {
            DETAIL: 'https://api.bilibili.com/x/polymer/web-dynamic/v1/detail',
            ARTICLE: 'https://api.bilibili.com/x/article/view'
        },
        STORAGE: {
            FILENAME_TEMPLATE: 'bili_dl_filename_template',
            FORCE_FALLBACK: 'bili_dl_force_fallback'
        },
        DEFAULTS: {
            TEMPLATE: '{username}_{date}_{itemId}_{index}.{format}',
            FALLBACK: false
        },
        LIMITS: {
            TEXT_TRUNCATE: 50,
            TITLE_TRUNCATE: 20,
            TOAST_DURATION: 3000,
            BLOB_REVOKE_DELAY: 5000
        },
        DUMMY_DATA: {
            username: '新华社',
            itemId: '1111111111',
            date: '251213',
            index: '01',
            format: 'jpg',
            title: '关于开展重要工作的通知',
            text: '这里是动态正文内容的预览...',
            type: '图文'
        }
    };

    // 注入 CSS 样式
    GM_addStyle(`
        .bili-toast-message {
            position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
            background-color: rgba(51, 51, 51, 0.95); color: white; padding: 10px 20px;
            border-radius: 4px; z-index: 99999; font-size: 14px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); pointer-events: none;
            transition: opacity 0.2s; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        /* Settings Panel */
        .bili-dl-settings-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background-color: rgba(0, 0, 0, 0.6); z-index: 19998; backdrop-filter: blur(2px); }
        .bili-dl-settings-panel {
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            background-color: #fff; border-radius: 8px; width: 520px; max-width: 90vw; z-index: 19999;
            padding: 24px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            box-shadow: 0 10px 25px rgba(0,0,0,0.2); color: #333;
        }
        .bili-dl-settings-panel h3 { margin: 0 0 20px; text-align: center; font-size: 18px; color: #222; }
        .bili-dl-settings-panel .setting-group { margin-bottom: 20px; }
        .bili-dl-settings-panel label { display: block; font-weight: 500; margin-bottom: 8px; font-size: 14px; }
        .bili-dl-settings-panel input[type="text"] {
            width: 100%; padding: 8px 10px; box-sizing: border-box; margin-bottom: 8px;
            border: 1px solid #ddd; border-radius: 4px; font-size: 14px; transition: border-color 0.2s;
        }
        .bili-dl-settings-panel input[type="text"]:focus { border-color: #00a1d6; outline: none; }
        .preview-box {
            background: #f6f7f8; border: 1px dashed #ccc; border-radius: 4px;
            padding: 10px; font-size: 12px; color: #555; word-break: break-all; margin-bottom: 10px;
        }
        .preview-box code { color: #00a1d6; font-weight: bold; }
        .variable-tags { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 5px; }
        .variable-tag {
            background: #e7f5fa; color: #00a1d6; padding: 2px 6px; border-radius: 3px;
            font-size: 12px; cursor: pointer; border: 1px solid #bce2f3; position: relative;
        }
        .variable-tag:hover { background: #d0eaf5; }
        .variable-tag:hover::after {
            content: attr(data-tip); position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%);
            background: #333; color: #fff; padding: 4px 8px; border-radius: 4px;
            font-size: 11px; white-space: nowrap; pointer-events: none; margin-bottom: 5px; z-index: 10;
        }
        .checkbox-label { display: flex; align-items: center; cursor: pointer; font-weight: normal !important; }
        .checkbox-label input { margin-right: 8px; }
        .tip-text { font-size: 12px; color: #999; margin-top: 4px; line-height: 1.4; }
        .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 25px; padding-top: 20px; border-top: 1px solid #eee; }
        .actions button { padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer; font-size: 14px; transition: background 0.2s; }
        .btn-close { background: #f1f2f3; color: #666; }
        .btn-close:hover { background: #e1e2e3; }
        .btn-reset { background: transparent; color: #999; margin-right: auto; }
        .btn-reset:hover { color: #666; text-decoration: underline; }
        .btn-save { background: #00a1d6; color: white; }
        .btn-save:hover { background: #008ebd; }
    `);

    /**
     * =========================================================================
     * 2. 工具模块 (Utils)
     * =========================================================================
     */
    const Utils = {
        showToast: (msg) => {
            const old = document.querySelector('.bili-toast-message');
            if (old) old.remove();
            const toast = document.createElement('div');
            toast.className = 'bili-toast-message';
            toast.textContent = msg;
            document.body.appendChild(toast);
            setTimeout(() => { if (toast.parentNode) toast.remove(); }, CONFIG.LIMITS.TOAST_DURATION);
        },

        formatFilename: (template, data) => {
            let filename = template;
            for (const key in data) {
                const val = data[key] ? String(data[key]) : '';
                filename = filename.replaceAll(`{${key}}`, val);
            }
            return filename.replace(/[\/\\:*?"<>|]/g, '_').trim();
        },

        timestampToDate: (ts) => {
            if (!ts) return '000000';
            const date = new Date(ts * 1000);
            const yy = String(date.getFullYear()).slice(-2);
            const mm = String(date.getMonth() + 1).padStart(2, '0');
            const dd = String(date.getDate()).padStart(2, '0');
            return `${yy}${mm}${dd}`;
        }
    };


    /**
     * =========================================================================
     * 3. 核心探测模块 (Core)
     * =========================================================================
     */
    const Core = {
        readSSRData: (targetId) => {
            try {
                const state = unsafeWindow.__INITIAL_STATE__;
                if (!state) return null;
                if (state.detail && (state.detail.id_str === targetId || state.id === targetId)) {
                    console.log('[BiliDL] Hit Opus SSR Data');
                    return { type: 'opus', data: state.detail };
                }
                if (state.readInfo && (state.readInfo.id == targetId || ('cv' + state.readInfo.id) === targetId)) {
                    console.log('[BiliDL] Hit Read SSR Data');
                    return { type: 'read', data: state.readInfo };
                }
                return null;
            } catch (e) {
                console.warn('[BiliDL] SSR read failed', e);
                return null;
            }
        },

        findIdInObject: (obj, depth = 0, maxDepth = 4, visited = new WeakSet()) => {
            if (!obj || typeof obj !== 'object' || depth > maxDepth) return null;
            if (visited.has(obj)) return null;
            visited.add(obj);

            if (obj.id_str && /^\d{17,}$/.test(obj.id_str)) return obj.id_str;
            if (obj.comment_id_str && /^\d{17,}$/.test(obj.comment_id_str)) return obj.comment_id_str;
            for (let key of Object.keys(obj)) {
                if (key.startsWith('$') || key === 'el' || key === 'container') continue;
                const found = Core.findIdInObject(obj[key], depth + 1, maxDepth, visited);
                if (found) return found;
            }
            return null;
        },

        getDynamicId: (element) => {
            if (!element) return null;
            const idAttr = element.getAttribute('data-id');
            if (idAttr) return idAttr;

            const vueKey = Object.keys(element).find(key => key.startsWith('__vue'));
            if (vueKey) {
                const id = Core.findIdInObject(element[vueKey]);
                if (id) return id;
            }
            const child = element.querySelector('.bili-dyn-item, .bili-dyn-content');
            if (child) {
                const childKey = Object.keys(child).find(key => key.startsWith('__vue'));
                if (childKey) return Core.findIdInObject(child[childKey]);
            }
            return null;
        }
    };


    /**
     * =========================================================================
     * 4. 网络与下载模块 (Network)
     * =========================================================================
     */
    const Network = {
        fetchDetail: (id) => new Promise((resolve, reject) => {
            if (/^(cv)?\d+$/.test(id) && !/^\d{17,}$/.test(id)) {
                const cvId = id.replace('cv', '');
                GM_xmlhttpRequest({
                    method: "GET",
                    url: `${CONFIG.API.ARTICLE}?id=${cvId}`,
                    headers: { "Referer": "https://www.bilibili.com/" },
                    onload: res => {
                        try {
                            const data = JSON.parse(res.responseText);
                            if (data.code === 0 && data.data) resolve({ _type: 'read', ...data.data });
                            else reject(data.message);
                        } catch (e) { reject('JSON解析错误'); }
                    },
                    onerror: () => reject('网络错误')
                });
                return;
            }

            GM_xmlhttpRequest({
                method: "GET",
                url: `${CONFIG.API.DETAIL}?id=${id}`,
                headers: { "Referer": "https://t.bilibili.com/" },
                onload: res => {
                    try {
                        const data = JSON.parse(res.responseText);
                        if (data.code === 0 && data.data?.item) resolve(data.data.item);
                        else reject(data.message || `Code ${data.code}`);
                    } catch (e) { reject(`JSON解析错误: ${e.message}`); }
                },
                onerror: err => reject(`网络请求错误: ${err.statusText}`)
            });
        }),

        downloadBlob: (url, name) => {
            if (url.startsWith('//')) url = 'https:' + url;
            GM_xmlhttpRequest({
                method: "GET",
                url: url,
                responseType: "blob",
                headers: { "Referer": "https://t.bilibili.com/" },
                onload: (res) => {
                    if (res.status === 200) {
                        const blob = res.response;
                        const a = document.createElement('a');
                        const blobUrl = URL.createObjectURL(blob);
                        a.href = blobUrl;
                        a.download = name;
                        a.style.display = 'none';
                        document.body.appendChild(a);
                        a.click();
                        setTimeout(() => {
                            document.body.removeChild(a);
                            URL.revokeObjectURL(blobUrl);
                        }, CONFIG.LIMITS.BLOB_REVOKE_DELAY);
                    } else {
                        Utils.showToast(`下载失败: ${res.status}`);
                    }
                },
                onerror: () => Utils.showToast(`网络错误，下载失败: ${name}`)
            });
        }
    };


    /**
     * =========================================================================
     * 5. 解析器模块 (Parser)
     * =========================================================================
     */
    const Parser = {
        getDynamicType: (typeStr) => {
            const map = {
                'DYNAMIC_TYPE_AV': '视频',
                'DYNAMIC_TYPE_DRAW': '图文',
                'DYNAMIC_TYPE_WORD': '纯文',
                'DYNAMIC_TYPE_ARTICLE': '专栏',
                'DYNAMIC_TYPE_FORWARD': '转发',
                'DYNAMIC_TYPE_LIVE_RCMD': '直播',
                'DYNAMIC_TYPE_OPUS': '专栏',
                'MAJOR_TYPE_OPUS': '专栏'
            };
            return map[typeStr] || '动态';
        },

        buildData: (rawUrls, info) => {
            const uniqueUrls = [...new Set(rawUrls)]
                .filter(u => !!u)
                .map(url => {
                    if (url.startsWith('//')) url = 'https:' + url;
                    return {
                        url: url.split('@')[0],
                        format: (url.match(/\.(jpg|jpeg|png|gif|webp|avif)/i)||['','jpg'])[1].toLowerCase()
                    };
                });
            return {
                username: info.username || '未知用户',
                itemId: info.itemId,
                date: Utils.timestampToDate(info.pubTime),
                type: info.type || '动态',
                text: info.text ? info.text.slice(0, CONFIG.LIMITS.TEXT_TRUNCATE) : '',
                title: info.title ? info.title.slice(0, CONFIG.LIMITS.TITLE_TRUNCATE) : '',
                images: uniqueUrls
            };
        },

        parseOpusStructure: (item, isSSR = false) => {
            const modules = item.modules || [];
            let rawUrls = [];
            let title = '';
            let text = '';
            let pubTime = 0;
            let username = '';
            let itemId = item.id_str;

            const authorMod = modules.find(m => m.module_author);
            if (authorMod) {
                username = authorMod.module_author.name;
                pubTime = authorMod.module_author.pub_ts;
            }

            const titleMod = modules.find(m => m.module_title);
            if (titleMod) {
                title = titleMod.module_title.text;
            }

            const contentMod = modules.find(m => m.module_content);
            if (contentMod && contentMod.module_content && contentMod.module_content.paragraphs) {
                contentMod.module_content.paragraphs.forEach(p => {
                    if (p.para_type === 2 && p.pic && p.pic.pics) {
                        p.pic.pics.forEach(img => {
                            if (img.url) rawUrls.push(img.url);
                        });
                    }
                    if (p.para_type === 1 && p.text && p.text.nodes) {
                        p.text.nodes.forEach(n => {
                            if (n.word && n.word.words) text += n.word.words;
                        });
                    }
                });
            }

            if (isSSR && item.opus && item.opus.pics) {
                item.opus.pics.forEach(p => rawUrls.push(p.url));
            }

            return Parser.buildData(rawUrls, {
                username, itemId, pubTime, type: '专栏', title, text
            });
        },

        parseReadStructure: (data) => {
            let rawUrls = [];
            if (data.banner_url) rawUrls.push(data.banner_url);
            if (data.origin_image_urls) rawUrls.push(...data.origin_image_urls);
            if (data.content) {
                const imgReg = /<img[^>]+src=["']([^"']+)["']/g;
                let match;
                while ((match = imgReg.exec(data.content)) !== null) rawUrls.push(match[1]);
            }

            return Parser.buildData(rawUrls, {
                username: data.author?.name,
                itemId: 'cv' + data.id,
                pubTime: data.publish_time || data.ctime,
                type: '专栏',
                title: data.title,
                text: data.summary
            });
        },

        parseItem: (item) => {
            if (item.type === 'DYNAMIC_TYPE_FORWARD' && item.orig) {
                return Parser.parseItem(item.orig);
            }
            if (item.modules && Array.isArray(item.modules)) {
                return Parser.parseOpusStructure(item);
            }
            if (item._type === 'read') {
                return Parser.parseReadStructure(item);
            }

            const modules = item.modules || {};
            const author = modules.module_author || {};
            const major = modules.module_dynamic?.major || {};
            const desc = modules.module_dynamic?.desc || {};
            let rawUrls = [];
            let title = '';

            if (major.opus && major.opus.pics) {
                rawUrls = major.opus.pics.map(p => p.url);
                title = major.opus.title || '';
            } else if (major.draw && major.draw.items) {
                rawUrls = major.draw.items.map(p => p.src);
            } else if (major.archive && major.archive.cover) {
                rawUrls = [major.archive.cover];
                title = major.archive.title || '';
            } else if (major.article && major.article.covers) {
                rawUrls = major.article.covers;
                title = major.article.title || '';
            } else if (major.live_rcmd?.content) {
                try {
                    const d = JSON.parse(major.live_rcmd.content);
                    if (d.live_play_info?.cover) rawUrls = [d.live_play_info.cover];
                } catch(e) {}
            }

            return Parser.buildData(rawUrls, {
                username: author.name,
                itemId: item.id_str,
                pubTime: author.pub_ts,
                type: Parser.getDynamicType(item.type),
                title: title,
                text: desc.text
            });
        }
    };


    /**
     * =========================================================================
     * 6. 业务逻辑控制器 (Controller)
     * =========================================================================
     */
    const Controller = {
        start: async (id) => {
            Utils.showToast(`正在解析动态 ${id} ...`);
            try {
                // 1. 尝试 SSR (详情页最快)
                const ssrInfo = Core.readSSRData(id);
                if (ssrInfo) {
                    let parsedData = null;
                    if (ssrInfo.type === 'opus') {
                        parsedData = Parser.parseOpusStructure(ssrInfo.data, true);
                    } else if (ssrInfo.type === 'read') {
                        parsedData = Parser.parseReadStructure(ssrInfo.data);
                    }

                    if (parsedData && parsedData.images.length > 0) {
                        console.log('[BiliDL] Used SSR data');
                        Controller.downloadBatch(parsedData);
                        return;
                    }
                }

                // 2. 回退到 API (保证拿到高清数据)
                const apiItem = await Network.fetchDetail(id);
                const data = Parser.parseItem(apiItem);

                if (!data.images.length) {
                    Utils.showToast(`未找到图片或需进入详情页`);
                    return;
                }
                Controller.downloadBatch(data);
            } catch (err) {
                console.error(err);
                Utils.showToast(`获取失败: ${err}`);
            }
        },

        downloadBatch: (data) => {
            const template = GM_getValue(CONFIG.STORAGE.FILENAME_TEMPLATE, CONFIG.DEFAULTS.TEMPLATE);
            const forceFallback = GM_getValue(CONFIG.STORAGE.FORCE_FALLBACK, CONFIG.DEFAULTS.FALLBACK);

            Utils.showToast(`开始下载 ${data.images.length} 张图片...`);

            data.images.forEach((img, i) => {
                const fileData = { ...data, index: String(i + 1).padStart(2, '0'), format: img.format };
                const filename = Utils.formatFilename(template, fileData);

                if (forceFallback) {
                    Network.downloadBlob(img.url, filename);
                } else {
                    try {
                        GM_download({
                            url: img.url,
                            name: filename,
                            saveAs: false, // 禁止弹窗
                            headers: { "Referer": "https://t.bilibili.com/" },
                            onerror: (err) => {
                                console.warn('GM_download error, using fallback:', err);
                                Network.downloadBlob(img.url, filename);
                            }
                        });
                    } catch(e) {
                        Network.downloadBlob(img.url, filename);
                    }
                }
            });
        }
    };


    /**
     * =========================================================================
     * 7. UI 与交互模块 (UI) - 键盘事件版
     * =========================================================================
     */
    const UI = {
        init: () => {
            // 监听全局键盘事件
            document.addEventListener('keydown', UI.handleKeydown);
        },

        handleKeydown: (e) => {
            // 排除输入框和组合键
            const tag = document.activeElement.tagName;
            if (['INPUT', 'TEXTAREA'].includes(tag) || document.activeElement.isContentEditable) return;
            if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;

            // 检测 "j" 或 "J"
            if (e.key.toLowerCase() === 'm') {
                // 尝试获取ID
                let targetId = null;

                // 1. 优先检测当前URL是否为详情页
                const href = location.href;
                const match = href.match(/(?:opus)\/(\d+)|read\/cv(\d+)|t\.bilibili\.com\/(\d+)/);

                if (match) {
                    targetId = match[1] || match[2] || match[3];
                }

                // 2. 如果不是详情页，检测鼠标悬停的卡片 (列表页逻辑)
                if (!targetId) {
                    // 查找所有悬停元素，取最深层的动态卡片
                    const hoverCards = document.querySelectorAll('.bili-dyn-list__item:hover, .list__topic-card:hover, .bili-dyn-item:hover, .feed-card:hover');
                    if (hoverCards.length > 0) {
                        const card = hoverCards[hoverCards.length - 1]; // 取最内层
                        targetId = Core.getDynamicId(card);
                    }
                }

                if (targetId) {
                    e.preventDefault(); // 阻止默认事件（如下滚/后退等）
                    e.stopPropagation();
                    Controller.start(targetId);
                } else {
                    // 可选：如果没有选中任何内容，提示用户
                    // Utils.showToast('请进入详情页或将鼠标悬停在动态上按 M');
                }
            }
        }
    };

    /**
     * =========================================================================
     * 8. 设置面板 (Settings)
     * =========================================================================
     */
    const Settings = {
        init: () => GM_registerMenuCommand('下载设置', Settings.open),
        open: () => {
            if (document.querySelector('.bili-dl-settings-panel')) return;
            const bg = document.createElement('div');
            bg.className = 'bili-dl-settings-overlay';
            const p = document.createElement('div');
            p.className = 'bili-dl-settings-panel';
            p.innerHTML = `
                <h3>哔哩哔哩动态图片下载 - 设置</h3>
                <div class="setting-group">
                    <label>文件名格式</label>
                    <input type="text" id="f_tpl">
                    <div class="variable-tags">
                        <span class="variable-tag" data-tip="UP主名字">{username}</span>
                        <span class="variable-tag" data-tip="发布日期 (YYMMDD)">{date}</span>
                        <span class="variable-tag" data-tip="动态ID">{itemId}</span>
                        <span class="variable-tag" data-tip="图片序号 (01)">{index}</span>
                        <span class="variable-tag" data-tip="图片格式 (jpg)">{format}</span>
                        <span class="variable-tag" data-tip="动态标题 (视频/专栏)">{title}</span>
                        <span class="variable-tag" data-tip="动态正文 (前${CONFIG.LIMITS.TEXT_TRUNCATE}字)">{text}</span>
                        <span class="variable-tag" data-tip="类型 (图文/视频)">{type}</span>
                    </div>
                    <div class="tip-text">不支持创建文件夹，所有符号 / \\ 将被替换。</div>
                    <div class="preview-box">预览: <code id="f_preview"></code></div>
                </div>
                <div class="setting-group">
                    <label class="checkbox-label"><input type="checkbox" id="f_fallback"> 备用下载模式</label>
                    <div class="tip-text">如果普通下载无反应或报错，请开启此选项。</div>
                </div>
                <div class="actions">
                    <button class="btn-reset">恢复默认</button>
                    <button class="btn-close">关闭</button>
                    <button class="btn-save">保存设置</button>
                </div>
            `;
            document.body.append(bg, p);

            const inputTpl = p.querySelector('#f_tpl');
            const previewCode = p.querySelector('#f_preview');
            const checkFallback = p.querySelector('#f_fallback');

            inputTpl.value = GM_getValue(CONFIG.STORAGE.FILENAME_TEMPLATE, CONFIG.DEFAULTS.TEMPLATE);
            checkFallback.checked = GM_getValue(CONFIG.STORAGE.FORCE_FALLBACK, CONFIG.DEFAULTS.FALLBACK);
            const updatePreview = () => {
                previewCode.textContent = Utils.formatFilename(inputTpl.value, CONFIG.DUMMY_DATA);
            };

            inputTpl.addEventListener('input', updatePreview);
            p.querySelectorAll('.variable-tag').forEach(tag => {
                tag.addEventListener('click', () => {
                    const v = tag.textContent;
                    const start = inputTpl.selectionStart;
                    const val = inputTpl.value;
                    inputTpl.value = val.slice(0, start) + v + val.slice(inputTpl.selectionEnd);
                    inputTpl.focus();
                    updatePreview();
                });
            });
            updatePreview();

            const close = () => { bg.remove(); p.remove(); };
            bg.onclick = p.querySelector('.btn-close').onclick = close;
            p.querySelector('.btn-reset').onclick = () => {
                inputTpl.value = CONFIG.DEFAULTS.TEMPLATE;
                checkFallback.checked = CONFIG.DEFAULTS.FALLBACK;
                updatePreview();
                Utils.showToast('已恢复默认设置 (需点击保存生效)');
            };
            p.querySelector('.btn-save').onclick = () => {
                GM_setValue(CONFIG.STORAGE.FILENAME_TEMPLATE, inputTpl.value);
                GM_setValue(CONFIG.STORAGE.FORCE_FALLBACK, checkFallback.checked);
                Utils.showToast('设置已保存');
                close();
            };
        }
    };

    /**
     * =========================================================================
     * 9. 主程序入口 (Main)
     * =========================================================================
     */
    (function Main() {
        Settings.init();
        UI.init();
    })();
})();