package com.fribbels.model;

import com.fribbels.enums.Gear;
import com.fribbels.enums.StatType;
import com.fribbels.request.BonusStatsRequest;
import com.fribbels.request.ModStatsRequest;
import com.fribbels.request.OptimizationRequest;
import com.fribbels.request.SkillOptionsRequest;
import lombok.*;
import lombok.experimental.Wither;
import org.apache.commons.lang3.StringUtils;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

@Getter
@Setter
@Wither
@Builder
@AllArgsConstructor
@ToString
public class Hero {

    public int atk;
    public int hp;
    public int def;
    public int cr;
    public int cd;
    public int eff;
    public int res;
    public int dac;
    public int spd;

    public int ehp;
    public int hpps;
    public int ehpps;
    public int dmg;
    public int dmgps;
    public int mcdmg;
    public int mcdmgps;
    public int dmgh;
    public int dmgd;

    public int sec1;
    public int sec2;
    public int sec3;

    public int upgrades;
    public int score;
    public int bs;
    public int priority;
    public int conversions;

    private String id;
    public String name;
    private int index;
    private int rarity;
    private String attribute;
    private String role;

    public int bonusAtk;
    public int bonusDef;
    public int bonusHp;
    public float bonusAtkPercent;
    public float bonusDefPercent;
    public float bonusHpPercent;
    public int bonusSpeed;
    public float bonusCr;
    public float bonusCd;
    public float bonusEff;
    public float bonusRes;

    public float aeiAtk;
    public float aeiDef;
    public float aeiHp;
    public float aeiAtkPercent;
    public float aeiDefPercent;
    public float aeiHpPercent;
    public int aeiSpeed;
    public float aeiCr;
    public float aeiCd;
    public float aeiEff;
    public float aeiRes;

    public float finalAtkMultiplier;
    public float finalDefMultiplier;
    public float finalHpMultiplier;

    public float artifactAttack;
    public float artifactHealth;
    public float artifactDefense;

    public String artifactName;
    public String artifactLevel;
    public String imprintNumber;
    public String eeNumber;

    private int bonusMaxAtkPercent;
    private int bonusMaxDefPercent;
    private int bonusMaxHpPercent;

    private String modGrade;
    private String keepStatOptions;
    private Boolean skipSpeedConversion;
    private Boolean skipCritAndCdWhenBoth;
    private Boolean skipAtkPercentToFlat;
    private Boolean skipHpPercentToFlat;
    private Boolean skipDefPercentToFlat;
    private Float rollQuality;
    private Integer limitRolls;
    private List<StatType> keepStats;
    private List<StatType> ignoreStats;
    private List<StatType> replaceableStats;

    private int[] sets;
    private int cp;

    private Map<Gear, Item> equipment;

    private List<HeroStats> builds;

    private OptimizationRequest optimizationRequest;

    private HeroSkillOptions skillOptions;
    private DamageMultipliers damageMultipliers;
    private HeroSkills skills;

    public DamageMultipliers getDamageMultipliers() {
        if (damageMultipliers != null) {
            return damageMultipliers;
        }
        if (skills == null || skills.S1 == null || skills.S1.length == 0 || skills.S1[0].name == null) {
            skills = HeroSkills.builder()
                    .S1(emptySkillData())
                    .S2(emptySkillData())
                    .S3(emptySkillData())
                    .build();
        }
        // SEC1/2/3 是三个独立的技能效果计算槽：任意技能（S1/S2/S3）的任意 option 都可以放进任意槽。
        // 未选择的槽把 targets 置空，StatCalculator 会直接返回 0。
        final SkillData[] sec = new SkillData[]{
                resolveSecOption(skillOptions == null ? null : skillOptions.getSec1()),
                resolveSecOption(skillOptions == null ? null : skillOptions.getSec2()),
                resolveSecOption(skillOptions == null ? null : skillOptions.getSec3()),
        };
        return DamageMultipliers.builder()
                .rate(secFloats(sec, d -> d.rate))
                .pow(secFloats(sec, d -> d.pow))
                .targets(secTargets(sec))
                .selfHpScaling(secFloats(sec, d -> d.selfHpScaling))
                .selfAtkScaling(secFloats(sec, d -> d.selfAtkScaling))
                .selfDefScaling(secFloats(sec, d -> d.selfDefScaling))
                .selfSpdScaling(secFloats(sec, d -> d.selfSpdScaling))
                .increasedValue(secFloats(sec, d -> d.increasedValue))
                .extraSelfHpScaling(secFloats(sec, d -> d.extraSelfHpScaling))
                .extraSelfDefScaling(secFloats(sec, d -> d.extraSelfDefScaling))
                .extraSelfAtkScaling(secFloats(sec, d -> d.extraSelfAtkScaling))
                .cdmgIncrease(secFloats(sec, d -> d.cdmgIncrease))
                .cdmgToMax(new Float[]{cdmgToMax(sec[0]), cdmgToMax(sec[1]), cdmgToMax(sec[2])})
            .rageSetBonus(skillOptions == null || skillOptions.rageSetBonus == null || skillOptions.rageSetBonus)
            .penetrationSetBonus(skillOptions == null || skillOptions.penetrationSetBonus == null || skillOptions.penetrationSetBonus)
            .targetDefense(skillOptions == null || skillOptions.targetDefense == null ? 1700 : skillOptions.targetDefense)
                .penetration(secFloats(sec, d -> d.penetration))
                .hitMulti(new Float[]{calculateHitMulti(0, sec[0]), calculateHitMulti(1, sec[1]), calculateHitMulti(2, sec[2])})
                .support(new Float[]{calculateSupport(0, sec[0]), calculateSupport(1, sec[1]), calculateSupport(2, sec[2])})
                .crit(new Float[]{calculateCrit(0, sec[0]), calculateCrit(1, sec[1]), calculateCrit(2, sec[2])})
                .build();
    }

