const stringSimilarity = require('string-similarity');

var setFilter;
const setCheckboxes = [];

var gearFilter;
const gearCheckboxes = [];

var levelFilter;
const levelCheckboxes = [];

var enhanceFilter;
const enhanceCheckboxes = [];

var statFilter;
const statCheckboxes = [];

var modifyGreater = true;
var modifyFilter;
const modifyCheckboxes = [];

const filters = {
    setFilter: null,
    gearFilter: null,
    levelFilter: null,
    enhanceFilter: null,
    statFilter: null,
    substatFilter: [],
    duplicateFilter: null,
    equippedOrNotFilter: null,
    modifyFilter: null,
    specialFilter: null,
}

module.exports = {

    getFilters: () => filters,

    /** 装备行右键菜单（编辑 / 重铸 / 删除） */
    showItemContextMenu,
    /** 编辑单件装备（双击行 / 右键菜单共用） */
    editGear,

    isExternalFilterPresent: () => {
        return filters.substatFilter.length > 0 || !!filters.specialFilter;
    },

    doesExternalFilterPass: (rowData) => {
        if (filters.specialFilter) {
            const item = rowData.data;
            if (!item.locked && !item.disableReforges && !(item.disableModsMask || 0)) {
                return false;
            }
        }
        var allMatch = true;
        for (var i = 0; i < filters.substatFilter.length; i++) {
            var sf = filters.substatFilter[i];
            if (!rowData.data.substats.find((x) => {
                return sf == x.type;
            })) {
                allMatch = false;
                break;
            }
        }
        return allMatch;
    },

    getCurrentModifier: () => {
        return {
            grade: modifyGreater ? 'greater' : 'lesser',
            stat: filters.modifyFilter
        }
    },

    initialize: () => {
        filters.equippedOrNotFilter = "equipped";
        setupEventListeners();
        document.getElementById('equippedFilter').classList.add('gearTabButtonSelected');

        // document.getElementById('updateGear').addEventListener("click", () => {
        //     module.exports.redraw();
        // });

        document.getElementById('addGear').addEventListener("click", () => {
            addGear();
        });
        document.getElementById('unequipAllGear').addEventListener("click", () => {
            unequipAllGear();
        });
        document.getElementById('unlockAllGear').addEventListener("click", () => {
            unlockAllGear();
        });

        document.getElementById('tab3label').addEventListener("click", () => {
            itemsGrid.gridOptions.api.refreshCells();
            module.exports.redraw();
        });
    },

    redraw: (newItem) => {
        ItemsGrid.redraw(newItem).then(x => {
            ItemsGrid.refreshFilters(filters)
        });
    }
}

async function editGear(item) {
    if (!item) {
        Notifier.warn("Select one item to edit.")
        return;
    }

    const editedItem = await Dialog.editGearDialog(item, true, false);
    console.warn("EDITITEMS", editedItem);

    ItemAugmenter.augment([editedItem])
    await Api.editItems([editedItem]);

    await ItemsGrid.editedItem();

    Notifier.success("Edited item");
    module.exports.redraw(editedItem);
    Saves.autoSave();
}

async function reforgeGear(item) {
    if (!item) {
        Notifier.warn("Select one item to reforge.")
        return;
    }

    if (item.level != 85 || item.enhance != 15) {
        Notifier.warn("Only +15 level 85 gear can be reforged.")
        return;
    }

    if (Reforge.isGaveleets(item)) {
        Notifier.warn("Abyss lifesteal set (Gaveleet's) cannot be reforged")
        return;
    }

    if (item.disableReforges) {
        Notifier.warnRaw(i18next.t('Reforge is disabled for this item'));
        return;
    }

    ItemAugmenter.augment([item]);
    const editedItem = await Dialog.editGearDialog(item, true, true);
    console.warn("EDITITEMS", editedItem);

    await Api.editItems([editedItem]);

    Notifier.quick("Reforged item");
    await ItemsGrid.editedItem();
    module.exports.redraw(editedItem);
    Saves.autoSave();
}

async function addGear() {
    const newItem = await Dialog.editGearDialog(null, false, false);
    console.warn("NEWITEM", newItem);

    Notifier.quick("Added item");
    await ItemsGrid.editedItem();
    module.exports.redraw(newItem);
    Saves.autoSave();
}

