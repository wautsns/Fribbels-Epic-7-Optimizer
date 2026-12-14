/*
 * 神器图标 / 英雄头像的统一处理。
 *
 * 原始素材是攻略站的大图（神器 116×128 起）或 112px 的英雄头像，
 * 而界面里这两类图都按 40px 显示——统一落盘 80px 烤制图，由浏览器下采样
 * （直接把大图交给浏览器「一步缩到位」会把细节拉平，efr30 这类光斑美术特别明显）。
 *
 * 所以统一在处理阶段落盘，之后所有地方都直接读处理好的图：
 *   1) 裁掉四周透明留白（内容只占画布 82%~100%），同样的格子美术能大 10%~18%
 *   2) 连续折半缩到目标尺寸
 *   3) 轻度 unsharp（强度 0.7 / 半径 1）：宁可利一点也不糊，1.2 以上会出现白边
 *      亮部超过 235 时走软上限压缩而不是截断成纯白，避免高光糊成一片
 */

const Jimp = require('./lazyJimp');

/* 主尺寸：32px 图标的 2 倍（历史保留，当前只用于 processBuffer 的默认值） */
const PROCESSED_SIZE = 64;
/* 神器图标在界面上按 40px 显示，烤 80px 一份交给浏览器下采样 */
const ICON_SIZE = 80;
/* unsharp 强度，0 表示只缩不锐化；实测 0.7 是“变利但不发脏”的点 */
const SHARPEN = 0.7;
const SHARPEN_RADIUS = 1;
/* 高光软上限：锐化把亮部推过 235 后不再截断成 255，而是压缩进 235~255，
   避免高光糊成一片白（观感上像“发亮”） */
const HIGHLIGHT_KNEE = 235;

/* 连续折半缩小（每次 2 倍，多步滤波），比一次性缩到目标尺寸干净得多 */
function downscale(source, target) {
    let image = source.clone();

    while (image.bitmap.width / 2 >= target) {
        image = image.resize(
            Math.round(image.bitmap.width / 2),
            Math.round(image.bitmap.height / 2),
            Jimp.RESIZE_BICUBIC,
        );
    }

    return image.resize(target, target, Jimp.RESIZE_BICUBIC);
}

/* 有没有可见内容：官方素材里缺图时会返回一张全透明占位图（比如 ef437），这种要当成“没图” */
function hasContent(image) {
    const { width, height, data } = image.bitmap;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] >= 16) return true;
        }
    }

    return false;
}

/* 裁成以内容为中心的正方形（保持比例，不拉伸）；内部先 clone，不修改传入的图 */
function cropToContent(source) {
    const image = source.clone();
    const { width, height, data } = image.bitmap;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] < 16) continue;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
    }

    if (maxX < 0) {
        return image; // 全透明，保持原样
    }

    const contentWidth = maxX - minX + 1;
    const contentHeight = maxY - minY + 1;
    const side = Math.min(Math.max(contentWidth, contentHeight), width, height);
    const cropX = Math.max(0, Math.min(width - side, Math.round(minX + contentWidth / 2 - side / 2)));
    const cropY = Math.max(0, Math.min(height - side, Math.round(minY + contentHeight / 2 - side / 2)));

    return image.crop(cropX, cropY, side, side);
}

/* 高光软上限：235 以下原样返回，以上用指数曲线压进 235~255，不产生硬截断 */
function softHighlight(value) {
    if (value <= HIGHLIGHT_KNEE) {
        return value;
    }

    return HIGHLIGHT_KNEE
        + (255 - HIGHLIGHT_KNEE) * (1 - Math.exp(-(value - HIGHLIGHT_KNEE) / (255 - HIGHLIGHT_KNEE)));
}

/* unsharp mask：原图 + 强度 × (原图 - 模糊图)；只动 RGB、跳过半透明像素，避免透明边缘发光 */
function unsharp(image, amount, radius) {
    if (!amount) {
        return image;
    }

    const blurred = image.clone().blur(radius);
    const sharpened = image.clone();
    const { width, height } = sharpened.bitmap;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const original = Jimp.intToRGBA(image.getPixelColor(x, y));
            if (original.a < 96) continue;

            const soft = Jimp.intToRGBA(blurred.getPixelColor(x, y));
            const mix = (value, blurredValue) => Math.round(softHighlight(Math.max(0, value + amount * (value - blurredValue))));

            sharpened.setPixelColor(
                Jimp.rgbaToInt(mix(original.r, soft.r), mix(original.g, soft.g), mix(original.b, soft.b), original.a),
                x,
                y,
            );
        }
    }

    return sharpened;
}

/* 对一张已经读进内存的图做完整处理 */
function processImage(image, size = PROCESSED_SIZE) {
    return unsharp(downscale(cropToContent(image), size), SHARPEN, SHARPEN_RADIUS);
}

/* 处理一张图片 buffer，返回 PNG buffer */
async function processBuffer(buffer, size = PROCESSED_SIZE) {
    const image = await Jimp.read(buffer);
    const processed = processImage(image, size);
    return processed.getBufferAsync(Jimp.MIME_PNG);
}

/* 神器图标：烤 80px 一份；源图全透明时返回 { blank: true } 让调用方回落占位图 */
async function processIcon(buffer) {
    const image = await Jimp.read(buffer);

    if (!hasContent(image)) {
        return { blank: true };
    }

    return {
        baked: await processImage(image, ICON_SIZE).getBufferAsync(Jimp.MIME_PNG),
    };
}

module.exports = {
    PROCESSED_SIZE,
    ICON_SIZE,
    SHARPEN,
    hasContent,
    processImage,
    processBuffer,
    processIcon,
};
