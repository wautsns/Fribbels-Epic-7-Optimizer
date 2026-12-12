package com.fribbels.gpu;

import com.aparapi.Kernel;
import com.fribbels.model.Hero;
import com.fribbels.model.HeroStats;
import com.fribbels.request.OptimizationRequest;
import lombok.Setter;

@Setter
public class GpuOptimizerKernel extends Kernel {

    @Constant final float[] flattenedWeaponAccs;
    @Constant final float[] flattenedHelmetAccs;
    @Constant final float[] flattenedArmorAccs;
    @Constant final float[] flattenedNecklaceAccs;
    @Constant final float[] flattenedRingAccs;
    @Constant final float[] flattenedBootAccs;

    @Constant final long wSize;
    @Constant final long hSize;
    @Constant final long aSize;
    @Constant final long nSize;
    @Constant final long rSize;
    @Constant final long bSize;

    @Constant final long argSize;

    @Constant final float bonusBaseAtk;
    @Constant final float bonusBaseHp;
    @Constant final float bonusBaseDef;

    @Constant final float atkSetBonus;
    @Constant final float hpSetBonus;
    @Constant final float defSetBonus;
    @Constant final float speedSetBonus;
    @Constant final float revengeSetBonus;
    @Constant final float reversalSetBonus;
    @Constant final float penSetDmgBonus;

    @Constant final float bonusMaxAtk;
    @Constant final float bonusMaxHp;
    @Constant final float bonusMaxDef;

    @Constant final int SETTING_RAGE_SET;
    @Constant final int SETTING_PEN_SET;

    @Constant final float baseCr;
    @Constant final float baseCd;
    @Constant final float baseEff;
    @Constant final float baseRes;
    @Constant final float baseSpeed;

    @Constant final float bonusCr;
    @Constant final float bonusCd;
    @Constant final float bonusEff;
    @Constant final float bonusRes;
    @Constant final float bonusSpeed;

    @Constant final float aeiCr;
    @Constant final float aeiCd;
    @Constant final float aeiEff;
    @Constant final float aeiRes;
    @Constant final float aeiSpeed;

    @Constant final boolean[] boolArr;
    @Constant final long max;

    // Attempt at optimizing filters
    //    @Constant final int[] sumValues = new int[] {0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1}; // 21 values, one per filter
    //    @Constant final int[] sumValues = new int[] {1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}; // 21 values, one per filter
    //    @Constant final boolean[] boolValues = new boolean[] {false, true, true}; // 21 values, one per filter
    //    @Constant final int[] optimizerMinFilters;
    //    @Constant final int[] optimizerMaxFilters;
    //    @Constant final int[] optimizerFilterIndices;
    //    @Constant final int optimizerFilterSize;
    //    @Constant final int[] intArr;

    @Constant final int inputAtkMinLimit;
    @Constant final int inputAtkMaxLimit;
    @Constant final int inputHpMinLimit;
    @Constant final int inputHpMaxLimit;
    @Constant final int inputDefMinLimit;
    @Constant final int inputDefMaxLimit;
    @Constant final int inputSpdMinLimit;
    @Constant final int inputSpdMaxLimit;
    @Constant final int inputCrMinLimit;
    @Constant final int inputCrMaxLimit;
    @Constant final int inputCdMinLimit;
    @Constant final int inputCdMaxLimit;
    @Constant final int inputEffMinLimit;
    @Constant final int inputEffMaxLimit;
    @Constant final int inputResMinLimit;
    @Constant final int inputResMaxLimit;

    int iteration;
    boolean[] passes;

//    @Local int[] localSetsBuffer = new int[256 * 16];
//    @Local final float[] localStatBuffer = new float[256 * 21];

