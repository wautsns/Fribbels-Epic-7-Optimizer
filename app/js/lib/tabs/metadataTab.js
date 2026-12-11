/*
 * 角色/神器元数据配置 tab（默认隐藏，设置页开启后显示）
 *
 * 编辑器本体是 app/metadata-editor.html，用 iframe 隔离它自己的 CSS/JS。
 * iframe 里没有 require，所以读写 data/ 下的文件都由这里完成，两边用 postMessage 通信：
 *   iframe → 主页面：{source:'hero-meta-editor', action:'ready' | 'save', kind, locale, text}
 *   主页面 → iframe：{source:'hero-meta-host', action:'init', ...} / {source:'hero-meta-host', action:'saved', ok, message}
 */

function getFrame() {
    return document.getElementById('metadata-editor-frame');
}

function readJson(relativePath) {
    try {
        return JSON.parse(Files.readFileSync(Files.getDataPath() + relativePath));
    } catch (e) {
        console.log('MetadataTab: unable to read ' + relativePath + ':', e.message);
        return null;
    }
}

function postToFrame(payload) {
    const frame = getFrame();
    if (!frame || !frame.contentWindow) {
        return;
    }
    frame.contentWindow.postMessage(payload, '*');
}

// 把磁盘上的数据下发给 iframe（iframe 每次收到 init 都会用磁盘内容重建编辑器）
let sentInit = false;
function sendInit() {
    sentInit = true;
    postToFrame({
        source: 'hero-meta-host',
        action: 'init',
        herodata: readJson('/cache/herodata.json'),
        artifactdata: readJson('/cache/artifactdata.json'),
        translations: {
            zh: readJson('/locales/zh/translation.json'),
            en: readJson('/locales/en/translation.json'),
        },
    });
}

// 保存请求：校验格式 → 写盘 → 刷新应用内数据 → 结果回发 iframe
async function handleSave(data) {
    const kind = data.kind;
    const locale = data.locale;
    const result = {
        source: 'hero-meta-host',
        action: 'saved',
        kind: kind,
        locale: locale,
        ok: false,
        message: '',
    };

    let relativePath = null;
    if (kind === 'hero') {
        relativePath = '/cache/herodata.json';
    } else if (kind === 'artifact') {
        relativePath = '/cache/artifactdata.json';
    } else if (kind === 'translation') {
        if (locale !== 'zh' && locale !== 'en') {
            result.message = '只允许保存 zh / en 翻译，收到：' + locale;
            postToFrame(result);
            return;
        }
        relativePath = '/locales/' + locale + '/translation.json';
    } else {
        result.message = '未知的数据类型：' + kind;
        postToFrame(result);
        return;
    }

    let parsed;
    try {
        parsed = JSON.parse(data.text);
    } catch (e) {
        result.message = 'JSON 校验失败：' + e.message;
        postToFrame(result);
        return;
    }

    try {
        // 项目统一 2 空格缩进
        Files.saveFile(Files.getDataPath() + relativePath, JSON.stringify(parsed, null, 2));
    } catch (e) {
        result.message = '写入失败：' + e.message;
        postToFrame(result);
        return;
    }

    result.ok = true;

    if (kind === 'translation') {
        try {
            window.i18next.reloadResources();
        } catch (e) {
            result.message = '已写入文件，但重新加载语言资源失败：' + e.message;
        }
    } else {
        try {
            await HeroData.reloadLocalData();
        } catch (e) {
            // 数据已经写盘了，只是当前进程里的英雄/神器数据没刷新成功，重启应用即可生效
            result.message = '已写入文件，但刷新应用内数据失败（重启应用后生效）：' + e.message;
        }
    }

    postToFrame(result);
}

function onWindowMessage(event) {
    const frame = getFrame();
    if (!frame || event.source !== frame.contentWindow) {
        return;
    }

    const data = event.data;
    if (!data || data.source !== 'hero-meta-editor') {
        return;
    }

    if (data.action === 'ready') {
        sendInit();
    } else if (data.action === 'save') {
        handleSave(data);
    }
}

module.exports = {
    initialize: () => {
        window.addEventListener('message', onWindowMessage);

        const frame = getFrame();
        if (!frame) {
            console.log('MetadataTab: #metadata-editor-frame not found');
            return;
        }

        // ready 消息丢失时的兜底：iframe 每次重新加载后主动下发一次数据
        frame.addEventListener('load', sendInit);

        // initialize 可能在 iframe 已经加载完之后才执行（要等后端和英雄数据初始化），
        // 这时 load 事件不会再来，直接补发一次
        if (frame.contentDocument && frame.contentDocument.readyState === 'complete') {
            sendInit();
        }
    },

    // 设置页开关：只控制 tab 的显示隐藏，不重置 iframe 里的未保存编辑
    setVisible: (enabled) => {
        const tab = document.getElementById('tab11');
        const label = document.getElementById('tab11label');

        if (tab) {
            tab.style.display = enabled ? '' : 'none';
        }
        if (label) {
            label.style.display = enabled ? '' : 'none';
        }

        // 禁用时如果正停在该 tab 上（例如从设置页刚关掉开关），切回设置页
        if (!enabled && tab && tab.checked) {
            const settingsTab = document.getElementById('tab7');
            if (settingsTab) {
                settingsTab.checked = true;
            }
        }

        // 首次显示时补发一次初始数据：iframe 的 ready 重试可能早已结束（例如应用启动很慢、
        // 用户在很久之后才打开这个 tab），此时需要主动下发，否则编辑器会一直停在“未加载数据”。
        if (enabled && !sentInit) {
            sendInit();
        }
    },
};
