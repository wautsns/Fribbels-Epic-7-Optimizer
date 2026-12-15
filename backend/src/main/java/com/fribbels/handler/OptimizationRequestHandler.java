package com.fribbels.handler;

import com.aparapi.Kernel;
import com.aparapi.Range;
import com.aparapi.device.Device;
import com.aparapi.device.OpenCLDevice;
import com.aparapi.internal.kernel.KernelManager;
import com.aparapi.internal.opencl.OpenCLPlatform;
import com.fribbels.Main;
import com.fribbels.core.StatCalculator;
import com.fribbels.db.BaseStatsDb;
import com.fribbels.db.HeroDb;
import com.fribbels.db.ItemDb;
import com.fribbels.db.OptimizationDb;
import com.fribbels.db.TopKResultCollector;
import com.fribbels.enums.Gear;
import com.fribbels.enums.Set;
import com.fribbels.gpu.GpuOptimizerKernel;
import com.fribbels.gpu.SetFormat000OptimizerKernel;
import com.fribbels.model.Hero;
import com.fribbels.model.HeroStats;
import com.fribbels.model.Item;
import com.fribbels.model.DamageMultipliers;
import com.fribbels.model.PassesContainer;
import com.fribbels.request.EditResultRowsRequest;
import com.fribbels.request.GetResultRowsRequest;
import com.fribbels.request.IdRequest;
import com.fribbels.request.OptimizationRequest;
import com.fribbels.response.GetInProgressResponse;
import com.fribbels.response.GetResultRowsResponse;
import com.fribbels.response.OptimizationResponse;
import com.google.common.collect.ImmutableList;
import com.google.common.collect.Lists;
import com.google.gson.Gson;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import lombok.Getter;
import lombok.SneakyThrows;
import org.apache.commons.collections.CollectionUtils;
import org.apache.commons.lang3.ArrayUtils;
import org.apache.commons.lang3.StringUtils;

import java.io.IOException;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;
import java.util.stream.Collectors;

public class OptimizationRequestHandler extends RequestHandler implements HttpHandler {

    public static int SETTING_MAXIMUM_RESULTS = 20;
    public static final int MAX_RETAINED_RESULTS = 100_000;
    /** 求解时预留给模拟器 / 界面 / 系统的逻辑线程数，工作线程数 = 逻辑线程数 - 这个值（至少 2） */
    public static final int OPTIMIZER_RESERVED_CORES = 4;
    public static boolean SETTING_GPU = true;

    private final BaseStatsDb baseStatsDb;
    private final Map<String, OptimizationDb> optimizationDbs;
    private final HeroDb heroDb;
    private final ItemDb itemDb;
    public static volatile boolean inProgress = false;

    private static final Gson gson = new Gson();
    @Getter
    private AtomicLong searchedCounter = new AtomicLong(0);
    private AtomicLong resultsCounter = new AtomicLong(0);
    private volatile TopKResultCollector activeResultCollector;


    private boolean canUseGpu = true;
    /**
     * GPU 检测结果，供设置页显示：pending（检测中）/ off（设置里关闭）/ ok / intel / nocl / error。
     * 后端搜索时只有 canUseGpu 为 true 才会走 GPU，这里的状态与之对应。
     */
    public static volatile String gpuStatus = "pending";
    private static boolean gpuDetectionStarted = false;

    public boolean isGpuUsable() {
        return canUseGpu;
    }

    public static final int SET_COUNT = 24;
    public static final int ARG_COUNT = 17;

    //
    private static final int SET_EXPONENTIAL = 191102976; // 24 ^ 6

    private boolean[] permutations = new boolean[SET_EXPONENTIAL];

    public static OptimizationRequestHandler instance;

    public void configureGpu(final boolean gpuEnabled) {
        System.out.println("GPU acceleration enabled: " + gpuEnabled);
        OptimizationRequestHandler.SETTING_GPU = gpuEnabled;

        // 设备检测与设置开关无关，只做一次：这样设置页即使没开 GPU 也能显示它是否可用。
        // 搜索是否真的走 GPU 仍由 SETTING_GPU && canUseGpu 决定。
        if (!gpuDetectionStarted) {
            gpuDetectionStarted = true;
            gpuStatus = "pending";
            final Device device = KernelManager.instance().bestDevice();
            Main.BEST_DEVICE_ID = device.getDeviceId();

            System.out.println(KernelManager.instance().bestDevice().getType());


            ExecutorService t = Executors.newFixedThreadPool(3);

            t.execute(() -> {
                try {
                    final boolean isIntel = KernelManager
                            .instance()
                            .bestDevice()
                            .toString()
                            .toLowerCase()
                            .contains("intel");
                    if (isIntel) {
                        System.out.println("Disabling GPU acceleration: Intel card detected");
                        canUseGpu = false;
                        gpuStatus = "intel";
                        return;
                    }

                    final Kernel testKernel = new Kernel() {
                        @Override
                        public void run() {

                        }
                    };
                    if (!testKernel.isRunningCL()) {
                        System.out.println("Disabling GPU acceleration: Non CL device detected");
                        canUseGpu = false;
                        gpuStatus = "nocl";
                        return;
                    }
                    testKernel.dispose();
                    gpuStatus = "ok";

                } catch (final Exception e) {
                    canUseGpu = false;
                    gpuStatus = "error";
                    System.out.println("Error detecting GPU");
                }
            });
        }
    }

    public OptimizationRequestHandler(final BaseStatsDb baseStatsDb,
                                      final HeroDb heroDb,
                                      final ItemDb itemDb) {
        this.baseStatsDb = baseStatsDb;
        this.heroDb = heroDb;
        this.itemDb = itemDb;
        instance = this;
        optimizationDbs = new HashMap<>();

        ExecutorService t = Executors.newFixedThreadPool(3);

        t.execute(() -> {
            permutations = new boolean[SET_EXPONENTIAL];
        });
    }

    @Override
    public void handle(final HttpExchange exchange) throws IOException {
        System.out.println("===================== OptimizationRequestHandler =====================");
        final String path = exchange.getRequestURI().getPath();

        System.out.println("Path: " + path);

        try {
            switch (path) {
                case "/optimization/prepareExecution":
                    sendResponse(exchange, prepareExecution());
                    System.out.println("Sent response");
                    return;
                case "/optimization/deleteExecution":
                    final IdRequest deleteExecutionRequest = parseRequest(exchange, IdRequest.class);
                    sendResponse(exchange, deleteExecutionRequest(deleteExecutionRequest));
                    System.out.println("Sent response");
                case "/optimization/optimizationRequest":
                    Main.interrupt = false;
                    final OptimizationRequest optimizationRequest = parseRequest(exchange, OptimizationRequest.class);
                    sendResponse(exchange, handleOptimizationRequest(optimizationRequest));
                    System.out.println("Sent response");
                    return;
                case "/optimization/optimizationFilterRequest":
                    final OptimizationRequest optimizationFilterRequest = parseRequest(exchange, OptimizationRequest.class);
                    sendResponse(exchange, handleOptimizationFilterRequest(optimizationFilterRequest));
                    System.out.println("Sent response");
                    return;
                case "/optimization/getResultRows":
                    final GetResultRowsRequest getResultRowsRequest = parseRequest(exchange, GetResultRowsRequest.class);
                    System.out.println(getResultRowsRequest);
                    sendResponse(exchange, handleGetResultRowsRequest(getResultRowsRequest));
                    System.out.println("Sent response");
                    return;
                case "/optimization/editResultRows":
                    final EditResultRowsRequest editResultRowsRequest = parseRequest(exchange, EditResultRowsRequest.class);
                    System.out.println(editResultRowsRequest);
                    sendResponse(exchange, handleEditResultRowsRequest(editResultRowsRequest));
                    System.out.println("Sent response");
                    return;
                case "/optimization/getProgress":
                    sendResponse(exchange, handleGetProgressRequest());
                    System.out.println("Sent response");
                    return;
                case "/optimization/inProgress":
                    sendResponse(exchange, handleInProgressRequest());
                    System.out.println("Sent response");
                    return;
                case "/optimization/getModItems":
                    final IdRequest getModItemsRequest = parseRequest(exchange, IdRequest.class);
                    sendResponse(exchange, handleGetModItemsRequest(getModItemsRequest));
                    System.out.println("Sent response");
                    return;
                default:
                    System.out.println("No handler found for " + path);
            }
        } catch (final RuntimeException e) {
            System.err.println(e);
            e.printStackTrace();
        } finally {
            Main.interrupt = false;
        }

        System.out.println("Sent error");
        sendResponse(exchange, "ERROR");
    }

