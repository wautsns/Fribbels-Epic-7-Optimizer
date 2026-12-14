/*
 * jimp 的懒加载代理。
 *
 * jimp 冷加载约 160ms，而启动时并不会用到它（只有 OCR、一键换装、神器图标处理才用）。
 * 用法与原来一致：`const Jimp = require('./lazyJimp')`，之后照常写 Jimp.read(...)、
 * new Jimp(...)、Jimp.MIME_PNG 等；真正的 require('jimp') 推迟到第一次访问时才发生。
 */
let real = null;

/** 取得真正的 jimp 模块（首次调用时才加载） */
function getJimp() {
    if (!real) real = require('jimp');
    return real;
}

module.exports = new Proxy(function () {}, {
    get(_target, prop) {
        const value = getJimp()[prop];
        return typeof value === 'function' ? value.bind(getJimp()) : value;
    },
    construct(_target, args) {
        return Reflect.construct(getJimp(), args);
    },
});
