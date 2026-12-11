const stringSimilarity = require('string-similarity');
const tinygradient = require('tinygradient');
const colorPicker = require('../colorPicker');

var lightGradient = {gradient:tinygradient('#ffffff', '#8fed78')};
var lightScoreGradient = {gradient:tinygradient('#ffa8a8', '#ffffe5', '#8fed78')};

var darkGradient = colorPicker.get2Colors();
// var darkGradient = tinygradient('#5A1A06', '#38821F');//Item Grid: Values
var darkScoreGradient = tinygradient('#5A1A06', '#343127', '#38821F'); //Not used?
var darkScoreGradient2 = colorPicker.getColors();
// var darkScoreGradient2 = tinygradient([
//     {color: '#5A1A06', pos: 0}, // red
//     {color: '#343127', pos: 0.4},
//     {color: '#38821F', pos: 1} // green
// ]); //Item Grid: Score

var gradient = lightGradient;
var scoreGradient = lightScoreGradient;


global.itemsGrid = null;
var currentAggregate = {};
var selectedCell = null;

module.exports = {
    getPreviewItem: () => selectedCell,

    async editedItem() {
        if (selectedCell) {
            response = await Api.getItemById(selectedCell.id);
            selectedCell = response.item;
            module.exports.redraw();
        }
    },

    toggleDarkMode(enabled) {
        if (enabled) {
            gradient = darkGradient;
            scoreGradient = darkScoreGradient2;
        } else {
            gradient = lightGradient;
            scoreGradient = lightScoreGradient;
        }

        try {
            itemsGrid.gridOptions.api.refreshCells()
        } catch (e) {

        }
    },

    initialize: async () => {
        // 只保留 en / zh 两种语言
        var localeText = i18next.language == 'zh' ? AG_GRID_LOCALE_ZH : AG_GRID_LOCALE_EN;
        console.log('localeText:'+localeText);

        const getAllItemsResponse = await Api.getAllItems();
        const gridOptions = {
            defaultColDef: {
                width: 40,
                sortable: true,
                sortingOrder: ['desc', 'asc', null],
                cellStyle: columnGradient,
                // 表头不再显示筛选菜单（过滤仍然由左侧过滤面板通过 filter 实例驱动）
                suppressMenu: true,
                // valueFormatter: numberFormatter,
            },

            columnDefs: [
                {headerName: i18next.t('Set'), field: 'set', width: 46, cellRenderer: (params) => renderSets(params.value)},
                {headerName: i18next.t('Gear'), field: 'gear', width: 46, cellRenderer: (params) => renderGear(params.value)},
                {headerName: i18next.t('Rank'), field: 'rank', width: 44, cellRenderer: (params) => i18next.t(params.value)},
                {headerName: i18next.t('Level'), field: 'level', width: 42, filter: 'agNumberColumnFilter'},
                {headerName: i18next.t('Enhance'), field: 'enhance', width: 46, filter: 'agNumberColumnFilter'},
                {headerName: i18next.t('Main'), field: 'main.type', width: 76, cellRenderer: (params) => renderStat(i18next.t(params.value))},
                {headerName: i18next.t('Value'), field: 'main.value', width: 50},
                {headerName: i18next.t('Atk%'), field: 'augmentedStats.AttackPercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Atk'), field: 'augmentedStats.Attack', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Spd'), field: 'augmentedStats.Speed', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Cr'), field: 'augmentedStats.CriticalHitChancePercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Cd'), field: 'augmentedStats.CriticalHitDamagePercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Hp%'), field: 'augmentedStats.HealthPercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Hp'), field: 'augmentedStats.Health', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Def%'), field: 'augmentedStats.DefensePercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Def'), field: 'augmentedStats.Defense', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Eff'), field: 'augmentedStats.EffectivenessPercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                {headerName: i18next.t('Res'), field: 'augmentedStats.EffectResistancePercent', width: 46, cellRenderer: (params) => params.value == 0 ? "" : params.value},
                // 分数由后端按 2 位小数返回，这里固定显示 2 位
                {headerName: i18next.t('Score'), field: 'reforgedWss', width: 52, cellStyle: scoreColumnGradient, valueFormatter: (params) => (params.value == null ? '' : Number(params.value).toFixed(2))},
                // 百里：显示最高百里分，未计算的老数据显示 '-'，最佳方向放在 tooltip 里
                {headerName: i18next.t('Baili'), field: 'baili', width: 52, cellRenderer: renderBaili},
                {headerName: i18next.t('Equipped'), field: 'equippedByName', width: 100, sort: 'asc', cellRenderer: (params) => renderStat(i18next.t(params.value))},
                // {headerName: i18next.t('Mconf'), field: 'mconfidence', width: 50},
                // {headerName: i18next.t('Material'), field: 'material', width: 120},
                // {headerName: i18next.t('Actions'), field: 'id', cellRenderer: renderActions},
                {headerName: i18next.t('Duplicate'), field: 'duplicateId', hide: true},
                {headerName: 'AllowedMods', field: 'allowedMods', hide: true},
                {headerName: 'EquippedById', field: 'equippedById', hide: true},
                {headerName: 'Locked', field: 'locked', hide: true},
            ],
            rowSelection: 'multiple',
            pagination: true,
            paginationPageSize: 100000,
            localeText: localeText,
            rowData: getAllItemsResponse.items,
            onRowSelected: onRowSelected,
            onCellMouseOver: cellMouseOver,
            onCellMouseOut: cellMouseOut,
            onCellFocused: cellFocused,
            suppressScrollOnNewData: true,
            navigateToNextCell: GridRenderer.arrowKeyNavigator(this, "itemsGrid", navigateCallback),
            animateRows: true,
            suppressDragLeaveHidesColumns: true,
            immutableData: true,
            suppressCellSelection: true,
            enableRangeSelection: false,
            // 右键菜单：社区版没有原生菜单，自己弹（编辑 / 重铸 / 删除）
            suppressContextMenu: true,
            onCellContextMenu: (params) => {
                if (!params.data || !params.event) return;
                params.event.preventDefault();
                // 右键目标行就是操作对象：未选中时先独占选中；
                // 已多选时保留多选，删除可以一次删掉所有选中的装备
                if (!params.node.isSelected()) {
                    params.api.deselectAll();
                    params.node.setSelected(true);
                }
                ItemsTab.showItemContextMenu(params.event, params.data);
            },
            // 双击行直接打开编辑弹窗
            onRowDoubleClicked: (params) => {
                if (!params.data) return;
                ItemsTab.editGear(params.data);
            },
            isExternalFilterPresent: ItemsTab.isExternalFilterPresent,
            doesExternalFilterPass: ItemsTab.doesExternalFilterPass,
            getRowNodeId: (data) => {
                return data.id;
            },

            // onRowSelected: onRowSelected,
        };
        let gridDiv = document.getElementById('gear-grid');
        itemsGrid = new Grid(gridDiv, gridOptions);
        global.itemsGrid = itemsGrid;
        wireBailiTooltip();
        ItemsGrid.refreshFilters(ItemsTab.getFilters());
        console.log("!!! itemsGrid", itemsGrid);


        Tooltip.displayItem('item1', "asdf");
        // module.exports.redraw();
    },

    getSelectedGear: () => {
        const selectedRows = itemsGrid.gridOptions.api.getSelectedRows();
        console.log("SELECTED ROWS", selectedRows)

        return selectedRows;
    },

    redraw: async (newItem) => {
        if (!itemsGrid) return;
        console.log("Redraw items", newItem);
        var selectedNode;
        const selectedNodes = itemsGrid.gridOptions.api.getSelectedNodes()
        if (selectedNodes.length == 1) {
            selectedNode = selectedNodes[0];
        }

        return Api.getAllItems().then(getAllItemsResponse => {
            aggregateCurrentGearStats(getAllItemsResponse.items);
            itemsGrid.gridOptions.api.setRowData(getAllItemsResponse.items)

            var refreshedItem;
            if (newItem) {
                itemsGrid.gridOptions.api.forEachNode((node) => {
                    if (node.data.id == newItem.id) {
                        node.setSelected(true, false);
                        itemsGrid.gridOptions.api.ensureNodeVisible(node);
                        refreshedItem = node.data;
                    }
                })
            } else if (selectedNode) {
                itemsGrid.gridOptions.api.forEachNode((node) => {
                    if (node.data.id == selectedNode.data.id) {
                        node.setSelected(true, false);
                        itemsGrid.gridOptions.api.ensureNodeVisible(node);
                        refreshedItem = node.data;
                    }
                })
            } else {

            }
            drawPreview(refreshedItem)
            updateSelectedCount();
        });
    },

    // refreshFilters: (setFilter, gearFilter, levelFilter, enhanceFilter, statFilter) => {
    refreshFilters: (filters) => {
        if (!itemsGrid) {
            return;
        }

        const setFilter = filters.setFilter;
        const gearFilter = filters.gearFilter;
        const levelFilter = filters.levelFilter;
        const enhanceFilter = filters.enhanceFilter;
        const statFilter = filters.statFilter;
        const substatFilter = filters.substatFilter;
        const duplicateFilter = filters.duplicateFilter;
        const equippedOrNotFilter = filters.equippedOrNotFilter;
        const modifyFilter = filters.modifyFilter;

        const setFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('set');
        if (!setFilter) {
            // document.getElementById('checkboxImageClearSets').checked = true;
            setFilterComponent.setModel(null);
        } else {
            // document.getElementById('checkboxImageClearSets').checked = false;

            setFilterComponent.setModel({
                type: 'startsWith',
                filter: setFilter
            });
        }

        const gearFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('gear');
        if (!gearFilter) {
            // document.getElementById('checkboxImageClearGears').checked = true;
            gearFilterComponent.setModel(null);
        } else {
            // document.getElementById('checkboxImageClearGears').checked = false;

            gearFilterComponent.setModel({
                type: 'startsWith',
                filter: gearFilter
            });
        }

        const levelFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('level');
        if (!levelFilter) {
            // document.getElementById('checkboxImageClearLevels').checked = true;
            levelFilterComponent.setModel(null);
        } else {
            // document.getElementById('checkboxImageClearLevels').checked = false;

            if (levelFilter == "90") {
                levelFilterComponent.setModel({
                    type: 'equals',
                    filter: 90
                });
            }
            if (levelFilter == "88") {
                levelFilterComponent.setModel({
                    type: 'equals',
                    filter: 88
                });
            }
            if (levelFilter == "85") {
                levelFilterComponent.setModel({
                    type: 'equals',
                    filter: 85
                });
            }
            if (levelFilter == "under85") {
                levelFilterComponent.setModel({
                    type: 'lessThan',
                    filter: 85
                });
            }
            if (levelFilter == "0") {
                levelFilterComponent.setModel({
                    type: 'equals',
                    filter: 0
                });
            }
        }

        const enhanceFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('enhance');
        if (!enhanceFilter) {
            enhanceFilterComponent.setModel(null);
        } else {
            if (enhanceFilter == "plus0") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: -1,
                    filterTo: 3
                });
            }
            if (enhanceFilter == "plus3") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: 2,
                    filterTo: 6
                });
            }
            if (enhanceFilter == "plus6") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: 5,
                    filterTo: 9
                });
            }
            if (enhanceFilter == "plus9") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: 8,
                    filterTo: 12
                });
            }
            if (enhanceFilter == "plus12") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: 11,
                    filterTo: 15
                });
            }
            if (enhanceFilter == "plus15") {
                enhanceFilterComponent.setModel({
                    filterType: 'number',
                    type: 'inRange',
                    filter: 14,
                    filterTo: 16
                });
            }

            // if (levelFilter == "85at") {
            //     levelFilterComponent.setModel({
            //         type: 'equals',
            //         filter: 85
            //     });
            // }
            // if (levelFilter == "85below") {
            //     levelFilterComponent.setModel({
            //         type: 'lessThan',
            //         filter: 85
            //     });
            // }
        }

        const statFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('main.type');
        if (!statFilter) {
            // document.getElementById('checkboxImageClearStats').checked = true;
            statFilterComponent.setModel(null);
        } else {
            // document.getElementById('checkboxImageClearStats').checked = false;

            statFilterComponent.setModel({
                type: 'equals',
                filter: statFilter
            });
        }

        const statList = [
            "Attack",
            "AttackPercent",
            "Defense",
            "DefensePercent",
            "Health",
            "HealthPercent",
            "Speed",
            "CriticalHitChancePercent",
            "CriticalHitDamagePercent",
            "EffectivenessPercent",
            "EffectResistancePercent"
        ]
        for (var stat of statList) {
            itemsGrid.gridOptions.api.getFilterInstance('augmentedStats.' + stat).setModel(null);
        }
        if (substatFilter) {
            // const substatFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('augmentedStats.' + substatFilter);

            // substatFilterComponent.setModel({
            //     type: 'notEqual',
            //     filter: 0
            // });
        }

        const allowedModsFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('allowedMods');
        if (modifyFilter) {

            allowedModsFilterComponent.setModel({
                type: 'contains',
                filter: "|" + modifyFilter + "|"
            });
        } else {
            allowedModsFilterComponent.setModel(null);
        }

        const duplicateFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('duplicateId');
        if (!duplicateFilter) {
            duplicateFilterComponent.setModel(null);
        } else {
            duplicateFilterComponent.setModel({
                type: 'startsWith',
                filter: "DUPLICATE"
            });
        }

        const equippedOrNotFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('equippedById');
        const lockedFilterComponent = itemsGrid.gridOptions.api.getFilterInstance('locked');
        if (!equippedOrNotFilter) {
            equippedOrNotFilterComponent.setModel(null);
            lockedFilterComponent.setModel(null);
        } else {
            // locked 筛选 → equippedById 清空，用 locked 列过滤
            if (equippedOrNotFilter == "locked") {
                equippedOrNotFilterComponent.setModel(null);
                lockedFilterComponent.setModel({
                    type: 'contains',
                    filter: 'true'
                });
            } else {
                lockedFilterComponent.setModel(null);
                if (equippedOrNotFilter == "equipped") {
                    equippedOrNotFilterComponent.setModel({
                        type: 'contains',
                        filter: "-"
                    });
                }

                if (equippedOrNotFilter == "unequipped") {
                    equippedOrNotFilterComponent.setModel({
                        filterType: 'string',
                        operator: 'AND',
                        condition1: {
                            filterType: 'string',
                            type: 'notContains',
                            filter: '-'
                        },
                        condition2: {
                            filterType: 'string',
                            type: 'notContains',
                            filter: '1'
                        }


                        // type: 'notContains',
                        // filter: '-'
                    });
                }
            }
        }

        itemsGrid.gridOptions.api.onFilterChanged();
        updateSelectedCount();
    }
}
            // SAMPLE OR FILTER
            // statFilterComponent.setModel({
            //     // filterType: 'string',
            //     // operator: 'OR',
            //     // condition1: {
            //     //     filterType: 'string',
            //     //     type: 'notEqual',
            //     //     filter: modifyFilter
            //     // },
            //     // condition2: {
            //     //     filterType: 'string',
            //     //     type: 'equals',
            //     //     filter: 6
            //     // }
            //     type: 'notEqual',
            //     filter: modifyFilter
            // });

