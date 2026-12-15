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
public class HeroSkillOptions {

    public SingleSkillOptions sec1;
    public SingleSkillOptions sec2;
    public SingleSkillOptions sec3;
    // 英雄自身的伤害设置：愤怒套加成、穿透套、目标防御（未配置时：两套都考虑，目标防御 1700）
    public Boolean rageSetBonus;
    public Boolean penetrationSetBonus;
    public Integer targetDefense;
}