    public GpuOptimizerKernel(
            final OptimizationRequest request,
            final float[] flattenedWeaponAccs,
            final float[] flattenedHelmetAccs,
            final float[] flattenedArmorAccs,
            final float[] flattenedNecklaceAccs,
            final float[] flattenedRingAccs,
            final float[] flattenedBootAccs,
            final float bonusBaseAtk,
            final float bonusBaseDef,
            final float bonusBaseHp,
            final float atkSetBonus,
            final float hpSetBonus,
            final float defSetBonus,
            final float speedSetBonus,
            final float revengeSetBonus,
            final float reversalSetBonus,
            final float penSetDmgBonus,
            final float bonusMaxAtk,
            final float bonusMaxDef,
            final float bonusMaxHp,
            final int SETTING_RAGE_SET,
            final int SETTING_PEN_SET,
            final HeroStats base,
            final Hero hero,
            final long argSize,
            final long wSize,
            final long hSize,
            final long aSize,
            final long nSize,
            final long rSize,
            final long bSize,
            final long max
    ) {
        this.flattenedWeaponAccs = flattenedWeaponAccs;
        this.flattenedHelmetAccs = flattenedHelmetAccs;
        this.flattenedArmorAccs = flattenedArmorAccs;
        this.flattenedNecklaceAccs = flattenedNecklaceAccs;
        this.flattenedRingAccs = flattenedRingAccs;
        this.flattenedBootAccs = flattenedBootAccs;


        // Attempt at optimizing filters
        //        int[] minFilters = new int[] {
        //                request.inputAtkMinLimit,
        //                request.inputDefMinLimit,
        //                request.inputHpMinLimit,
        //                request.inputSpdMinLimit,
        //                request.inputCrMinLimit,
        //                request.inputCdMinLimit,
        //                request.inputEffMinLimit,
        //                request.inputResMinLimit,
        //                request.inputMinCpLimit,
        //                request.inputMinHppsLimit,
        //                request.inputMinEhpLimit,
        //                request.inputMinEhppsLimit,
        //                request.inputMinDmgLimit,
        //                request.inputMinDmgpsLimit,
        //                request.inputMinMcdmgLimit,
        //                request.inputMinMcdmgpsLimit,
        //                request.inputMinDmgHLimit,
        //                request.inputMinUpgradesLimit,
        //                request.inputMinConversionsLimit,
        //                request.inputMinScoreLimit,
        //                request.inputMinPriorityLimit,
        //        };
        //        int[] maxFilters = new int[] {
        //                request.inputAtkMaxLimit,
        //                request.inputDefMaxLimit,
        //                request.inputHpMaxLimit,
        //                request.inputSpdMaxLimit,
        //                request.inputCrMaxLimit,
        //                request.inputCdMaxLimit,
        //                request.inputEffMaxLimit,
        //                request.inputResMaxLimit,
        //                request.inputMaxCpLimit,
        //                request.inputMaxHppsLimit,
        //                request.inputMaxEhpLimit,
        //                request.inputMaxEhppsLimit,
        //                request.inputMaxDmgLimit,
        //                request.inputMaxDmgpsLimit,
        //                request.inputMaxMcdmgLimit,
        //                request.inputMaxMcdmgpsLimit,
        //                request.inputMaxDmgHLimit,
        //                request.inputMaxUpgradesLimit,
        //                request.inputMaxConversionsLimit,
        //                request.inputMaxScoreLimit,
        //                request.inputMaxPriorityLimit,
        //        };
        //        final List<Integer> filterIndexList = new ArrayList<>();
        //        for (int i = 0; i < 21; i++) {
        //            if (minFilters[i] != 0 || maxFilters[i] != Integer.MAX_VALUE) {
        //                filterIndexList.add(i);
        //            }
        //        }
        //
        //        final int size = filterIndexList.size();
        //        final int[] filterIndices = new int[size];
        //        final int[] finalMaxFilters = new int[size];
        //        final int[] finalMinFilters = new int[size];
        //
        //        for (int i = 0; i < size; i++) {
        //            filterIndices[i] = filterIndexList.get(i);
        //            finalMaxFilters[i] = maxFilters[filterIndexList.get(i)];
        //            finalMinFilters[i] = minFilters[filterIndexList.get(i)];
        //        }
        //
        //        optimizerFilterSize = size;
        //        optimizerFilterIndices = filterIndices;
        //        optimizerMaxFilters = finalMaxFilters;
        //        optimizerMinFilters = finalMinFilters;
        //
        //        intArr = new int[request.boolArr.length];
        //        for (int i = 0; i < request.boolArr.length; i++) {
        //            intArr[i] = request.boolArr[i] ? 1 : 0;
        //        }

        this.bonusBaseAtk = bonusBaseAtk;
        this.bonusBaseDef = bonusBaseDef;
        this.bonusBaseHp = bonusBaseHp;

        this.atkSetBonus = atkSetBonus;
        this.hpSetBonus = hpSetBonus;
        this.defSetBonus = defSetBonus;
        this.speedSetBonus = speedSetBonus;
        this.revengeSetBonus = revengeSetBonus;
        this.reversalSetBonus = reversalSetBonus;
        this.penSetDmgBonus = penSetDmgBonus;

        this.bonusMaxAtk = bonusMaxAtk;
        this.bonusMaxDef = bonusMaxDef;
        this.bonusMaxHp = bonusMaxHp;

        this.SETTING_RAGE_SET = SETTING_RAGE_SET;
        this.SETTING_PEN_SET = SETTING_PEN_SET;

        this.baseCr = base.cr;
        this.baseCd = base.cd;
        this.baseEff = base.eff;
        this.baseRes = base.res;
        this.baseSpeed = base.spd;

        this.bonusCr = hero.bonusCr;
        this.bonusCd = hero.bonusCd;
        this.bonusEff = hero.bonusEff;
        this.bonusRes = hero.bonusRes;
        this.bonusSpeed = hero.bonusSpeed;

        this.aeiCr = hero.aeiCr;
        this.aeiCd = hero.aeiCd;
        this.aeiEff = hero.aeiEff;
        this.aeiRes = hero.aeiRes;
        this.aeiSpeed = hero.aeiSpeed;

        this.argSize = argSize;
        this.wSize = wSize;
        this.hSize = hSize;
        this.aSize = aSize;
        this.nSize = nSize;
        this.rSize = rSize;
        this.bSize = bSize;

        inputAtkMinLimit = request.inputAtkMinLimit;
        inputAtkMaxLimit = request.inputAtkMaxLimit;
        inputDefMinLimit = request.inputDefMinLimit;
        inputDefMaxLimit = request.inputDefMaxLimit;
        inputHpMinLimit = request.inputHpMinLimit;
        inputHpMaxLimit = request.inputHpMaxLimit;
        inputSpdMinLimit = request.inputSpdMinLimit;
        inputSpdMaxLimit = request.inputSpdMaxLimit;
        inputCrMinLimit = request.inputCrMinLimit;
        inputCrMaxLimit = request.inputCrMaxLimit;
        inputCdMinLimit = request.inputCdMinLimit;
        inputCdMaxLimit = request.inputCdMaxLimit;
        inputEffMinLimit = request.inputEffMinLimit;
        inputEffMaxLimit = request.inputEffMaxLimit;
        inputResMinLimit = request.inputResMinLimit;
        inputResMaxLimit = request.inputResMaxLimit;


        this.max = max;
        this.boolArr = request.boolArr;
    }

