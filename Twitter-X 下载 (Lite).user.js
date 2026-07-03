// ==UserScript==
// @name         Twitter/X 下载 (Lite)
// @description  一键下载 Twitter/X 视频和图片 | Alt+M 快捷键触发
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        GM_download
// @version      1.0.0
// @license      MIT
// ==/UserScript==

/* jshint esversion: 8 */

const LANG = navigator.language.startsWith('zh')
    ? { download: '下载', completed: '下载完成', failed: '失败', choose: '选择媒体', original: '原始推文', quote: '引用推文', cancel: '取消' }
    : { download: 'Download', completed: 'Done', failed: 'Failed', choose: 'Select media', original: 'Original Tweet', quote: 'Quoted Tweet', cancel: 'Cancel' }

const INVALID = { '\\': '＼', '/': '／', '|': '｜', '<': '＜', '>': '＞', ':': '：', '*': '＊', '?': '？', '"': '＂', '\u200b': '', '\u200c': '', '\u200d': '', '\u2060': '', '\ufeff': '', '🔞': '' }
const cleanStr = s => s.replace(/[\\/<>|:*?"]/g, v => INVALID[v] || v).replace(/[\u200b-\u200d\u2060\ufeff🔞]/g, v => INVALID[v] || '')

const TMD = (function () {
    let host

    return {
        init() {
            host = location.hostname
            document.head.insertAdjacentHTML('beforeend', `<style>${this.css}</style>`)
            const obs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => this.detect(n))))
            obs.observe(document.body, { childList: true, subtree: true })

            // Alt+M 快捷键
            document.addEventListener('keydown', e => {
                if (e.altKey && (e.key === 'm' || e.key === 'M')) {
                    e.preventDefault()
                    const btn = document.querySelector('article:hover .tmd-down')
                        || document.querySelector('.tmd-down')
                    if (btn) btn.click()
                }
            })
        },

        detect(node) {
            const article = node.tagName === 'ARTICLE' && node
                || node.tagName === 'DIV' && (node.querySelector('article') || node.closest('article'))
            if (article) this.addButtonTo(article)
            const items = node.tagName === 'LI' && node.getAttribute('role') === 'listitem' && [node]
                || node.tagName === 'DIV' && node.querySelectorAll('li[role="listitem"]')
            if (items) this.addButtonToMedia(items)
        },

        addButtonTo(article) {
            if (article.dataset.detected) return
            article.dataset.detected = 'true'

            const mediaSelectors = [
                'a[href*="/photo/1"]', 'div[role="progressbar"]',
                'button[data-testid="playButton"]', 'a[href="/settings/content_you_see"]',
                'div.media-image-container', 'div.media-preview-container',
                'div[aria-labelledby]>div:first-child>div[role="button"][tabindex="0"]'
            ]
            const media = article.querySelector(mediaSelectors.join(','))
            const currentId = location.href.includes('/status/')
                ? location.href.split('/status/').pop().split('/').shift() : undefined

            if (media) {
                const status_id = currentId
                    || article.querySelector('a[href*="/status/"]')?.href.split('/status/').pop().split('/').shift()
                if (!status_id) return
                const btnGroup = article.querySelector('div[role="group"]:last-of-type, ul.tweet-actions, ul.tweet-detail-actions')
                const btnShare = Array.from(btnGroup.querySelectorAll(':scope>div>div, li.tweet-action-item>a, li.tweet-detail-action-item>a')).pop()?.parentNode
                if (!btnShare) return
                const btn = btnShare.cloneNode(true)
                btn.querySelector('button')?.removeAttribute('disabled')
                btn.querySelector('svg').innerHTML = this.svg
                btn.classList.add('tmd-down', 'download')
                btn.title = LANG.download
                btnGroup.insertBefore(btn, btnShare.nextSibling)
                btn.onclick = () => this.click(btn, status_id)
            }

            // 多图各自的下载按钮
            const imgs = article.querySelectorAll('a[href*="/photo/"]')
            if (imgs.length > 1) {
                const status_id = currentId
                    || article.querySelector('a[href*="/status/"]')?.href.split('/status/').pop().split('/').shift()
                if (!status_id) return
                imgs.forEach(img => {
                    const index = img.href.split('/status/').pop().split('/').pop()
                    const btn = document.createElement('div')
                    btn.innerHTML = `<div><div><svg viewBox="0 0 24 24" style="width:18px;height:18px;">${this.svg}</svg></div></div>`
                    btn.classList.add('tmd-down', 'tmd-img', 'download')
                    img.parentNode.appendChild(btn)
                    btn.onclick = e => { e.preventDefault(); this.click(btn, status_id, index) }
                })
            }
        },

        addButtonToMedia(items) {
            items.forEach(li => {
                if (li.dataset.detected) return
                li.dataset.detected = 'true'
                const status_id = li.querySelector('a[href*="/status/"]')?.href.split('/status/').pop().split('/').shift()
                if (!status_id) return
                const btn = document.createElement('div')
                btn.innerHTML = `<div><div><svg viewBox="0 0 24 24" style="width:18px;height:18px;">${this.svg}</svg></div></div>`
                btn.classList.add('tmd-down', 'tmd-media', 'download')
                btn.title = LANG.download
                li.appendChild(btn)
                btn.onclick = () => this.click(btn, status_id)
            })
        },

        setState(btn, css, title) {
            btn.classList.remove('download', 'completed', 'loading', 'failed')
            if (css) btn.classList.add(css)
            if (title) btn.title = title
        },

        async click(btn, status_id, index) {
            if (btn.classList.contains('loading')) return
            this.setState(btn, 'loading', '...')
            try {
                const json = await this.fetchJson(status_id)
                let tweet, user

                const hasQuotedMedia = json.quoted_status_result?.result?.legacy?.extended_entities?.media
                    || json.quoted_status_result?.result?.legacy?.media

                if (hasQuotedMedia) {
                    const origUser = `${json.core?.user_results?.result?.legacy?.name} @${json.core?.user_results?.result?.legacy?.screen_name}`
                    const quotUser = `${json.quoted_status_result?.result?.core?.user_results?.result?.legacy?.name} @${json.quoted_status_result?.result?.core?.user_results?.result?.legacy?.screen_name}`
                    const choice = await this.selectDialog(origUser, quotUser)
                    if (!choice) { this.setState(btn, 'download', LANG.download); return }
                    if (choice === 'quoted') {
                        tweet = json.quoted_status_result.result.legacy
                        user = json.quoted_status_result.result.core.user_results.result.legacy
                    } else {
                        tweet = json.legacy
                        user = json.core.user_results.result.legacy
                    }
                } else {
                    tweet = json.legacy
                    user = json.core.user_results.result.legacy
                }

                if (json?.card) { this.setState(btn, 'failed', 'Link card not supported'); return }
                let medias = tweet.extended_entities?.media
                if (!Array.isArray(medias)) { this.setState(btn, 'failed', 'MEDIA_NOT_FOUND'); return }
                if (index) medias = [medias[index - 1]]

                const fullText = cleanStr(
                    tweet.full_text.split('\n').join(' ').replace(/\s*https:\/\/t\.co\/\w+/g, '')
                ).slice(0, 40)

                const tasks = medias.map((media, i) => {
                    const url = media.type === 'photo'
                        ? media.media_url_https + ':orig'
                        : media.video_info.variants.filter(v => v.content_type === 'video/mp4').sort((a, b) => b.bitrate - a.bitrate)[0].url
                    const ext = url.split('/').pop().split(/[:?]/).shift().split('.').pop()
                    const type = media.type.replace('animated_', '')
                    const suffix = (medias.length > 1 || index) ? `-${index ? +index - 1 : i}` : ''
                    const name = `twitter_${cleanStr(user.name)}(@${user.screen_name}${fullText})_${this.fmtDate(tweet.created_at)}_${status_id}_${type}${suffix}.${ext}`
                    return { url, name }
                })

                // 逐个下载，全部完成后标记完成
                let done = 0
                tasks.forEach(task => {
                    GM_download({
                        url: task.url,
                        name: task.name,
                        onload: () => {
                            done++
                            if (done === tasks.length) this.setState(btn, 'completed', LANG.completed)
                        },
                        onerror: result => {
                            this.setState(btn, 'failed', result?.details?.current || LANG.failed)
                        }
                    })
                })
            } catch (err) {
                this.setState(btn, 'failed', err.message)
                console.error('[TMD]', err)
            }
        },

        selectDialog(origUser, quotUser) {
            return new Promise(resolve => {
                const overlay = document.createElement('div')
                overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:10000;display:flex;align-items:center;justify-content:center'
                const box = document.createElement('div')
                box.style.cssText = 'background:#fff;border-radius:16px;padding:24px;width:360px;display:flex;flex-direction:column;gap:12px;font-family:system-ui,sans-serif'
                const close = v => { resolve(v); document.body.removeChild(overlay) }
                const mkBtn = (text, primary) => {
                    const b = document.createElement('button')
                    b.textContent = text
                    b.style.cssText = primary
                        ? 'background:#1DA1F2;color:#fff;border:none;border-radius:50px;padding:13px;font-size:14px;font-weight:600;cursor:pointer'
                        : 'background:#fff;color:#1DA1F2;border:2px solid #1DA1F2;border-radius:50px;padding:13px;font-size:14px;font-weight:600;cursor:pointer'
                    return b
                }
                const h = document.createElement('h3')
                h.textContent = LANG.choose
                h.style.cssText = 'margin:0;text-align:center;font-size:15px'
                const o = mkBtn(`${LANG.original} (${origUser})`, true)
                const q = mkBtn(`${LANG.quote} (${quotUser})`, false)
                const c = document.createElement('button')
                c.textContent = LANG.cancel
                c.style.cssText = 'background:none;border:none;color:#999;cursor:pointer;padding:6px'
                o.onclick = () => close('original')
                q.onclick = () => close('quoted')
                c.onclick = () => close(null)
                overlay.onclick = e => { if (e.target === overlay) close(null) }
                box.append(h, o, q, c)
                overlay.appendChild(box)
                document.body.appendChild(overlay)
            })
        },

        async fetchJson(status_id) {
            const base = `https://${host}/i/api/graphql/2ICDjqPd81tulZcYrtpTuQ/TweetResultByRestId`
            const variables = { tweetId: status_id, with_rux_injections: false, includePromotedContent: true, withCommunity: true, withQuickPromoteEligibilityTweetFields: true, withBirdwatchNotes: true, withVoice: true, withV2Timeline: true }
            const features = { articles_preview_enabled: true, c9s_tweet_anatomy_moderator_badge_enabled: true, communities_web_enable_tweet_community_results_fetch: false, creator_subscriptions_quote_tweet_preview_enabled: false, creator_subscriptions_tweet_preview_api_enabled: false, freedom_of_speech_not_reach_fetch_enabled: true, graphql_is_translatable_rweb_tweet_is_translatable_enabled: true, longform_notetweets_consumption_enabled: false, longform_notetweets_inline_media_enabled: true, longform_notetweets_rich_text_read_enabled: false, premium_content_api_read_enabled: false, profile_label_improvements_pcf_label_in_post_enabled: true, responsive_web_edit_tweet_api_enabled: false, responsive_web_enhance_cards_enabled: false, responsive_web_graphql_exclude_directive_enabled: false, responsive_web_graphql_skip_user_profile_image_extensions_enabled: false, responsive_web_graphql_timeline_navigation_enabled: false, responsive_web_grok_analysis_button_from_backend: false, responsive_web_grok_analyze_button_fetch_trends_enabled: false, responsive_web_grok_analyze_post_followups_enabled: false, responsive_web_grok_image_annotation_enabled: false, responsive_web_grok_share_attachment_enabled: false, responsive_web_grok_show_grok_translated_post: false, responsive_web_jetfuel_frame: false, responsive_web_media_download_video_enabled: false, responsive_web_twitter_article_tweet_consumption_enabled: true, rweb_tipjar_consumption_enabled: true, rweb_video_screen_enabled: false, standardized_nudges_misinfo: true, tweet_awards_web_tipping_enabled: false, tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true, tweetypie_unmention_optimization_enabled: false, verified_phone_label_enabled: false, view_counts_everywhere_api_enabled: true }
            const url = encodeURI(`${base}?variables=${JSON.stringify(variables)}&features=${JSON.stringify(features)}`)
            const cookies = this.getCookie()
            const headers = {
                authorization: 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
                'x-twitter-active-user': 'yes',
                'x-twitter-client-language': cookies.lang,
                'x-csrf-token': cookies.ct0
            }
            if (cookies.ct0?.length === 32) headers['x-guest-token'] = cookies.gt
            const data = await fetch(url, { headers }).then(r => r.json())
            const result = data.data.tweetResult.result
            return result.tweet || result
        },

        getCookie() {
            const c = {}
            document.cookie.split(';').filter(s => s.includes('=')).forEach(s =>
                s.replace(/^([^=]+)=(.+)$/, (_, k, v) => { c[k.trim()] = v.trim() })
            )
            return c
        },

        fmtDate(i) {
            const d = new Date(i), p = n => ('0' + n).slice(-2)
            return `${d.getUTCFullYear()}${p(d.getUTCMonth()+1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`
        },

        css: `
.tmd-down{margin-left:12px;order:99;}
.tmd-down:hover>div>div>div>div{color:rgba(29,161,242,1);}
.tmd-down:hover>div>div>div>div>div{background:rgba(29,161,242,.1);}
.tmd-down:active>div>div>div>div>div{background:rgba(29,161,242,.2);}
.tmd-down:hover svg{color:rgba(29,161,242,1);}
.tmd-down:hover div:first-child:not(:last-child){background:rgba(29,161,242,.1);}
.tmd-down:active div:first-child:not(:last-child){background:rgba(29,161,242,.2);}
.tmd-down.tmd-media{position:absolute;right:0;}
.tmd-down.tmd-media>div{display:flex;border-radius:99px;margin:2px;}
.tmd-down.tmd-media>div>div{display:flex;margin:6px;color:#fff;}
.tmd-down.tmd-media:hover>div{background:rgba(255,255,255,.6);}
.tmd-down.tmd-media:hover>div>div{color:rgba(29,161,242,1);}
.tmd-down.tmd-media:not(:hover)>div>div{filter:drop-shadow(0 0 1px #000);}
.tmd-down g{display:none;}
.tmd-down.download g.download,.tmd-down.completed g.completed,.tmd-down.loading g.loading,.tmd-down.failed g.failed{display:unset;}
.tmd-down.loading svg{animation:tmd-spin 1s linear infinite;}
@keyframes tmd-spin{to{transform:rotate(360deg)}}
.tmd-down.tmd-img{position:absolute;right:0;bottom:0;display:none !important;}
.tmd-down.tmd-img>div{display:flex;border-radius:99px;margin:2px;background:rgba(255,255,255,.6);}
.tmd-down.tmd-img>div>div{display:flex;margin:6px;color:#fff !important;}
.tmd-down.tmd-img:not(:hover)>div>div{filter:drop-shadow(0 0 1px #000);}
.tmd-down.tmd-img:hover>div>div{color:rgba(29,161,242,1);}
:hover>.tmd-down.tmd-img,.tmd-img.loading,.tmd-img.completed,.tmd-img.failed{display:block !important;}
.tweet-detail-action-item{width:20% !important;}
`,
        svg: `
<g class="download"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l4,4 q1,1 2,0 l4,-4 M12,3 v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></g>
<g class="completed"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l3,4 q1,1 2,0 l8,-11" fill="none" stroke="#1DA1F2" stroke-width="2" stroke-linecap="round"/></g>
<g class="loading"><circle cx="12" cy="12" r="10" fill="none" stroke="#1DA1F2" stroke-width="4" opacity=".4"/><path d="M12,2 a10,10 0 0 1 10,10" fill="none" stroke="#1DA1F2" stroke-width="4" stroke-linecap="round"/></g>
<g class="failed"><circle cx="12" cy="12" r="11" fill="#f33" stroke="currentColor" stroke-width="2" opacity=".8"/><path d="M14,5 a1,1 0 0 0 -4,0 l0.5,9.5 a1.5,1.5 0 0 0 3,0 z M12,17 a2,2 0 0 0 0,4 a2,2 0 0 0 0,-4" fill="#fff"/></g>
`
    }
})()

TMD.init()