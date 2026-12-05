/**
 * GVG 作业列表（ag-grid）—— docs/gvg/design.md 第 6 节。
 *
 * 列：防守阵容 / 进攻阵容（前下上后，只显示头像）/ 进攻策略（flex:1，左对齐）/ 操作（6 个按钮）
 * 行高 36px，同屏 6 行；排序、筛选、置队全部由 GvgPlans + 本地筛选状态决定。
 */
const GVG_ROW_HEIGHT = 36;
const GVG_HERO_ICON_SIZE = 32;

const OFFENSE_COL_ID = 'offense';

/** 毫秒时间戳 → yyyy-MM-dd（本地时区） */
function formatDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/* 5 个筛选框的当前值：index 0~2 = 防守英雄（plan.defense.heroCodes），index 3 = 进攻英雄（成员 heroCode），
   index 4 = 角色条目（成员 heroId）；空串 = 不筛 */
const filterCodes = ['', '', '', '', ''];

let gvgGrid = null;
let selectedRowId = null;

/* ------------------------------------------------------------------ *
 * 详细信息列的自定义 tooltip
 * ag-grid 26 的 tooltip 无法关闭「显示 10 秒后自动隐藏」这个写死的行为，
 * 而详细信息经常要反复对照，所以自己实现：悬浮 300ms 显示，鼠标不离开就一直保留。
 * ------------------------------------------------------------------ */
const STRATEGY_TOOLTIP_DELAY = 300;

let strategyTooltipEl = null;
let strategyTooltipTimer = null;
let strategyTooltipCell = null;
let strategyTooltipMouseEvent = null;

function ensureStrategyTooltipEl() {
    if (!strategyTooltipEl || !strategyTooltipEl.isConnected) {
        strategyTooltipEl = document.createElement('div');
        strategyTooltipEl.className = 'gvgStrategyTooltip';
        document.body.appendChild(strategyTooltipEl);
    }
    return strategyTooltipEl;
}

function hideStrategyTooltip() {
    if (strategyTooltipTimer) {
        clearTimeout(strategyTooltipTimer);
        strategyTooltipTimer = null;
    }
    strategyTooltipCell = null;
    if (strategyTooltipEl) strategyTooltipEl.style.display = 'none';
}

function showStrategyTooltip(text, ev) {
    if (!text) return;
    const el = ensureStrategyTooltipEl();
    // 内容里的字段值都做过 escapeHtml，可以直接按 HTML 渲染
    el.innerHTML = text;
    el.style.display = 'block';

    // 先渲染拿到尺寸，再按鼠标位置摆放，避免贴边溢出
    const rect = el.getBoundingClientRect();
    let left = ev.clientX + 14;
    let top = ev.clientY + 18;
    if (left + rect.width > window.innerWidth - 8) left = window.innerWidth - rect.width - 8;
    if (top + rect.height > window.innerHeight - 8) top = ev.clientY - rect.height - 12;
    el.style.left = `${Math.max(8, left)}px`;
    el.style.top = `${Math.max(8, top)}px`;
}

/** 事件委托：进入详细信息单元格延迟显示，离开则收起（只绑定一次） */
function wireStrategyTooltip(gridDiv) {
    gridDiv.addEventListener('mouseover', (e) => {
        const cell = e.target && e.target.closest ? e.target.closest('.gvgStrategyCell') : null;
        if (!cell) return;
        strategyTooltipMouseEvent = e;
        // 在同一个单元格的子元素之间移动时，不重置计时器
        if (cell === strategyTooltipCell) return;

        hideStrategyTooltip();
        strategyTooltipCell = cell;
        const text = cell.dataset.gvgTooltip
            ? decodeURIComponent(cell.dataset.gvgTooltip)
            : '';
        if (!text) return;

        strategyTooltipTimer = setTimeout(() => {
            strategyTooltipTimer = null;
            showStrategyTooltip(text, strategyTooltipMouseEvent);
        }, STRATEGY_TOOLTIP_DELAY);
    });

    gridDiv.addEventListener('mouseout', (e) => {
        const cell = e.target && e.target.closest ? e.target.closest('.gvgStrategyCell') : null;
        if (!cell) return;
        // 在同一个单元格内部的子元素之间移动不算离开
        if (e.relatedTarget && cell.contains(e.relatedTarget)) return;
        hideStrategyTooltip();
    });

    // 滚动后 tooltip 位置会失效，直接收起
    gridDiv.addEventListener('scroll', hideStrategyTooltip, true);
    window.addEventListener('resize', hideStrategyTooltip);
}