    @Override
    public void run() {
        final int id = getGlobalId();

        final long i = max * iteration + id;
        if (i < wSize * hSize * aSize * nSize * rSize * bSize) {
            final long b = i % bSize;
            final long r = ( ( i - b ) / bSize ) %  rSize;
            final long n = ( ( i - r * bSize - b ) / (bSize * rSize) ) % nSize;
            final long a = ( ( i - n * rSize * bSize - r * bSize - b ) / (bSize * rSize * nSize) ) % aSize;
            final long h = ( ( i - a * nSize * rSize * bSize - n * rSize * bSize - r * bSize - b) / (bSize * rSize * nSize * aSize) ) % hSize;
            final long w = ( ( i - h * aSize * nSize * rSize * bSize - a * nSize * rSize * bSize - n * rSize * bSize - r * bSize - b) / (bSize * rSize * nSize * aSize * hSize) ) % wSize;

            final int wargSize = (int)(w * argSize);
            final float wSet =   flattenedWeaponAccs[wargSize + 12];
            final int hargSize = (int)(h * argSize);
            final float hSet =   flattenedHelmetAccs[hargSize + 12];
            final int aargSize = (int)(a * argSize);
            final float aSet =   flattenedArmorAccs[aargSize + 12];
            final int nargSize = (int)(n * argSize);
            final float nSet =   flattenedNecklaceAccs[nargSize + 12];
            final int rargSize = (int)(r * argSize);
            final float rSet =   flattenedRingAccs[rargSize + 12];
            final int bargSize = (int)(b * argSize);
            final float bSet =   flattenedBootAccs[bargSize + 12];

            // 套装过滤：boolArr 查表（纯整数，结果确定）
            final int setIndex = ((int) wSet) * 7962624
                    + ((int) hSet) * 331776
                    + ((int) aSet) * 13824
                    + ((int) nSet) * 576
                    + ((int) rSet) * 24
                    + (int) bSet;

            if (!boolArr[setIndex]) {
                passes[id] = false;
                return;
            }

            // === 8 项面板属性 filter ===
            // accumulator 有小数（percent/100f * base），GPU float 加法与 CPU 一致，
            // 最终 (int) floor 后与 inputXxxLimit 比较。
            // set bonus 和 bonusMax 乘法完全模拟 addAccumulatorArrsToHero 公式。

            // 1) accumulator 汇总（float 加法，与 CPU 一致）
            final float wAtk = flattenedWeaponAccs[wargSize + 0];
            final float wHp  = flattenedWeaponAccs[wargSize + 1];
            final float wDef = flattenedWeaponAccs[wargSize + 2];
            final float wCr  = flattenedWeaponAccs[wargSize + 6];
            final float wCd  = flattenedWeaponAccs[wargSize + 7];
            final float wEff = flattenedWeaponAccs[wargSize + 8];
            final float wRes = flattenedWeaponAccs[wargSize + 9];
            final float wSpd = flattenedWeaponAccs[wargSize + 10];

            final float hAtk = flattenedHelmetAccs[hargSize + 0];
            final float hHp  = flattenedHelmetAccs[hargSize + 1];
            final float hDef = flattenedHelmetAccs[hargSize + 2];
            final float hCr  = flattenedHelmetAccs[hargSize + 6];
            final float hCd  = flattenedHelmetAccs[hargSize + 7];
            final float hEff = flattenedHelmetAccs[hargSize + 8];
            final float hRes = flattenedHelmetAccs[hargSize + 9];
            final float hSpd = flattenedHelmetAccs[hargSize + 10];

            final float aAtk = flattenedArmorAccs[aargSize + 0];
            final float aHp  = flattenedArmorAccs[aargSize + 1];
            final float aDef = flattenedArmorAccs[aargSize + 2];
            final float aCr  = flattenedArmorAccs[aargSize + 6];
            final float aCd  = flattenedArmorAccs[aargSize + 7];
            final float aEff = flattenedArmorAccs[aargSize + 8];
            final float aRes = flattenedArmorAccs[aargSize + 9];
            final float aSpd = flattenedArmorAccs[aargSize + 10];

            final float nAtk = flattenedNecklaceAccs[nargSize + 0];
            final float nHp  = flattenedNecklaceAccs[nargSize + 1];
            final float nDef = flattenedNecklaceAccs[nargSize + 2];
            final float nCr  = flattenedNecklaceAccs[nargSize + 6];
            final float nCd  = flattenedNecklaceAccs[nargSize + 7];
            final float nEff = flattenedNecklaceAccs[nargSize + 8];
            final float nRes = flattenedNecklaceAccs[nargSize + 9];
            final float nSpd = flattenedNecklaceAccs[nargSize + 10];

            final float rAtk = flattenedRingAccs[rargSize + 0];
            final float rHp  = flattenedRingAccs[rargSize + 1];
            final float rDef = flattenedRingAccs[rargSize + 2];
            final float rCr  = flattenedRingAccs[rargSize + 6];
            final float rCd  = flattenedRingAccs[rargSize + 7];
            final float rEff = flattenedRingAccs[rargSize + 8];
            final float rRes = flattenedRingAccs[rargSize + 9];
            final float rSpd = flattenedRingAccs[rargSize + 10];

            final float bAtk = flattenedBootAccs[bargSize + 0];
            final float bHp  = flattenedBootAccs[bargSize + 1];
            final float bDef = flattenedBootAccs[bargSize + 2];
            final float bCr  = flattenedBootAccs[bargSize + 6];
            final float bCd  = flattenedBootAccs[bargSize + 7];
            final float bEff = flattenedBootAccs[bargSize + 8];
            final float bRes = flattenedBootAccs[bargSize + 9];
            final float bSpd = flattenedBootAccs[bargSize + 10];

            final float atkSum = wAtk + hAtk + aAtk + nAtk + rAtk + bAtk;
            final float hpSum  = wHp  + hHp  + aHp  + nHp  + rHp  + bHp;
            final float defSum = wDef + hDef + aDef + nDef + rDef + bDef;
            final float crSum  = wCr  + hCr  + aCr  + nCr  + rCr  + bCr;
            final float cdSum  = wCd  + hCd  + aCd  + nCd  + rCd  + bCd;
            final float effSum = wEff + hEff + aEff + nEff + rEff + bEff;
            final float resSum = wRes + hRes + aRes + nRes + rRes + bRes;
            final float spdSum = wSpd + hSpd + aSpd + nSpd + rSpd + bSpd;

            // 2) 数 6 件装备的 set index（用于算 set bonus）
            final int wsi = (int) wSet;
            final int hsi = (int) hSet;
            final int asi = (int) aSet;
            final int nsi = (int) nSet;
            final int rsi = (int) rSet;
            final int bsi = (int) bSet;

            // 3) set bonus（与 StatCalculator.addAccumulatorArrsToHero 公式完全一致）
            // atk set: set[2] > 3 件
            final int atkSetCount = (wsi==2?1:0) + (hsi==2?1:0) + (asi==2?1:0) + (nsi==2?1:0) + (rsi==2?1:0) + (bsi==2?1:0);
            final float atkSetB = atkSetCount > 3 ? atkSetBonus : 0;

            // hp set: set[0] > 1 件 + set[20] > 3 件 + set[17] > 1 件（torrent，带负号）
            final int hp0Count = (wsi==0?1:0) + (hsi==0?1:0) + (asi==0?1:0) + (nsi==0?1:0) + (rsi==0?1:0) + (bsi==0?1:0);
            final int hp20Count = (wsi==20?1:0) + (hsi==20?1:0) + (asi==20?1:0) + (nsi==20?1:0) + (rsi==20?1:0) + (bsi==20?1:0);
            final int hp17Count = (wsi==17?1:0) + (hsi==17?1:0) + (asi==17?1:0) + (nsi==17?1:0) + (rsi==17?1:0) + (bsi==17?1:0);
            final float hpSetB = (hp0Count > 1 ? hp0Count/2 * hpSetBonus : 0)
                                + (hp20Count > 3 ? hpSetBonus : 0)
                                + (hp17Count > 1 ? hp17Count/2 * hpSetBonus / -2 : 0);

            // def set: set[1] > 1 件
            final int defSetCount = (wsi==1?1:0) + (hsi==1?1:0) + (asi==1?1:0) + (nsi==1?1:0) + (rsi==1?1:0) + (bsi==1?1:0);
            final float defSetB = defSetCount > 1 ? defSetCount/2 * defSetBonus : 0;

            // cr set: set[4] > 1 件, 每件 +12
            final int crSetCount = (wsi==4?1:0) + (hsi==4?1:0) + (asi==4?1:0) + (nsi==4?1:0) + (rsi==4?1:0) + (bsi==4?1:0);
            final int crSetB = crSetCount > 1 ? crSetCount/2 * 12 : 0;

            // cd set: set[6] > 3 件, +60
            final int cdSetCount = (wsi==6?1:0) + (hsi==6?1:0) + (asi==6?1:0) + (nsi==6?1:0) + (rsi==6?1:0) + (bsi==6?1:0);
            final int cdSetB = cdSetCount > 3 ? 60 : 0;

            // eff set: set[5] > 1 件, 每件 +20
            final int effSetCount = (wsi==5?1:0) + (hsi==5?1:0) + (asi==5?1:0) + (nsi==5?1:0) + (rsi==5?1:0) + (bsi==5?1:0);
            final int effSetB = effSetCount > 1 ? effSetCount/2 * 20 : 0;

            // res set: set[9] > 1 件, 每件 +20
            final int resSetCount = (wsi==9?1:0) + (hsi==9?1:0) + (asi==9?1:0) + (nsi==9?1:0) + (rsi==9?1:0) + (bsi==9?1:0);
            final int resSetB = resSetCount > 1 ? resSetCount/2 * 20 : 0;

            // spd set: set[3] > 3 件 + set[14] > 3 件 + set[18] > 3 件 + set[22] > 3 件
            final int spd3Count = (wsi==3?1:0) + (hsi==3?1:0) + (asi==3?1:0) + (nsi==3?1:0) + (rsi==3?1:0) + (bsi==3?1:0);
            final int spd14Count = (wsi==14?1:0) + (hsi==14?1:0) + (asi==14?1:0) + (nsi==14?1:0) + (rsi==14?1:0) + (bsi==14?1:0);
            final int spd18Count = (wsi==18?1:0) + (hsi==18?1:0) + (asi==18?1:0) + (nsi==18?1:0) + (rsi==18?1:0) + (bsi==18?1:0);
            final int spd22Count = (wsi==22?1:0) + (hsi==22?1:0) + (asi==22?1:0) + (nsi==22?1:0) + (rsi==22?1:0) + (bsi==22?1:0);
            final float spdSetB = (spd3Count > 3 ? speedSetBonus : 0)
                                + (spd14Count > 3 ? revengeSetBonus : 0)
                                + (spd18Count > 3 ? reversalSetBonus : 0)
                                + (spd22Count > 3 ? reversalSetBonus : 0);

            // 4) 最终面板属性（公式完全模拟 addAccumulatorArrsToHero）
            final int finalAtk = (int) ((bonusBaseAtk + atkSum + atkSetB) * bonusMaxAtk);
            final int finalHp  = (int) ((bonusBaseHp  + hpSum  + hpSetB)  * bonusMaxHp);
            final int finalDef = (int) ((bonusBaseDef + defSum + defSetB) * bonusMaxDef);
            final int finalCr  = (int) (baseCr  + crSum  + crSetB  + bonusCr  + aeiCr);
            final int finalCd  = (int) (baseCd  + cdSum  + cdSetB  + bonusCd  + aeiCd);
            final int finalEff = (int) (baseEff + effSum + effSetB + bonusEff + aeiEff);
            final int finalRes = (int) (baseRes + resSum + resSetB + bonusRes + aeiRes);
            final int finalSpd = (int) (baseSpeed + spdSum + spdSetB + bonusSpeed + aeiSpeed);

            // 5) 8 项 stats filter
            final boolean pass =
                finalAtk  >= inputAtkMinLimit  && finalAtk  <= inputAtkMaxLimit  &&
                finalHp   >= inputHpMinLimit   && finalHp   <= inputHpMaxLimit   &&
                finalDef  >= inputDefMinLimit  && finalDef  <= inputDefMaxLimit  &&
                finalSpd  >= inputSpdMinLimit  && finalSpd  <= inputSpdMaxLimit  &&
                finalCr   >= inputCrMinLimit   && finalCr   <= inputCrMaxLimit   &&
                finalCd   >= inputCdMinLimit   && finalCd   <= inputCdMaxLimit   &&
                finalEff  >= inputEffMinLimit  && finalEff  <= inputEffMaxLimit  &&
                finalRes  >= inputResMinLimit  && finalRes  <= inputResMaxLimit;

            passes[id] = pass;
        }
    }

