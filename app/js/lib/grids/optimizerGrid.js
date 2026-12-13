const tinygradient = require('tinygradient');
const colorPicker = require('../colorPicker');

var lightGradient = {gradient:tinygradient([
    {color: '#F5A191', pos: 0}, // red
    {color: '#ffffe5', pos: 0.4},
    {color: '#77e246', pos: 1} // green
])};

var darkGradient = colorPicker.getColors();
// var darkGradient = {gradient:tinygradient([
//     {color: '#5A1A06', pos: 0}, // red
//     {color: '#343127', pos: 0.4},
//     {color: '#38821F', pos: 1} // green
// ])};

var gradient = lightGradient;

global.optimizerGrid = null;
var currentAggregate = {};
var selectedRow = null;
var pinnedRow = {
    atk: 0,
    def: 0,
    hp: 0,
    spd: 0,
    cr: 0,
    cd: 0,
    eff: 0,
    res: 0
};

module.exports = {

    // the grid can be created while the optimizer tab is hidden (the app starts on the
    // heroes tab), so it needs a layout pass once the tab becomes visible
    // （ag-grid 25.1 起 doLayout 已移除，网格自己响应尺寸变化）
    layout: () => {
        try {
            optimizerGrid.gridOptions.api.refreshCells();
        } catch (e) {
        }
    },

    toggleDarkMode(enabled) {
        if (enabled) {
            gradient = darkGradient;
        } else {
            gradient = lightGradient;
        }

        try {
            optimizerGrid.gridOptions.api.refreshCells()
        } catch (e) {

        }
    },

    initialize: () => {
        // 只保留 en / zh 两种语言
        var localeText = i18next.language == 'zh' ? AG_GRID_LOCALE_ZH : AG_GRID_LOCALE_EN;
        console.log('localeText:'+localeText);

        buildGrid(localeText);
    },

    reloadData: (getResultRowsResponse) => {
        optimizerGrid.gridOptions.api.setDatasource(datasource);
    },

    refresh: (getResultRowsResponse) => {
        // gridOptions
        console.log("REFRESH")
        // const selectedNode = optimizerGrid.gridOptions.api.getSelectedNodes()[0]

        optimizerGrid.gridOptions.api.refreshInfiniteCache()
        // optimizerGrid.gridOptions.api.forEachNode((node) => {
        //     console.log(node.data)
        //     console.log(selectedNode.data)
        //     if (selectedNode && node.data.id == selectedNode.data.id) {
        //         node.setSelected(true, false);
        //     }
        // })
        // optimizerGrid.gridOptions.api.refreshInfiniteCache();
        // optimizerGrid.gridOptions.api.paginationGoToPage(0);
    },

    setPinnedHero: (hero) => {
        // heroes coming from the hero list have zeroed stats; fall back to the values that
        // were stored with the optimization request so the before panel is not all zeros
        const request = hero.optimizationRequest;
        if (request && !hero.atk && !hero.hp) {
            ['atk', 'hp', 'def', 'spd', 'cr', 'cd', 'eff', 'res'].forEach(key => {
                if (request[key] != null) {
                    hero[key] = request[key];
                }
            });
        }

        // 英雄列表里的 Hero 不带已装备的装备/套装，这里沿用同一个英雄上一份带装备的数据，
        // 否则属性预览里「已装备的套装」那一排会变空
        if (pinnedRow.id === hero.id) {
            ['equipment', 'sets'].forEach((key) => {
                if (hero[key] == null && pinnedRow[key] != null) {
                    hero[key] = pinnedRow[key];
                }
            });
        }

        // 后端的英雄数据里 sets 恒为 null，用装备列表自己算一份，
        // 结果表第一列「套装」和属性预览的右侧都靠它
        if (!hero.sets && hero.equipment) {
            hero.sets = GridRenderer.setsCounterFromEquipment(hero.equipment);
        }

        hero.eq = 0
        optimizerGrid.gridOptions.api.setPinnedTopRowData([hero]);
        pinnedRow = hero;
        StatPreview.draw(pinnedRow, pinnedRow)
    },

    showLoadingOverlay: () => {
        optimizerGrid.gridOptions.api.showLoadingOverlay();
    },

    getSelectedGearIds: () => {
        const selectedRows = optimizerGrid.gridOptions.api.getSelectedRows();
        if (selectedRows.length > 0) {
            const row = selectedRows[0];
            console.log("getSelectedGearIds SELECTED ROW", row)

            return [
                row.items[0],
                row.items[1],
                row.items[2],
                row.items[3],
                row.items[4],
                row.items[5]
            ];
        }
        return [];
    },

    getSelectedGearMods: () => {
        const selectedRows = optimizerGrid.gridOptions.api.getSelectedRows();
        if (selectedRows.length > 0) {
            const row = selectedRows[0];
            console.log("getSelectedGearModIds SELECTED ROW", row)

            return [
                row.mods[0],
                row.mods[1],
                row.mods[2],
                row.mods[3],
                row.mods[4],
                row.mods[5]
            ];
        }
        return [];
    },

    getSelectedGearReforged: () => {
        const selectedRows = optimizerGrid.gridOptions.api.getSelectedRows();
        if (selectedRows.length > 0) {
            return selectedRows[0].reforged || [];
        }
        return [];
    },

    getSelectedRow: () => {
        const selectedRows = optimizerGrid.gridOptions.api.getSelectedRows();
        if (selectedRows.length > 0) {
            const row = selectedRows[0];
            console.log("getSelectedRow SELECTED ROW", row)

            return row;
        }
        return null;
    },

    getSelectedNode: () => {
        const selectedNodes = optimizerGrid.gridOptions.api.getSelectedNodes();
        if (selectedNodes.length > 0) {
            const node = selectedNodes[0];
            console.log("selectedNode SELECTED NODE", node)

            return node;
        }
        return null;
    },
}