    public String handleGetModItemsRequest(final IdRequest request) {
        return null;
    }

    public String handleInProgressRequest() {
        final GetInProgressResponse response = GetInProgressResponse.builder()
                .inProgress(inProgress)
                .build();

        return gson.toJson(response);
    }

    public String handleGetProgressRequest() {
        final TopKResultCollector collector = activeResultCollector;
        final OptimizationResponse response = OptimizationResponse.builder()
                .searched(searchedCounter.get())
                .results(resultsCounter.get())
                .retained(collector == null ? 0 : collector.size())
                .build();

        return gson.toJson(response);
    }

    public String handleOptimizationFilterRequest(final OptimizationRequest request) {
        final OptimizationDb optimizationDb = optimizationDbs.get(request.getExecutionId());

        if (optimizationDb == null) {
            return "";
        }

        final boolean hasExcludedGearIds = CollectionUtils.isNotEmpty(request.getExcludedGearIds());
        final Map<String, String> excludedGearIds = new HashMap<>();
        if (hasExcludedGearIds) {
            for (final String gearId : request.getExcludedGearIds()) {
                excludedGearIds.put(gearId, gearId);
            }
        }

        heroDb.saveOptimizationRequest(request);
        final HeroStats[] heroStats = optimizationDb.getAllHeroStats();
        final int[] indices = new int[heroStats.length];
        final java.util.Set<String> ids = new HashSet<>();
        int count = 0;

        for (int i = 0; i < heroStats.length; i++) {
            final HeroStats heroStatsInstance = heroStats[i];
            if (passesUpdatedFilter(request, heroStatsInstance)) {
                boolean passesGearIdFilter = true;
                if (hasExcludedGearIds) {
                    for (final String gearId : heroStatsInstance.items) {
                        if (excludedGearIds.containsKey(gearId)) {
                            passesGearIdFilter = false;
                            break;
                        }
                    }
                }

                if (passesGearIdFilter) {
                    indices[count] = i;
                    ids.add(heroStatsInstance.getId());
                    count++;
                }
            }
        }

//        System.out.println("Indices count: " + count);
        optimizationDb.setFilteredIds(ids, count);

        return "";
    }

    private boolean passesUpdatedFilter(final OptimizationRequest request, final HeroStats heroStats) {
        return heroStats.getAtk() >= request.getInputAtkMinLimit() && heroStats.getAtk() <= request.getInputAtkMaxLimit()
            && heroStats.getHp() >= request.getInputHpMinLimit() && heroStats.getHp() <= request.getInputHpMaxLimit()
            && heroStats.getDef() >= request.getInputDefMinLimit() && heroStats.getDef() <= request.getInputDefMaxLimit()
            && heroStats.getSpd() >= request.getInputSpdMinLimit() && heroStats.getSpd() <= request.getInputSpdMaxLimit()
            && heroStats.getCr() >= request.getInputCrMinLimit() && heroStats.getCr() <= request.getInputCrMaxLimit()
            && heroStats.getCd() >= request.getInputCdMinLimit() && heroStats.getCd() <= request.getInputCdMaxLimit()
            && heroStats.getEff() >= request.getInputEffMinLimit() && heroStats.getEff() <= request.getInputEffMaxLimit()
            && heroStats.getRes() >= request.getInputResMinLimit() && heroStats.getRes() <= request.getInputResMaxLimit()
            && heroStats.getCp() >= request.getInputMinCpLimit() && heroStats.getCp() <= request.getInputMaxCpLimit()
            && heroStats.getHpps() >= request.getInputMinHppsLimit() && heroStats.getHpps() <= request.getInputMaxHppsLimit()
            && heroStats.getEhp() >= request.getInputMinEhpLimit() && heroStats.getEhp() <= request.getInputMaxEhpLimit()
            && heroStats.getEhpps() >= request.getInputMinEhppsLimit() && heroStats.getEhpps() <= request.getInputMaxEhppsLimit()
            && heroStats.getDmg() >= request.getInputMinDmgLimit() && heroStats.getDmg() <= request.getInputMaxDmgLimit()
            && heroStats.getDmgps() >= request.getInputMinDmgpsLimit() && heroStats.getDmgps() <= request.getInputMaxDmgpsLimit()
            && heroStats.getMcdmg() >= request.getInputMinMcdmgLimit() && heroStats.getMcdmg() <= request.getInputMaxMcdmgLimit()
            && heroStats.getMcdmgps() >= request.getInputMinMcdmgpsLimit() && heroStats.getMcdmgps() <= request.getInputMaxMcdmgpsLimit()
            && heroStats.getDmgh() >= request.getInputMinDmgHLimit() && heroStats.getDmgh() <= request.getInputMaxDmgHLimit()
            && heroStats.getDmgd() >= request.getInputMinDmgDLimit() && heroStats.getDmgd() <= request.getInputMaxDmgDLimit()
            && heroStats.getSec1() >= request.getInputMinSec1Limit() && heroStats.getSec1() <= request.getInputMaxSec1Limit()
            && heroStats.getSec2() >= request.getInputMinSec2Limit() && heroStats.getSec2() <= request.getInputMaxSec2Limit()
            && heroStats.getSec3() >= request.getInputMinSec3Limit() && heroStats.getSec3() <= request.getInputMaxSec3Limit()
            && heroStats.getScore() >= request.getInputMinScoreLimit() && heroStats.getScore() <= request.getInputMaxScoreLimit()
            && heroStats.getBs() >= request.getInputMinBSLimit() && heroStats.getBs() <= request.getInputMaxBSLimit()
            && heroStats.getPriority() >= request.getInputMinPriorityLimit() && heroStats.getPriority() <= request.getInputMaxPriorityLimit()
            && heroStats.getUpgrades() >= request.getInputMinUpgradesLimit() && heroStats.getUpgrades() <= request.getInputMaxUpgradesLimit()
            && heroStats.getConversions() >= request.getInputMinConversionsLimit() && heroStats.getConversions() <= request.getInputMaxConversionsLimit()
            && heroStats.getEq() >= request.getInputMinEquippedLimit() && heroStats.getEq() <= request.getInputMaxEquippedLimit();
    }

    public String prepareExecution() {
        final String executionId = UUID.randomUUID().toString();

        optimizationDbs.put(executionId, new OptimizationDb());

        return executionId;
    }

    public String deleteExecutionRequest(final IdRequest request) {
        if (request.getId() == null) {
            return "";
        }

        optimizationDbs.remove(request.getId());

        return "";
    }

    public String handleOptimizationRequest(final OptimizationRequest request) {
        try {
            heroDb.saveOptimizationRequest(request);
            System.gc();

            return optimize(request, HeroStats.builder()
                    .atk(request.getAtk())
                    .hp(request.getHp())
                    .spd(request.getSpd())
                    .def(request.getDef())
                    .cr(request.getCr())
                    .cd(request.getCd())
                    .eff(request.getEff())
                    .res(request.getRes())
                    .dac(request.getDac())
                    .build());
        } catch (final Exception e) {
            inProgress = false;
            throw new RuntimeException("Optimization request failed", e);
        }
    }

