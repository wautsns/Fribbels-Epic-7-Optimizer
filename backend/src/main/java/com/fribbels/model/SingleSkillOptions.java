package com.fribbels.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString
public class SingleSkillOptions {

    public Float attackImprintPercent;
    public Float attackIncreasePercent;
    public Float damageIncreasePercent;
    public Boolean elementalAdvantageEnabled;
    public Boolean decreasedAttackBuffEnabled;
    public Boolean attackBuffEnabled;
    public Boolean greaterAttackBuffEnabled;
    public Boolean critDamageBuffEnabled;
    public Boolean vigorAttackBuffEnabled;

    // 该效果所属的真实技能（S1/S2/S3），仅用于定位 SkillData，不表示槽位绑定
    public String skill;
    public String skillEffect;
    public Boolean applyToAllSkills;

    public Integer targetDefense;
    public Float targetDefenseIncreasePercent;
    public Float targetDamageReductionPercent;
    public Float targetDamageTransferPercent;
    public Boolean targetDefenseBuffEnabled;
    public Boolean targetVigorDefenseBuffEnabled;
    public Boolean targetDefenseBreakBuffEnabled;
    public Boolean targetTargetBuffEnabled;
}