const datasource = {
    async getRows(params) {
        console.log("DEBUG getRows params", params);
        const startRow = params.startRow;
        const endRow = params.endRow;

        global.optimizerGrid = optimizerGrid;

        optimizerGrid.gridOptions.api.showLoadingOverlay();
        const heroId = document.getElementById('inputHeroAdd').value;
        const optimizationRequest = OptimizerTab.getOptimizationRequestParams();
        optimizationRequest.heroId = heroId;

        // 结果顺序由「结果优先级」决定，表格不再支持列头排序，因此不再传 sortColumn/sortOrder
        const request = {
            startRow: startRow,
            endRow: endRow,
            optimizationRequest: optimizationRequest
        }

        request.executionId = OptimizerTab.getCurrentExecutionId();

        const getResultRowsResponse = Api.getResultRows(request).then(getResultRowsResponse => {
            console.log("GetResultRowsResponse", getResultRowsResponse);
            aggregateCurrentHeroStats(getResultRowsResponse.heroStats)
            optimizerGrid.gridOptions.api.hideOverlay();
            params.successCallback(getResultRowsResponse.heroStats, getResultRowsResponse.maximum)

            var pinned = optimizerGrid.gridOptions.api.getPinnedTopRow(0);
            if (pinned) {
                optimizerGrid.gridOptions.api.setPinnedTopRowData([pinned.data])
            }
        });
    },
}