    private String handleGetResultRowsRequest(final GetResultRowsRequest request) {
        if (request.getExecutionId() == null) {
            final GetResultRowsResponse response = GetResultRowsResponse.builder()
                    .heroStats(new HeroStats[]{})
                    .maximum(0)
                    .build();
            return gson.toJson(response);
        }
        final OptimizationDb optimizationDb = optimizationDbs.get(request.getExecutionId());
        if (optimizationDb == null) {
            return "";
        }

        final String heroId = request.getOptimizationRequest().getHeroId();
        final List<HeroStats> builds = heroDb.getBuildsForHero(heroId);
        final java.util.Set<String> buildHashes = builds.stream()
                .map(HeroStats::getBuildHash)
                .collect(Collectors.toSet());

        optimizationDb.sort(request.getSortColumn(), request.getSortOrder());
        final HeroStats[] heroStats = optimizationDb.getRows(request.getStartRow(), request.getEndRow());

        if (heroStats != null) {
            for (final HeroStats build : heroStats) {
                if (build == null) {
                    continue;
                }
                final String hash = build.getBuildHash();
                if (buildHashes.contains(hash)) {
                    build.setProperty("star");
                } else {
                    build.setProperty("none");
                }
            }
        }

        final long maximum = optimizationDb.getMaximum();
        final GetResultRowsResponse response = GetResultRowsResponse.builder()
                .heroStats(heroStats)
                .maximum(maximum)
                .build();
        return gson.toJson(response);
    }

    private String handleEditResultRowsRequest(final EditResultRowsRequest request) {
        final OptimizationDb optimizationDb = optimizationDbs.get(request.getExecutionId());
        if (optimizationDb == null) {
            return "";
        }

        final HeroStats[] heroStats = optimizationDb.getRows(request.getIndex(), request.getIndex() + 1);
        if (heroStats.length == 0) {
            return "";
        }

        final HeroStats heroStat = heroStats[0];

        heroStat.setProperty(request.getProperty());
//        System.out.println(heroStat);

        return "";
    }

    public void fillAccs(StatCalculator statCalculator, Item[] items, HeroStats base, Map<String, float[]> accumulatorArrsByItemId) {
        for (int i = 0; i < items.length; i++) {
            items[i].tempStatAccArr = statCalculator.getNewStatAccumulatorArr(base, items[i], accumulatorArrsByItemId);
        }
    }

    public float[] flattenAccArrs(final Item[] items, final StatCalculator statCalculator) {
        final int outputSize = items.length * ARG_COUNT;
        final float[] output = new float[outputSize];

        for (int i = 0; i < items.length; i++) {
            final Item item = items[i];
            System.arraycopy(item.tempStatAccArr, 0, output, i * 17, ARG_COUNT - 5);
            output[i*ARG_COUNT + ARG_COUNT - 5] = item.set.index;
            output[i*ARG_COUNT + ARG_COUNT - 4] = item.priority;
            output[i*ARG_COUNT + ARG_COUNT - 3] = item.upgradeable;
            output[i*ARG_COUNT + ARG_COUNT - 2] = item.convertable;
            output[i*ARG_COUNT + ARG_COUNT - 1] = item.alreadyEquipped;

            // 0 atk
            // 1 hp
            // 2 def
            // 3 -
            // 4 -
            // 5 -
            // 6 cr
            // 7 cd
            // 8 eff
            // 9 res
            // 10 spd
            // 11 score
            // 12 set
            // 13 prio
            // 14 upg
            // 15 conv
            // 16 eq
        }

        return output;
    }

    // Compute a power of two less than or equal to `n`
    public static int findPreviousPowerOf2(int n) {
        // set all bits after the last set bit
        n = n | (n >> 1);
        n = n | (n >> 2);
        n = n | (n >> 4);
        n = n | (n >> 8);
        n = n | (n >> 16);

        // drop all but the last set bit from `n`
        return n - (n >> 1);
    }

