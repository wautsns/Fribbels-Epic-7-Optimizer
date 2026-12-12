# tools/ 目录说明

本目录存放项目自用的**离线小工具**，全部是单个 HTML 文件，无构建、无依赖、不需要 `yarn install`。

当前工具：

| 文件 | 作用 |
| --- | --- |
| [herodata-artifact-editor.html](herodata-artifact-editor.html) | 英雄 / 神器数据 + 中英翻译 + 图片的可视化编辑器 |

> 文档维护：本文件在对话轮数较多、或用户明确要求时更新，不要求每次改动都同步。

---

## herodata-artifact-editor.html 是什么

一个纯前端（原生 JS，无框架）的**数据编辑器**，用来替代手改体积巨大的 JSON。它通过浏览器的 File System Access API 直接读写项目 `data` 目录下的文件。

读写的文件固定为 4 个（相对 `data/`）：

| 文件 | 内容 |
| --- | --- |
| `cache/herodata.json` | 英雄数据，key = 英雄名（英文名，同时作为翻译 key） |
| `cache/artifactdata.json` | 神器数据，key = 神器名 |
| `locales/zh/translation.json` | 中文翻译 |
| `locales/en/translation.json` | 英文翻译（英文 key 即原文，故标题区不提供 en 快捷按钮） |

此外按需读写图片目录：

| 目录 | 内容 |
| --- | --- |
| `cachedimages/heroes/` | 英雄头像 `{code}_s.png`（烤制副本 `_s@80.png`）、横幅 `{code}_l.png`，皮肤为 `{code}_{variant}_s.png` / `_l.png` |
| `cachedimages/artifacts/` | 神器图标 `{code}_ico.png`（烤制副本 `_ico@80.png`） |

## 怎么打开和使用

1. 用 **Chrome / Edge** 打开 `tools/herodata-artifact-editor.html`。
   - 直接用 `file://` 打开时目录读写可能被拦截；推荐在项目根目录起静态服务（如 `npx serve .`），访问 `http://localhost:端口/tools/herodata-artifact-editor.html`。
2. 点顶部 **「选择保存目录」**，选中项目的 `data` 目录，工具会立刻加载上述 4 个文件。
3. 左侧切 tab（英雄 / 神器 / 翻译），选中条目后在右侧编辑。
4. 点 **「保存到 data」** 覆盖写入：英雄/神器保存时会把**所有有改动的语言文件一并写回**；翻译 tab 单独保存时只写当前语言。
5. 目录句柄存在 IndexedDB，刷新页面自动恢复；浏览器重启后权限可能失效，顶部会出现 **「重新授权」**，点一下即可。

没有撤销栈，只有 **「撤销此条修改」**（单条）和 **「放弃全部修改」**（整体回滚）。

## 界面与字段

### 英雄 tab

- **基础信息**：`key`（只读，新增时 prompt 输入）、星级、职业、属性、星座。`code` 不在卡片里重复显示，看标题区（`Psyche · c2188`）。**`code` 新增时必填并查重**（英雄与神器一致），保存前会校验缺失 / 重复。
- **基础面板（满级满觉醒）**：`calculatedStatus.lv60SixStarFullyAwakened` 的 10 个字段（攻击/生命/防御/速度/暴击/暴伤/命中/抗性/夹攻/战力）。**百分比按 % 显示输入，JSON 存小数（15 ↔ 0.15）**。
- **扩展信息**（位于基础面板左侧，宽度自动对齐基础信息卡片）：
  - **上线日期**：原生日期选择器，存储 `released`（`YYYY-MM-DD`），留空则删除字段；空值显示「选择日期」而不是浏览器的 `yyyy/mm/日`
  - **自身刻印**：属性下拉，档位数值不由用户填写——从现有数据统计「属性 + 星级 → 标准档位表」后自动重算
  - **专属装备**：`ex_equip` 属性下拉，属性值由游戏内固定基础值决定，选中即自动写入（项目只用 `ex_equip[0].stat`）
  - **皮肤预览**：`基础 / s01 / s02…`，切换后标题区图片位换成该皮肤的头像与横幅；只影响预览和导入目标，**不写 JSON**。没有 `skins` 时下拉禁用、只显示「基础」
  - **更新**（蓝色 primary 按钮，位于皮肤预览右侧）：从 codex 拉取当前角色的图片，见下文
- **S1 / S2 / S3**：技能只由 `options` 组成，每个形态一条 option。字段：名称、`rate`、`pow`（约定俗成保留英文）、目标数，以及 9 个默认折叠的勾选字段（穿透、暴伤增加、暴伤提升至上限、自身生命/攻击/防御/速度加成、额外自身生命/攻击/防御）——勾选才写入字段，取消勾选直接删除字段。
- **option 的类型**：多选勾选组 `damageTypes`（暴击/闪避/白字/强击 + 治疗/护盾）。治疗、护盾与命中类型互斥，治疗与护盾之间也互斥。加载时按勾选的类型展开成「名称 + 类型」的多个下拉条目（如 `S1 crit`、`S1 miss`），名称会被 `damageCalc.js` 用于匹配，**改已有 option 的 name 会导致旧存档匹配失败**。
- 第一个 option 通常直接命名为 `S1`/`S2`/`S3`，4 个命中类型全勾，展开后就是该技能的基础伤害形态；后续 option 是治疗、护盾、灵魂燃烧等额外形态。