function aggregateCurrentHeroStats(heroStats) {
// currentAggregate
    const statsToAggregate = [
        "atk",
        "hp",
        "def",
        "spd",
        "cr",
        "cd",
        "eff",
        "res",
        "dac",
        "cp",
        "hpps",
        "ehp",
        "ehpps",
        "dmg",
        "dmgps",
        "mcdmg",
        "mcdmgps",
        "dmgh",
        "dmgd",
        "sec1",
        "sec2",
        "sec3",
        "score",
        "bs",
        "priority",

    ]

    var count = heroStats.length;

    for (var stat of statsToAggregate) {
        const arrSum = arr => arr.reduce((a,b) => a + b[stat], 0);
        var max = Math.max(...getField(heroStats, stat));
        var min = Math.min(...getField(heroStats, stat));
        var sum = arrSum(heroStats);
        var avg = sum/count;

        if (stat == 'cr') {
            max = Math.min(100, max);
            min = Math.min(100, min);
        }
        if (stat == 'cd') {
            // 勾选「刻印回路：400暴伤」时暴伤上限从 350 提到 400
            const cdCap = $('#inputImprintCircuitCd').prop('checked') ? 400 : 350;
            max = Math.min(cdCap, max);
            min = Math.min(cdCap, min);
        }

        currentAggregate[stat] = {
            max: cleanInfinities(max),
            min: cleanInfinities(min),
            sum: cleanInfinities(sum),
            avg: cleanInfinities(avg)
        }
    }

    console.log("Aggregated", currentAggregate);
}

function cleanInfinities(num) {
    if (num == -Infinity || num == Infinity) {
        return 0;
    }
    return num;
}

function getField(heroStats, stat) {
    return heroStats.map(x => x[stat]);
}

function buildGrid(localeText) {

    const DIGITS_2 = 30;
    const DIGITS_3 = 34;
    const DIGITS_4 = 39;
    const DIGITS_5 = 45;
    const DIGITS_6 = 48;

    const gridOptions = {
        defaultColDef: {
            width: 50,
            // 结果已按「结果优先级」排好，表格内再排序没有意义
            sortable: false,
            cellStyle: columnGradient,
            // suppressNavigable: true,
            cellClass: 'no-border'
            // valueFormatter: numberFormatter,
        },

        columnDefs: [
            {headerName: i18next.t('sets'), field: 'sets', width: 80, cellRenderer: (params) => GridRenderer.renderSets(params.value, "shrinkSets")},
            {headerName: i18next.t('atk'), field: 'atk', width: DIGITS_4},
            {headerName: i18next.t('def'), field: 'def', width: DIGITS_4},
            {headerName: i18next.t('hp'), field: 'hp', width: DIGITS_5},
            {headerName: i18next.t('spd'), field: 'spd', width: DIGITS_3},
            {headerName: i18next.t('cr'), field: 'cr', width: DIGITS_3},
            {headerName: i18next.t('cd'), field: 'cd', width: DIGITS_3},
            {headerName: i18next.t('eff'), field: 'eff', width: DIGITS_3},
            {headerName: i18next.t('res'), field: 'res', width: DIGITS_3},
            // {headerName: i18next.t('dac'), field: 'dac'},
            // {headerName: i18next.t('cp'), field: 'cp', width: DIGITS_6},
            // {headerName: i18next.t('hps'), field: 'hpps', width: DIGITS_4},
            {headerName: i18next.t('ehp'), field: 'ehp', width: DIGITS_6},
            // {headerName: i18next.t('ehps'), field: 'ehpps', width: DIGITS_5},
            {headerName: i18next.t('dmg'), field: 'dmg', width: DIGITS_5},
            // {headerName: i18next.t('dmgs'), field: 'dmgps', width: DIGITS_4},
            {headerName: i18next.t('mcd'), field: 'mcdmg', width: DIGITS_5},
            // {headerName: i18next.t('mcds'), field: 'mcdmgps', width: DIGITS_4},
            {headerName: i18next.t('dmgh'), field: 'dmgh', width: DIGITS_5},
            {headerName: i18next.t('dmgd'), field: 'dmgd', width: DIGITS_4},
            {headerName: i18next.t('sec1'), field: 'sec1', width: DIGITS_5, valueFormatter: secValueFormatter('sec1')},
            {headerName: i18next.t('sec2'), field: 'sec2', width: DIGITS_5, valueFormatter: secValueFormatter('sec2')},
            {headerName: i18next.t('sec3'), field: 'sec3', width: DIGITS_5, valueFormatter: secValueFormatter('sec3')},
            {headerName: i18next.t('eq'), field: 'eq', width: DIGITS_2},
            {headerName: i18next.t('upg'), field: 'upgrades', width: DIGITS_2},
            {headerName: '', field: 'property', width: 30, sortable: false, cellRenderer: (params) => GridRenderer.renderStar(params.value)},
        ],
        rowHeight: 27,
        rowModelType: 'infinite',
        rowSelection: 'single',
        onRowClicked: onRowClicked,
        onRowSelected: onRowSelected,
        pagination: true,
        paginationPageSize: 500,
        localeText: localeText,
        cacheBlockSize: 500,
        maxBlocksInCache: 1,
        suppressPaginationPanel: false,
        datasource: datasource,
        suppressScrollOnNewData: true,
        onCellMouseOver: cellMouseOver,
        onCellMouseOut: cellMouseOut,
        suppressCellSelection: true,
        enableRangeSelection: false,
        navigateToNextCell: GridRenderer.arrowKeyNavigator(this, "optimizerGrid"),
        suppressDragLeaveHidesColumns: true,
    };

    // 表格宽度 = 各列固定宽度之和，不再拉伸填满（右边就不会空出一大块，
    // 整个窗口也能跟着变窄）。额外留 22px 给纵向滚动条和 1px 边框，
    // 否则行数多、出现纵向滚动条时会顺带冒出横向滚动条。
    const gridDiv = document.getElementById('myGrid');
    const gridWidth = gridOptions.columnDefs.reduce((sum, colDef) => sum + (colDef.width || 0), 0);
    gridDiv.style.width = (gridWidth + 22) + 'px';

    optimizerGrid = new Grid(gridDiv, gridOptions);
    console.log("Built optimizergrid", optimizerGrid);
}