    @SneakyThrows
    public String optimize(final OptimizationRequest request, final HeroStats unused) {
        long startTime = System.currentTimeMillis();
        final StatCalculator statCalculator = new StatCalculator();
        final OptimizationDb optimizationDb = optimizationDbs.get(request.getExecutionId());
        if (optimizationDb == null) {
            return "";
        }

        inProgress = true;
        final HeroStats base = baseStatsDb.getHeroStatsByName(request.hero.name);
        System.out.println("Started optimization request");
        addCalculatedFields(request);
        // 重铸口径已改为按每件装备的 predictReforge 标记，不再需要全局开关
        final List<Item> rawItems = request.getItems();
        rawItems.forEach(x -> itemDb.calculateWss(x));

        final List<Set> firstSets = request.getInputSetsOne();
        rawItems.sort(Comparator.comparing(Item::getSet));
        final List<Item> priorityItems = new ArrayList<>();
        final List<Item> otherItems = new ArrayList<>();
        for (Item item : rawItems) {
            if (firstSets.contains(item.getSet())) {
                priorityItems.add(item);
            } else {
                otherItems.add(item);
            }
        }

        priorityItems.addAll(otherItems);
        final List<Item> items = priorityItems;

        items.forEach(item -> {
            final String id = request.hero.getId();
            final String equippedId = item.getEquippedById();

            if (!StringUtils.equals(id, equippedId) && StringUtils.isNotBlank(equippedId)) {
                item.alreadyEquipped = 1;
            }
        });

        final int maximumResults = Math.min(SETTING_MAXIMUM_RESULTS, MAX_RETAINED_RESULTS);
        final TopKResultCollector resultCollector = new TopKResultCollector(
                maximumResults,
                request.getResultPriority(),
                request.getResultDislike());
        activeResultCollector = resultCollector;
        System.out.println("Top-K result capacity: " + maximumResults);

        final Map<Gear, List<Item>> itemsByGear = buildItemsByGear(items);

        final Map<String, float[]> accumulatorArrsByItemId = new ConcurrentHashMap<>(new HashMap<>());
        // CPU 求解以前只用 2 个线程。这里按核数放开，并预留 OPTIMIZER_RESERVED_CORES 个逻辑线程给
        // 模拟器、界面和系统；工作线程再降到低于正常的优先级，模拟器等前台程序需要 CPU 时会优先得到。
        final int optimizerThreads = Math.max(2, Runtime.getRuntime().availableProcessors() - OPTIMIZER_RESERVED_CORES);
        final ThreadFactory optimizerThreadFactory = runnable -> {
            final Thread thread = new Thread(runnable, "optimizer-worker");
            thread.setPriority(Thread.NORM_PRIORITY - 1);
            return thread;
        };
        final ExecutorService executorService = Executors.newFixedThreadPool(optimizerThreads, optimizerThreadFactory);
        System.out.println("Optimizer worker threads: " + optimizerThreads);
        searchedCounter = new AtomicLong(0);
        resultsCounter = new AtomicLong(0);

        final long wSize = itemsByGear.get(Gear.WEAPON).size();
        final long hSize = itemsByGear.get(Gear.HELMET).size();
        final long aSize = itemsByGear.get(Gear.ARMOR).size();
        final long nSize = itemsByGear.get(Gear.NECKLACE).size();
        final long rSize = itemsByGear.get(Gear.RING).size();
        final long bSize = itemsByGear.get(Gear.BOOTS).size();

        final Item[] allweapons = itemsByGear.get(Gear.WEAPON).toArray(new Item[0]);
        final Item[] allhelmets = itemsByGear.get(Gear.HELMET).toArray(new Item[0]);
        final Item[] allarmors = itemsByGear.get(Gear.ARMOR).toArray(new Item[0]);
        final Item[] allnecklaces = itemsByGear.get(Gear.NECKLACE).toArray(new Item[0]);
        final Item[] allrings = itemsByGear.get(Gear.RING).toArray(new Item[0]);
        final Item[] allboots = itemsByGear.get(Gear.BOOTS).toArray(new Item[0]);

        fillAccs(statCalculator, allweapons, base, accumulatorArrsByItemId);
        fillAccs(statCalculator, allhelmets, base, accumulatorArrsByItemId);
        fillAccs(statCalculator, allarmors, base, accumulatorArrsByItemId);
        fillAccs(statCalculator, allnecklaces, base, accumulatorArrsByItemId);
        fillAccs(statCalculator, allrings, base, accumulatorArrsByItemId);
        fillAccs(statCalculator, allboots, base, accumulatorArrsByItemId);

        final boolean isShortCircuitable4PieceSet = request.getSetFormat() == 1 || request.getSetFormat() == 2;

        System.out.println("OUTPUTSTART");

        // 伤害设置（愤怒套、穿透套、目标防御）属于英雄自身，需要在 setBaseValues 之前写入英雄
        request.hero.setDamageMultipliers(request.damageMultipliers);
        heroDb.getHeroById(request.hero.getId()).setDamageMultipliers(request.getDamageMultipliers());
        statCalculator.setBaseValues(base, request.hero);

        final float[] flattenedWeaponAccs = flattenAccArrs(allweapons, statCalculator);
        final float[] flattenedHelmetAccs = flattenAccArrs(allhelmets, statCalculator);
        final float[] flattenedArmorAccs = flattenAccArrs(allarmors, statCalculator);
        final float[] flattenedNecklaceAccs = flattenAccArrs(allnecklaces, statCalculator);
        final float[] flattenedRingAccs = flattenAccArrs(allrings, statCalculator);
        final float[] flattenedBootAccs = flattenAccArrs(allboots, statCalculator);

        final Hero hero = request.hero;

        final float atkSetBonus = 0.45f * base.atk;
        final float hpSetBonus = 0.20f * base.hp;
        final float defSetBonus = 0.20f * base.def;

        final float speedSetBonus = 0.25f * base.spd;
        final float revengeSetBonus = 0.12f * base.spd;
        final float reversalSetBonus = 0.15f * base.spd;

        final float bonusBaseAtk = base.atk + base.atk * (hero.bonusAtkPercent + hero.aeiAtkPercent) / 100f + hero.bonusAtk + hero.aeiAtk;
        final float bonusBaseHp = base.hp + base.hp * (hero.bonusHpPercent + hero.aeiHpPercent) / 100f + hero.bonusHp + hero.aeiHp;
        final float bonusBaseDef = base.def + base.def * (hero.bonusDefPercent + hero.aeiDefPercent) / 100f + hero.bonusDef + hero.aeiDef;

        final float bonusMaxAtk;
        final float bonusMaxHp;
        final float bonusMaxDef;

        if (base.bonusStats == null) {
            bonusMaxAtk = 1 + hero.finalAtkMultiplier / 100;
            bonusMaxHp = 1 + hero.finalHpMultiplier / 100;
            bonusMaxDef = 1 + hero.finalDefMultiplier / 100;
        } else {
            bonusMaxAtk = 1 + base.bonusStats.bonusMaxAtkPercent/100f + hero.finalAtkMultiplier / 100;
            bonusMaxHp = 1 + base.bonusStats.bonusMaxHpPercent/100f + hero.finalHpMultiplier / 100;
            bonusMaxDef = 1 + base.bonusStats.bonusMaxDefPercent/100f + hero.finalDefMultiplier / 100;
        }

        final DamageMultipliers damageSettings = hero.getDamageMultipliers();
        final float penSetDmgBonus = (damageSettings.getTargetDefense()/300f + 1) / (0.00283333f * damageSettings.getTargetDefense() + 1);

        final int SETTING_RAGE_SET = damageSettings.isRageSetBonus() ? 1 : 0;
        final int SETTING_PEN_SET = damageSettings.isPenetrationSetBonus() ? 1 : 0;

        final long maxPerms = wSize * hSize * aSize * nSize * rSize * bSize;

        final GpuOptimizerKernel kernel;


//        System.out.println();

//        System.out.println("multis");
//        System.out.println(request.damageMultipliers.toString());

        if (SETTING_GPU && canUseGpu && maxPerms >= 20_000_000) {
            // GPU Optimize

//            final int max = 2097152;
            final int max = 1048576;

            kernel = selectKernel(
                    request,
                    flattenedWeaponAccs,
                    flattenedHelmetAccs,
                    flattenedArmorAccs,
                    flattenedNecklaceAccs,
                    flattenedRingAccs,
                    flattenedBootAccs,
                    bonusBaseAtk,
                    bonusBaseDef,
                    bonusBaseHp,
                    atkSetBonus,
                    hpSetBonus,
                    defSetBonus,
                    speedSetBonus,
                    revengeSetBonus,
                    reversalSetBonus,
                    penSetDmgBonus,
                    damageSettings.getTargetDefense(),
                    bonusMaxAtk,
                    bonusMaxDef,
                    bonusMaxHp,
                    SETTING_RAGE_SET,
                    SETTING_PEN_SET,
                    base,
                    hero,
                    ARG_COUNT,
                    wSize,
                    hSize,
                    aSize,
                    nSize,
                    rSize,
                    bSize,
                    max
            );

            try {

                int maxWorkGroupSize = 64;

                try {
                    //                final Device bestDevice = KernelManager.instance().bestDevice();

                    List<OpenCLPlatform> platforms = OpenCLPlatform.getUncachedOpenCLPlatforms();
                    final Optional<OpenCLDevice> bestDevice = platforms.stream()
                            .flatMap(x -> x.getOpenCLDevices().stream())
                            .filter(x -> x.getDeviceId() == Main.BEST_DEVICE_ID)
                            .findFirst();

                    System.out.println(bestDevice);

                    final int kernelMaxWorkGroupSize = kernel.getKernelMaxWorkGroupSize(bestDevice.get());
                    System.out.println("Kernel max work group size: " + kernelMaxWorkGroupSize);

                    maxWorkGroupSize = kernelMaxWorkGroupSize;
                    System.out.println("Kernel max work group size power of 2: " + maxWorkGroupSize);
                } catch (final Exception e) {
                    e.printStackTrace();
                    System.out.println("Could not find max work group size. Defaulting.");
                }

                final int finalMaxWorkGroupSize = maxWorkGroupSize;

                kernel.setExecutionModeWithoutFallback(Kernel.EXECUTION_MODE.GPU);

                final AtomicInteger executionCounter = new AtomicInteger(0);

                final Map<String, PassesContainer> passesPool = new HashMap<>();

                // 设备和 Range 只查一次。之前每个批次都会重新枚举 OpenCL 平台和设备，批次很多时开销明显。
                List<OpenCLPlatform> platforms = OpenCLPlatform.getUncachedOpenCLPlatforms();
                final Optional<OpenCLDevice> bestDevice = platforms.stream()
                        .flatMap(x -> x.getOpenCLDevices().stream())
                        .filter(x -> x.getDeviceId() == Main.BEST_DEVICE_ID)
                        .findFirst();
                final Range range = bestDevice.get().createRange(max, finalMaxWorkGroupSize);

                for (int i = 0; i < maxPerms / max + 1; i++) {
                    if (Main.interrupt)
                        break;

                    final int finalI = i;

                    final boolean[] passes;
                    final String passesId;
                    final Optional<PassesContainer> containerOptional = passesPool.values()
                            .stream()
                            .filter(x -> !x.isLocked())
                            .findFirst();
                    if (containerOptional.isPresent()) {
                        final PassesContainer container = containerOptional.get();
                        passes = container.getPasses();
                        passesId = container.getId();
                        container.setLocked(true);
                    } else {
                        try {
                            passes = new boolean[max];
                            passesId = String.valueOf(finalI);
                            passesPool.put(passesId, PassesContainer.builder()
                                    .id(passesId)
                                    .passes(passes)
                                    .locked(true)
                                    .build());
                        } catch (final OutOfMemoryError e) {
                            e.printStackTrace();
                            inProgress = false;

                            break;
                        }
                    }

                    while(executionCounter.get() > 1 && !Main.interrupt) {
                        Thread.sleep(10);
                    }

                    executionCounter.incrementAndGet();

                    kernel.setIteration(finalI);
                    kernel.setPasses(passes);
                    try {
                        kernel.execute(range);
                    } catch (final Exception e) {
                        System.err.println("GPU error, please try again. " + e);
                        inProgress = false;
                        break;
                    }


                    executorService.submit(() -> {
                        try {
                            searchedCounter.addAndGet(Math.min(max, maxPerms));

                            for (int j = 0; j < max; j++) {
                                final long iteration = ((long) finalI) * max + j;

                                //                    System.out.println(longSetMasks[0]);
                                //                    System.out.println(debug[j]);

                                if (passes[j]) {
                                    if (iteration >= maxPerms) {
                                        break;
                                    }
                                    if (Main.interrupt) {
                                        break;
                                    }

                                    final int b = (int) (iteration % bSize);
                                    final int r = (int) (((iteration - b) / bSize) % rSize);
                                    final int n = (int) (((iteration - r * bSize - b) / (bSize * rSize)) % nSize);
                                    final int a = (int) (((iteration - n * rSize * bSize - r * bSize - b) / (bSize * rSize * nSize)) % aSize);
                                    final int h = (int) (((iteration - a * nSize * rSize * bSize - n * rSize * bSize - r * bSize - b) / (bSize * rSize * nSize * aSize)) % hSize);
                                    final int w = (int) (((iteration - h * aSize * nSize * rSize * bSize - a * nSize * rSize * bSize - n * rSize * bSize - r * bSize - b) / (bSize * rSize * nSize * aSize * hSize)) % wSize);

                                    final Item weapon = allweapons[w];
                                    final Item helmet = allhelmets[h];
                                    final Item armor = allarmors[a];
                                    final Item necklace = allnecklaces[n];
                                    final Item ring = allrings[r];
                                    final Item boots = allboots[b];

                                    final Item[] collectedItems = new Item[]{weapon, helmet, armor, necklace, ring, boots};
                                    final int[] collectedSets = statCalculator.buildSetsArr(collectedItems);

                                    final int reforges = weapon.upgradeable + helmet.upgradeable + armor.upgradeable + necklace.upgradeable + ring.upgradeable + boots.upgradeable;
                                    final int conversions = weapon.convertable + helmet.convertable + armor.convertable + necklace.convertable + ring.convertable + boots.convertable;
                                    final int alreadyEquipped = weapon.alreadyEquipped + helmet.alreadyEquipped + armor.alreadyEquipped + necklace.alreadyEquipped + ring.alreadyEquipped + boots.alreadyEquipped;
                                    final int priority = weapon.priority + helmet.priority + armor.priority + necklace.priority + ring.priority + boots.priority;
                                    final HeroStats result = statCalculator.addAccumulatorArrsToHero(base, new float[][]{weapon.tempStatAccArr, helmet.tempStatAccArr, armor.tempStatAccArr, necklace.tempStatAccArr, ring.tempStatAccArr, boots.tempStatAccArr}, collectedSets, request.hero, reforges, conversions, alreadyEquipped, priority, Boolean.TRUE.equals(request.getInputImprintCircuitCd()));

                                    result.setSets(collectedSets);

                                    // The GPU kernel decides passes[] from its own float maths, which can differ by a
                                    // point from the stored stats. Re-check with the HeroStats that get displayed so
                                    // the grid never shows rows outside the requested limits.
                                    if (!passesUpdatedFilter(request, result)) {
                                        continue;
                                    }

                                    final long resultIndex = resultsCounter.getAndIncrement();
                                    // 明显比当前最差保留结果还差的候选，直接丢弃，不构建装备列表
                                    if (!resultCollector.mayRetain(result)) {
                                        continue;
                                    }

                                    result.setId(String.valueOf(resultIndex));
                                    result.setItems(ImmutableList.of(allweapons[w].getId(), allhelmets[h].getId(), allarmors[a]
                                            .getId(), allnecklaces[n].id, allrings[r].id, allboots[b].id));
                                    result.setModIds(ImmutableList.of(allweapons[w].getModId(), allhelmets[h].getModId(), allarmors[a]
                                            .getModId(), allnecklaces[n].modId, allrings[r].modId, allboots[b].modId));
                                    result.setMods(Lists.newArrayList(allweapons[w].getMod(), allhelmets[h].getMod(), allarmors[a]
                                            .getMod(), allnecklaces[n].getMod(), allrings[r].getMod(), allboots[b].getMod()));
                                    result.setReforged(Lists.newArrayList(allweapons[w].isPredictReforge(), allhelmets[h].isPredictReforge(),
                                            allarmors[a].isPredictReforge(), allnecklaces[n].isPredictReforge(), allrings[r].isPredictReforge(),
                                            allboots[b].isPredictReforge()));
                                    resultCollector.offer(result);
                                }
                            }

                            passesPool.get(passesId).setLocked(false);
                            executionCounter.decrementAndGet();
                        } catch (final Exception e) {
                            e.printStackTrace();
                        }
                    });

                }
            } finally {
                System.out.println("DISPOSE");
                kernel.dispose();
            }
        } else {
            // CPU Optimize

            // 每个 (武器, 头盔) 组合提交一个任务，而不是每把武器一个：线程数放开后，任务够多、粒度够细，
            // 才不会出现「只剩少数几个长任务还在跑，其它线程空转」。
            // 各部位的属性累加数组已经由 fillAccs 写入 item.tempStatAccArr，直接读取即可，不必在最内层循环里查 Map。

            // 套装检查只取决于 6 件装备的套装编号，不依赖属性，比算完整面板便宜得多，所以放在最前面：
            // 套装组合不在查找表里的，直接跳过后面的属性计算（GPU 内核也是先查表再算属性）。
            // 查表下标和 passesFilter 里一致：6 个套装编号升序排列后交给 calculateSetIndex。
            // setFormat == 0 时表里全是 true，不用查。
            final boolean[] setTable = request.boolArr;
            final boolean checkSetFirst = request.getSetFormat() != 0 && setTable != null;
            for (int w = 0; w < wSize; w++) {
                final Item weapon = allweapons[w];
                final float[] weaponAccumulatorArr = weapon.tempStatAccArr;
                final int weaponSetIndex = weapon.set.index;

                for (int h = 0; h < hSize; h++) {
                    final Item helmet = allhelmets[h];
                    final float[] helmetAccumulatorArr = helmet.tempStatAccArr;
                    final int helmetSetIndex = helmet.set.index;

                executorService.submit(() -> {
                    try {
                            // 每个任务自己的临时数组，用来排序 6 个套装编号（不能在线程间共享）
                            final int[] setScratch = new int[6];

                            for (int a = 0; a < aSize; a++) {
                                final Item armor = allarmors[a];
                                final float[] armorAccumulatorArr = armor.tempStatAccArr;
                                final int armorSetIndex = armor.set.index;

                                // For 4 piece sets, we can short circuit if the first 3 pieces don't match possible sets,
                                // but only if the items are sorted & prioritized by set.
                                if (isShortCircuitable4PieceSet) {
                                    if (!(firstSets.contains(weapon.getSet())
                                            ||    firstSets.contains(helmet.getSet())
                                            ||    firstSets.contains(armor.getSet()))) {
                                        // continue not return because other helmets may work
                                        break;
                                    }
                                }

                                for (int n = 0; n < nSize; n++) {
                                    final Item necklace = allnecklaces[n];
                                    final float[] necklaceAccumulatorArr = necklace.tempStatAccArr;
                                    final int necklaceSetIndex = necklace.set.index;

                                    for (int r = 0; r < rSize; r++) {
                                        final Item ring = allrings[r];
                                        final float[] ringAccumulatorArr = ring.tempStatAccArr;
                                        final int ringSetIndex = ring.set.index;

                                        // 已搜索数量先在本线程累计，跑完这一轮靴子再一次性加到全局计数器，
                                        // 避免多线程在最内层循环里争抢同一个原子变量
                                        int searchedInRow = 0;

                                        for (int b = 0; b < bSize; b++) {
                                            if (Main.interrupt) {
                                                searchedCounter.addAndGet(searchedInRow);
                                                executorService.shutdownNow();
                                                return;
                                            }

                                            final Item boots = allboots[b];
                                            final float[] bootsAccumulatorArr = boots.tempStatAccArr;

                                            if (checkSetFirst) {
                                                setScratch[0] = weaponSetIndex;
                                                setScratch[1] = helmetSetIndex;
                                                setScratch[2] = armorSetIndex;
                                                setScratch[3] = necklaceSetIndex;
                                                setScratch[4] = ringSetIndex;
                                                setScratch[5] = boots.set.index;
                                                sortSetIndices(setScratch);
                                                if (!setTable[calculateSetIndex(setScratch)]) {
                                                    // 被套装筛选排除的组合不计入「已搜索」：只统计真正算过属性的组合，
                                                    // 这样界面上的「Searched」反映的是实际评估过的数量（4 件套短路的 break 同理）
                                                    continue;
                                                }
                                            }

                                            final Item[] collectedItems = new Item[]{weapon, helmet, armor, necklace, ring, boots};
                                            final int[] collectedSets = statCalculator.buildSetsArr(collectedItems);
                                            final int reforges = weapon.upgradeable + helmet.upgradeable + armor.upgradeable + necklace.upgradeable + ring.upgradeable + boots.upgradeable;
                                            final int conversions = weapon.convertable + helmet.convertable + armor.convertable + necklace.convertable + ring.convertable + boots.convertable;
                                            final int alreadyEquipped = weapon.alreadyEquipped + helmet.alreadyEquipped + armor.alreadyEquipped + necklace.alreadyEquipped + ring.alreadyEquipped + boots.alreadyEquipped;
                                            final int priority = weapon.priority + helmet.priority + armor.priority + necklace.priority + ring.priority + boots.priority;
                                            final HeroStats result = statCalculator.addAccumulatorArrsToHero(
                                                    base,
                                                    new float[][]{weaponAccumulatorArr, helmetAccumulatorArr, armorAccumulatorArr, necklaceAccumulatorArr, ringAccumulatorArr, bootsAccumulatorArr},
                                                    collectedSets,
                                                    request.hero,
                                                    reforges,
                                                    conversions,
                                                    alreadyEquipped,
                                                    priority,
                                                    Boolean.TRUE.equals(request.getInputImprintCircuitCd()));
                                            searchedInRow++;
                                            //                                        final boolean passesFilter = true;

                                            final boolean passesFilter = passesFilter(result, request, collectedSets);
                                            result.setSets(collectedSets);
                                            if (passesFilter) {
                                                final long resultIndex = resultsCounter.getAndIncrement();
                                                // 明显比当前最差保留结果还差的候选，直接丢弃，不构建装备列表（结果数仍按上面计数）
                                                if (!resultCollector.mayRetain(result)) {
                                                    continue;
                                                }
                                                result.setId(String.valueOf(resultIndex));

                                                result.setItems(ImmutableList.of(
                                                        weapon.getId(),
                                                        helmet.getId(),
                                                        armor.getId(),
                                                        necklace.getId(),
                                                        ring.getId(),
                                                        boots.getId()
                                                ));
                                                result.setModIds(ImmutableList.of(
                                                        weapon.getModId(),
                                                        helmet.getModId(),
                                                        armor.getModId(),
                                                        necklace.getModId(),
                                                        ring.getModId(),
                                                        boots.getModId()
                                                ));
                                                result.setMods(Lists.newArrayList(
                                                        weapon.getMod(),
                                                        helmet.getMod(),
                                                        armor.getMod(),
                                                        necklace.getMod(),
                                                        ring.getMod(),
                                                        boots.getMod()
                                                ));
                                                result.setReforged(Lists.newArrayList(
                                                        weapon.isPredictReforge(),
                                                        helmet.isPredictReforge(),
                                                        armor.isPredictReforge(),
                                                        necklace.isPredictReforge(),
                                                        ring.isPredictReforge(),
                                                        boots.isPredictReforge()
                                                ));

                                                resultCollector.offer(result);
                                            }
                                        }
                                        searchedCounter.addAndGet(searchedInRow);
                                    }
                                }
                            }
                    } catch (final Exception e) {
                        inProgress = false;
                        e.printStackTrace();
                    }
                });
                }
            }
        }


        System.out.println("DONE");

        try {
            executorService.shutdown();
            executorService.awaitTermination(50000000, TimeUnit.SECONDS);
            // 等所有任务真正跑完再打印耗时（以前打印在提交任务之后，CPU 路径下只是提交耗时）
            System.out.printf("*** Time taken: %s ms%n", System.currentTimeMillis() - startTime);

            try {
                final HeroStats[] retainedResults = resultCollector.toArray();
                final int retainedCount = retainedResults.length;
                System.out.println("Matched results: " + resultsCounter.get());
                System.out.println("Retained Top-K results: " + retainedCount);

                optimizationDb.setResultHeroes(retainedResults, retainedCount);

                System.out.println("OPTIMIZATION_REQUEST_END");
                System.out.println("PROGRESS: [" + retainedCount + "]");
                OptimizationResponse response = OptimizationResponse.builder()
                        .searched(Math.min(searchedCounter.get(), maxPerms))
                        .results(resultsCounter.get())
                        .retained(retainedCount)
                        .build();

                inProgress = false;

                return gson.toJson(response);
            } catch (final Exception e) {
                inProgress = false;
                e.printStackTrace();
            }
        } catch (final Exception e) {
            inProgress = false;
            e.printStackTrace();
        }

        inProgress = false;

        return "";
    }

