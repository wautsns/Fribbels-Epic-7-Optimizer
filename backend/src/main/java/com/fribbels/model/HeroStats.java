package com.fribbels.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

import java.security.MessageDigest;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@ToString
public class HeroStats {

    public int atk;
    public int hp;
    public int def;
    public int cr;
    public int cd;
    public int eff;
    public int res;
    public int dac;
    public int spd;
    public int cp;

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
    public int conversions;
    public int eq;
    public int score;
    public int bs;
    public int priority;

    public BonusStats bonusStats;

    public int[] sets;

    public String id;
    public String name;
    public String property;
    public List<String> items;
    public List<String> modIds;
    public List<Mod> mods;
    // 每部位是否按“重铸后”计算。旧存档/旧结果没有该字段时为 null，按全部 false 处理。
    public List<Boolean> reforged;

    public String getBuildHash() {
        if (items == null || items.size() != 6) {
            return null;
        }

        try {
            final MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
            // 没有任何部位按重铸计算时追加空串，保证与旧存档（无 reforged 字段）的哈希一致
            final boolean hasReforged = reforged != null && reforged.stream().anyMatch(Boolean.TRUE::equals);
            final String combinedItems = String.join("", items)
                    + (hasReforged ? reforged.stream()
                            .map(String::valueOf)
                            .collect(Collectors.joining("")) : "")
                    + (mods == null ? "" : mods.stream()
                            .filter(Objects::nonNull)
                            .map(Mod::toString)
                            .collect(Collectors.joining("")));
            messageDigest.update(combinedItems.getBytes());
            final String stringHash = new String(messageDigest.digest());

            return stringHash;
        } catch (final Exception e) {
            e.printStackTrace();
            return null;
        }
    }
}