// 未启用的 SEC 槽显示 '-'
function secValueFormatter(slot) {
    return (params) => {
        const enabled = typeof global !== 'undefined' && global.secSlotEnabled && global.secSlotEnabled[slot];
        return enabled ? (params.value == null ? 0 : params.value) : '-';
    };
}

function columnGradient(params) {
    try {
        if (!params || params.value == undefined) return;
        var colId = params.column.colId;
        var value = params.value;

        var agg = currentAggregate[colId];
        if (!agg) return;

        var percent = agg.max == agg.min ? 1 : (value - agg.min) / (agg.max - agg.min);
        percent = Math.min(1, Math.max(0, percent))

        var color = gradient.gradient.rgbAt(percent);
        if (agg.min == 0 && agg.max == 0) {
            color = gradient.gradient.rgbAt(0.5)
        }

        return {
            backgroundColor: color.toHexString()
        };
    } catch (e) {console.error(e)}
}

function onRowSelected(event) {
    console.log("row selected", event)
    if (!event.node.selected || event.rowPinned == "top") return;

    selectedRow = event.data;
    StatPreview.draw(pinnedRow, selectedRow);

    const gearIds = module.exports.getSelectedGearIds();
    const mods = module.exports.getSelectedGearMods();
    const reforged = module.exports.getSelectedGearReforged();
    OptimizerTab.drawPreview(gearIds, mods, reforged);
}


function onRowClicked(event) {
    console.log("row clicked", event)
    if (event.rowPinned != "top") return;

    selectedRow = event.data;
    StatPreview.draw(pinnedRow, selectedRow);

    optimizerGrid.gridOptions.api.deselectAll();
    const gearIds = [
        event.data.equipment.Weapon?.id,
        event.data.equipment.Helmet?.id,
        event.data.equipment.Armor?.id,
        event.data.equipment.Necklace?.id,
        event.data.equipment.Ring?.id,
        event.data.equipment.Boots?.id,
    ];
    const mods = module.exports.getSelectedGearMods();
    OptimizerTab.drawPreview(gearIds, []);
}

function cellMouseOver(event) {
    const row = event.data;
    if (!row) return;

    StatPreview.draw(pinnedRow, row);
}

function cellMouseOut(event) {
    const row = selectedRow;
    if (!row) return;

    StatPreview.draw(pinnedRow, row);
}