async function removeGear(item) {
    // 右键那一行已被选中：多选时删除全部选中的，否则只删这一行
    const selected = ItemsGrid.getSelectedGear();
    const targets = selected && selected.length ? selected : item ? [item] : [];
    if (!targets.length) return;

    const confirmed = await Dialog.confirmation(
        i18next.t('Delete {{count}} selected item(s)?', { count: targets.length }),
        i18next.t('Confirm')
    );
    if (!confirmed) return;

    await Api.deleteItems(targets.map(x => x.id));

    Notifier.quick(`${i18next.t("Removed ")}` + targets.length + `${i18next.t(" item(s).")}`)

    module.exports.redraw();
    Saves.autoSave();
}

/*
 * 脱下全部装备：把所有 equippedById 非空的装备一次性脱下。
 * 后端 /heroes/unequipItems 支持批量 id，所以只发一次请求。
 */
async function unequipAllGear() {
    const response = await Api.getAllItems();
    const equippedItems = (response.items || []).filter(item => item.equippedById);

    if (equippedItems.length === 0) {
        Notifier.warn(i18next.t("No items are currently equipped"));
        return;
    }

    const confirmed = await Dialog.confirmation(i18next.t("Unequip all {{count}} equipped item(s)?", { count: equippedItems.length }));
    if (!confirmed) {
        return;
    }

    await Api.unequipItems(equippedItems.map(item => item.id));

    Notifier.quick(`${i18next.t("Unequipped ")}` + equippedItems.length + `${i18next.t(" item(s).")}`)

    module.exports.redraw();
    Saves.autoSave();
}

/*
 * 解锁全部装备：把所有 locked=true 的装备一次性解锁。
 */
async function unlockAllGear() {
    const response = await Api.getAllItems();
    const lockedItems = (response.items || []).filter(item => item.locked);

    if (lockedItems.length === 0) {
        Notifier.warn(i18next.t("No items are currently locked"));
        return;
    }

    const confirmed = await Dialog.confirmation(i18next.t("Unlock all {{count}} locked item(s)?", { count: lockedItems.length }));
    if (!confirmed) {
        return;
    }

    await Api.unlockItems(lockedItems.map(item => item.id));

    Notifier.quick(`${i18next.t("Unlocked ")}` + lockedItems.length + `${i18next.t(" item(s).")}`)

    module.exports.redraw();
    Saves.autoSave();
}

function setupFilterListener(elementId, filter, filterContent) {
    document.getElementById(elementId).addEventListener('click', () => {
        const element = $('#' + elementId);
        element.toggleClass("gearTabButtonSelected");
        elementsByFilter[filter].forEach(x => {
            if (x != elementId && filter != "substatFilter") {
                $('#' + x).removeClass("gearTabButtonSelected")
            }
        })

        if (filter == "substatFilter") {
            // Enable multiple substat choices

            if (element.hasClass("gearTabButtonSelected")) {
                filters[filter].push(filterContent);
            } else {
                filters[filter] = filters[filter].filter(x => x != filterContent)
            }
        } else {
            if (element.hasClass("gearTabButtonSelected")) {
                filters[filter] = filterContent
            } else {
                filters[filter] = null;
            }
        }
        console.log("Updated filters", filters)
        ItemsGrid.refreshFilters(filters);
    })
}

function setupClearListener(elementId, filter) {
    document.getElementById(elementId).addEventListener('click', () => {
        elementsByFilter[filter].forEach(x => {
            $('#' + x).removeClass("gearTabButtonSelected")
        })
        filters[filter] = null;
        ItemsGrid.refreshFilters(filters);
    })
}

