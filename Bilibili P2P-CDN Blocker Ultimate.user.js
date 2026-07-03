// ==UserScript==
// @name         Bilibili P2P/CDN Blocker Ultimate
// @namespace    https://www.kookxiang.com/
// @version      3.0.0
// @description  屏蔽 B 站 P2P / MCDN / Telemetry / Worker，强制正常 CDN，增强稳定性与兼容性
// @author       You
// @match        https://*.bilibili.com/*
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_addStyle
// ==/UserScript==

(function () {

    'use strict';

    // =========================================================
    // Config
    // =========================================================

    const CONFIG = {

        debug: false,

        blockWebRTC: true,

        blockTelemetry: true,

        blockWorker: false,

        blockServiceWorker: false,

        replaceMcdn: true,

        replaceSmtcdns: true,

        patchPlayInfo: true,

        hookFetch: true,

        hookXHR: true,

        hookMediaSrc: true,

        hookJSONParse: true,

        liveRoomCleanup: true
    };

    // =========================================================
    // Logger
    // =========================================================

    function log(...args) {

        if (CONFIG.debug) {

            console.log(
                '[P2P Block]',
                ...args
            );
        }
    }

    function warn(...args) {

        console.warn(
            '[P2P Block]',
            ...args
        );
    }

    // =========================================================
    // Safe define
    // =========================================================

    function safeDefine(
        obj,
        key,
        value
    ) {

        try {

            Object.defineProperty(
                obj,
                key,
                {

                    value,

                    writable: false,

                    configurable: false
                }
            );

        } catch (e) {}
    }

    // =========================================================
    // CDN cache
    // =========================================================

    let cdnDomain = null;

    function getCDNDomain() {

        if (cdnDomain) {
            return cdnDomain;
        }

        try {

            const resources =
                performance.getEntriesByType(
                    'resource'
                );

            for (const item of resources) {

                const match =
                    item.name.match(
                        /up[\w-]+\.bilivideo\.com/
                    );

                if (match) {

                    cdnDomain = match[0];

                    log(
                        'Detected CDN:',
                        cdnDomain
                    );

                    return cdnDomain;
                }
            }

        } catch (e) {}

        return (
            cdnDomain ||
            'upos-sz-mirrorcoso1.bilivideo.com'
        );
    }

    // =========================================================
    // Replace URL
    // =========================================================

    function replaceP2PUrl(url) {

        if (
            !url ||
            typeof url !== 'string'
        ) {
            return url;
        }

        try {

            const urlObj =
                new URL(url);

            // -------------------------------------------------
            // MCDN
            // -------------------------------------------------

            if (
                CONFIG.replaceMcdn &&
                urlObj.hostname.endsWith(
                    '.mcdn.bilivideo.cn'
                )
            ) {

                const oldHost =
                    urlObj.host;

                urlObj.host =
                    getCDNDomain();

                urlObj.protocol =
                    'https:';

                urlObj.port = '';

                warn(
                    'MCDN:',
                    oldHost,
                    '->',
                    urlObj.host
                );

                return urlObj.toString();
            }

            // -------------------------------------------------
            // SMTCDNS
            // -------------------------------------------------

            if (
                CONFIG.replaceSmtcdns &&
                urlObj.hostname.endsWith(
                    '.szbdyd.com'
                )
            ) {

                const realHost =
                    urlObj.searchParams.get(
                        'xy_usource'
                    );

                if (realHost) {

                    const oldHost =
                        urlObj.host;

                    urlObj.host =
                        realHost;

                    urlObj.protocol =
                        'https:';

                    urlObj.port = '';

                    warn(
                        'SMTCDNS:',
                        oldHost,
                        '->',
                        urlObj.host
                    );

                    return urlObj.toString();
                }
            }

            return url;

        } catch (e) {

            return url;
        }
    }

    // =========================================================
    // Deep replace
    // =========================================================

    const URL_KEYS = new Set([
        'url',
        'baseUrl',
        'base_url',
        'backup_url',
        'base_urls'
    ]);

    function replaceP2PUrlDeep(
        obj,
        visited = new WeakSet()
    ) {

        if (
            !obj ||
            typeof obj !== 'object'
        ) {
            return;
        }

        if (visited.has(obj)) {
            return;
        }

        visited.add(obj);

        for (const key in obj) {

            try {

                const value =
                    obj[key];

                // ---------------------------------------------
                // string
                // ---------------------------------------------

                if (
                    typeof value ===
                        'string' &&
                    URL_KEYS.has(key)
                ) {

                    obj[key] =
                        replaceP2PUrl(
                            value
                        );
                }

                // ---------------------------------------------
                // array
                // ---------------------------------------------

                else if (
                    Array.isArray(value)
                ) {

                    for (
                        let i = 0;
                        i < value.length;
                        i++
                    ) {

                        if (
                            typeof value[i] ===
                            'string'
                        ) {

                            value[i] =
                                replaceP2PUrl(
                                    value[i]
                                );

                        } else {

                            replaceP2PUrlDeep(
                                value[i],
                                visited
                            );
                        }
                    }
                }

                // ---------------------------------------------
                // object
                // ---------------------------------------------

                else if (
                    value &&
                    typeof value ===
                        'object'
                ) {

                    replaceP2PUrlDeep(
                        value,
                        visited
                    );
                }

            } catch (e) {}
        }
    }

    // =========================================================
    // Process playinfo
    // =========================================================

    let playInfoPatched =
        false;

    function processPlayInfo() {

        if (
            !CONFIG.patchPlayInfo
        ) {
            return;
        }

        if (
            playInfoPatched
        ) {
            return;
        }

        try {

            if (
                unsafeWindow
                    .__playinfo__
            ) {

                replaceP2PUrlDeep(
                    unsafeWindow
                        .__playinfo__
                );

                playInfoPatched =
                    true;

                log(
                    '__playinfo__ patched'
                );
            }

        } catch (e) {}
    }

    processPlayInfo();

    // =========================================================
    // Block WebRTC
    // =========================================================

    if (
        CONFIG.blockWebRTC
    ) {

        try {

            safeDefine(
                unsafeWindow,
                'RTCPeerConnection',
                undefined
            );

            safeDefine(
                unsafeWindow,
                'webkitRTCPeerConnection',
                undefined
            );

            safeDefine(
                unsafeWindow,
                'RTCDataChannel',
                undefined
            );

            safeDefine(
                unsafeWindow,
                'webkitRTCDataChannel',
                undefined
            );

            log(
                'WebRTC blocked'
            );

        } catch (e) {}
    }

    // =========================================================
    // Fake SDK
    // =========================================================

    try {

        safeDefine(
            unsafeWindow,
            'PCDNLoader',
            class {}
        );

        safeDefine(
            unsafeWindow,
            'SeederSDK',
            class {}
        );

        safeDefine(
            unsafeWindow,
            'BPP2PSDK',
            class {

                on() {}

                off() {}

                emit() {}
            }
        );

    } catch (e) {}

    // =========================================================
    // Flags
    // =========================================================

    unsafeWindow.disableMcdn =
        true;

    unsafeWindow.disableSmtcdns =
        true;

    // =========================================================
    // JSON.parse hook
    // =========================================================

    if (
        CONFIG.hookJSONParse
    ) {

        try {

            const rawParse =
                JSON.parse;

            JSON.parse =
                function (
                    text,
                    reviver
                ) {

                    const result =
                        rawParse.call(
                            this,
                            text,
                            reviver
                        );

                    try {

                        replaceP2PUrlDeep(
                            result
                        );

                    } catch (e) {}

                    return result;
                };

            log(
                'JSON.parse hooked'
            );

        } catch (e) {}
    }

    // =========================================================
    // fetch hook
    // =========================================================

    if (
        CONFIG.hookFetch &&
        unsafeWindow.fetch
    ) {

        try {

            const rawFetch =
                unsafeWindow.fetch;

            const hookedFetch =
                function (
                    input,
                    init
                ) {

                    try {

                        let url =
                            typeof input ===
                            'string'
                                ? input
                                : input?.url;

                        // -------------------------------------
                        // telemetry
                        // -------------------------------------

                        if (
                            CONFIG.blockTelemetry &&
                            typeof url ===
                                'string' &&
                            (
                                url.includes(
                                    'cm.bilibili.com'
                                ) ||
                                url.includes(
                                    'data.bilibili.com'
                                )
                            )
                        ) {

                            warn(
                                'Telemetry blocked:',
                                url
                            );

                            return Promise.resolve(
                                new Response(
                                    null,
                                    {
                                        status: 204
                                    }
                                )
                            );
                        }

                        // -------------------------------------
                        // replace url
                        // -------------------------------------

                        if (
                            typeof input ===
                            'string'
                        ) {

                            input =
                                replaceP2PUrl(
                                    input
                                );

                        } else if (
                            input instanceof
                            Request
                        ) {

                            const cloned =
                                input.clone();

                            input =
                                new Request(
                                    replaceP2PUrl(
                                        cloned.url
                                    ),
                                    cloned
                                );
                        }

                    } catch (e) {}

                    return rawFetch.call(
                        this,
                        input,
                        init
                    );
                };

            safeDefine(
                unsafeWindow,
                'fetch',
                hookedFetch
            );

            log(
                'fetch hooked'
            );

        } catch (e) {}
    }

    // =========================================================
    // XHR hook
    // =========================================================

    if (
        CONFIG.hookXHR &&
        unsafeWindow
            .XMLHttpRequest
    ) {

        try {

            const rawOpen =
                unsafeWindow
                    .XMLHttpRequest
                    .prototype
                    .open;

            unsafeWindow
                .XMLHttpRequest
                .prototype
                .open =
                function (
                    method,
                    url,
                    ...rest
                ) {

                    try {

                        // -------------------------------------
                        // telemetry
                        // -------------------------------------

                        if (
                            CONFIG.blockTelemetry &&
                            typeof url ===
                                'string' &&
                            (
                                url.includes(
                                    'cm.bilibili.com'
                                ) ||
                                url.includes(
                                    'data.bilibili.com'
                                )
                            )
                        ) {

                            warn(
                                'Telemetry blocked:',
                                url
                            );

                            url =
                                'data:text/plain,blocked';
                        }

                        // -------------------------------------
                        // replace
                        // -------------------------------------

                        if (
                            typeof url ===
                            'string'
                        ) {

                            url =
                                replaceP2PUrl(
                                    url
                                );
                        }

                    } catch (e) {}

                    return rawOpen.call(
                        this,
                        method,
                        url,
                        ...rest
                    );
                };

            log(
                'XHR hooked'
            );

        } catch (e) {}
    }

    // =========================================================
    // Hook media src
    // =========================================================

    if (
        CONFIG.hookMediaSrc &&
        unsafeWindow
            .HTMLMediaElement
    ) {

        try {

            const descriptor =
                Object.getOwnPropertyDescriptor(
                    unsafeWindow
                        .HTMLMediaElement
                        .prototype,
                    'src'
                );

            if (
                descriptor &&
                descriptor.set
            ) {

                Object.defineProperty(
                    unsafeWindow
                        .HTMLMediaElement
                        .prototype,
                    'src',
                    {

                        configurable:
                            false,

                        enumerable:
                            descriptor.enumerable,

                        get:
                            descriptor.get,

                        set(value) {

                            try {

                                value =
                                    replaceP2PUrl(
                                        value
                                    );

                            } catch (e) {}

                            return descriptor.set.call(
                                this,
                                value
                            );
                        }
                    }
                );

                log(
                    'media.src hooked'
                );
            }

        } catch (e) {}
    }

    // =========================================================
    // Worker
    // =========================================================

    if (
        CONFIG.blockWorker &&
        unsafeWindow.Worker
    ) {

        try {

            const RawWorker =
                unsafeWindow.Worker;

            unsafeWindow.Worker =
                function (
                    scriptURL,
                    options
                ) {

                    warn(
                        'Worker blocked:',
                        scriptURL
                    );

                    return new RawWorker(
                        'data:text/javascript,self.close()',
                        options
                    );
                };

        } catch (e) {}
    }

    // =========================================================
    // Service Worker
    // =========================================================

    if (
        CONFIG.blockServiceWorker &&
        navigator.serviceWorker
    ) {

        try {

            navigator
                .serviceWorker
                .register =
                function () {

                    warn(
                        'ServiceWorker blocked'
                    );

                    return Promise.reject(
                        new Error(
                            'blocked'
                        )
                    );
                };

        } catch (e) {}
    }

    // =========================================================
    // sendBeacon
    // =========================================================

    try {

        navigator.sendBeacon =
            () => true;

    } catch (e) {}

    // =========================================================
    // Live room cleanup
    // =========================================================

    if (
        CONFIG.liveRoomCleanup &&
        location.host ===
            'live.bilibili.com'
    ) {

        GM_addStyle(`
            #welcome-area-bottom-vm,
            .web-player-icon-roomStatus {
                display: none !important;
            }
        `);
    }

    // =========================================================
    // Lightweight observer
    // =========================================================

    try {

        const observer =
            new MutationObserver(
                processPlayInfo
            );

        observer.observe(
            document.head ||
            document.documentElement,
            {

                childList: true,

                subtree: false
            }
        );

    } catch (e) {}

    // =========================================================
    // Startup retry
    // =========================================================

    let retryCount = 0;

    const retryTimer =
        setInterval(() => {

            processPlayInfo();

            retryCount++;

            if (
                playInfoPatched ||
                retryCount > 10
            ) {

                clearInterval(
                    retryTimer
                );
            }

        }, 1000);

    // =========================================================
    // Loaded
    // =========================================================

    log('loaded');

})();