    public int[] convertSetsArrayIntoIndexArray(final int[] sets) {
        final int[] output = new int[]{0, 0, 0, 0, 0, 0};
        int count = 0;

        for (int i = 0; i < SET_COUNT; i++) {
            if (sets[i] > 0) {
                for (int j = 0; j < sets[i]; j++) {
                    output[count] = i;
                    count++;
                }
            }
        }

        return output;
    }

    public int[] convertSetsToSetCounters(final int[] sets) {
        final int[] output = new int[SET_COUNT];

        for (int i = 0; i < sets.length; i++) {
            output[sets[i]]++;
        }

        return output;
    }

    public boolean passesFilter(final HeroStats heroStats, final OptimizationRequest request, final int[] sets) {
        if (heroStats.atk < request.inputAtkMinLimit || heroStats.atk > request.inputAtkMaxLimit
                ||  heroStats.hp  < request.inputHpMinLimit  || heroStats.hp > request.inputHpMaxLimit
                ||  heroStats.def < request.inputDefMinLimit || heroStats.def > request.inputDefMaxLimit
                ||  heroStats.spd < request.inputSpdMinLimit || heroStats.spd > request.inputSpdMaxLimit
                ||  heroStats.cr < request.inputCrMinLimit   || heroStats.cr > request.inputCrMaxLimit
                ||  heroStats.cd < request.inputCdMinLimit   || heroStats.cd > request.inputCdMaxLimit
                ||  heroStats.eff < request.inputEffMinLimit || heroStats.eff > request.inputEffMaxLimit
                ||  heroStats.res < request.inputResMinLimit || heroStats.res > request.inputResMaxLimit
                ||  heroStats.cp < request.inputMinCpLimit || heroStats.cp > request.inputMaxCpLimit
                ||  heroStats.hpps < request.inputMinHppsLimit || heroStats.hpps > request.inputMaxHppsLimit
                ||  heroStats.ehp < request.inputMinEhpLimit || heroStats.ehp > request.inputMaxEhpLimit
                ||  heroStats.ehpps < request.inputMinEhppsLimit || heroStats.ehpps > request.inputMaxEhppsLimit
                ||  heroStats.dmg < request.inputMinDmgLimit || heroStats.dmg > request.inputMaxDmgLimit
                ||  heroStats.dmgps < request.inputMinDmgpsLimit || heroStats.dmgps > request.inputMaxDmgpsLimit
                ||  heroStats.mcdmg < request.inputMinMcdmgLimit || heroStats.mcdmg > request.inputMaxMcdmgLimit
                ||  heroStats.mcdmgps < request.inputMinMcdmgpsLimit || heroStats.mcdmgps > request.inputMaxMcdmgpsLimit
                ||  heroStats.dmgh < request.inputMinDmgHLimit || heroStats.dmgh > request.inputMaxDmgHLimit
                ||  heroStats.dmgd < request.inputMinDmgDLimit || heroStats.dmgd > request.inputMaxDmgDLimit
                ||  heroStats.sec1 < request.inputMinSec1Limit || heroStats.sec1 > request.inputMaxSec1Limit
                ||  heroStats.sec2 < request.inputMinSec2Limit || heroStats.sec2 > request.inputMaxSec2Limit
                ||  heroStats.sec3 < request.inputMinSec3Limit || heroStats.sec3 > request.inputMaxSec3Limit
                ||  heroStats.score < request.inputMinScoreLimit || heroStats.score > request.inputMaxScoreLimit
                ||  heroStats.bs < request.inputMinBSLimit || heroStats.bs > request.inputMaxBSLimit
                ||  heroStats.priority < request.inputMinPriorityLimit || heroStats.priority > request.inputMaxPriorityLimit
                ||  heroStats.upgrades < request.inputMinUpgradesLimit || heroStats.upgrades > request.inputMaxUpgradesLimit
                ||  heroStats.conversions < request.inputMinConversionsLimit || heroStats.conversions > request.inputMaxConversionsLimit
                ||  heroStats.eq < request.inputMinEquippedLimit || heroStats.eq > request.inputMaxEquippedLimit
        ) {
            return false;
        }

        final int[] indexArray = convertSetsArrayIntoIndexArray(sets);
        final int index = calculateSetIndex(indexArray);
        //        System.out.println(Arrays.toString(indexArray));

        return request.boolArr[index];
    }

