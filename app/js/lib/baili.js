/*
 * 百里装备分（来源 aidocs/百里战力标准文档.xls）
 *
 * 规则：
 *  - 每个方向独立计算、互不排斥，一件装备可以同时命中多个方向；
 *  - 装等 = 只统计该方向「有效属性」范围内的副属性加权分（重铸后），向下取整；
 *  - 命中条件：套装在该方向的套装列表内，且该部位主属性在该部位的主属性列表内
 *    （武器 / 头盔 / 衣服不限主属性）；
 *  - 分段：[起始装等, 下一档起始装等)，分值 = 斜率 × 装等 + 截距，低于第一档记 0；
 *  - 一速按速度值分档（非鞋子）；速度层要求速度 ≥ 18（非鞋子）。
 *
 * 对外只暴露：每个方向的分数、最高分、最高分对应的方向。
 */

const ATK_PCT = 'AttackPercent';
const ATK = 'Attack';
const HP_PCT = 'HealthPercent';
const HP = 'Health';
const DEF_PCT = 'DefensePercent';
const DEF = 'Defense';
const SPD = 'Speed';
const CR = 'CriticalHitChancePercent';
const CD = 'CriticalHitDamagePercent';
const EFF = 'EffectivenessPercent';
const RES = 'EffectResistancePercent';

const HEALTH = 'HealthSet';
const DEFENSE = 'DefenseSet';
const SPEED = 'SpeedSet';
const CRIT = 'CriticalSet';
const HIT = 'HitSet';
const DESTRUCTION = 'DestructionSet';
const LIFESTEAL = 'LifestealSet';
const PROTECTION = 'ProtectionSet';
const COUNTER = 'CounterSet';
const RESIST = 'ResistSet';
const IMMUNITY = 'ImmunitySet';
const REVERSAL = 'ReversalSet';
const RIPOSTE = 'RiposteSet';
const WARFARE = 'WarfareSet';
const PURSUIT = 'PursuitSet';
const WEAKENING = 'WeakeningSet';
const FERVOR = 'FervorSet';
const PENETRATION = 'PenetrationSet';
const TORRENT = 'TorrentSet';
const INJURY = 'InjurySet';

// 方向与 i18n 文案 key（ui 里用 i18next.t(label)）
const DIRECTIONS = [
    { key: 'FirstSpeed', label: 'First Speed' },
    { key: 'Speed', label: 'Speed' },
    { key: 'Output', label: 'Output' },
    { key: 'CritOutput', label: 'Crit DPS' },
    { key: 'ResTank', label: 'Resist Tank' },
    { key: 'PureTank', label: 'Pure Tank' },
    { key: 'HitTank', label: 'Hit Tank' },
    { key: 'DualEffect', label: 'Dual Effect' },
    { key: 'HpDefBruiser', label: 'HP/DEF Bruiser' },
    { key: 'Bruiser', label: 'Bruiser' },
    { key: 'FlatBruiser', label: 'Flat Bruiser' },
    // 未来可期：只在其它 11 个方向全为 0 时才计分
    { key: 'Potential', label: 'Future Potential' },
];