const elementsByFilter = {
    gearFilter: [
        "weaponFilter",
        "helmetFilter",
        "armorFilter",
        "necklaceFilter",
        "ringFilter",
        "bootsFilter",
    ],
    setFilter: [
        "speedSetFilter",
        "attackSetFilter",
        "destructionSetFilter",
        "lifestealSetFilter",
        "protectionSetFilter",
        "counterSetFilter",
        "rageSetFilter",
        "revengeSetFilter",
        "injurySetFilter",
        "reversalSetFilter",
        "riposteSetFilter",
        "criticalSetFilter",
        "hitSetFilter",
        "healthSetFilter",
        "defenseSetFilter",
        "resistSetFilter",
        "immunitySetFilter",
        "unitySetFilter",
        "penetrationSetFilter",
        "torrentSetFilter",
        "warfareSetFilter",
        "pursuitSetFilter",
        "weakeningSetFilter",
        "fervorSetFilter",
    ],
    statFilter: [
        "mainStatAttackFilter",
        "mainStatAttackPercentFilter",
        "mainStatDefensePercentFilter",
        "mainStatDefenseFilter",
        "mainStatHealthPercentFilter",
        "mainStatHealthFilter",
        "mainStatCrFilter",
        "mainStatCdFilter",
        "mainStatEffFilter",
        "mainStatEffResFilter",
        "mainStatSpeedFilter",
    ],
    substatFilter: [
        "subStatAttackFilter",
        "subStatAttackPercentFilter",
        "subStatDefensePercentFilter",
        "subStatDefenseFilter",
        "subStatHealthPercentFilter",
        "subStatHealthFilter",
        "subStatCrFilter",
        "subStatCdFilter",
        "subStatEffFilter",
        "subStatEffResFilter",
        "subStatSpeedFilter",
    ],
    levelFilter: [
        "level90Filter",
        "level88Filter",
        "level85Filter",
        "levelUnder85Filter",
        "level0Filter",
    ],
    enhanceFilter: [
        "plus15Filter",
        "plus12Filter",
        "plus9Filter",
        "plus6Filter",
        "plus3Filter",
        "plus0Filter",
    ],
    duplicateFilter: [],
    equippedOrNotFilter: [
        "equippedFilter",
    ],
    specialFilter: [
        "specialSettingsFilter",
    ],
    modifyFilter: [
        "modifyAtkFilter",
        "modifyAtkPercentFilter",
        "modifyDefFilter",
        "modifyDefPercentFilter",
        "modifyHpFilter",
        "modifyHpPercentFilter",
        "modifyCrFilter",
        "modifyCdFilter",
        "modifyEffFilter",
        "modifyResFilter",
        "modifySpeedFilter",
    ]
}

/** 把筛选按钮 id 还原成 setupFilterListener 里使用的取值 */
function filterButtonValue(filterKey, id) {
    const base = id.slice(0, -'Filter'.length);
    if (filterKey == 'gearFilter') return base;
    if (filterKey == 'setFilter') return base.charAt(0).toUpperCase() + base.slice(1);
    if (filterKey == 'statFilter') return base.slice('mainStat'.length);
    if (filterKey == 'substatFilter') return base.slice('subStat'.length);
    return base;
}

/** 同步左侧筛选按钮的选中态 */
function syncFilterButtons(filterKey, selectedValues) {
    const selected = new Set(
        filterKey == 'substatFilter'
            ? (selectedValues || [])
            : (selectedValues ? [selectedValues] : [])
    );
    elementsByFilter[filterKey].forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;
        if (selected.has(filterButtonValue(filterKey, id))) {
            element.classList.add('gearTabButtonSelected');
        } else {
            element.classList.remove('gearTabButtonSelected');
        }
    });
}

function clearFilterButtons(filterKey) {
    (elementsByFilter[filterKey] || []).forEach((id) => {
        const element = document.getElementById(id);
        if (element) element.classList.remove('gearTabButtonSelected');
    });
}

/*
 * 筛选同类：按选中装备的套装 / 部位 / 主属性 / 副属性类型筛选。
 * 同时清掉其它会排除该装备的筛选（等级、强化、重复、已装备、改造），
 * 保证结果是「同类」的完整列表。
 */
function filterSimilarItems(item) {
    if (!item) return;

    filters.levelFilter = null;
    filters.enhanceFilter = null;
    filters.duplicateFilter = null;
    filters.equippedOrNotFilter = null;
    filters.modifyFilter = null;
    filters.specialFilter = null;
    clearFilterButtons('levelFilter');
    clearFilterButtons('enhanceFilter');
    clearFilterButtons('equippedOrNotFilter');
    clearFilterButtons('modifyFilter');
    clearFilterButtons('specialFilter');

    filters.setFilter = item.set || null;
    filters.gearFilter = item.gear ? item.gear.toLowerCase() : null;
    filters.statFilter = (item.main && item.main.type) || null;
    filters.substatFilter = (item.substats || [])
        .map((substat) => substat && substat.type)
        .filter((type) => type && type != 'None');

    syncFilterButtons('setFilter', filters.setFilter);
    syncFilterButtons('gearFilter', filters.gearFilter);
    syncFilterButtons('statFilter', filters.statFilter);
    syncFilterButtons('substatFilter', filters.substatFilter);

    ItemsGrid.refreshFilters(filters);
}