    public Map<Gear, List<Item>> buildItemsByGear(final List<Item> items) {
        return ImmutableList.copyOf(Gear.values())
                .stream()
                .collect(Collectors.toMap(
                        Function.identity(),
                        gear -> items.stream()
                                .filter(x -> x.getGear() == gear)
                                .collect(Collectors.toList())));
    }

    public List<Set> getSetsOrElseAll(final List<Set> sets) {
        if (sets == null || sets.size() == 0) {
            return ImmutableList.of();
        }
        return sets;
    }

    private static final int POW_SET_5 = SET_COUNT * SET_COUNT * SET_COUNT * SET_COUNT * SET_COUNT;
    private static final int POW_SET_4 = SET_COUNT * SET_COUNT * SET_COUNT * SET_COUNT;
    private static final int POW_SET_3 = SET_COUNT * SET_COUNT * SET_COUNT;
    private static final int POW_SET_2 = SET_COUNT * SET_COUNT;
    private static final int POW_SET_1 = SET_COUNT;

//    private static final int POW_18_5 = 1889568;
//    private static final int POW_18_4 = 104976;
//    private static final int POW_18_3 = 5832;
//    private static final int POW_18_2 = 324;
//    private static final int POW_18_1 = 18;

    public int calculateSetIndex(final int[] indices) { // sorted, size 6
        return indices[0] * POW_SET_5
                + indices[1] * POW_SET_4
                + indices[2] * POW_SET_3
                + indices[3] * POW_SET_2
                + indices[4] * POW_SET_1
                + indices[5];
    }