// slots 里没有列出的部位 = 该方向不给这个部位计分
const CATEGORIES = [
    {
        key: 'Output',
        sets: [SPEED, DESTRUCTION, CRIT, PENETRATION, FERVOR, TORRENT, COUNTER, LIFESTEAL, IMMUNITY, RIPOSTE, WARFARE],
        stats: [ATK_PCT, ATK, CR, CD, SPD],
        slots: {
            Weapon: { tiers: [[70, 1.4, -97], [75, 2, -142], [78, 3, -220]] },
            Helmet: { tiers: [[70, 1.4, -97], [75, 2, -142], [78, 3, -220]] },
            Armor: { tiers: [[64, 1.4, -88.6], [69, 2, -130], [73, 3, -203]] },
            Necklace: { main: [CR, CD], tiers: [[66, 1.5, -98], [71, 2.5, -169], [74, 4, -280]] },
            Ring: { main: [ATK_PCT], tiers: [[66, 1.5, -98], [71, 2.5, -169], [74, 4, -280]] },
            Boots: { main: [SPD, ATK_PCT], tiers: [[65, 1.5, -95.5], [71, 2.5, -166.5], [74, 4, -277.5]] },
        },
    },
    {
        key: 'CritOutput',
        sets: [SPEED, DESTRUCTION, PENETRATION, FERVOR, TORRENT, IMMUNITY, RIPOSTE],
        stats: [ATK_PCT, ATK, CD, SPD],
        slots: {
            Weapon: { tiers: [[63, 1.5, -92.5], [68, 2.5, -160.5], [72, 5, -340.5]] },
            Helmet: { tiers: [[66, 1.5, -97], [71, 2.5, -168], [75, 5, -355.5]] },
            // 衣服：原表写「不给额外计算」→ 不参与
            Necklace: { main: [CD], tiers: [[59, 2, -115.5], [63, 3, -178.5], [66, 5, -310.5]] },
            Ring: { main: [ATK_PCT], tiers: [[59, 2, -115.5], [63, 3, -178.5], [66, 5, -310.5]] },
            Boots: { main: [SPD, ATK_PCT], tiers: [[59, 2, -115.5], [63, 3, -178.5], [66, 5, -310.5]] },
        },
    },
    {
        key: 'ResTank',
        sets: [SPEED, HEALTH, DEFENSE, RESIST, PROTECTION, COUNTER, IMMUNITY, REVERSAL, WARFARE, PURSUIT],
        stats: [HP_PCT, HP, DEF_PCT, DEF, SPD, RES],
        slots: {
            Weapon: { tiers: [[64, 1.5, -95], [70, 2, -130], [74, 3, -204]] },
            Helmet: { tiers: [[70, 1.5, -104], [76, 2, -142], [79, 3, -221]] },
            Armor: { tiers: [[70, 1.5, -104], [76, 2, -142], [79, 3, -221]] },
            Necklace: { main: [HP_PCT, DEF_PCT], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
            Ring: { main: [HP_PCT, DEF_PCT, RES], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
            Boots: { main: [HP_PCT, DEF_PCT, SPD], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
        },
    },
    {
        key: 'PureTank',
        sets: [SPEED, HEALTH, DEFENSE, PROTECTION, IMMUNITY, REVERSAL, WARFARE],
        stats: [HP_PCT, HP, DEF_PCT, DEF, SPD],
        slots: {
            // 原表「不单独计算，同抗坦」
            Weapon: { tiers: [[64, 1.5, -95], [70, 2, -130], [74, 3, -204]] },
            Helmet: { tiers: [[63, 1.8, -112.4], [68, 2, -126], [74, 3.5, -237]] },
            Armor: { tiers: [[63, 1.8, -112.4], [68, 2, -126], [74, 3.5, -237]] },
            Necklace: { main: [HP_PCT], tiers: [[58, 1.5, -85], [64, 3, -181], [70, 5, -321]] },
            Ring: { main: [HP_PCT], tiers: [[58, 1.5, -85], [64, 2.5, -149], [68, 5, -319]] },
            Boots: { main: [HP_PCT, SPD], tiers: [[58, 1.5, -85], [64, 2.5, -149], [68, 5, -319]] },
        },
    },
    {
        key: 'HitTank',
        sets: [SPEED, HEALTH, DEFENSE, HIT, IMMUNITY, PURSUIT, WEAKENING],
        stats: [HP_PCT, HP, DEF_PCT, DEF, SPD, EFF],
        slots: {
            Weapon: { tiers: [[64, 1.5, -95], [70, 2, -130], [74, 3, -204]] },
            Helmet: { tiers: [[70, 1.5, -104], [76, 2, -142], [79, 3, -221]] },
            Armor: { tiers: [[70, 1.5, -104], [76, 2, -142], [79, 3, -221]] },
            Necklace: { main: [HP_PCT, DEF_PCT], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
            Ring: { main: [HP_PCT, DEF_PCT, EFF], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
            Boots: { main: [SPD], tiers: [[64, 1.5, -94], [70, 2, -129], [74, 3, -203]] },
        },
    },
    {
        key: 'DualEffect',
        sets: [SPEED, HEALTH, DEFENSE, HIT, RESIST, COUNTER, IMMUNITY],
        stats: [SPD, HP_PCT, DEF_PCT, DEF, RES, EFF, ATK_PCT],
        // 原表附加条件：主属性/套装/副属性 需要包含至少一条命中或抵抗；
        // 只有「命中 + 抵抗 + 攻击%」三者同时出现在副属性里时才排除
        extraCheck: (item, substats) => {
            const types = substats.map((s) => s.type);
            const mainType = item.main && item.main.type;
            const hasEff = types.includes(EFF) || mainType === EFF || item.set === HIT;
            const hasRes = types.includes(RES) || mainType === RES || item.set === RESIST;
            if (!hasEff && !hasRes) return false;

            const subHasEff = types.includes(EFF);
            const subHasRes = types.includes(RES);
            const subHasAtkPct = types.includes(ATK_PCT);
            return !(subHasEff && subHasRes && subHasAtkPct);
        },
        slots: {
            Weapon: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Helmet: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Armor: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Necklace: { main: [HP_PCT, DEF_PCT, ATK_PCT], tiers: [[72, 1, -71], [75, 2, -146]] },
            Ring: { main: [HP_PCT, DEF_PCT, ATK_PCT, RES, EFF], tiers: [[72, 1, -71], [75, 2, -146]] },
            Boots: { main: [SPD], tiers: [[72, 1, -71], [75, 2, -146]] },
        },
    },
    {
        key: 'HpDefBruiser',
        sets: [HEALTH, DEFENSE, SPEED, DESTRUCTION, COUNTER, INJURY, IMMUNITY, PENETRATION, PURSUIT, FERVOR],
        stats: [CR, CD, SPD, HP_PCT, DEF_PCT, DEF],
        slots: {
            Weapon: { tiers: [[71, 1, -70], [74, 2, -144], [77, 3, -221]] },
            Helmet: { tiers: [[71, 1, -70], [74, 2, -144], [77, 3, -221]] },
            Armor: { tiers: [[71, 1, -70], [74, 2, -144], [77, 3, -221]] },
            Necklace: { main: [CR, CD], tiers: [[68, 1, -67], [74, 2, -141], [77, 4, -295]] },
            Ring: { main: [HP_PCT, DEF_PCT], tiers: [[68, 1, -67], [74, 2, -141], [77, 4, -295]] },
            Boots: { main: [SPD], tiers: [[68, 1, -67], [74, 2, -141], [77, 4, -295]] },
        },
    },
    {
        key: 'Bruiser',
        sets: [HEALTH, DEFENSE, SPEED, CRIT, DESTRUCTION, COUNTER, INJURY, LIFESTEAL, IMMUNITY, PENETRATION, RIPOSTE],
        stats: [ATK_PCT, CR, CD, SPD, HP_PCT, DEF_PCT, DEF],
        slots: {
            Weapon: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Helmet: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Armor: { tiers: [[72, 1, -71], [75, 2, -146]] },
            Necklace: { main: [CR, CD], tiers: [[72, 1, -71], [75, 2, -146]] },
            Ring: { main: [HP_PCT, DEF_PCT, ATK_PCT], tiers: [[72, 1, -71], [75, 2, -146]] },
            Boots: { main: [SPD], tiers: [[72, 1, -71], [75, 2, -146]] },
        },
    },
    {
        key: 'FlatBruiser',
        sets: [HEALTH, DEFENSE, SPEED, COUNTER, IMMUNITY, WARFARE, PURSUIT],
        stats: [ATK_PCT, ATK, SPD, HP_PCT, HP, DEF_PCT, DEF],
        slots: {
            Weapon: { tiers: [[65, 1.5, -95], [70, 2, -130], [74, 3, -204]] },
            Helmet: { tiers: [[71, 1.5, -104], [76, 2, -142], [79, 3, -221]] },
            Armor: { tiers: [[65, 1.5, -95], [70, 2, -130], [74, 3, -204]] },
            Necklace: { main: [DEF_PCT, HP_PCT, ATK_PCT], tiers: [[67, 1.5, -98], [71, 2.5, -169], [74, 4, -280]] },
            Ring: { main: [HP_PCT, DEF_PCT, ATK_PCT], tiers: [[67, 1.5, -98], [71, 2.5, -169], [74, 4, -280]] },
            Boots: { main: [SPD], tiers: [[67, 1.5, -98], [71, 2.5, -169], [74, 4, -280]] },
        },
    },
];

// 一速：按速度值分档，不分套装，鞋子恒为 0
const FIRST_SPEED_TIERS = [[22, 5, -105], [25, 10, -225], [27, 20, -490]];

// 速度（速度套）：要求速度 >= 18，档位看装等
const SPEED_SET_TIERS = [[68, 2, -134], [73, 3, -207], [78, 4, -285]];

// 速度（其余 9 套）：要求速度 >= 18
const SPEED_OTHER_SETS = [CRIT, HEALTH, DEFENSE, IMMUNITY, PENETRATION, TORRENT, HIT, RESIST, FERVOR];
const SPEED_OTHER_TIERS = [[70, 0.8, -54], [75, 1, -69]];

// 未来可期：装等 >= 75 时，2/3 × (装等 − 73.5)；装等按全部副属性计算
const POTENTIAL_TIERS = [[75, 2 / 3, -49]];

const SPEED_MIN_FOR_LAYER = 18;

// 副属性权重 = 程序里「分数」那一列（reforgedWss）的权重
const SUBSTAT_WEIGHTS = {
    [ATK_PCT]: 1,
    [DEF_PCT]: 1,
    [HP_PCT]: 1,
    [EFF]: 1,
    [RES]: 1,
    [SPD]: 8 / 4,
    [CD]: 1.125,
    [CR]: 1.5,
    [ATK]: 3.46 / 39,
    [DEF]: 4.99 / 31,
    [HP]: 3.09 / 174,
};

const ALL_STAT_TYPES = Object.keys(SUBSTAT_WEIGHTS);

function realSubstats(item) {
    return (item.substats || []).filter((s) => s && s.type && s.type !== 'None');
}

function weightedScore(item, statTypes) {
    const stats = item.reforgedStats || item.augmentedStats;
    if (stats) {
        let total = 0;
        for (const type of statTypes) {
            const value = Number(stats[type]);
            if (Number.isFinite(value)) {
                total += value * (SUBSTAT_WEIGHTS[type] || 0);
            }
        }
        return total;
    }

    let total = 0;
    for (const substat of realSubstats(item)) {
        if (!statTypes.includes(substat.type)) continue;
        const weight = SUBSTAT_WEIGHTS[substat.type] || 0;
        if (!weight) continue;
        const raw = substat.reforgedValue != null ? substat.reforgedValue : substat.value;
        total += (Number(raw) || 0) * weight;
    }
    return total;
}

function levelFor(item, statTypes) {
    return Math.floor(weightedScore(item, statTypes || ALL_STAT_TYPES));
}

function evalTiers(tiers, value) {
    if (!tiers) return 0;
    for (let i = 0; i < tiers.length; i++) {
        const [from, mul, add] = tiers[i];
        const to = i + 1 < tiers.length ? tiers[i + 1][0] : Infinity;
        if (value >= from && value < to) {
            return Math.round((mul * value + add) * 100) / 100;
        }
    }
    return 0;
}

function speedSubstatValue(item) {
    const stats = item.reforgedStats || item.augmentedStats;
    if (stats && Number.isFinite(Number(stats[SPD]))) {
        return Number(stats[SPD]);
    }
    const substat = realSubstats(item).find((s) => s.type === SPD);
    if (!substat) return null;
    const raw = substat.reforgedValue != null ? substat.reforgedValue : substat.value;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
}

function matchesCategory(category, item, substats) {
    if (!category || !category.sets.includes(item.set)) return false;

    const slotDef = category.slots[item.gear];
    if (!slotDef) return false;

    if (slotDef.main && !slotDef.main.includes(item.main && item.main.type)) return false;

    return !category.extraCheck || category.extraCheck(item, substats);
}

function categoryLevel(category, item) {
    return levelFor(item, category.stats);
}

function scoreCategory(category, item, substats) {
    if (!matchesCategory(category, item, substats)) return 0;
    return evalTiers(category.slots[item.gear].tiers, categoryLevel(category, item));
}

/*
 * 速度层的装等：把「速度」额外计入有效属性后，取该装备能归入的 9 个方向里最高的那个装等。
 * 一个方向都归不进（套装/主属性不匹配）就返回 -1 —— 对应原表那句
 * 「若只有速度词条，无法归入后面 9 种中任意一种，则不计分」。
 */
function speedLayerLevel(item) {
    const substats = realSubstats(item);
    let best = -1;

    for (const category of CATEGORIES) {
        if (!matchesCategory(category, item, substats)) continue;
        const statTypes = category.stats.includes(SPD) ? category.stats : category.stats.concat([SPD]);
        const level = Math.floor(weightedScore(item, statTypes));
        if (level > best) best = level;
    }

    return best;
}

function scoreFirstSpeed(item) {
    if (item.gear === 'Boots') return 0;
    const speed = speedSubstatValue(item);
    if (speed === null) return 0;
    return evalTiers(FIRST_SPEED_TIERS, Math.floor(speed));
}

function scoreSpeedLayer(item) {
    if (item.gear === 'Boots') return 0;
    const speed = speedSubstatValue(item);
    if (speed === null || speed < SPEED_MIN_FOR_LAYER) return 0;

    if (item.set !== SPEED && !SPEED_OTHER_SETS.includes(item.set)) return 0;

    const level = speedLayerLevel(item);
    if (level < 0) return 0;

    return item.set === SPEED
        ? evalTiers(SPEED_SET_TIERS, level)
        : evalTiers(SPEED_OTHER_TIERS, level);
}

// 返回 12 个方向的分数（0 = 不适用 / 未达第一档）
function scorePotential(item) {
    // 有效属性 = 全部副属性
    return evalTiers(POTENTIAL_TIERS, levelFor(item, ALL_STAT_TYPES));
}

function scoreItem(item) {
    const result = {};
    DIRECTIONS.forEach((d) => { result[d.key] = 0; });
    if (!item) return result;

    const substats = realSubstats(item);

    for (const category of CATEGORIES) {
        result[category.key] = scoreCategory(category, item, substats);
    }

    result.FirstSpeed = scoreFirstSpeed(item);
    result.Speed = scoreSpeedLayer(item);

    // 未来可期只在其它方向全为 0 时才计分
    const others = DIRECTIONS
        .filter((d) => d.key !== 'Potential')
        .map((d) => result[d.key]);
    result.Potential = others.some((score) => score > 0) ? 0 : scorePotential(item);

    return result;
}

// 取最高分（并列时取 DIRECTION 顺序靠前的）
function getBest(profile) {
    let bestKey = null;
    let bestValue = 0;
    for (const direction of DIRECTIONS) {
        const value = profile[direction.key] || 0;
        if (value > bestValue) {
            bestValue = value;
            bestKey = direction.key;
        }
    }
    return { key: bestKey, value: bestValue };
}

// 计算并写入 item.baili（最高分）；老数据不调用这里，因此保持 null
function apply(items) {
    if (!items) return;
    for (const item of items) {
        if (!item) continue;
        const best = getBest(scoreItem(item));
        item.baili = best.value;
    }
}

module.exports = {
    DIRECTIONS,
    SUBSTAT_WEIGHTS,
    scoreItem,
    getBest,
    apply,
};