    // The 38 bit set mask is computed on the fly from the six set ids instead of being
    // looked up in a precomputed long[24^6] table (1.5 GB of heap and GPU memory).
    protected long computeSetBitMask(final int setA, final int setB, final int setC,
                                   final int setD, final int setE, final int setF) {
        final int[] counters = new int[24];
        counters[setA]++;
        counters[setB]++;
        counters[setC]++;
        counters[setD]++;
        counters[setE]++;
        counters[setF]++;

        long l = 0;

        l += counters[23] / 2 > 0 ? 1L : 0L; // fervor
        l <<= 1;
        l += counters[22] / 4 > 0 ? 1L : 0L; // weakening
        l <<= 1;
        l += counters[21] / 2 > 0 ? 1L : 0L; // pursuit
        l <<= 1;
        l += counters[20] / 4 > 0 ? 1L : 0L; // warfare (opener)
        l <<= 1;
        l += counters[19] / 4 > 0 ? 1L : 0L; // riposte
        l <<= 1;
        l += counters[18] / 4 > 0 ? 1L : 0L; // reversal
        l <<= 1;
        l += counters[17] / 2 > 0 ? 1L : 0L; // torrent 1
        l <<= 1;
        l += counters[17] / 2 - 1 > 0 ? 1L : 0L; // torrent 2
        l <<= 1;
        l += counters[17] / 2 - 2 > 0 ? 1L : 0L; // torrent 3
        l <<= 1;
        l += counters[16] / 4 > 0 ? 1L : 0L; // protection
        l <<= 1;
        l += counters[15] / 4 > 0 ? 1L : 0L; // injury
        l <<= 1;
        l += counters[14] / 4 > 0 ? 1L : 0L; // revenge
        l <<= 1;
        l += counters[13] / 2 > 0 ? 1L : 0L; // pen
        l <<= 1;
        l += counters[12] / 2 > 0 ? 1L : 0L; // immunity
        l <<= 1;
        l += counters[11] / 4 > 0 ? 1L : 0L; // rage
        l <<= 1;
        l += counters[10] / 2 > 0 ? 1L : 0L; // unity - should be x3 but don't need it
        l <<= 1;
        l += counters[9] / 2 > 0 ? 1L : 0L; // res1
        l <<= 1;
        l += counters[9] / 2 - 1 > 0 ? 1L : 0L; // res2
        l <<= 1;
        l += counters[9] / 2 - 2 > 0 ? 1L : 0L; // res3
        l <<= 1;
        l += counters[8] / 4 > 0 ? 1L : 0L; // counter
        l <<= 1;
        l += counters[7] / 4 > 0 ? 1L : 0L; // lifesteal
        l <<= 1;
        l += counters[6] / 4 > 0 ? 1L : 0L; // destr
        l <<= 1;
        l += counters[5] / 2 > 0 ? 1L : 0L; // hit1
        l <<= 1;
        l += counters[5] / 2 - 1 > 0 ? 1L : 0L; // hit2
        l <<= 1;
        l += counters[5] / 2 - 2 > 0 ? 1L : 0L; // hit3
        l <<= 1;
        l += counters[4] / 2 > 0 ? 1L : 0L; // crit1
        l <<= 1;
        l += counters[4] / 2 - 1 > 0 ? 1L : 0L; // crit2
        l <<= 1;
        l += counters[4] / 2 - 2 > 0 ? 1L : 0L;  // crit3
        l <<= 1;
        l += counters[3] / 4 > 0 ? 1L : 0L; // spd
        l <<= 1;
        l += counters[2] / 4 > 0 ? 1L : 0L; // atk
        l <<= 1;
        l += counters[1] / 2 > 0 ? 1L : 0L; // def1
        l <<= 1;
        l += counters[1] / 2 - 1 > 0 ? 1L : 0L; // def2
        l <<= 1;
        l += counters[1] / 2 - 2 > 0 ? 1L : 0L; // def3
        l <<= 1;
        l += counters[0] / 2 > 0 ? 1L : 0L; // hp1
        l <<= 1;
        l += counters[0] / 2 - 1 > 0 ? 1L : 0L; // hp2
        l <<= 1;
        l += counters[0] / 2 - 2 > 0 ? 1L : 0L; // hp3


        return l;
    }
}




