/* ---------------- 百里列 + 自定义 tooltip ---------------- */

/*
 * 百里为 null = 老数据未计算，显示 '-'；否则显示最高分（2 位小数），
 * tooltip 里显示最高分对应的方向。自定义 tooltip 是为了绕开 ag-grid 26
 * 写死的「10 秒自动消失」，并且不做任何显示延迟。
 */
function renderBaili(params) {
    if (params.value == null) {
        const tooltip = i18next.t('Not calculated');
        return `<span class="bailiCell" data-baili-tooltip="${encodeURIComponent(tooltip)}">-</span>`;
    }

    // tooltip 里列出所有 > 0 的方向，按分数从大到小，每行「方向：分数」
    const profile = Baili.scoreItem(params.data);
    const tooltip = Baili.DIRECTIONS
        .map((d) => ({ label: i18next.t(d.label), value: profile[d.key] || 0 }))
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((x) => `${x.label}：${Number(x.value).toFixed(2)}`)
        .join('\n');

    return `<span class="bailiCell" data-baili-tooltip="${encodeURIComponent(tooltip)}">${Number(params.value).toFixed(2)}</span>`;
}

let bailiTooltipEl = null;
let bailiTooltipCell = null;

function ensureBailiTooltipEl() {
    if (!bailiTooltipEl || !bailiTooltipEl.isConnected) {
        bailiTooltipEl = document.createElement('div');
        bailiTooltipEl.className = 'bailiTooltip';
        document.body.appendChild(bailiTooltipEl);
    }
    return bailiTooltipEl;
}

