var fs = require('fs');
var path = require('path');
var axios = require('axios');

// 初始化全局变量
global.Files = require('./files');
global.Path = require('path');

const ArtifactImage = require('./artifactImage');

const S3_BASE_URL = 'https://e7-optimizer-game-data.s3-accelerate.amazonaws.com';

/* 烤制头像是否存在的结果缓存：key = `${code}@${size}`，value = 路径或 null */
const heroAvatarCache = new Map();

/* cachedimages/artifacts 下的固定图片（无神器 / 未知神器）：优先用 80px 烤制图，文件存在才返回路径 */
function existingArtifactFile(fileName) {
    const dirPath = Path.join(Files.getDataPath(), 'cachedimages', 'artifacts');
    const bakedPath = Path.join(dirPath, fileName.replace(/\.png$/i, `@${ArtifactImage.ICON_SIZE}.png`));
    const localPath = Path.join(dirPath, fileName);
    try {
        if (fs.existsSync(bakedPath)) return bakedPath;
        return fs.existsSync(localPath) ? localPath : null;
    } catch (error) {
        return null;
    }
}
const ARTIFACT_IMAGE_BASE_URL = 'https://static-pubcomm.onstove.com/event/live/epic7/guide/wearingStatus/images/artifact';
const TRANSLATION_BASE_URL = 'https://raw.githubusercontent.com/fribbels/Fribbels-Epic-7-Optimizer/refs/heads/main/data/locales';

// raw.githubusercontent is reset on some networks, so github files are tried through a few
// mirrors in order (the fastest reachable one wins); anything else is used as-is
const GITHUB_RAW_PREFIX = 'https://raw.githubusercontent.com/';

function githubMirrors(url) {
    const urls = [];

    if (url && url.startsWith(GITHUB_RAW_PREFIX)) {
        const parts = url.slice(GITHUB_RAW_PREFIX.length).split('/');
        const owner = parts[0];
        const repo = parts[1];
        let branch;
        let rest;

        if (parts[2] === 'refs' && parts[3] === 'heads') {
            branch = parts[4];
            rest = parts.slice(5).join('/');
        } else {
            branch = parts[2];
            rest = parts.slice(3).join('/');
        }

        const repoPath = `gh/${owner}/${repo}@${branch}/${rest}`;
        urls.push(`https://gcore.jsdelivr.net/${repoPath}`);
        urls.push(`https://gh-proxy.com/${url}`);
        urls.push(`https://fastly.jsdelivr.net/${repoPath}`);
    }

    urls.push(url);
    return urls;
}

async function axiosWithMirrors(url, options) {
    let lastError = null;

    for (const candidate of githubMirrors(url)) {
        try {
            const response = await axios.get(candidate, options);
            if (candidate !== url) {
                console.log('Fetched through mirror:', candidate.slice(0, 60) + '...');
            }
            return response;
        } catch (error) {
            lastError = error;
            console.warn('Source failed:', candidate.slice(0, 60) + '...', '-', error.message);
        }
    }

    throw lastError || new Error('No source available');
}