//    public void setFilters(OptimizationRequest request) {
//        int filters = 21;
//        int[] minFilters = new int[] {
//            request.inputAtkMinLimit,
//            request.inputDefMinLimit,
//            request.inputHpMinLimit,
//            request.inputSpdMinLimit,
//            request.inputCrMinLimit,
//            request.inputCdMinLimit,
//            request.inputEffMinLimit,
//            request.inputResMinLimit,
//            request.inputMinCpLimit,
//            request.inputMinHppsLimit,
//            request.inputMinEhpLimit,
//            request.inputMinEhppsLimit,
//            request.inputMinDmgLimit,
//            request.inputMinDmgpsLimit,
//            request.inputMinMcdmgLimit,
//            request.inputMinMcdmgpsLimit,
//            request.inputMinDmgHLimit,
//            request.inputMinUpgradesLimit,
//            request.inputMinConversionsLimit,
//            request.inputMinScoreLimit,
//            request.inputMinPriorityLimit,
//        };
//        int[] maxFilters = new int[] {
//            request.inputAtkMaxLimit,
//            request.inputDefMaxLimit,
//            request.inputHpMaxLimit,
//            request.inputSpdMaxLimit,
//            request.inputCrMaxLimit,
//            request.inputCdMaxLimit,
//            request.inputEffMaxLimit,
//            request.inputResMaxLimit,
//            request.inputMaxCpLimit,
//            request.inputMaxHppsLimit,
//            request.inputMaxEhpLimit,
//            request.inputMaxEhppsLimit,
//            request.inputMaxDmgLimit,
//            request.inputMaxDmgpsLimit,
//            request.inputMaxMcdmgLimit,
//            request.inputMaxMcdmgpsLimit,
//            request.inputMaxDmgHLimit,
//            request.inputMaxUpgradesLimit,
//            request.inputMaxConversionsLimit,
//            request.inputMaxScoreLimit,
//            request.inputMaxPriorityLimit,
//        };
//
//        final List<Integer> filterIndexList = new ArrayList<>();
//        for (int i = 0; i < 21; i++) {
//            if (minFilters[i] != 0 || maxFilters[i] != Integer.MAX_VALUE) {
//                filterIndexList.add(i);
//            }
//        }
//
//        final int size = filterIndexList.size();
//        final int[] filterIndices = new int[size];
//        final int[] finalMaxFilters = new int[size];
//        final int[] finalMinFilters = new int[size];
//
//        for (int i = 0; i < size; i++) {
//            filterIndices[i] = filterIndexList.get(i);
//            finalMaxFilters[i] = maxFilters[filterIndexList.get(i)];
//            finalMinFilters[i] = minFilters[filterIndexList.get(i)];
//        }
//
////        optimizerFilterSize = size;
////        optimizerFilterIndices = filterIndices;
////        optimizerMaxFilters = finalMaxFilters;
////        optimizerMinFilters = finalMinFilters;
//
//        System.out.println("DEBUG");
//        System.out.println("DEBUG" + size);
//        System.out.println("DEBUG" + filterIndexList);
//        System.out.println("DEBUG" + Arrays.toString(optimizerFilterIndices));
//        System.out.println("DEBUG" + Arrays.toString(optimizerMinFilters));
//        System.out.println("DEBUG" + Arrays.toString(optimizerMaxFilters));
//
//
//
//        inputAtkMinLimit = request.inputAtkMinLimit;
//        inputAtkMaxLimit = request.inputAtkMaxLimit;
//        inputDefMinLimit = request.inputDefMinLimit;
//        inputDefMaxLimit = request.inputDefMaxLimit;
//        inputHpMinLimit = request.inputHpMinLimit;
//        inputHpMaxLimit = request.inputHpMaxLimit;
//        inputSpdMinLimit = request.inputSpdMinLimit;
//        inputSpdMaxLimit = request.inputSpdMaxLimit;
//        inputCrMinLimit = request.inputCrMinLimit;
//        inputCrMaxLimit = request.inputCrMaxLimit;
//        inputCdMinLimit = request.inputCdMinLimit;
//        inputCdMaxLimit = request.inputCdMaxLimit;
//        inputEffMinLimit = request.inputEffMinLimit;
//        inputEffMaxLimit = request.inputEffMaxLimit;
//        inputResMinLimit = request.inputResMinLimit;
//        inputResMaxLimit = request.inputResMaxLimit;
//        inputMinCpLimit = request.inputMinCpLimit;
//        inputMaxCpLimit = request.inputMaxCpLimit;
//        inputMinHppsLimit = request.inputMinHppsLimit;
//        inputMaxHppsLimit = request.inputMaxHppsLimit;
//        inputMinEhpLimit = request.inputMinEhpLimit;
//        inputMaxEhpLimit = request.inputMaxEhpLimit;
//        inputMinEhppsLimit = request.inputMinEhppsLimit;
//        inputMaxEhppsLimit = request.inputMaxEhppsLimit;
//        inputMinDmgLimit = request.inputMinDmgLimit;
//        inputMaxDmgLimit = request.inputMaxDmgLimit;
//        inputMinDmgpsLimit = request.inputMinDmgpsLimit;
//        inputMaxDmgpsLimit = request.inputMaxDmgpsLimit;
//        inputMinMcdmgLimit = request.inputMinMcdmgLimit;
//        inputMaxMcdmgLimit = request.inputMaxMcdmgLimit;
//        inputMinMcdmgpsLimit = request.inputMinMcdmgpsLimit;
//        inputMaxMcdmgpsLimit = request.inputMaxMcdmgpsLimit;
//
//        inputMinDmgHLimit = request.inputMinDmgHLimit;
//        inputMaxDmgHLimit = request.inputMaxDmgHLimit;
//        inputMinUpgradesLimit = request.inputMinUpgradesLimit;
//        inputMaxUpgradesLimit = request.inputMaxUpgradesLimit;
//        inputMinConversionsLimit = request.inputMinConversionsLimit;
//        inputMaxConversionsLimit = request.inputMaxConversionsLimit;
//        inputMinScoreLimit = request.inputMinScoreLimit;
//        inputMaxScoreLimit = request.inputMaxScoreLimit;
//        inputMinPriorityLimit = request.inputMinPriorityLimit;
//        inputMaxPriorityLimit = request.inputMaxPriorityLimit;
//    }