    // https://java2blog.com/permutations-array-java/
    public List<List<Integer>> permute(int[] arr) {
        final List<List<Integer>> list = new ArrayList<>();
        permuteHelper(list, new ArrayList<>(), arr, new boolean[arr.length]);

        return list;
    }

    private void permuteHelper(final List<List<Integer>> list,
                               final List<Integer> resultList,
                               final int [] arr,
                               final boolean [] used) {

        // Base case
        if (resultList.size() == arr.length) {
            list.add(new ArrayList<>(resultList));
        } else {
            for (int i = 0; i < arr.length; i++) {
                if (used[i] || i > 0 && arr[i] == arr[i-1] && !used[i - 1]) {
                    // If element is already used
                    continue;
                }
                // choose element
                used[i] = true;
                resultList.add(arr[i]);

                // Explore
                permuteHelper(list, resultList, arr, used);

                // Unchoose element
                used[i] = false;
                resultList.remove(resultList.size() - 1);
            }
        }
    }

    /** 对 6 个套装编号做原地升序排序（插入排序，数组很短，比 Arrays.sort 开销小）。 */
    private static void sortSetIndices(final int[] arr) {
        for (int i = 1; i < arr.length; i++) {
            final int value = arr[i];
            int j = i - 1;
            while (j >= 0 && arr[j] > value) {
                arr[j + 1] = arr[j];
                j--;
            }
            arr[j + 1] = value;
        }
    }

    /**
     * 把 indices 的所有不重复排列在套装查找表里置 true。
     *
     * <p>结果与旧写法（permute 生成 List&lt;List&lt;Integer&gt;&gt; 再逐个 calculateSetIndex）相同，
     * 但在 int[] 上用「下一个排列」算法原地生成，不装箱、不产生临时 List。
     * 表里必须保留全部排列：CPU 路径按升序下标查表，GPU 内核按部位顺序（武器、头盔……）查表。</p>
     */
    private void markAllPermutations(final boolean[] table, final int[] indices) {
        final int[] arr = indices.clone();
        Arrays.sort(arr);
        do {
            table[calculateSetIndex(arr)] = true;
        } while (nextPermutation(arr));
    }

    /** 把 arr 原地变成字典序的下一个排列；已经是最后一个排列时返回 false（arr 变回升序）。 */
    private static boolean nextPermutation(final int[] arr) {
        int i = arr.length - 2;
        while (i >= 0 && arr[i] >= arr[i + 1]) {
            i--;
        }
        if (i < 0) {
            return false;
        }
        int j = arr.length - 1;
        while (arr[j] <= arr[i]) {
            j--;
        }
        final int tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
        for (int lo = i + 1, hi = arr.length - 1; lo < hi; lo++, hi--) {
            final int t = arr[lo];
            arr[lo] = arr[hi];
            arr[hi] = t;
        }
        return true;
    }

