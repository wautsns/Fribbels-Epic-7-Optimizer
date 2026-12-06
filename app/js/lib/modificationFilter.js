const { v4: uuidv4 } = require('uuid');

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

var moddedItems = {}

module.exports = {
    getModsByIds: (gearIds, mods) => {
        var modCollection = moddedItems;

        const result = []
        for (var i = 0; i < mods.length; i++) {
            const jsonString = JSON.stringify(modCollection[gearIds[i]]);
            if (!jsonString) {
                result.push(undefined)
                continue;
            }

            const item = JSON.parse(jsonString);
            if (mods[i] != null) {

                item.alreadyPredictedReforge = true;

                const mod = mods[i];

                for (var j = 0; j <= item.substats.length; j++) {
                    var substat = item.substats[j];
                    if (j == mod.index) {
                        substat.type = mod.type;
                        substat.value = mod.value;
                        substat.reforgedValue = mod.value;
                        substat.originalType = mod.originalType;
                        substat.originalValue = mod.originalValue;
                        substat.modified = true;
                    }
                }
            } else {
                result.push(undefined)
                continue;
            }
            result.push(item)
        }
        return result;
    },

    apply: (items, enableMods, hero, submit) => {
        if (enableMods && (!hero.keepStats || hero.keepStats.length == 0)) {
            if (submit) {
                Dialog.error("Substat mods are enabled, but the hero's 'Keep' substat list is empty. Please use 'Add Substat Mods' button on the Heroes tab to adjust your mod preferences");
                throw 'Substat mods must be set before optimizing';
            }
        }

        if (!enableMods || !hero.limitRolls || (hero.rollQuality == undefined || hero.rollQuality == null)) {
            for (var item of items) {
                item.modId = item.id;
                moddedItems[item.id] = item;
            }
            return items;
        }

        newModdedItems = {}

        var keepList = hero.keepStats || [];
        var ignoreList = hero.ignoreStats || [];
        var replaceableList = hero.replaceableStats || [];

        const limitRolls = hero.limitRolls;
        const rollQuality = hero.rollQuality / 100;
        const grade = hero.modGrade
        const keepStatOptions = hero.keepStatOptions
        // 速度/暴击/攻击%/生命%默认开启，防御%默认关闭
        const skipSpeedConversion = hero.skipSpeedConversion !== false;
        const skipCritAndCdWhenBoth = hero.skipCritAndCdWhenBoth !== false;
        const skipAtkPercentToFlat = hero.skipAtkPercentToFlat !== false;
        const skipHpPercentToFlat = hero.skipHpPercentToFlat !== false;
        const skipDefPercentToFlat = hero.skipDefPercentToFlat === true;

        const newItems = []

        for (item of items) {
            item.modId = item.id;
            newModdedItems[item.id] = item;
            item.upgradeable = 0;
            newItems.push(item);

            const disableModsMask = item.disableModsMask || 0;

            const existingSubstats = item.substats.map(x => x.type);
            const hasCritChance = (item.main && item.main.type === 'CriticalHitChancePercent')
                || item.substats.some(x => x.type === 'CriticalHitChancePercent');
            const hasCritDamage = (item.main && item.main.type === 'CriticalHitDamagePercent')
                || item.substats.some(x => x.type === 'CriticalHitDamagePercent');
            const hasCritAndCritDamage = hasCritChance && hasCritDamage;
            var elegibleSubstats = item.substats.filter(x => (x.rolls <= limitRolls && replaceableList.includes(x.type))
                                                             || x.modified);

            if (item.enhance != 15) {
                continue;
            }

            const tempNewItems = []

            const alreadyModifiedStatTypeArr = item.substats.filter(x => x.modified).map(x => x.type)

            var moddedIndex = -1;
            for (var i = 0; i < item.substats.length; i++) {
                const substat = item.substats[i];

                if (substat.modified) {
                    moddedIndex = i;
                }
            }

            for (var i = 0; i < item.substats.length; i++) {
                const substat = item.substats[i];

                // 4 位掩码：bit0 = 第 1 条副属，bit1 = 第 2 条……
                // 被锁定的副属禁止换成其他属性，但仍允许同属性重摇
                const substatLocked = !!(disableModsMask & (1 << i));

                if (ignoreList.includes(substat.type)) {
                    continue;
                }

                if (moddedIndex > -1 && moddedIndex != i) {
                    continue;
                }


                if (!substat.modified && !replaceableList.includes(substat.type) && !keepList.includes(substat.type)) {
                    continue;
                }
                if (substat.rolls > limitRolls) {
                    continue;
                }

                for (replacementStat of keepList) {
                    // 被锁定的副属只允许同属性重摇，不允许变更为其他属性
                    if (substatLocked && replacementStat != substat.type) {
                        continue;
                    }

                    // 不转换速度：速度只能同属性重摇
                    if (skipSpeedConversion && substat.type === 'Speed' && replacementStat != substat.type) {
                        continue;
                    }

                    // 同时存在暴击和爆伤时，两者都不能转换为其他属性
                    if (skipCritAndCdWhenBoth && hasCritAndCritDamage
                        && (substat.type === 'CriticalHitChancePercent' || substat.type === 'CriticalHitDamagePercent')
                        && replacementStat != substat.type) {
                        continue;
                    }

                    // 百分比属性不转换为任意固定值属性（攻击/生命/防御）
                    if (skipAtkPercentToFlat && substat.type === 'AttackPercent' && ['Attack', 'Health', 'Defense'].includes(replacementStat)) {
                        continue;
                    }
                    if (skipHpPercentToFlat && substat.type === 'HealthPercent' && ['Attack', 'Health', 'Defense'].includes(replacementStat)) {
                        continue;
                    }
                    if (skipDefPercentToFlat && substat.type === 'DefensePercent' && ['Attack', 'Health', 'Defense'].includes(replacementStat)) {
                        continue;
                    }

                    if (replacementStat == item.main.type) {
                        continue;
                    }

                    if (item.gear == "Weapon" && replacementStat.includes("Defense")) {
                        continue;
                    }
                    if (item.gear == "Armor" && replacementStat.includes("Attack")) {
                        continue;
                    }

                    var substatPass = false;

                    if (substat.modified && substat.type == replacementStat) {
                        substatPass = true;
                    }

                    if (!existingSubstats.includes(replacementStat) || substat.type == replacementStat) {
                        substatPass = true;
                    }

                    if (!substatPass) {
                        continue;
                    }

                    if (ignoreList.includes(replacementStat)) {
                        continue;
                    }

                    if (keepList.includes(substat.type) && keepStatOptions == "neverReplace") {
                        continue;
                    }


                    const itemCopy = JSON.parse(JSON.stringify(item));
                    const substatCopy = itemCopy.substats[i];

                    substatCopy.originalType = substatCopy.type;
                    substatCopy.originalValue = substatCopy.value;
                    substatCopy.type = replacementStat;

                    const reforged = Reforge.isReforgeable(item) || item.level == 90 ? 'reforged' : 'unreforged';
                    const rollIndex = substat.rolls ? substat.rolls - 1 : 0;
                    const valueRange = Constants.modValues[reforged][grade][replacementStat][rollIndex];
                    const valueQuality = Math.round(valueRange[0] + (valueRange[1] - valueRange[0]) * rollQuality);

                    if (substat.type == replacementStat && substat.value >= valueQuality) {
                        continue;
                    }

                    itemCopy.augmentedStats[substatCopy.originalType] = 0;
                    itemCopy.augmentedStats[replacementStat] = valueQuality

                    itemCopy.reforgedStats[substatCopy.originalType] = 0;
                    itemCopy.reforgedStats[replacementStat] = valueQuality

                    substatCopy.value = valueQuality;
                    substatCopy.reforgedValue = valueQuality;
                    substatCopy.modified = true;

                    itemCopy.upgradeable = 1;

                    itemCopy.modId = uuidv4();
                    itemCopy.mod = {
                        originalType: substatCopy.originalType,
                        originalValue: substatCopy.originalValue,
                        type: substatCopy.type,
                        value: substatCopy.value,
                        index: i
                    }
                    newModdedItems[itemCopy.modId] = itemCopy;

                    newItems.push(itemCopy)
                }
            }

            // console.log(item);
            // console.log(tempNewItems);
            // newItems.push.apply(newItems, tempNewItems)
        }

        moddedItems = newModdedItems;

        return newItems;
    }
}