function hideBailiTooltip() {
    bailiTooltipCell = null;
    if (bailiTooltipEl) bailiTooltipEl.style.display = 'none';
}

function showBailiTooltip(text, ev) {
    if (!text) return;
    const el = ensureBailiTooltipEl();
    el.textContent = text;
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

let bailiTooltipWired = false;

/** 事件委托：进入百里单元格立即显示，离开则收起（全局只绑定一次） */
function wireBailiTooltip() {
    if (bailiTooltipWired) return;
    bailiTooltipWired = true;

    document.addEventListener('mouseover', (e) => {
        const cell = e.target && e.target.closest ? e.target.closest('[data-baili-tooltip]') : null;
        if (!cell) return;
        // 在同一个单元格的子元素之间移动时，不重复处理
        if (cell === bailiTooltipCell) return;

        hideBailiTooltip();
        bailiTooltipCell = cell;
        const text = cell.dataset.bailiTooltip
            ? decodeURIComponent(cell.dataset.bailiTooltip)
            : '';
        if (!text) return;

        showBailiTooltip(text, e);
    });

    document.addEventListener('mouseout', (e) => {
        const cell = e.target && e.target.closest ? e.target.closest('[data-baili-tooltip]') : null;
        if (!cell) return;
        // 在同一个单元格内部的子元素之间移动不算离开
        if (e.relatedTarget && cell.contains(e.relatedTarget)) return;
        hideBailiTooltip();
    });

    // 滚动后 tooltip 位置会失效，直接收起
    document.addEventListener('scroll', hideBailiTooltip, true);
    window.addEventListener('resize', hideBailiTooltip);
}

function renderActions(params) {
    const id = params.value;
    return '<img class="optimizerSetIcon" id="item1" src=' + Assets.getSetAsset("SpeedSet") + '></img>';
}

function columnGradient(params) {
    try {
        // if (!params || params.value == undefined) return;
        var colId = params.column.colId;
        var value = params.value;

        var agg = currentAggregate[colId];
        if (!agg) return;

        var percent = (value) / (agg.max + 1);
        const color = gradient.gradient.rgbAt(percent);

        if (percent == 0) {
            return {
                backgroundColor: 'ffffff00'
            }
        }

        return {
            backgroundColor: color.toHexString()
        };
    } catch (e) {console.error(e)}

}

function scoreColumnGradient(params) {
    try {
        if (!params || params.value == undefined) return;
        var colId = params.column.colId;
        var value = params.value;

        // var percent = value * (80-40) + 0.4;
        var percent = (80 * (value/80))/100
        percent = Math.min(1, percent);
        percent = Math.max(0, percent);

        const color = scoreGradient.gradient.rgbAt(percent);

        return {
            backgroundColor: color.toHexString()
        };
    } catch (e) {console.error(e)}
}

function aggregateCurrentGearStats(items) {
    console.log("Aggregating", items)
    const statsToAggregate = [
        "augmentedStats.AttackPercent",
        "augmentedStats.Attack",
        "augmentedStats.Speed",
        "augmentedStats.CriticalHitChancePercent",
        "augmentedStats.CriticalHitDamagePercent",
        "augmentedStats.HealthPercent",
        "augmentedStats.Health",
        "augmentedStats.DefensePercent",
        "augmentedStats.Defense",
        "augmentedStats.EffectivenessPercent",
        "augmentedStats.EffectResistancePercent"
    ]

    var count = items.length;

    for (var stat of statsToAggregate) {
        const arrSum = arr => arr.reduce((a, b) => a + b.augmentedStats[stat.split(".")[1]], 0);

        var max = Math.max(...getField(items, stat));
        var sum = arrSum(items);
        var avg = sum/count;

        currentAggregate[stat] = {
            max,
            sum,
            avg
        }
    }

    console.log("Aggregated", currentAggregate)
}

function getField(items, stat) {
    return items.map(x => x.augmentedStats[stat.split(".")[1]]);
}

function renderSets(name) {
    return '<img class="optimizerSetIcon" src=' + Assets.getSetAsset(name) + '></img>'
}

function renderGear(name) {
    return '<img class="optimizerSetIcon" src=' + Assets.getGearAsset(name) + '></img>'
}

function renderStat(name) {
    const statEdits = {
        "CriticalHitDamagePercent": "Crit Dmg %",
        "CriticalHitChancePercent": "Crit Chance %",
        "EffectivenessPercent": "Effectiveness %",
        "EffectResistancePercent": "Effect Resist %",
        "AttackPercent": "Attack %",
        "HealthPercent": "Health %",
        "DefensePercent": "Defense %",
    };

    return statEdits[name] || name;
}

function updateSelectedCount() {
    const count = module.exports.getSelectedGear().length;
    $('#selectedCount').html(count);
}

function navigateCallback(selectedNode) {
    // console.log("callback", selectedNode);

    if (!selectedNode) return;
    const item = selectedNode.data;
    selectedCell = item;

    drawPreview(item);
}

function cellFocused(event) {

}

async function cellMouseOver(event) {
    const item = event.data;

    await drawPreview(item);
}

async function cellMouseOut(event) {
    if (!selectedCell) return;
    // console.log("out", event);

    await drawPreview(selectedCell);
}

async function drawPreview(item) {
    if (!item) {
        document.getElementById("gearTabPreview").innerHTML = "";
        return;
    }

    var baseStats = null;

    if (!item.equippedByName) {

    } else {
        // baseStats = (await Api.getHeroById(item.equippedById, true)).baseStats;
        baseStats = HeroData.getBaseStatsByName(item.equippedByName).lv60SixStarFullyAwakened;
    }

    // TODO ADD STAT SELECTOR
    const html = HtmlGenerator.buildItemPanel(item, "itemsGrid", baseStats, "Speed")
    document.getElementById("gearTabPreview").innerHTML = html
}

function onRowSelected(event) {
    if (event.node.selected) {
        selectedCell = event.data;
        updateSelectedCount();

        // Testing purposes
        Reforge.unreforgeItem(event.data);
        console.log(event.data);
        // GearRating.rate(event.data);
    }
}