function setupEventListeners() {
    // Gears
    setupFilterListener("weaponFilter", "gearFilter", "weapon");
    setupFilterListener("helmetFilter", "gearFilter", "helmet");
    setupFilterListener("armorFilter", "gearFilter", "armor");
    setupFilterListener("necklaceFilter", "gearFilter", "necklace");
    setupFilterListener("ringFilter", "gearFilter", "ring");
    setupFilterListener("bootsFilter", "gearFilter", "boots");

    setupClearListener("clearGearFilter", "gearFilter")

    // Sets
    setupFilterListener("speedSetFilter", "setFilter", "SpeedSet");
    setupFilterListener("attackSetFilter", "setFilter", "AttackSet");
    setupFilterListener("destructionSetFilter", "setFilter", "DestructionSet");
    setupFilterListener("lifestealSetFilter", "setFilter", "LifestealSet");
    setupFilterListener("protectionSetFilter", "setFilter", "ProtectionSet");
    setupFilterListener("counterSetFilter", "setFilter", "CounterSet");
    setupFilterListener("rageSetFilter", "setFilter", "RageSet");
    setupFilterListener("revengeSetFilter", "setFilter", "RevengeSet");
    setupFilterListener("injurySetFilter", "setFilter", "InjurySet");
    setupFilterListener("reversalSetFilter", "setFilter", "ReversalSet");
    setupFilterListener("riposteSetFilter", "setFilter", "RiposteSet");
    setupFilterListener("warfareSetFilter", "setFilter", "WarfareSet");
    setupFilterListener("pursuitSetFilter", "setFilter", "PursuitSet");
    setupFilterListener("weakeningSetFilter", "setFilter", "WeakeningSet");
    setupFilterListener("fervorSetFilter", "setFilter", "FervorSet");
    setupFilterListener("criticalSetFilter", "setFilter", "CriticalSet");
    setupFilterListener("hitSetFilter", "setFilter", "HitSet");
    setupFilterListener("healthSetFilter", "setFilter", "HealthSet");
    setupFilterListener("defenseSetFilter", "setFilter", "DefenseSet");
    setupFilterListener("resistSetFilter", "setFilter", "ResistSet");
    setupFilterListener("immunitySetFilter", "setFilter", "ImmunitySet");
    setupFilterListener("unitySetFilter", "setFilter", "UnitySet");
    setupFilterListener("penetrationSetFilter", "setFilter", "PenetrationSet");
    setupFilterListener("torrentSetFilter", "setFilter", "TorrentSet");

    setupClearListener("clearSetFilter", "setFilter")

    // Main
    setupFilterListener("mainStatAttackPercentFilter", "statFilter", "AttackPercent")
    setupFilterListener("mainStatAttackFilter", "statFilter", "Attack")
    setupFilterListener("mainStatDefensePercentFilter", "statFilter", "DefensePercent")
    setupFilterListener("mainStatDefenseFilter", "statFilter", "Defense")
    setupFilterListener("mainStatHealthPercentFilter", "statFilter", "HealthPercent")
    setupFilterListener("mainStatHealthFilter", "statFilter", "Health")
    setupFilterListener("mainStatCrFilter", "statFilter", "CriticalHitChancePercent")
    setupFilterListener("mainStatCdFilter", "statFilter", "CriticalHitDamagePercent")
    setupFilterListener("mainStatEffFilter", "statFilter", "EffectivenessPercent")
    setupFilterListener("mainStatEffResFilter", "statFilter", "EffectResistancePercent")
    setupFilterListener("mainStatSpeedFilter", "statFilter", "Speed")

    setupClearListener("clearMainStatFilter", "statFilter")

    // Sub
    setupFilterListener("subStatAttackPercentFilter", "substatFilter", "AttackPercent")
    setupFilterListener("subStatAttackFilter", "substatFilter", "Attack")
    setupFilterListener("subStatDefensePercentFilter", "substatFilter", "DefensePercent")
    setupFilterListener("subStatDefenseFilter", "substatFilter", "Defense")
    setupFilterListener("subStatHealthPercentFilter", "substatFilter", "HealthPercent")
    setupFilterListener("subStatHealthFilter", "substatFilter", "Health")
    setupFilterListener("subStatCrFilter", "substatFilter", "CriticalHitChancePercent")
    setupFilterListener("subStatCdFilter", "substatFilter", "CriticalHitDamagePercent")
    setupFilterListener("subStatEffFilter", "substatFilter", "EffectivenessPercent")
    setupFilterListener("subStatEffResFilter", "substatFilter", "EffectResistancePercent")
    setupFilterListener("subStatSpeedFilter", "substatFilter", "Speed")

    // setupClearListener("clearSubStatFilter", "substatFilter")

    // Level
    setupFilterListener("level90Filter", "levelFilter", "90")
    setupFilterListener("level88Filter", "levelFilter", "88")
    setupFilterListener("level85Filter", "levelFilter", "85")
    setupFilterListener("levelUnder85Filter", "levelFilter", "under85")
    setupFilterListener("level0Filter", "levelFilter", "0")

    setupClearListener("clearLevelFilter", "levelFilter")

    // Enhance
    setupFilterListener("plus15Filter", "enhanceFilter", "plus15")
    setupFilterListener("plus12Filter", "enhanceFilter", "plus12")
    setupFilterListener("plus9Filter", "enhanceFilter", "plus9")
    setupFilterListener("plus6Filter", "enhanceFilter", "plus6")
    setupFilterListener("plus3Filter", "enhanceFilter", "plus3")
    setupFilterListener("plus0Filter", "enhanceFilter", "plus0")

    setupClearListener("clearEnhanceFilter", "enhanceFilter")

    // Modify
    setupFilterListener("modifyAtkFilter", "modifyFilter", "Attack")
    setupFilterListener("modifyAtkPercentFilter", "modifyFilter", "AttackPercent")
    setupFilterListener("modifyDefFilter", "modifyFilter", "Defense")
    setupFilterListener("modifyDefPercentFilter", "modifyFilter", "DefensePercent")
    setupFilterListener("modifyHpFilter", "modifyFilter", "Health")
    setupFilterListener("modifyHpPercentFilter", "modifyFilter", "HealthPercent")
    setupFilterListener("modifyCrFilter", "modifyFilter", "CriticalHitChancePercent")
    setupFilterListener("modifyCdFilter", "modifyFilter", "CriticalHitDamagePercent")
    setupFilterListener("modifyEffFilter", "modifyFilter", "EffectivenessPercent")
    setupFilterListener("modifyResFilter", "modifyFilter", "EffectResistancePercent")
    setupFilterListener("modifySpeedFilter", "modifyFilter", "Speed")

    setupClearListener("clearModifyFilter", "modifyFilter")

    // Other
    setupFilterListener("equippedFilter", "equippedOrNotFilter", "equipped")
    setupFilterListener("specialSettingsFilter", "specialFilter", true)

    setupClearListener("clearOtherFilter", "equippedOrNotFilter")
    setupClearListener("clearOtherFilter", "specialFilter")

    setupClearListener("clearAllFilter", "equippedOrNotFilter")

    document.getElementById('clearAllFilter').addEventListener('click', () => {
        for (var key of Object.keys(elementsByFilter)) {
            elementsByFilter[key].forEach(x => {
                $('#' + x).removeClass("gearTabButtonSelected")
            })
            if (key == "substatFilter") {
                filters[key] = [];
            } else {
                filters[key] = null;
            }
        }
        ItemsGrid.refreshFilters(filters);
    })

    // Button
    document.getElementById('clearSubstatsFilter').addEventListener('click', () => {
        filters["substatFilter"] = [];
        elementsByFilter["substatFilter"].forEach(x => {
            $('#' + x).removeClass("gearTabButtonSelected")
        })
        ItemsGrid.refreshFilters(filters);
    })
    // Text above buttons
    document.getElementById('clearSubStatFilter').addEventListener('click', () => {
        filters["substatFilter"] = [];
        elementsByFilter["substatFilter"].forEach(x => {
            $('#' + x).removeClass("gearTabButtonSelected")
        })
        ItemsGrid.refreshFilters(filters);
    })

    document.getElementById('modifySwitch').addEventListener('click', () => {
        if (modifyGreater) {
            modifyGreater = false;

            $('#modifyAtkIcon').attr("src", "./assets/lesseratk.png");
            $('#modifyAtkPercentIcon').attr("src", "./assets/lesseratkpercent.png");
            $('#modifyDefIcon').attr("src", "./assets/lesserdef.png");
            $('#modifyDefPercentIcon').attr("src", "./assets/lesserdefpercent.png");
            $('#modifyHpIcon').attr("src", "./assets/lesserhp.png");
            $('#modifyHpPercentIcon').attr("src", "./assets/lesserhppercent.png");
            $('#modifyCrIcon').attr("src", "./assets/lessercr.png");
            $('#modifyCdIcon').attr("src", "./assets/lessercd.png");
            $('#modifyEffIcon').attr("src", "./assets/lessereff.png");
            $('#modifyResIcon').attr("src", "./assets/lesserres.png");
            $('#modifySpeedIcon').attr("src", "./assets/lesserspeed.png");
            $('#modifySwitchIcon').attr("src", "./assets/greater.png");
        } else {
            modifyGreater = true;

            $('#modifyAtkIcon').attr("src", "./assets/greateratk.png");
            $('#modifyAtkPercentIcon').attr("src", "./assets/greateratkpercent.png");
            $('#modifyDefIcon').attr("src", "./assets/greaterdef.png");
            $('#modifyDefPercentIcon').attr("src", "./assets/greaterdefpercent.png");
            $('#modifyHpIcon').attr("src", "./assets/greaterhp.png");
            $('#modifyHpPercentIcon').attr("src", "./assets/greaterhppercent.png");
            $('#modifyCrIcon').attr("src", "./assets/greatercr.png");
            $('#modifyCdIcon').attr("src", "./assets/greatercd.png");
            $('#modifyEffIcon').attr("src", "./assets/greatereff.png");
            $('#modifyResIcon').attr("src", "./assets/greaterres.png");
            $('#modifySpeedIcon').attr("src", "./assets/greaterspeed.png");
            $('#modifySwitchIcon').attr("src", "./assets/lesser.png");
        }
    })
}