//            final float[] statArrs = new float[] {
//                    atk,
//                    hp,
//                    def,
//                    spd,
//                    cr,
//                    cd,
//                    eff,
//                    res,
//                    cp,
//                    hpps,
//                    ehp,
//                    ehpps,
//                    dmg,
//                    dmgps,
//                    mcdmg,
//                    mcdmgps,
//                    dmgh,
//                    score,
//                    priority,
//                    upgrades,
//                    conversions
//            };
//            localStatBuffer[statJump] = atk;
//            localStatBuffer[statJump + 1] = def;
//            localStatBuffer[statJump + 2] = hp;
//            localStatBuffer[statJump + 3] = spd;
//            localStatBuffer[statJump + 4] = cr;
//            localStatBuffer[statJump + 5] = cd;
//            localStatBuffer[statJump + 6] = eff;
//            localStatBuffer[statJump + 7] = res;
//            localStatBuffer[statJump + 8] = cp;
//            localStatBuffer[statJump + 9] = hpps;
//            localStatBuffer[statJump + 10] = ehp;
//            localStatBuffer[statJump + 11] = ehpps;
//            localStatBuffer[statJump + 12] = dmg;
//            localStatBuffer[statJump + 13] = dmgps;
//            localStatBuffer[statJump + 14] = mcdmg;
//            localStatBuffer[statJump + 15] = mcdmgps;
//            localStatBuffer[statJump + 16] = dmgh;
//            localStatBuffer[statJump + 17] = score;
//            localStatBuffer[statJump + 18] = priority;
//            localStatBuffer[statJump + 19] = upgrades;
//            localStatBuffer[statJump + 20] = conversions;