### 神器 tab

- 基础信息：`key` / `code`（新增必填且查重，与英雄一致）、星级、职业（含「（通用）」= 空值）。
- **基础属性（0级）**：`stats.attack / defense / health`，填 0 级值，应用按等级换算。

### 翻译 tab

- 表格式编辑：key + 当前语言译文 + 其他语言参考值。
- 缺失（key 不存在 / 空串）的行高亮；可勾选「仅显示缺失」「显示其他语言独有的 key」
- 译文与英文原文相同**不算缺失**（联动 / 塔罗类神器官方译名与英文一致，如 `3F`、`IV. The Emperor`）。
- 支持「复制 JSON」，浏览器不支持写目录时可手动覆盖。

## 图片（cachedimages）

### 标题区图片位

位置在名称块**左侧**（名字长短变化时不会左右跳动），撤销按钮在最右。

| 类型 | 图片位 | 写入 |
| --- | --- | --- |
| 英雄 | 头像（56×56 方）、横幅（128×56，与头像同高） | `cachedimages/heroes/` |
| 神器 | 图标（56×56 方） | `cachedimages/artifacts/` |

- 横幅是横向长图（约 204×89），用宽扁槽位 + `object-fit: contain` 按原比例显示
- 预览直接读绑定目录里的文件，不联网；缺图显示内联 SVG 占位 + 虚线橙框
- 正常状态不显示「头像 / 横幅」文字标签，只有缺图时标 `缺`
- `code` 为空时图片位禁用并提示先填 code；神器 `rarity < 3` 固定占位图、图片位禁用
- 点击图片位 → 选一张原图 → 原样写入（头像、神器图标同时补烤制副本），预览与左侧列表立即刷新
- 目标文件已存在时先弹确认框
- 原图内容全透明（alpha 全 < 16）视为无效素材，跳过不写盘

### 头像烤制（原图保留）

头像和横幅的原图都**原样落盘**（`{code}_s.png` 112×112、`{code}_l.png` 204×89）；头像额外烤一份 80px 派生图，原图始终保留：

- `{code}_s@80.png`：界面按 40px 显示时直接用它，由浏览器下采样（比 40px 原生烤制更细腻）
- 旧的 `{code}_s@40.png` 已删除，不再产出

烤制口径与 `app/js/lib/artifactImage.js` 一致：按 alpha 裁成正方形 → 连续折半缩 → unsharp（强度 0.7 / 半径 1，亮度超过 235 时走软上限压进 235~255，不截断成纯白，避免高光发亮）。横幅不做烤制；神器图标同样只烤 **80px 一份**（`{code}_ico@80.png`），界面按 40px 显示。

编辑器自身**始终只读写原图**：图片预览、缺图判断、覆盖确认都只看原图，`@80` 这类烤制副本不参与（列目录时直接过滤）。

拉取画像时会顺手删除同名的旧 `{code}_s@96.png`（老数据遗留，能删就删，不存在则忽略）。

### 从 codex 拉取（单角色「更新」）