    private SkillData[] emptySkillData() {
        return new SkillData[]{SkillData.builder().build(), SkillData.builder().build(), SkillData.builder().build()};
    }

    // 槽里存的是 { skill: 'S2', skillEffect: 'S2 heal' }，skill 只用来定位 option 所在技能
    private SkillData resolveSecOption(final SingleSkillOptions sec) {
        if (sec == null || StringUtils.isBlank(sec.skill) || StringUtils.isBlank(sec.skillEffect)) {
            return null;
        }
        final SkillData[] options;
        switch (sec.skill) {
            case "S1":
                options = skills.S1;
                break;
            case "S2":
                options = skills.S2;
                break;
            case "S3":
                options = skills.S3;
                break;
            default:
                return null;
        }
        if (options == null) {
            return null;
        }
        return Arrays.stream(options).filter(x -> StringUtils.equals(x.name, sec.skillEffect)).findFirst().orElse(null);
    }

    private Float[] secFloats(final SkillData[] sec, final Function<SkillData, Float> getter) {
        return new Float[]{
                sec[0] == null ? 0f : getter.apply(sec[0]),
                sec[1] == null ? 0f : getter.apply(sec[1]),
                sec[2] == null ? 0f : getter.apply(sec[2]),
        };
    }

    private Integer[] secTargets(final SkillData[] sec) {
        return new Integer[]{
                sec[0] == null ? null : sec[0].targets,
                sec[1] == null ? null : sec[1].targets,
                sec[2] == null ? null : sec[2].targets,
        };
    }

    private Float cdmgToMax(final SkillData skillData) {
        return skillData != null && Boolean.TRUE.equals(skillData.cdmgToMax) ? 1f : 0f;
    }

    // 技能变体类型：优先读 hitType 字段，历史数据按 option 名称关键字兜底
    private String getHitType(final SkillData skillData) {
        if (skillData == null) {
            return "";
        }
        if (skillData.hitType != null) {
            return skillData.hitType;
        }
        final String name = StringUtils.defaultString(skillData.name);
        if (StringUtils.contains(name, "heal")) return "heal";
        if (StringUtils.contains(name, "barrier")) return "barrier";
        if (StringUtils.contains(name, "crit")) return "crit";
        if (StringUtils.contains(name, "crushing")) return "crushing";
        if (StringUtils.contains(name, "normal")) return "normal";
        if (StringUtils.contains(name, "miss")) return "miss";
        return "";
    }

    private float calculateSupport(final int skill, final SkillData skillData) {
        final String hitType = getHitType(skillData);
        if (StringUtils.equals(hitType, "heal") || StringUtils.equals(hitType, "barrier")) {
            return 1f;
        }
        return 0f;
    }

    private float calculateCrit(final int skill, final SkillData skillData) {
        if (StringUtils.equals(getHitType(skillData), "crit")) {
            return 1f;
        }
        return 0f;
    }

    private Float calculateHitMulti(final int skill, final SkillData skillData) {
        final String hitType = getHitType(skillData);
        if (StringUtils.equals(hitType, "crushing")) {
            return 1.3f;
        }
        if (StringUtils.equals(hitType, "normal")) {
            return 1f;
        }
        if (StringUtils.equals(hitType, "miss")) {
            return 0.75f;
        }
        return 0f;
    }

    public Item switchItem(final Item item) {
        final Gear gear = item.getGear();
        final Item previousItem = addToEquipment(gear, item);

        return previousItem;
    }

    private Item addToEquipment(final Gear gear, final Item item) {
        if (equipment == null) {
            equipment = new HashMap<>();
        }

        return equipment.put(gear, item);
    }