//
//            int sum = 0;
//            for (int x = 0; x < optimizerFilterSize; x++) {
//                final int index = optimizerFilterIndices[x];
////                pass = pass && localStatBuffer[statJump + index] <= optimizerMaxFilters[x] && localStatBuffer[statJump + index] >=  optimizerMinFilters[x];
//                sum += oneIfNegativeElseZero((int)(optimizerMaxFilters[x] - localStatBuffer[statJump + index]));
//                sum += oneIfNegativeElseZero((int)(localStatBuffer[statJump + index] - optimizerMinFilters[x]));
//            }
//            final int passInt = sumValues[sum];



//        final int wSize = iParams[3];
//        final int hSize = iParams[4];
//        final int aSize = iParams[5];
//        final int nSize = iParams[6];
//        final int rSize = iParams[7];
//        final int bSize = iParams[8];
//
//        final int argSize = iParams[2];
//
//        final float bonusBaseAtk = fParams[0];
//        final float bonusBaseDef = fParams[1];
//        final float bonusBaseHp = fParams[2];
//
//        final float atkSetBonus = fParams[3];
//        final float hpSetBonus = fParams[4];
//        final float defSetBonus = fParams[5];
//        final float speedSetBonus = fParams[6];
//        final float revengeSetBonus = fParams[7];
//        final float penSetDmgBonus = fParams[8];
//
//        final float bonusMaxAtk = fParams[9];
//        final float bonusMaxHp = fParams[10];
//        final float bonusMaxDef = fParams[11];
//
//        final int SETTING_RAGE_SET = iParams[0];
//        final int SETTING_PEN_SET = iParams[1];
//        final int max = iParams[9];
//
//        final float baseCr = fParams[12];
//        final float baseCd = fParams[13];
//        final float baseEff = fParams[14];
//        final float baseRes = fParams[15];
//        final float baseSpeed = fParams[16];
//
//        final float bonusCr = fParams[17];
//        final float bonusCd = fParams[18];
//        final float bonusEff = fParams[19];
//        final float bonusRes = fParams[20];
//        final float bonusSpeed = fParams[21];
//
//        final float aeiCr = fParams[22];
//        final float aeiCd = fParams[23];
//        final float aeiEff = fParams[24];
//        final float aeiRes = fParams[25];
//        final float aeiSpeed = fParams[26];
//
//        final int inputAtkMinLimit = iFilters[0];
//        final int inputAtkMaxLimit = iFilters[1];
//        final int inputHpMinLimit = iFilters[2];
//        final int inputHpMaxLimit = iFilters[3];
//        final int inputDefMinLimit = iFilters[4];
//        final int inputDefMaxLimit = iFilters[5];
//        final int inputSpdMinLimit = iFilters[6];
//        final int inputSpdMaxLimit = iFilters[7];
//        final int inputCrMinLimit = iFilters[8];
//        final int inputCrMaxLimit = iFilters[9];
//        final int inputCdMinLimit = iFilters[10];
//        final int inputCdMaxLimit = iFilters[11];
//        final int inputEffMinLimit = iFilters[12];
//        final int inputEffMaxLimit = iFilters[13];
//        final int inputResMinLimit = iFilters[14];
//        final int inputResMaxLimit = iFilters[15];
//        final int inputMinCpLimit = iFilters[16];
//        final int inputMaxCpLimit = iFilters[17];
//        final int inputMinHppsLimit = iFilters[18];
//        final int inputMaxHppsLimit = iFilters[19];
//        final int inputMinEhpLimit = iFilters[20];
//        final int inputMaxEhpLimit = iFilters[21];
//        final int inputMinEhppsLimit = iFilters[22];
//        final int inputMaxEhppsLimit = iFilters[23];
//        final int inputMinDmgLimit = iFilters[24];
//        final int inputMaxDmgLimit = iFilters[25];
//        final int inputMinDmgpsLimit = iFilters[26];
//        final int inputMaxDmgpsLimit = iFilters[27];
//        final int inputMinMcdmgLimit = iFilters[28];
//        final int inputMaxMcdmgLimit = iFilters[29];
//        final int inputMinMcdmgpsLimit = iFilters[30];
//        final int inputMaxMcdmgpsLimit = iFilters[31];
//
//        final int inputMinDmgHLimit = iFilters[32];
//        final int inputMaxDmgHLimit = iFilters[33];
//        final int inputMinUpgradesLimit = iFilters[34];
//        final int inputMaxUpgradesLimit = iFilters[35];
//        final int inputMinConversionsLimit = iFilters[36];
//        final int inputMaxConversionsLimit = iFilters[37];
//        final int inputMinScoreLimit = iFilters[38];
//        final int inputMaxScoreLimit = iFilters[39];
//        final int inputMinPriorityLimit = iFilters[40];
//        final int inputMaxPriorityLimit = iFilters[41];