    public void addCalculatedFields(OptimizationRequest request) {
//        final boolean[] permutations = new boolean[SET_EXPONENTIAL];
//        final int[] setPermutationIndicesPlusOne = new int[SET_EXPONENTIAL];
        Arrays.fill(permutations, false);
//        int[] setSolutionCounters;

//        setSolutionCounters = new int[1];

        final List<Set> inputSets1 = getSetsOrElseAll(request.getInputSetsOne());
        final List<Set> inputSets2 = getSetsOrElseAll(request.getInputSetsTwo());
        final List<Set> inputSets3 = getSetsOrElseAll(request.getInputSetsThree());

        final int setFormat = request.getSetFormat();
        if (setFormat == 0) {
            // [0][0][0] All valid

            Arrays.fill(permutations, true);
//            setSolutionCounters = new int[1];
        } else if (setFormat == 1) {
            // [4][2][0]

            for (Set set1 : inputSets1) {
                for (Set set2 : inputSets2) {
                    final int[] indices = ArrayUtils.addAll(set1.getIndices(), set2.getIndices());

                    markAllPermutations(permutations, indices);
                    //                    System.out.println(Arrays.toString(indices));
                    //                    System.out.println(set1);
                    //                    System.out.println(set2);
                    //                    System.out.println(index1D);
                    //                    System.out.println("----");
                }
            }
        } else if (setFormat == 2) {
            // [4][0][0]

            final int[] missing = new int[]{0, 0};
            for (Set set1 : inputSets1) {
                final int[] indices = ArrayUtils.addAll(set1.getIndices(), missing);
                // 空位 a、b 只决定「多重集合」，顺序无关（markAllPermutations 会写入所有排列），所以只枚举 a <= b
                for (int a = 0; a < SET_COUNT; a++) {
                    for (int b = a; b < SET_COUNT; b++) {
                        final int[] indicesInstance = ArrayUtils.clone(indices);
                        indicesInstance[4] = a;
                        indicesInstance[5] = b;

                        markAllPermutations(permutations, indicesInstance);
                        //                        System.out.println(Arrays.toString(indicesInstance));
                        //                        System.out.println(set1);
                        //                        System.out.println(index1D);
                        //                        System.out.println("----");
                    }
                }
            }
        } else if (setFormat == 3) {
            // [2][0][0]
            final int[] missing = new int[]{0, 0, 0, 0};
            for (Set set1 : inputSets1) {
                final int[] indices = ArrayUtils.addAll(set1.getIndices(), missing);
                // 4 个空位 a、b、c、d 只决定「多重集合」，顺序无关（markAllPermutations 会写入所有排列），
                // 所以只枚举 a <= b <= c <= d：24^4 = 331,776 次降到 C(27,4) = 17,550 次
                for (int a = 0; a < SET_COUNT; a++) {
                    for (int b = a; b < SET_COUNT; b++) {
                        for (int c = b; c < SET_COUNT; c++) {
                            for (int d = c; d < SET_COUNT; d++) {
                                final int[] indicesInstance = ArrayUtils.clone(indices);
                                indicesInstance[2] = a;
                                indicesInstance[3] = b;
                                indicesInstance[4] = c;
                                indicesInstance[5] = d;

                                markAllPermutations(permutations, indicesInstance);
                                //                                System.out.println(Arrays.toString(indicesInstance));
                                //                                System.out.println(set1);
                                //                                System.out.println(index1D);
                                //                                System.out.println("----");
                            }
                        }
                    }
                }
            }

        } else if (setFormat == 4) {
            // [2][2][0]

            final int[] missing = new int[]{0, 0};
            for (Set set1 : inputSets1) {
                for (Set set2 : inputSets2) {
                    final int[] indices = ArrayUtils.addAll(ArrayUtils.addAll(set1.getIndices(), set2.getIndices()), missing);
                    // 空位 a、b 顺序无关，只枚举 a <= b
                    for (int a = 0; a < SET_COUNT; a++) {
                        for (int b = a; b < SET_COUNT; b++) {
                            final int[] indicesInstance = ArrayUtils.clone(indices);
                            indicesInstance[4] = a;
                            indicesInstance[5] = b;

                            markAllPermutations(permutations, indicesInstance);
                            //                            System.out.println(Arrays.toString(indicesInstance));
                            //                            System.out.println(set1);
                            //                            System.out.println(set2);
                            //                            System.out.println(index1D);
                            //                            System.out.println("----");
                        }
                    }
                }
            }
        } else if (setFormat == 5) {
            // [2][2][2]

            for (Set set1 : inputSets1) {
                for (Set set2 : inputSets2) {
                    for (Set set3 : inputSets3) {
                        final int[] indices = ArrayUtils.addAll(ArrayUtils.addAll(set1.getIndices(), set2.getIndices()), set3.getIndices());

                        markAllPermutations(permutations, indices);
                        //                        System.out.println(Arrays.toString(indices));
                        //                        System.out.println(set1);
                        //                        System.out.println(set2);
                        //                        System.out.println(set3);
                        //                        System.out.println(index1D);
                        //                        System.out.println("----");
                    }
                }
            }
        } else {
            throw new RuntimeException("Invalid Set Format " + request.getSetFormat());
        }

        request.setBoolArr(permutations);
//        request.setSetSolutionCounters(setSolutionCounters);

    }

    public static GpuOptimizerKernel selectKernel(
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
            final float targetDefense,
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
        if (request.getSetFormat() == 0) {
            return new SetFormat000OptimizerKernel(
                    request,
                    flattenedWeaponAccs,
                    flattenedHelmetAccs,
                    flattenedArmorAccs,
                    flattenedNecklaceAccs,
                    flattenedRingAccs,
                    flattenedBootAccs,
                    bonusBaseAtk,
                    bonusBaseDef,
                    bonusBaseHp,
                    atkSetBonus,
                    hpSetBonus,
                    defSetBonus,
                    speedSetBonus,
                    revengeSetBonus,
                    reversalSetBonus,
                    penSetDmgBonus,
                    bonusMaxAtk,
                    bonusMaxDef,
                    bonusMaxHp,
                    SETTING_RAGE_SET,
                    SETTING_PEN_SET,
                    base,
                    hero,
                    argSize,
                    wSize,
                    hSize,
                    aSize,
                    nSize,
                    rSize,
                    bSize,
                    max
            );
        }
        return new GpuOptimizerKernel(
                request,
                flattenedWeaponAccs,
                flattenedHelmetAccs,
                flattenedArmorAccs,
                flattenedNecklaceAccs,
                flattenedRingAccs,
                flattenedBootAccs,
                bonusBaseAtk,
                bonusBaseDef,
                bonusBaseHp,
                atkSetBonus,
                hpSetBonus,
                defSetBonus,
                speedSetBonus,
                revengeSetBonus,
                reversalSetBonus,
                penSetDmgBonus,
                bonusMaxAtk,
                bonusMaxDef,
                bonusMaxHp,
                SETTING_RAGE_SET,
                SETTING_PEN_SET,
                base,
                hero,
                argSize,
                wSize,
                hSize,
                aSize,
                nSize,
                rSize,
                bSize,
                    max
        );
    }
}


//        System.out.println("DEBUG WEAPONS");
//
//        for (int i = 0; i < allweapons.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedWeaponAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
//
//        System.out.println("DEBUG HELMETS");
//
//        for (int i = 0; i < allhelmets.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedHelmetAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
//
//        System.out.println("DEBUG ARMORS");
//
//        for (int i = 0; i < allarmors.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedArmorAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
//
//        System.out.println("DEBUG NECKLACES");
//
//        for (int i = 0; i < allnecklaces.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedNecklaceAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
//
//        System.out.println("DEBUG RINGS");
//
//        for (int i = 0; i < allrings.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedRingAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
//
//        System.out.println("DEBUG BOOTS");
//
//        for (int i = 0; i < allboots.length; i++) {
//            for (int j = 0; j < 16; j++) {
//                System.out.print(flattenedBootAccs[i * 16 + j] + "     ");
//            }
//            System.out.println();
//        }