    public void setModStats(final ModStatsRequest modStatsRequest) {
        this.modGrade = modStatsRequest.getModGrade();
        this.keepStatOptions = modStatsRequest.getKeepStatOptions();
        this.skipSpeedConversion = modStatsRequest.getSkipSpeedConversion();
        this.skipCritAndCdWhenBoth = modStatsRequest.getSkipCritAndCdWhenBoth();
        this.skipAtkPercentToFlat = modStatsRequest.getSkipAtkPercentToFlat();
        this.skipHpPercentToFlat = modStatsRequest.getSkipHpPercentToFlat();
        this.skipDefPercentToFlat = modStatsRequest.getSkipDefPercentToFlat();
        this.rollQuality = modStatsRequest.getRollQuality();
        this.limitRolls = modStatsRequest.getLimitRolls();
        this.keepStats = modStatsRequest.getKeepStats();
        this.ignoreStats = modStatsRequest.getIgnoreStats();
        this.replaceableStats = modStatsRequest.getReplaceableStats();
    }

    public void setBonusStats(final BonusStatsRequest bonusStats) {
        this.bonusAtk = bonusStats.getAtk();
        this.bonusDef = bonusStats.getDef();
        this.bonusHp = bonusStats.getHp();
        this.bonusAtkPercent = bonusStats.getAtkPercent();
        this.bonusDefPercent = bonusStats.getDefPercent();
        this.bonusHpPercent = bonusStats.getHpPercent();
        this.bonusSpeed = bonusStats.getSpeed();
        this.bonusCr = bonusStats.getCr();
        this.bonusCd = bonusStats.getCd();
        this.bonusEff = bonusStats.getEff();
        this.bonusRes = bonusStats.getRes();

        this.aeiAtk = bonusStats.getAeiAtk();
        this.aeiDef = bonusStats.getAeiDef();
        this.aeiHp = bonusStats.getAeiHp();
        this.aeiAtkPercent = bonusStats.getAeiAtkPercent();
        this.aeiDefPercent = bonusStats.getAeiDefPercent();
        this.aeiHpPercent = bonusStats.getAeiHpPercent();
        this.aeiSpeed = bonusStats.getAeiSpeed();
        this.aeiCr = bonusStats.getAeiCr();
        this.aeiCd = bonusStats.getAeiCd();
        this.aeiEff = bonusStats.getAeiEff();
        this.aeiRes = bonusStats.getAeiRes();

        this.finalAtkMultiplier = bonusStats.getFinalAtkMultiplier();
        this.finalDefMultiplier = bonusStats.getFinalDefMultiplier();
        this.finalHpMultiplier = bonusStats.getFinalHpMultiplier();

        this.artifactAttack = bonusStats.getArtifactAttack();
        this.artifactHealth = bonusStats.getArtifactHealth();
        this.artifactDefense = bonusStats.getArtifactDefense();

        this.artifactName = bonusStats.getArtifactName();
        this.artifactLevel = bonusStats.getArtifactLevel();
        this.imprintNumber = bonusStats.getImprintNumber();
        this.eeNumber = bonusStats.getEeNumber();
    }

    public void setSkillOptions(final SkillOptionsRequest request) {
        this.skillOptions = request.getSkillOptions();
        // 技能效果变了，之前缓存的伤害倍率作废
        this.damageMultipliers = null;
    }

    public Map<Gear, Item> getEquipment() {
        if (equipment == null) {
            equipment = new HashMap<>();
        }

        return equipment;
    }

    public void setStats(final HeroStats heroStats) {
        this.atk = heroStats.getAtk();
        this.hp = heroStats.getHp();
        this.def = heroStats.getDef();
        this.cr = heroStats.getCr();
        this.cd = heroStats.getCd();
        this.eff = heroStats.getEff();
        this.res = heroStats.getRes();
        this.dac = heroStats.getDac();
        this.spd = heroStats.getSpd();

        this.cp = heroStats.getCp();
        this.sets = heroStats.getSets();

        this.ehp = heroStats.getEhp();
        this.ehpps = heroStats.getEhpps();
        this.hpps = heroStats.getHpps();
        this.dmg = heroStats.getDmg();
        this.dmgps = heroStats.getDmgps();
        this.mcdmg = heroStats.getMcdmg();
        this.mcdmgps = heroStats.getMcdmgps();
        this.dmgh = heroStats.getDmgh();
        this.dmgd = heroStats.getDmgd();

        this.sec1 = heroStats.getSec1();
        this.sec2 = heroStats.getSec2();
        this.sec3 = heroStats.getSec3();

        this.upgrades = heroStats.getUpgrades();
        this.score = heroStats.getScore();
        this.bs = heroStats.getBs();
        this.priority = heroStats.getPriority();
        this.conversions = heroStats.getConversions();
    }
}