//    @Constant private final int wSize;
//    @Constant private final int hSize;
//    @Constant private final int aSize;
//    @Constant private final int nSize;
//    @Constant private final int rSize;
//    @Constant private final int bSize;
//
//    @Constant private final int argSize;
//
//    @Constant private final float bonusBaseAtk;
//    @Constant private final float bonusBaseHp;
//    @Constant private final float bonusBaseDef;
//
//    @Constant private final float atkSetBonus;
//    @Constant private final float hpSetBonus;
//    @Constant private final float defSetBonus;
//    @Constant private final float speedSetBonus;
//    @Constant private final float revengeSetBonus;
//    @Constant private final float penSetDmgBonus;
//
//    @Constant private final float bonusMaxAtk;
//    @Constant private final float bonusMaxHp;
//    @Constant private final float bonusMaxDef;
//
//    @Constant private final int SETTING_RAGE_SET;
//    @Constant private final int SETTING_PEN_SET;
//
//    @Constant private final float baseCr;
//    @Constant private final float baseCd;
//    @Constant private final float baseEff;
//    @Constant private final float baseRes;
//    @Constant private final float baseSpeed;
//
//    @Constant private final float bonusCr;
//    @Constant private final float bonusCd;
//    @Constant private final float bonusEff;
//    @Constant private final float bonusRes;
//    @Constant private final float bonusSpeed;
//
//    @Constant private final float aeiCr;
//    @Constant private final float aeiCd;
//    @Constant private final float aeiEff;
//    @Constant private final float aeiRes;
//    @Constant private final float aeiSpeed;



//    @Constant private final float[] fParams;
//    @Constant private final int[] iParams;
//    @Constant private final int[] iFilters;



//        fParams = new float[] {
//                bonusBaseAtk,    // 0
//                bonusBaseDef,    // 1
//                bonusBaseHp,     // 2
//                atkSetBonus,     // 3
//                hpSetBonus,      // 4
//                defSetBonus,     // 5
//                speedSetBonus,   // 6
//                revengeSetBonus, // 7
//                penSetDmgBonus,  // 8
//                bonusMaxAtk,     // 9
//                bonusMaxDef,     // 10
//                bonusMaxHp,      // 11
//                base.cr,         // 12
//                base.cd,         // 13
//                base.eff,        // 14
//                base.res,        // 15
//                base.spd,        // 16
//                hero.bonusCr,    // 17
//                hero.bonusCd,    // 18
//                hero.bonusEff,   // 19
//                hero.bonusRes,   // 20
//                hero.bonusSpeed, // 21
//                hero.aeiCr,      // 22
//                hero.aeiCd,      // 23
//                hero.aeiEff,     // 24
//                hero.aeiRes,     // 25
//                hero.aeiSpeed,   // 26
//        };
//
//        iParams = new int[] {
//                SETTING_RAGE_SET, // 0
//                SETTING_PEN_SET,  // 1
//                argSize,          // 2
//                wSize,            // 3
//                hSize,            // 4
//                aSize,            // 5
//                nSize,            // 6
//                rSize,            // 7
//                bSize,            // 8
//                max,              // 9
//        };
//
//        iFilters = new int[] {
//                request.inputAtkMinLimit,           // 0
//                request.inputAtkMaxLimit,           // 1
//                request.inputHpMinLimit,            // 2
//                request.inputHpMaxLimit,            // 3
//                request.inputDefMinLimit,           // 4
//                request.inputDefMaxLimit,           // 5
//                request.inputSpdMinLimit,           // 6
//                request.inputSpdMaxLimit,           // 7
//                request.inputCrMinLimit,            // 8
//                request.inputCrMaxLimit,            // 9
//                request.inputCdMinLimit,            // 10
//                request.inputCdMaxLimit,            // 11
//                request.inputEffMinLimit,           // 12
//                request.inputEffMaxLimit,           // 13
//                request.inputResMinLimit,           // 14
//                request.inputResMaxLimit,           // 15
//                request.inputMinCpLimit,            // 16
//                request.inputMaxCpLimit,            // 17
//                request.inputMinHppsLimit,          // 18
//                request.inputMaxHppsLimit,          // 19
//                request.inputMinEhpLimit,           // 20
//                request.inputMaxEhpLimit,           // 21
//                request.inputMinEhppsLimit,         // 22
//                request.inputMaxEhppsLimit,         // 23
//                request.inputMinDmgLimit,           // 24
//                request.inputMaxDmgLimit,           // 25
//                request.inputMinDmgpsLimit,         // 26
//                request.inputMaxDmgpsLimit,         // 27
//                request.inputMinMcdmgLimit,         // 28
//                request.inputMaxMcdmgLimit,         // 29
//                request.inputMinMcdmgpsLimit,       // 30
//                request.inputMaxMcdmgpsLimit,       // 31
//
//                request.inputMinDmgHLimit,          // 32
//                request.inputMaxDmgHLimit,          // 33
//                request.inputMinUpgradesLimit,      // 34
//                request.inputMaxUpgradesLimit,      // 35
//                request.inputMinConversionsLimit,   // 36
//                request.inputMaxConversionsLimit,   // 37
//                request.inputMinScoreLimit,         // 38
//                request.inputMaxScoreLimit,         // 39
//                request.inputMinPriorityLimit,      // 40
//                request.inputMaxPriorityLimit,      // 41
//        };