module.exports = {
    initialize: () => {
        const localeText =
            i18next.language == 'zh' ? AG_GRID_LOCALE_ZH : AG_GRID_LOCALE_EN;

        const gridOptions = {
            alwaysShowVerticalScroll: true,
            defaultColDef: {
                sortable: false,
                // 4 列宽度是固定的，不允许拖动改宽，避免总宽和视口算不平导致出现幽灵横向滚动条
                resizable: false,
                suppressMovable: true,
                cellStyle: {
                    height: '100%',
                    display: 'flex',
                    'align-items': 'center',
                },
            },
            columnDefs: [
                {
                    colId: 'defense',
                    headerName: i18next.t('Defense team'),
                    width: 132,
                    minWidth: 132,
                    maxWidth: 132,
                    sortable: true,
                    // 排序键 = heroCode 升序拼起来，和防守阵容的存储/展示顺序一致
                    valueGetter: (params) =>
                        codeSortKey(
                            params.data && params.data.defense.heroCodes
                        ),
                    cellRenderer: renderDefenseTeam,
                },
                {
                    colId: OFFENSE_COL_ID,
                    headerName: i18next.t('Offense team'),
                    width: 124,
                    minWidth: 124,
                    maxWidth: 124,
                    sortable: true,
                    // 排序键 = 头像显示顺序（前/下/上站位）的 heroCode 序列，
                    // 保证行序和进攻列里第一、第二个头像的视觉顺序一致
                    valueGetter: (params) => {
                        const members =
                            (params.data && params.data.offense.members) || [];
                        return members
                            .map((member) =>
                                GvgPlans.heroCodeOfMember(member)
                            )
                            .filter(Boolean)
                            .join('|');
                    },
                    cellRenderer: renderOffenseTeam,
                },
                {
                    colId: 'lastUsed',
                    headerName: i18next.t('Last used'),
                    width: 110,
                    minWidth: 110,
                    maxWidth: 110,
                    valueGetter: (params) =>
                        (params.data && params.data.lastUsedAt) || 0,
                    valueFormatter: (params) =>
                        params.value ? formatDate(params.value) : i18next.t('Never used'),
                },
                {
                    colId: 'strategy',
                    headerName: i18next.t('Details'),
                    // 只有这一列伸缩：宽度 = 视口宽 - 其它三列，所以总宽恒等于视口，不会出现横向滚动
                    flex: 1,
                    minWidth: 120,
                    cellRenderer: renderStrategy,
                    // 表头居中（ag-grid 默认），单元格内容左对齐
                    cellStyle: {
                        height: '100%',
                        display: 'flex',
                        'justify-content': 'flex-start',
                        'align-items': 'center',
                        'text-align': 'left',
                        overflow: 'hidden',
                    },
                },
                {
                    colId: 'actions',
                    headerName: i18next.t('Actions'),
                    width: 88,
                    minWidth: 88,
                    maxWidth: 88,
                    cellRenderer: renderActions,
                },
            ],
            rowData: [],
            rowHeight: GVG_ROW_HEIGHT,
            headerHeight: 32,
            rowSelection: 'single',
            suppressCellSelection: true,
            enableRangeSelection: false,
            suppressScrollOnNewData: true,
            suppressMovableColumns: true,
            // 4 列宽度总是正好铺满视口（只有 strategy 列 flex），关掉横向滚动条，
            // 避免 flex 算出小数宽度后被四舍五入出 1px 溢出、出现"永远有个右滚条"
            suppressHorizontalScroll: true,
            getRowNodeId: (data) => data.id,
            isExternalFilterPresent: () => filterCodes.some((code) => !!code),
            doesExternalFilterPass: (node) => matchesDefenseFilters(node.data),
            onSelectionChanged: () => {
                const selected = gvgGrid.gridOptions.api.getSelectedRows();
                selectedRowId = selected && selected.length ? selected[0].id : null;
            },
            onRowDoubleClicked: (params) => {
                if (params && params.data && GvgTab && GvgTab.editPlan) {
                    GvgTab.editPlan(params.data.id);
                }
            },
            // 右键菜单：社区版没有原生菜单，自己弹（先选中右键所在行）
            suppressContextMenu: true,
            onCellContextMenu: (params) => {
                if (!params.data || !params.event) return;
                params.event.preventDefault();
                params.node.setSelected(true);
                selectedRowId = params.data.id;
                if (GvgTab && GvgTab.showPlanContextMenu) {
                    GvgTab.showPlanContextMenu(params.event, params.data.id);
                }
            },
        };

        const gridDiv = document.getElementById('gvg-plans-table');
        gvgGrid = new Grid(gridDiv, gridOptions);
        wireStrategyTooltip(gridDiv);

        module.exports.refresh();
    },

    /** 数据或筛选变化后重画；数据来自 GvgPlans（已排序），选中行尽量保留 */
    refresh: () => {
        if (!gvgGrid || !gvgGrid.gridOptions.api) return;
        hideStrategyTooltip();

        const api = gvgGrid.gridOptions.api;
        const sorted = GvgPlans.getSorted();

        // 进攻阵容 1 / 2 冻结在顶部：放进 pinnedTopRowData（不参与滚动/筛选），
        // 并从普通行数据里剔除，避免同一作业出现两次
        const teams = GvgPlans.getTeams();
        const pinnedIds = [teams.first, teams.second].filter(Boolean);
        const pinnedPlans = pinnedIds
            .map((id) => sorted.find((plan) => plan.id === id))
            .filter(Boolean);
        const pinnedIdSet = new Set(pinnedPlans.map((plan) => plan.id));

        api.setPinnedTopRowData(pinnedPlans.map((plan) => Object.assign({}, plan)));
        api.setRowData(sorted.filter((plan) => !pinnedIdSet.has(plan.id)));

        // 重画后选中行会丢 —— 用 getRowNodeId 匹配刚才的 id 重新选中
        if (selectedRowId) {
            const node = api.getRowNode(selectedRowId);
            if (node) node.setSelected(true, false);
        }
    },

    /** 按钮点击时调用：高亮这一行（同时记录 selectedRowId） */
    selectRow: (id) => {
        if (!gvgGrid || !gvgGrid.gridOptions.api) return;
        selectedRowId = id;
        const node = gvgGrid.gridOptions.api.getRowNode(id);
        if (node) node.setSelected(true, false);
    },

    setFilter: (index, code) => {
        filterCodes[index] = code || '';
        if (gvgGrid && gvgGrid.gridOptions.api) {
            gvgGrid.gridOptions.api.onFilterChanged();
        }
    },

    getFilterCodes: () => filterCodes.slice(),

    /** 当前筛选结果里第一条的 id（导出/测试用，一期未接 UI） */
    getFirstVisibleId: () => {
        const plan = GvgPlans.getSorted().filter(matchesDefenseFilters)[0];
        return plan ? plan.id : null;
    },
};

