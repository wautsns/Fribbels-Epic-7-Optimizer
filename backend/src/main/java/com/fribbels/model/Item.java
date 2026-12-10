package com.fribbels.model;

import com.fribbels.enums.Gear;
import com.fribbels.enums.Material;
import com.fribbels.enums.Rank;
import com.fribbels.enums.Set;
import com.google.gson.Gson;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;
import lombok.experimental.Wither;

import java.util.List;

@Builder
@Getter
@Setter
@Wither
@AllArgsConstructor
@EqualsAndHashCode
public class Item {

    private Gear gear;
    private Rank rank;
    public Set set;

    private Integer enhance;
    public Integer level;

    private Stat main;
    private List<Stat> substats;
    private List<List<String>> op;
    private Boolean storage;
    private Mod mod;

    private String name;

    private AugmentedStats augmentedStats;
    private AugmentedStats reforgedStats;
    private Material material;
    private String mconfidence;

    public String id;
    public String modId;
    public String ingameId;
    public String ingameEquippedId;

    private String equippedById;
    private String equippedByName;
    private String heroName;

    private boolean locked;
    private boolean disableReforges;
    private int disableModsMask;
    // 优化器请求里由前端按 Reforge.isReforgeableNow 打标，仅表示“本次计算按重铸后的数值处理”。
    // 不写回物品库，只用于请求/结果行传递。
    private boolean predictReforge;
//    private boolean alreadyPredictedReforge;
    public int reforgeable;
    public int upgradeable;
    public int convertable;
    public int alreadyEquipped;
    public int priority;
    // 分数保留 2 位小数（原来是 int，小数位被取整丢掉了）
    private double wss;
    private double reforgedWss;
    // 百里最高分；null = 老数据未计算
    private Double baili;

    private String duplicateId;
    private String allowedMods;

    public float[] tempStatAccArr;

    public String toString() {
        return new Gson().toJson(this);
    }

    public int getHash() {
        final HashItem hashItem = new HashItem(gear, rank, set, 0, level, main, augmentedStats);
        return hashItem.hashCode();
    }
}
