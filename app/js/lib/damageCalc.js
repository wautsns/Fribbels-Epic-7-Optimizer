// 技能变体（option）类型：优先读显式字段 hitType，历史数据按名称关键字兜底
function getOptionHitType(option) {
    if (!option) return '';
    // 显式字段优先：空串表示明确「无类型」，不再按名称回退
    if (Array.isArray(option.hitTypes)) return option.hitTypes.filter(Boolean)[0] || '';
    if (typeof option.hitType === 'string') return option.hitType;
    const name = String(option.name || '');
    if (name.includes("heal")) return "heal";
    if (name.includes("barrier")) return "barrier";
    if (name.includes("crit")) return "crit";
    if (name.includes("crushing")) return "crushing";
    if (name.includes("normal")) return "normal";
    if (name.includes("miss")) return "miss";
    return "";
}

function getHitTypeMulti(option) {
    const hitType = getOptionHitType(option);
    if (hitType === "crushing") return 1.3; // 130%
    if (hitType === "normal") return 1;
    if (hitType === "miss") return 0.75; // 75%
    return 0; // 暴击 / 治疗 / 护盾 / 未设置
}

// SEC 槽通过 { skill, skillEffect } 定位 option，未选择时返回 null
function findSecOption(slot, heroData) {
    if (!slot || !slot.skill || !skillExists(heroData, slot.skill)) {
        return null;
    }
    const skillData = heroData.skills[slot.skill];
    if (!skillData || !Array.isArray(skillData.options)) {
        return null;
    }
    return skillData.options.find(x => x.name === slot.skillEffect) || null;
}

function skillExists(heroData, skill) {
    return !!(heroData && heroData.skills && heroData.skills[skill]);
}

function pickField(options, field) {
    return options.map(option => option ? (option[field] || 0) : 0);
}

module.exports = {
    getMultipliers: (hero, skillOptions) => {
        const heroData = HeroData.getHeroExtraInfo(hero.name);
        const selection = skillOptions || hero.skillOptions || {};
        // 槽顺序固定为 SEC1 / SEC2 / SEC3；未启用的槽 option 为 null
        const options = [selection.sec1, selection.sec2, selection.sec3]
            .map(slot => findSecOption(slot, heroData));

        return {
            // 英雄自身的伤害设置（技能效果数值计算里配置）
            rageSetBonus:               selection.rageSetBonus !== false,
            penetrationSetBonus:        selection.penetrationSetBonus !== false,
            targetDefense:              Number.isFinite(selection.targetDefense) ? selection.targetDefense : 1700,
            selfSpdScaling:             pickField(options, 'selfSpdScaling'),
            selfHpScaling:              pickField(options, 'selfHpScaling'),
            selfAtkScaling:             pickField(options, 'selfAtkScaling'),
            selfDefScaling:             pickField(options, 'selfDefScaling'),
            extraSelfHpScaling:         pickField(options, 'extraSelfHpScaling'),
            extraSelfAtkScaling:        pickField(options, 'extraSelfAtkScaling'),
            extraSelfDefScaling:        pickField(options, 'extraSelfDefScaling'),
            constantValue:              pickField(options, 'constantValue'),
            selfAtkConstantValue:       pickField(options, 'selfAtkConstantValue'),
            increasedValue:             pickField(options, 'increasedValue'),
            defDiffPen:                 pickField(options, 'defDiffPen'),
            defDiffPenMax:              pickField(options, 'defDiffPenMax'),
            atkDiffPen:                 pickField(options, 'atkDiffPen'),
            atkDiffPenMax:              pickField(options, 'atkDiffPenMax'),
            spdDiffPen:                 pickField(options, 'spdDiffPen'),
            spdDiffPenMax:              pickField(options, 'spdDiffPenMax'),
            penetration:                pickField(options, 'penetration'),
            atkIncrease:                pickField(options, 'atkIncrease'),
            cdmgIncrease:               pickField(options, 'cdmgIncrease'),
            cdmgToMax:                  options.map(option => option && option.cdmgToMax ? 1 : 0),
            rate:                       pickField(options, 'rate'),
            pow:                        pickField(options, 'pow'),
            // targets 为 null 时后端直接按 0 处理，等价于该槽未启用
            targets:                    options.map(option => option ? (option.targets == null ? 0 : option.targets) : null),
            crit:                       options.map(option => getOptionHitType(option) === "crit" ? 1 : 0),
            support:                    options.map(option => {
                const hitType = getOptionHitType(option);
                return hitType === "heal" || hitType === "barrier" ? 1 : 0;
            }),
            hitMulti:                   options.map(option => getHitTypeMulti(option)),
        };
    },
}
