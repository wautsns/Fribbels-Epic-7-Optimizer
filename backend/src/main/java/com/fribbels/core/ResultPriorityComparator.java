package com.fribbels.core;

import com.fribbels.model.HeroStats;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Orders builds the same way the optimizer orders its results.
 *
 * <p>Fields from the hero's configured result priority are compared first:
 * preferred fields descending, disliked fields ascending. When all configured
 * fields are equal, the priority, build score, score and damage fields remain
 * deterministic fallbacks.</p>
 *
 * <p>The comparator is best-first: {@code compare(left, right) < 0} means
 * {@code left} should be listed before {@code right}.</p>
 */
public class ResultPriorityComparator implements Comparator<HeroStats> {

    private final List<String> orderedFields;
    private final List<String> dislikedFields;

    public ResultPriorityComparator(final List<String> orderedFields, final List<String> dislikedFields) {
        this.orderedFields = orderedFields == null
                ? Collections.emptyList()
                : new ArrayList<>(orderedFields);
        this.dislikedFields = dislikedFields == null
                ? Collections.emptyList()
                : new ArrayList<>(dislikedFields);
    }

    public List<String> getOrderedFields() {
        return orderedFields;
    }

    @Override
    public int compare(final HeroStats left, final HeroStats right) {
        final int decided = compareDecided(left, right);
        if (decided != 0) {
            return decided;
        }

        // 最终兜底：装备 id 列表字典序（保证 PriorityQueue 里相等元素稳定排序）
        return compareItems(left, right);
    }

    /**
     * Same as {@link #compare} but only looks at the ranking fields, never at the item lists.
     * Returns 0 when the stats cannot decide the order, so a caller that gets a non-zero result
     * knows the same answer {@link #compare} would give without the item lists being present.
     */
    public int compareDecided(final HeroStats left, final HeroStats right) {
        for (final String field : orderedFields) {
            final int comparison = dislikedFields.contains(field)
                    ? Integer.compare(valueOf(right, field), valueOf(left, field))
                    : Integer.compare(valueOf(left, field), valueOf(right, field));
            if (comparison != 0) {
                return -comparison;
            }
        }

        int comparison = Integer.compare(left.getPriority(), right.getPriority());
        if (comparison != 0) {
            return -comparison;
        }

        comparison = Integer.compare(left.getBs(), right.getBs());
        if (comparison != 0) {
            return -comparison;
        }

        comparison = Integer.compare(left.getScore(), right.getScore());
        if (comparison != 0) {
            return -comparison;
        }

        comparison = Integer.compare(left.getDmg(), right.getDmg());
        if (comparison != 0) {
            return -comparison;
        }

        return 0;
    }

    private static int compareItems(final HeroStats left, final HeroStats right) {
        final List<String> leftItems = left.getItems();
        final List<String> rightItems = right.getItems();
        if (leftItems == null && rightItems == null) return 0;
        if (leftItems == null) return 1;
        if (rightItems == null) return -1;

        final int size = Math.min(leftItems.size(), rightItems.size());
        for (int i = 0; i < size; i++) {
            final String a = leftItems.get(i);
            final String b = rightItems.get(i);
            if (a == null && b == null) continue;
            if (a == null) return 1;
            if (b == null) return -1;
            // 与主 compare 的 "值大优先" 方向一致：字典序大的装备 id 优先
            final int c = a.compareTo(b);
            if (c != 0) return -c;
        }
        return -Integer.compare(leftItems.size(), rightItems.size());
    }

    /**
     * Maps a result priority field name to the matching build stat.
     *
     * @param stats build to read the stat from
     * @param field result priority field name
     * @return stat value, or 0 for unknown fields
     */
    public static int valueOf(final HeroStats stats, final String field) {
        switch (field) {
            case "atk": return stats.getAtk();
            case "def": return stats.getDef();
            case "hp": return stats.getHp();
            case "spd": return stats.getSpd();
            case "cr": return stats.getCr();
            case "cd": return stats.getCd();
            case "eff": return stats.getEff();
            case "res": return stats.getRes();
            case "ehp": return stats.getEhp();
            case "dmg": return stats.getDmg();
            case "mcdmg": return stats.getMcdmg();
            case "dmgh": return stats.getDmgh();
            case "dmgd": return stats.getDmgd();
            case "sec1": return stats.getSec1();
            case "sec2": return stats.getSec2();
            case "sec3": return stats.getSec3();
            case "score": return stats.getScore();
            case "bs": return stats.getBs();
            case "priority": return stats.getPriority();
            default: return 0;
        }
    }
}