/* ------------------------------------------------------------------ *
 * 筛选（design.md 6.3）
 * ------------------------------------------------------------------ */

function matchesDefenseFilters(plan) {
    if (!plan) return false;

    // 防守 3 个筛选（index 0~2）—— plan.defense.heroCodes 必须包含所有非空的防守筛选值
    const defenseCodes = filterCodes.slice(0, 3);
    const defenseOk = defenseCodes.every(
        (code) => !code || plan.defense.heroCodes.includes(code)
    );
    if (!defenseOk) return false;

    // 进攻 1 个筛选（index 3）—— plan.offense.members 里必须有人 heroCode 匹配
    const attackCode = filterCodes[3];
    if (attackCode) {
        const hasAttack = plan.offense.members.some(
            (member) => GvgPlans.heroCodeOfMember(member) === attackCode
        );
        if (!hasAttack) return false;
    }

    // 角色条目 1 个筛选（index 4）—— plan.offense.members 里必须有人引用该条目 heroId
    const entryId = filterCodes[4];
    if (entryId) {
        const hasEntry = plan.offense.members.some(
            (member) => member.heroId && String(member.heroId) === String(entryId)
        );
        if (!hasEntry) return false;
    }

    return true;
}

/* ------------------------------------------------------------------ *
 * 单元格渲染
 * ------------------------------------------------------------------ */

/** 排序键：heroCode 升序拼接，防守/进攻两列共用「按英雄 code 排」的规则 */
function codeSortKey(codes) {
    return (codes || [])
        .filter(Boolean)
        .slice()
        .sort()
        .join('|');
}

function heroImage(name, size) {
    if (!name) return '';
    const src = HeroesGrid.heroIconSrc(name);
    return `<img class="gvgHeroIcon" style="width:${size}px;height:${size}px" ${HeroesGrid.iconSrcAttributes(
        src,
        `${size}px`
    )}>`;
}