/* ---------------- 装备列表右键菜单 ---------------- */

let itemContextMenuElement = null;
let itemContextMenuMouseDown = null;
let itemContextMenuKeyDown = null;

function closeItemContextMenu() {
    if (itemContextMenuMouseDown) {
        document.removeEventListener('mousedown', itemContextMenuMouseDown, true);
        itemContextMenuMouseDown = null;
    }
    if (itemContextMenuKeyDown) {
        document.removeEventListener('keydown', itemContextMenuKeyDown, true);
        itemContextMenuKeyDown = null;
    }
    window.removeEventListener('scroll', closeItemContextMenu, true);
    window.removeEventListener('blur', closeItemContextMenu);

    if (itemContextMenuElement) {
        itemContextMenuElement.remove();
        itemContextMenuElement = null;
    }
}

/** 装备行右键菜单；复用英雄右键菜单的样式 */
function showItemContextMenu(event, item) {
    if (!event || !item) return;

    closeItemContextMenu();

    const items = [
        {label: i18next.t('Edit Item'), action: () => editGear(item)},
        {label: i18next.t('Reforge Item'), action: () => reforgeGear(item)},
        {label: i18next.t('Filter Similar'), action: () => filterSimilarItems(item)},
        {label: i18next.t('Remove Items'), action: () => removeGear(item), danger: true},
    ];

    const menu = document.createElement('div');
    menu.className = 'heroContextMenu';

    items.forEach((menuItem) => {
        const entry = document.createElement('div');
        entry.className = 'heroContextMenuItem' + (menuItem.danger ? ' heroContextMenuDanger' : '');
        entry.textContent = menuItem.label;
        entry.addEventListener('click', (clickEvent) => {
            clickEvent.stopPropagation();
            closeItemContextMenu();
            menuItem.action();
        });
        menu.appendChild(entry);
    });

    document.body.appendChild(menu);
    itemContextMenuElement = menu;

    // 贴着鼠标弹出，超出窗口时向内侧收
    const rect = menu.getBoundingClientRect();
    const left = Math.max(4, Math.min(event.clientX, window.innerWidth - rect.width - 4));
    const top = Math.max(4, Math.min(event.clientY, window.innerHeight - rect.height - 4));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';

    itemContextMenuMouseDown = (mouseEvent) => {
        if (itemContextMenuElement && itemContextMenuElement.contains(mouseEvent.target)) return;
        closeItemContextMenu();
    };
    itemContextMenuKeyDown = (keyEvent) => {
        if (keyEvent.key === 'Escape') closeItemContextMenu();
    };

    // 延后挂载，避免当前这次右键事件立刻把菜单关掉
    setTimeout(() => {
        if (!itemContextMenuElement) return;
        document.addEventListener('mousedown', itemContextMenuMouseDown, true);
        document.addEventListener('keydown', itemContextMenuKeyDown, true);
        window.addEventListener('scroll', closeItemContextMenu, true);
        window.addEventListener('blur', closeItemContextMenu);
    }, 0);
}