module.exports = {

    // ==================== JSON 数据加载 ====================

    // 从本地获取 JSON
    getJsonFromLocal: async (filePath) => {
        try {
            const localData = await Files.readFileSync(Files.getDataPath() + '/' + filePath);
            return JSON.parse(localData);
        } catch (localError) {
            console.log(`Local file not found for ${filePath}`);
            return null;
        }
    },

    // 从远程获取 JSON 数据
    getJsonFromRemote: async (filePath) => {
        try {
            const response = await axios.get(`${S3_BASE_URL}/${filePath}`, {
                timeout: 30000,
                responseType: 'json'
            });
            return response.data;
        } catch (error) {
            console.error(`Failed to fetch ${filePath} from remote:`, error.message);
            return null;
        }
    },

    // 保存 JSON 到本地
    saveJsonToLocal: async (filePath, data) => {
        try {
            const fullPath = Files.getDataPath() + '/' + filePath;
            const dirPath = path.dirname(fullPath);

            if (!fs.existsSync(dirPath)) {
                fs.mkdirSync(dirPath, { recursive: true });
            }

            fs.writeFileSync(fullPath, JSON.stringify(data, null, 2));
            console.log(`Saved ${filePath} to local`);
            return true;
        } catch (error) {
            console.error(`Failed to save ${filePath}:`, error.message);
            return false;
        }
    },

    // 从远程获取并保存 JSON
    fetchAndSaveJson: async (remoteFilePath, localFilePath) => {
        const data = await module.exports.getJsonFromRemote(remoteFilePath);
        if (data) {
            await module.exports.saveJsonToLocal(localFilePath, data);
        }
        return data;
    },

    // ==================== 英雄图片下载 ====================

    /*
     * 英雄图片路径：由 code 直接派生（图片由 tools 里的编辑器从 codex 原样拉取）。
     * kind = 's' -> {code}_s.png（头像），'l' -> {code}_l.png（横幅）；文件不存在返回 null。
     */
    heroImagePath: (code, kind) => {
        const clean = String(code == null ? '' : code).trim();
        if (!clean) return null;

        const fileName = clean + (kind === 's' ? '_s.png' : '_l.png');
        const localPath = Path.join(Files.getDataPath(), 'cachedimages', 'heroes', fileName);

        try {
            return fs.existsSync(localPath) ? localPath : null;
        } catch (error) {
            return null;
        }
    },

    /*
     * 烤制头像：原图 {code}_s.png 保留，旁边是 80px 派生图（见 artifactImage.js 的口径）
     *   80px —— 界面按 40px 显示时直接用它，由浏览器下采样
     * 文件不存在就返回 null，调用方回退原图；结果缓存，避免每个单元格都碰一次磁盘。
     */
    heroAvatarPath: (code, size) => {
        const clean = String(code == null ? '' : code).trim();
        if (!clean) return null;

        const key = `${clean}@${size}`;
        if (heroAvatarCache.has(key)) return heroAvatarCache.get(key);

        const filePath = Path.join(Files.getDataPath(), 'cachedimages', 'heroes', `${clean}_s@${size}.png`);
        let result = null;
        try {
            result = fs.existsSync(filePath) ? filePath : null;
        } catch (error) {
            result = null;
        }

        heroAvatarCache.set(key, result);
        return result;
    },

    // ==================== 神器图片下载 ====================

    // 未知神器（官方没有这张图 / rarity<3 / 下载失败）用的占位图
    artifactPlaceholderPath: () => existingArtifactFile('unknown_ico.png'),

    // 未选择神器时展示的图标
    artifactNonePath: () => existingArtifactFile('none_ico.png'),

    // 本次运行里已经确认“下载不到”的神器，避免每次选中都去撞一次 403
    missingArtifactCodes: new Set(),

    /*
     * 获取神器图片路径。
     * 优先级：本地 80px 烤制图 -> 本地原图 -> 下载 -> 占位图（unknown_ico.png）。
     * 界面里神器图标统一按 40px 显示，直接用 80px 那份下采样。
     * 有些神器官方就没图（比如 ef437：CDN 403，或者返回一张全透明占位图），
     * 这时不能留一个空白/破图，统一用 unknown_ico。
     */
    getArtifactImagePath: async (artifactData) => {
        const artifactCode = artifactData && artifactData.code;
        if (!artifactCode || Number(artifactData && artifactData.rarity) < 3) {
            return module.exports.artifactPlaceholderPath();
        }

        if (module.exports.missingArtifactCodes.has(artifactCode)) {
            return module.exports.artifactPlaceholderPath();
        }

        const artifactFileName = `${artifactCode}_ico.png`;
        const artifactDir = Path.join(Files.getDataPath(), 'cachedimages', 'artifacts');
        const bakedPath = Path.join(artifactDir, `${artifactCode}_ico@${ArtifactImage.ICON_SIZE}.png`);
        const localArtifactPath = Path.join(artifactDir, artifactFileName);

        try {
            // 神器图标按 40px 显示：优先用 80px 烤制图，其次原图
            if (fs.existsSync(bakedPath)) {
                return bakedPath;
            }

            if (fs.existsSync(localArtifactPath)) {
                return localArtifactPath;
            }

            const downloadedPath = await module.exports.downloadArtifactImage(artifactCode);
            return downloadedPath || module.exports.artifactPlaceholderPath();
        } catch (error) {
            console.warn(`Error getting artifact image path: ${error.message}`);
            return module.exports.artifactPlaceholderPath();
        }
    },

    // 下载神器图标到 cachedimages/artifacts：原图落盘，另存一份 80px 烤制图（裁边 + 轻锐化）
    downloadArtifactImage: async (artifactCode) => {
        if (!artifactCode || artifactCode.length <= 2) {
            console.log('Invalid artifact code');
            return null;
        }

        const artifactFileName = `${artifactCode}_ico.png`;
        const localArtifactPath = Path.join(Files.getDataPath(), 'cachedimages', 'artifacts', artifactFileName);

        if (fs.existsSync(localArtifactPath)) {
            return localArtifactPath;
        }

        const remoteUrl = `${ARTIFACT_IMAGE_BASE_URL}/${artifactCode}_ico.png`;

        try {
            console.log(`Downloading artifact image: ${artifactFileName}`);

            const response = await axios.get(remoteUrl, {
                timeout: 10000,
                responseType: 'arraybuffer'
            });

            const dirPath = path.dirname(localArtifactPath);
            if (!fs.existsSync(dirPath)) {
                fs.mkdirSync(dirPath, { recursive: true });
            }

            // 原图保留，另存一份 80px 烤制图（界面按 40px 显示，由浏览器下采样）
            const source = Buffer.from(response.data);
            const icon = await ArtifactImage.processIcon(source);
            if (icon.blank) {
                // 官方素材里缺图时给的是全透明占位图，落盘没意义，交给调用方回落 unknown_ico
                console.log(`Artifact image has no content, using placeholder: ${artifactFileName}`);
                module.exports.missingArtifactCodes.add(artifactCode);
                return null;
            }

            fs.writeFileSync(localArtifactPath, source);
            const bakedPath = localArtifactPath.replace(/\.png$/i, `@${ArtifactImage.ICON_SIZE}.png`);
            fs.writeFileSync(bakedPath, icon.baked);
            console.log(`Downloaded artifact image to: ${localArtifactPath}`);

            return bakedPath;
        } catch (error) {
            console.warn(`Failed to download artifact image: ${error.message}`);
            // 403 / 404 基本就是官方没这张图，记下来别再反复请求
            module.exports.missingArtifactCodes.add(artifactCode);
            return null;
        }
    },

    // 确保所有神器图片已下载
    ensureArtifactImagesDownloaded: async (artifactData) => {
        if (!artifactData) return;

        const artifactCodes = Object.keys(artifactData)
            .filter((code) => Number(artifactData[code].rarity) >= 3);
        console.log(`Checking ${artifactCodes.length} artifact images...`);

        let downloadedCount = 0;
        for (const code of artifactCodes) {
            const artifact = artifactData[code];
            try {
                const localPath = await module.exports.downloadArtifactImage(artifact.code);
                if (localPath) {
                    downloadedCount++;
                }
            } catch (error) {
                console.error(`Error ensuring artifact image for ${code}:`, error.message);
            }
        }

        console.log(`Downloaded ${downloadedCount}/${artifactCodes.length} artifact images`);
    },

    // ==================== 翻译数据拉取 ====================

    // 拉取并合并翻译数据
    pullTranslationData: async (lang) => {
        try {
            const remoteTranslationUrl = `${TRANSLATION_BASE_URL}/${lang}/translation.json`;
            const localTranslationPath = Files.getDataPath() + `/locales/${lang}/translation.json`;

            // 获取远程翻译数据（github 被重置时自动换镜像）
            const response = await axiosWithMirrors(remoteTranslationUrl, {
                timeout: 15000,
                responseType: 'json'
            });

            const remoteTranslation = response.data;

            // 读取本地翻译数据
            let localTranslation = {};
            try {
                const localData = await Files.readFileSync(localTranslationPath);
                localTranslation = JSON.parse(localData);
            } catch (localError) {
                console.log(`Local translation file not found for ${lang}, will create new file`);
            }

            // 比对并补充缺失的翻译项
            const mergedTranslation = { ...localTranslation };
            let addedCount = 0;

            for (const key in remoteTranslation) {
                if (!mergedTranslation[key]) {
                    mergedTranslation[key] = remoteTranslation[key];
                    addedCount++;
                }
            }

            // 保存合并后的翻译数据
            if (addedCount > 0) {
                const dirPath = Path.dirname(localTranslationPath);
                if (!fs.existsSync(dirPath)) {
                    fs.mkdirSync(dirPath, { recursive: true });
                }

                fs.writeFileSync(localTranslationPath, JSON.stringify(mergedTranslation, null, 2));
                console.log(`Added ${addedCount} new translation entries for ${lang}`);
            } else {
                console.log(`No new translations for ${lang}`);
            }

            return { success: true, addedCount };
        } catch (error) {
            console.error(`Failed to pull translation data for ${lang}:`, error.message);
            return { success: false, error: error.message };
        }
    }

};
