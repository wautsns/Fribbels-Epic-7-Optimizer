/* eslint-disable */
const fs = require('fs');
const path = require('path');

// --- missing key 写入器 ---
// i18next 找不到翻译 key 时会触发 missingKey 事件,这里把 key 用 Node.js fs
// 追加到 data/locales/<lang>/translation.missing.json。800ms debounce 避免高频 IO。
const _pendingMissing = {};   // { "zh::translation": Set(["HeroName", ...]) }
let _flushTimer = null;
const _FLUSH_DEBOUNCE_MS = 800;

function _missingFilePath(lng, ns) {
    return Files.path(Files.getDataPath() + `/locales/${lng}/${ns}.missing.json`);
}

function _scheduleMissingWrite(lng, ns, key) {
    const bucket = `${lng}::${ns}`;
    if (!_pendingMissing[bucket]) _pendingMissing[bucket] = new Set();
    _pendingMissing[bucket].add(key);

    if (_flushTimer) clearTimeout(_flushTimer);
    _flushTimer = setTimeout(_flushMissing, _FLUSH_DEBOUNCE_MS);
}

function _flushMissing() {
    if (_flushTimer) { clearTimeout(_flushTimer); _flushTimer = null; }
    for (const [bucket, keys] of Object.entries(_pendingMissing)) {
        const [lng, ns] = bucket.split('::');
        if (!keys.size) continue;
        const filePath = _missingFilePath(lng, ns);
        try {
            let existing = {};
            if (fs.existsSync(filePath)) {
                try { existing = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch (_) { existing = {}; }
            }
            let changed = false;
            for (const k of keys) {
                if (!(k in existing)) { existing[k] = k; changed = true; }
            }
            if (changed) {
                const dir = path.dirname(filePath);
                if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(filePath, JSON.stringify(existing, null, 2), 'utf8');
                console.log(`[i18n.missing] +${keys.size} key(s) → ${filePath}`);
            }
        } catch (e) {
            console.warn('[i18n.missing] flush failed:', filePath, e.message);
        }
    }
    for (const k of Object.keys(_pendingMissing)) _pendingMissing[k] = new Set();
}

module.exports = {
    initialize: async () => {
        // 只保留 en / zh 两种语言
        require(Files.path(Files.getDataPath() + '/locales/en/gridlocale.js'))
        require(Files.path(Files.getDataPath() + '/locales/zh/gridlocale.js'))

        window.i18next.use(window.i18nextHttpBackend).use({
            type: 'languageDetector',
            async: false,
            detect: () => {
                const queryLang = new URLSearchParams(window.location.search).get('lng');
                let lang = queryLang || navigator.language || navigator.userLanguage || 'en';
                return lang.toLowerCase().startsWith('zh') ? 'zh' : 'en';
            },
            init: () => {},
            cacheUserLanguage: () => {},
        }).init({
            debug: false,
            preload: ['en', 'zh'],
            ignoreIds: ['loadFromGameExportOutputText', 'exportOutputText'],
            translateAttributes: ['placeholder', 'title', 'alt', 'value#input.type=button', 'value#input.type=submit', 'data-content'],
            saveMissing: true,
            saveMissingTo: "current",
            fallbackLng: 'en',
            keySeparator: false,
            nsSeparator: false,
            pluralSeparator: false,
            contextSeparator: false,
            backend: {
                loadPath: Files.path(Files.getDataPath() + '/locales/{{lng}}/{{ns}}.json'),
                // saveMissing 还需要保留（missingKey 事件靠它触发），但 http-backend 默认的
                // addPath 会向 file:///locales/add/<lng>/<ns> 发 POST，必然 ERR_FILE_NOT_FOUND，
                // 这里禁用掉，缺失的 key 仍由下面的 missingKey 事件写入本地 JSON
                addPath: false,
            },
        });

        // 监听 missingKey 事件 → 用 Node.js fs 写入 translation.missing.json
        // (http-backend 原有的 create() 在 file:// 下发 HTTP POST 会静默失败)
        i18next.on('missingKey', (lngs, namespace, key) => {
            const langs = Array.isArray(lngs) ? lngs : [lngs];
            for (const lng of langs) _scheduleMissingWrite(lng, namespace, key);
        });

        // 启动时扫一遍所有非 en 语言 translation.json 里 v===k 且 en 有真翻译的条目,写进 missing
        try {
            const localesDir = Files.path(Files.getDataPath() + '/locales');
            if (fs.existsSync(localesDir)) {
                const enPath = path.join(localesDir, 'en', 'translation.json');
                if (fs.existsSync(enPath)) {
                    const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
                    for (const langDir of fs.readdirSync(localesDir)) {
                        if (langDir === 'en') continue;
                        const langPath = path.join(localesDir, langDir, 'translation.json');
                        if (!fs.existsSync(langPath)) continue;
                        const data = JSON.parse(fs.readFileSync(langPath, 'utf8'));
                        for (const [k, v] of Object.entries(data)) {
                            if (v === k && en[k] && en[k] !== k) {
                                _scheduleMissingWrite(langDir, 'translation', k);
                            }
                        }
                    }
                }
            }
        } catch (_) {}


        window.i18next.on('languageChanged initialized reloadResources', function() {
            if (!i18next.isInitialized) return;
            var text = document.querySelectorAll('[data-t]');
            var lang = i18next.language;
            var untransTexts = [];
            //console.log(text);
            //localStorage.clear();
            if (lang != 'en') {
                text.forEach(
                    function(currentValue, currentIndex, listObj) {
                        // console.log(currentValue.nodeName);
                        let tmpText = {untransString: []};
                        if (['LABEL', 'A', 'TEXT', 'H1', 'H2', 'H3', 'U', 'B', 'DIV', 'SPAN', 'OPTION', 'BUTTON'].includes(currentValue.nodeName)) {
                            var textkey = (currentValue.innerText).trim();
                            // console.log('true!'+textkey);
                            currentValue.innerText = i18next.t(textkey)
                            if(currentValue.innerText === textkey){
                                tmpText.untransString.push(textkey);
                            }
                            if (currentValue.getAttribute("data-content")) {
                                const datacontent = currentValue.getAttribute("data-content")
                                const trimedDatacontent = datacontent.trim();
                                const transText = i18next.t(datacontent.trim());
                                if(transText === trimedDatacontent){
                                    tmpText.push(trimedDatacontent);
                                }
                                currentValue.setAttribute("data-content", i18next.t(datacontent.trim()));
                            }
                        } else if (['P'].includes(currentValue.nodeName)) {
                            const textkey = (currentValue.innerHTML.replace(/(\r\n|\n|\r)/gm, "")).trim();
                            // console.log('true! key='+textkey);
                            // console.log('translation='+i18next.t(textkey));
                            currentValue.innerHTML = i18next.t(textkey)
                            if(currentValue.innerHTML === textkey){
                                tmpText.untransString.push(textkey);
                            }
                        } else if (['INPUT'].includes(currentValue.nodeName)) {
                            const textkey = (currentValue.getAttribute("value")).trim();
                            const transText = i18next.t(textkey);
                            if(transText === textkey){
                                tmpText.untransString.push(textkey);
                            }
                            // console.log('true! key='+textkey);
                            currentValue.setAttribute("value", i18next.t(textkey));
                        } else if (['OPTGROUP'].includes(currentValue.nodeName)) {
                            const textkey = (currentValue.getAttribute("label")).trim();
                            const transText = i18next.t(textkey);
                            if(transText === textkey){
                                tmpText.untransString.push(textkey);
                            }
                            // console.log('true! key='+textkey);
                            currentValue.setAttribute("label", i18next.t(textkey));
                        }
                        if(tmpText.untransString.length !== 0){
                            untransTexts.push(tmpText);
                        }
                    });
                    console.log("there has untranslated strings in data-t type", untransTexts);
            } else {
                if (!text_en) {
                    var text_en = text
                } else {
                    text = text_en
                }
            }
        });
    }
}

function fillMissingStrings(zh, dest) {
    for (key of Object.keys(zh)) {
        if (!dest[key]) {
            dest[key] = "*TEMP* " + key
        }
    }

    console.log(JSON.stringify(dest, null, 2))
}

function clearlocalCache() {
    console.log('Language Cache Cleared!');
    localStorage.clear();
    i18next.reloadResources();
};