function heroNameForCode(code) {
    return GvgPlans.heroNameForCode(code) || code;
}

function renderDefenseTeam(params) {
    return (params.data.defense.heroCodes || [])
        .map((code) => heroImage(heroNameForCode(code), GVG_HERO_ICON_SIZE))
        .join('');
}

function renderOffenseTeam(params) {
    // 只显示 3 个头像（按站位顺序）；神器/等级放 tooltip 里，列表里不占位置
    return params.data.offense.members
        .map((member) => {
            const entry = GvgPlans.resolveHeroEntry(member.heroId);
            // 条目被删时用缓存的 heroCode 兜底，头像仍然能显示
            const name = entry
                ? entry.name
                : heroNameForCode(member.heroCode || '');
            return heroImage(name, GVG_HERO_ICON_SIZE);
        })
        .join('');
}

/** "详细说明" 列：情报刀 / 探路刀标签 + 进攻策略描述文本。最多显示两行，超出省略号 + tooltip */
function renderStrategy(params) {
    const data = params.data || {};
    const intel = (data.intel || '').trim();
    const strategy = (data.strategy || '').trim();

    const tags = [];
    // 情报刀（浅红）/ 探路刀（浅绿）
    // 不在标签上加原生 title：否则会额外弹出浏览器自带小字 tooltip，
    // 内容统一由下面自定义的 strategyTooltip 提供
    if (intel) {
        tags.push(`<span class="gvgTag gvgTagIntel">${escapeHtml(i18next.t('Intel blade'))}</span>`);
    } else {
        tags.push(`<span class="gvgTag gvgTagScout">${escapeHtml(i18next.t('Scout blade'))}</span>`);
    }

    const textStyle = 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:100%';
    const text = `<span class="gvgStrategyText" style="${textStyle}">${escapeHtml(strategy || '-')}</span>`;

    // tooltip 内容编码后放进 data 属性，避免换行/引号在属性里出问题
    const tooltipData = encodeURIComponent(strategyTooltip(params));

    return `<span class="gvgStrategyCell" data-gvg-tooltip="${tooltipData}">${tags.join('')}${text}</span>`;
}

/** 详细信息列的 tooltip：情报 + 进攻要求 + 策略，每行的字段名加粗强调（值全部走 escapeHtml） */
function strategyTooltip(params) {
    const data = params.data || {};
    const intel = (data.intel || '').trim();
    const attackRequirement = (data.attackRequirement || '').trim();
    const strategy = (data.strategy || '').trim();

    const rows = [];
    if (intel) rows.push(tooltipRow('Intel requirement', intel));
    if (attackRequirement) rows.push(tooltipRow('Attack requirement', attackRequirement));
    if (strategy) rows.push(tooltipRow('Offense strategy', strategy));
    return rows.join('');
}

/** 每个字段都是「字段名一行、内容另起一行」，长文本更好读 */
function tooltipRow(labelKey, value) {
    return `<div class="gvgTooltipRow"><span class="gvgTooltipLabel">${escapeHtml(
        i18next.t(labelKey)
    )}</span><span class="gvgTooltipValue">${escapeHtml(value)}</span></div>`;
}

function renderActions(params) {
    const { id } = params.data;
    const container = document.createElement('div');
    container.className = 'gvgRowActions';

    // 进攻阵容 1 / 2：本机字段（localStorage），当前被置为该进攻阵容的那个用强调色
    const teams = GvgPlans.getTeams();
    container.appendChild(
        pinButton(id, '1', 'Set as first team', teams.first === id, () =>
            GvgTab.pinFirst(id)
        )
    );
    container.appendChild(
        pinButton(id, '2', 'Set as second team', teams.second === id, () =>
            GvgTab.pinSecond(id)
        )
    );

    return container;
}

/** 置队按钮：1 = 进攻阵容 1，2 = 进攻阵容 2；当前被置为该进攻阵容时显示强调色 */
function pinButton(rowId, label, titleKey, active, onClick) {
    const button = document.createElement('button');
    button.className =
        'gvgRowButton gvgPinButton' + (active ? ' gvgPinButtonActive' : '');
    button.title = active
        ? i18next.t('Click again to unset')
        : i18next.t(titleKey);
    button.innerText = label;
    button.addEventListener('click', (event) => {
        event.stopPropagation();
        if (rowId) module.exports.selectRow(rowId);
        onClick();
    });
    return button;
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