数据源 [E7 Codex](https://e7codex.com)，带 `Access-Control-Allow-Origin: *`，浏览器可直接取字节。

- 只处理当前选中角色，**没有批量入口**（`pullAllHeroImages()` 逻辑保留在代码里，UI 入口已移除）
- 拉取内容：基础 `_s` / `_l` + 该角色全部皮肤的 `_s` / `_l`，**覆盖同名文件**
- 皮肤 variant 写回 JSON：`"skins": ["s01"]`（无皮肤则删除该字段）
- `released` 为空时顺带用 codex 的值补齐（已有值不覆盖，避免冲掉手改）
- 匹配**以 `code` 为准**（`base_id === code`），不看名称；匹配不到的 code 直接跳过
- 图片地址不自己拼，取 `units.json` 中该单位的 `artworks`（源站目录可能带 `_1` 后缀，文件名是 `face_{base}_{variant}_{s|l}.png`）
- 文件名优先按 `face_{base_id}_s.png` 精确匹配（`base_id` 优先、其次 `unit.id`）；兜底时排除 `_sd` 差分立绘，并按文件名长度从短到长取，避免 `plant` / `su` 这类额外形态抢到基础头像
- 请求策略：`units.json`（约 1MB）一个会话只拉一次并缓存；所有请求**全局串行 + 最小间隔 300ms**；单角色（含 1 套皮肤）约 4~5 个请求
- 结果通过右上角 toast 汇总（新增 / 覆盖 / 失败张数），失败会列出文件名
- 神器图标来自 codex 的 `item_arti/icon_*` 纹理（按 `owners.json` 的英文名对到 `artifactdata.json` 的 code，落盘为 `cachedimages/artifacts/{code}_ico.png`）；编辑器本身不拉神器图标，仍需本地导入
- codex 确实没有源图的神器（目前只有 `ef437`），直接复制 `unknown_ico.png` 成 `ef437_ico.png` 顶着，避免每次运行先尝试下载失败再回落；以后源站有图再换成真图
- 未选择神器显示 `cachedimages/artifacts/none_ico.png`，未知神器回落 `unknown_ico.png`（旧的 `question_circle.png` 已废弃）

### tools/codex/（离线参考，编辑器不读取）

`tools/codex/` 下是分析用的离线副本，仅便于核对数据；编辑器运行时仍按需从 codex 拉取 `units.json`（只缓存在内存），不使用这里的文件。

- `units.json`：codex 的 `data/units.json` 原始快照，含 `id` / `base_id` / `released` / `variant` / `artworks`，可离线核对图片匹配结果
- `codex_icons_index.json`：神器图标映射索引（`file` / `artifact_code` / `project_code` / `status(moved|kept)` / `target`），与 `data/cachedimages/artifacts/codex_icons/` 下同名文件内容一致；`artifact_code` 里的 `artNNNN` 编号同时用于 `artifactdata.json` 的排序

### 缺图检测（只读）

- 条目右侧标出 `缺头像` / `缺横幅` / `缺图标` / `缺皮肤图` / `无 code`
- 判定由 `code` 推文件名后查目录清单；神器 `rarity < 3` 不参与；`缺皮肤图` 只在有 `skins` 时判断
- 底部状态栏只显示条目数与修改数，不再统计缺图总数

## 编辑时必须遵守的约定

- **JSON 缩进**：2 空格，不要改成 4 空格。
- **不要写回 `_id`**：上游冗余 slug，读写时都会剔除。
- **百分比是小数**：`chc: 0.15` 表示 15%。
- **`targets` 语义**：1 = 单体（后端仅此时让 2 件套穿透生效），2/3 = 多体，缺失/null = 不参与伤害计算（按 option 生效）。
- **`damageTypes` 顺序**：保存时固定按 暴击 → 闪避 → 白字 → 强击 排序。
- **历史数据兼容**：没有 `damageTypes` 的旧 option 按名称关键字推断并落地为数组；之后不再依赖名称，但**已有 option 的 name 不要改**。技能不再有 `hitTypes` / 主技能块，老数据已在 2026-12 迁移成 `options[0]`。
- **图片按 `code` 命名**：`{code}_s.png` / `{code}_l.png` / `{code}_ico.png`，皮肤加 `_{variant}`。JSON 不再需要 `assets` 承载图片地址，新增英雄模板也不再写入 `assets`。
- **`released`**：`YYYY-MM-DD`，与 codex 一致；开服角色统一为 `2018-11-09`（同日期 150 条，排序需再加稳定次级键）。
- **神器顺序**：神器没有上线日期，改为按 codex 图标编号（`icon_art0039.png` → 39）升序排列，近似新→旧；编辑器列表是倒序显示，所以最新神器在最上面。JSON 里从前往后依次是：codex 完全没有的（目前只有 `ef437`）→ 老编号 `art3_1` / `art4_1` / `art5_1` 这类（开服期神器，codex 没给顺序号，50 条）→ `artNNNN` 按号升序。
- 保存前会做基础校验（缺 `calculatedStatus` / S1-S3、神器属性非数字、code 重复），只提示不阻断。
- 工具只改 `data/` 下的数据文件与 `cachedimages`，不涉及代码；改完数据重新加载应用即可，不需要重新打包。

## 应用侧现状

`app/` 已改为按 `code` 派生本地图片路径（`DataLoader.heroImagePath`），`heroTable.js` / `optimizerTab.js` / `htmlGenerator.js` 均不再读取 `assets`；`dataLoader` 里旧的 assets 下载逻辑已删除。因此 `herodata.json` 里的 `assets` 字段已无任何引用，可以安全删除。

## 已明确移除、不要加回来的功能

- 单文件 / 文件夹 / 拖拽导入、下载 JSON 兜底（只有「选择保存目录」和「保存到 data」两个按钮）。
- 图片烤制（裁边、缩放、unsharp、`@96` 副本）。
- 批量抓取图片的 UI 入口；唯一的联网入口是单角色「更新」。
- 图片列表的「只看缺图」勾选。
- 技能区的「高级 JSON」区块；S1/S2/S3 折叠面板（已改为普通卡片，标题行内含 `options（N）` 与「新增」）。
- 属性计算器类功能、`_id` 字段编辑。
