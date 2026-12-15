const remote = require('@electron/remote');
const dialog = remote.dialog
const currentWindow = remote.getCurrentWindow();
const documentsPath = remote.app.getPath('documents');
const savesFolder = documentsPath + '/FribbelsOptimizerSaves';

const emulatorAdb = require('./emulator/adb');

const defaultPath = savesFolder;

const settingsPath = defaultPath + "/settings.ini";
var pathOverride;

var excludeSelects = [];
var enhanceLimit = 0;
var defaultOptimizerSettings = {
    settingDefaultUseReforgedStats: true,
    settingDefaultUseSubstatMods: false,
    settingDefaultLockedItems: false,
    settingDefaultEquippedItems: false,
    settingDefaultKeepCurrent: false,
}

function formatNumbersOnKey(event) {
    // When user select text in the document, also abort.
    var selection = window.getSelection().toString();
    if (selection !== '') {
        return;
    }
    // When the arrow keys are pressed, abort.
    if ($.inArray(event.keyCode, [38, 40, 37, 39]) !== -1) {
        return;
    }
    var $this = $(this);
    // Get the value.
    var input = $this.val();
    input = input.replace(/[\D\s\._\-]+/g, "");
    input = input?parseInt(input, 10):0;
    $this.val(function () {
        return (input === 0)?"":input.toLocaleString("en-US");
    });
}

function escapeHtml(text) {
    return String(text == null ? '' : text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/*
 * 设置页的「模拟器 adb」下拉：第一项是自动检测（并显示它当前会选中哪个），
 * 后面列出本机真的存在的 adb.exe（注册表登记的安装目录 / 常见安装路径 / PATH）。
 * 都不对时可以点「浏览…」挑一个，会作为「手动指定」项留在列表里。
 */
let lastAdbOptionsSignature = '';

function refreshAdbPathOptions(preferred) {
    const select = document.getElementById('settingAdbPath');
    if (!select) {
        return;
    }

    const current = preferred !== undefined ? preferred : select.value;
    const choices = emulatorAdb.adbPathChoices();
    const autoPath = choices.length ? choices[0].path : '';

    // 列表没变化就不动 DOM：下拉在 focus 时重建 innerHTML 会打断原生弹出
    const signature = [current, autoPath, choices.map((choice) => choice.path).join('|')].join('>');
    if (signature === lastAdbOptionsSignature) {
        return;
    }
    lastAdbOptionsSignature = signature;

    const options = [
        '<option value="">' +
            escapeHtml(
                i18next.t('Auto-detect (current: {{path}})', {
                    path: autoPath || i18next.t('not found'),
                    interpolation: { escapeValue: false },
                })
            ) +
            '</option>',
    ];

    choices.forEach((choice) => {
        options.push(
            '<option value="' +
                escapeHtml(choice.path) +
                '">' +
                escapeHtml(choice.label + ' — ' + choice.path) +
                '</option>'
        );
    });

    // 保存过的自定义路径不在自动探测结果里时也要留在下拉里，否则会被清掉
    if (current && !choices.some((choice) => choice.path === current)) {
        options.push(
            '<option value="' +
                escapeHtml(current) +
                '">' +
                escapeHtml(i18next.t('Custom path') + ' — ' + current) +
                '</option>'
        );
    }

    select.innerHTML = options.join('');
    select.value = current || '';
}

module.exports = {
    initialize: async () => {
        await module.exports.loadSettings();

        // Format numbers
        $("#settingMaxResults").on("keyup", formatNumbersOnKey);
        $("#settingMaxRamGb").on("keyup", formatNumbersOnKey);
        $("#settingPenDefense").on("keyup", formatNumbersOnKey);
        $("#settingLocatorWidth").on("keyup", formatNumbersOnKey);

        const settingsIds = [
            'settingGpu',
            'settingUnlockOnUnequip',
            'settingAdbPath',
            'settingMaxResults',
            'settingMaxRamGb',
            'settingPenDefense',
            'settingLocatorWidth',
            'settingRageSet',
            'settingPenSet',
            'settingDefaultUseReforgedStats',
            'settingDefaultUseSubstatMods',
            'settingDefaultLockedItems',
            'settingDefaultEquippedItems',
            'settingDefaultKeepCurrent',
        ];

        $('#optionsExcludeGearFrom').change(module.exports.saveSettings)
        $('#optionsEnhanceLimit').change(module.exports.saveSettings)
        $('#darkSlider').change(module.exports.saveSettings)

        for (var id of settingsIds) {
            document.getElementById(id).addEventListener('change', (event) => {
                module.exports.saveSettings();
            });
        }

        // 下拉获得焦点时刷新一次（探测结果缓存 30 秒，正常点击不花时间）
        const adbSelect = document.getElementById('settingAdbPath');
        if (adbSelect) {
            adbSelect.addEventListener('focus', () => refreshAdbPathOptions());
        }

        const adbBrowse = document.getElementById('settingAdbPathBrowse');
        if (adbBrowse) {
            adbBrowse.addEventListener('click', () => {
                const filenames = dialog.showOpenDialogSync(currentWindow, {
                    title: 'Select adb.exe',
                    properties: ['openFile'],
                    filters: [{ name: 'adb', extensions: ['exe'] }],
                });

                if (!filenames || !filenames.length) {
                    return;
                }

                refreshAdbPathOptions(filenames[0]);
                module.exports.saveSettings();
            });
        }

        document.getElementById('selectDefaultFolderSubmit').addEventListener("click", async () => {
            const options = {
                title: "Open folder",
                defaultPath : module.exports.getDefaultPath(),
                buttonLabel : "Open folder",
                properties: ['openDirectory'],
            }

            const filenames = dialog.showOpenDialogSync(currentWindow, options);
            console.log(filenames);

            if (!filenames || filenames.length < 1) {
                return console.warn("Invalid filename")
            };

            const path = Files.path(filenames[0]);
            pathOverride = path;
            module.exports.saveSettings();
            $('#selectDefaultFolderSubmitOutputText').text(`New saves folder: ${path}`);

            Notifier.info(path);
        });
    },

    getDefaultPath: () => {
        return Files.path(pathOverride || defaultPath);
    },

    getExcludeSelects: () => {
        return excludeSelects;
    },

    getOptimizerOptions: () => {
        return defaultOptimizerSettings;
    },

    getDefaultSettings: () => {
        return {
            settingGpu: true,
            settingUnlockOnUnequip: true,
            settingRageSet: true,
            settingPenSet: true,
            settingMaxResults: 20,
            settingMaxRamGb: 6,
            settingPenDefense: 1_500,
            settingLocatorWidth: 5,
            settingAdbPath: '',
            settingDefaultPath: defaultPath,
            settingExcludeEquipped: [],
            settingEnhanceLimit: 0,
            settingDarkMode: true,
            settingArchetypes: GearRating.getDefaultArchetypes(),
            settingDefaultUseReforgedStats: true,
            settingDefaultUseSubstatMods: false,
            settingDefaultLockedItems: false,
            settingDefaultEquippedItems: false,
            settingDefaultKeepCurrent: false,
            settingBackgroundColor: '#212529',
            settingTextColorPicker: '#E2E2E2',
            settingAccentColorPicker: '#F84C48',
            settingInputColorPicker: '#2D3136',
            settingGridTextColorPicker: '#E2E2E2',
            settingRedColorPicker: '#5A1A06',
            settingNeutralColorPicker: '#343127',
            settingGreenColorPicker: '#38821F'
        }
    },

    parseNumberValue: (id) => {
        var value = document.getElementById(id).value;
        value = value.replace(/,/g, "")

        return parseInt(value);
    },

    // 保留的最大配装结果数：1 ~ 100,000，推荐 20（非法值/空值回落到推荐值）
    clampMaxResults: (value) => {
        const parsed = parseInt(value);
        if (Number.isNaN(parsed)) {
            return 20;
        }

        return Math.max(Math.min(parsed, 100_000), 1);
    },

    loadSettings: async () => {
        try {
            Saves.createFolder();
        } catch (e) {
            Notifier.error("Unable to create the Documents/FribbelsOptimizerSaves folder. Try disabling running the app as admin and disabling your virus scan");
            return;
        }

        console.log("LOAD SETTINGS", settingsPath);
        var settings;
        try {
            const text = await Files.readFileSync(Files.path(settingsPath));
            settings = JSON.parse(text)
        } catch (e) {
            settings = module.exports.getDefaultSettings();
            Notifier.error(`There was an error parsing the ${Files.path(settingsPath)} file. Please repair the file or delete it.`)
            Notifier.error(`Using default settings instead.`)
        }

        console.log("LOADING SETTINGS", settings);

        function isNullUndefined(x) {
            return x === null || x === undefined;
        }

        document.getElementById('settingGpu').checked = isNullUndefined(settings.settingGpu) ? true : settings.settingGpu;
        refreshGpuStatus();
        document.getElementById('settingUnlockOnUnequip').checked = isNullUndefined(settings.settingUnlockOnUnequip) ? true : settings.settingUnlockOnUnequip;
        document.getElementById('settingRageSet').checked = isNullUndefined(settings.settingRageSet) ? true : settings.settingRageSet;
        document.getElementById('settingPenSet').checked = isNullUndefined(settings.settingPenSet) ? true : settings.settingPenSet;
        document.getElementById('settingDefaultUseReforgedStats').checked = isNullUndefined(settings.settingDefaultUseReforgedStats) ? true : settings.settingDefaultUseReforgedStats;
        document.getElementById('settingDefaultUseSubstatMods').checked = settings.settingDefaultUseSubstatMods;
        document.getElementById('settingDefaultLockedItems').checked = settings.settingDefaultLockedItems;
        document.getElementById('settingDefaultEquippedItems').checked = settings.settingDefaultEquippedItems;
        document.getElementById('settingDefaultKeepCurrent').checked = settings.settingDefaultKeepCurrent;
        defaultOptimizerSettings = {
            settingDefaultUseReforgedStats: isNullUndefined(settings.settingDefaultUseReforgedStats) ? true : settings.settingDefaultUseReforgedStats,
            settingDefaultUseSubstatMods: settings.settingDefaultUseSubstatMods,
            settingDefaultLockedItems: settings.settingDefaultLockedItems,
            settingDefaultEquippedItems: settings.settingDefaultEquippedItems,
            settingDefaultKeepCurrent: settings.settingDefaultKeepCurrent
        }
        pathOverride = settings.settingDefaultPath;

        // 启动日志用 debug：DevTools 默认不显示，需要时打开 Verbose 就能看到
        console.debug("changing path override to: " + pathOverride);

        if (isNullUndefined(settings.settingPenSet)) {
            settings.settingPenSet = true;
        }

        if (isNullUndefined(settings.settingGpu)) {
            settings.settingGpu = true;
        }

        if (settings.settingMaxResults) {
            settings.settingMaxResults = module.exports.clampMaxResults(settings.settingMaxResults);
            document.getElementById('settingMaxResults').value = settings.settingMaxResults.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        } else {
            document.getElementById('settingMaxResults').value = "20";
            settings.settingMaxResults = 20;
        }

        if (settings.settingMaxRamGb) {
            document.getElementById('settingMaxRamGb').value = settings.settingMaxRamGb.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        } else {
            document.getElementById('settingMaxRamGb').value = "6";
            settings.settingMaxRamGb = 6;
        }

        if (settings.settingPenDefense) {
            document.getElementById('settingPenDefense').value = settings.settingPenDefense.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        } else {
            document.getElementById('settingPenDefense').value = "1,500";
            settings.settingPenDefense = 1_500;
        }

        if (settings.settingLocatorWidth) {
            document.getElementById('settingLocatorWidth').value = settings.settingLocatorWidth.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        } else {
            document.getElementById('settingLocatorWidth').value = "5";
            settings.settingLocatorWidth = 5;
        }

        refreshAdbPathOptions(settings.settingAdbPath || '');

        if (settings.settingDarkMode) {
            document.getElementById('darkSlider').checked = true;
            DarkMode.toggle();
        }

        if (settings.settingExcludeEquipped) {
            console.log("BEFORE", $('#optionsExcludeGearFrom').multipleSelect('getOptions'))
            console.log("BEFORE", $('#optionsExcludeGearFrom').multipleSelect('getSelects'))
            $('#optionsExcludeGearFrom').multipleSelect('setSelects', settings.settingExcludeEquipped)
            console.log("AFTER", $('#optionsExcludeGearFrom').multipleSelect('getSelects'))
            excludeSelects = settings.settingExcludeEquipped;
        }

        if (settings.settingEnhanceLimit) {
            $('#optionsEnhanceLimit').multipleSelect('setSelects', settings.settingEnhanceLimit)
            enhanceLimit = settings.settingEnhanceLimit;
        }

  // "settingBackgroundColor": "#212529",
  // "settingTextColorPicker": "#e2e2e2",
  // "settingAccentColorPicker": "#f84c48",
  // "settingInputColorPicker": "#2d3136",
  // "settingGridTextColorPicker": "#ffffff",
  // "settingRedColorPicker": "#ff430a",
  // "settingNeutralColorPicker": "#343127",
  // "settingGreenColorPicker": "#38821f"

        ColorPicker.loadColorSettings(settings)

        const currentVersion = Updater.getCurrentVersion();
        if (settings.settingVersion) {
            if (currentVersion != settings.settingVersion) {

                Updater.showNewFeatures(currentVersion);
                module.exports.saveSettings();
            }
        } else {
            Updater.showNewFeatures(currentVersion);
            module.exports.saveSettings();
        }

        if (settings.settingArchetypes) {
            GearRating.setArchetypes(settings.settingArchetypes)
        }

        $('#selectDefaultFolderSubmitOutputText').text(settings.settingDefaultPath || defaultPath);
        Api.setSettings(settings);
    },

    saveSettings: async () => {
        try {
            Saves.createFolder();
        } catch (e) {
            Notifier.error("Unable to create the Documents/FribbelsOptimizerSaves folder. Try disabling running the app as admin and disabling your virus scan");
            return;
        }

        console.log("SAVE SETTINGS");
        const settings = {
            settingGpu: document.getElementById('settingGpu').checked,
            settingUnlockOnUnequip: document.getElementById('settingUnlockOnUnequip').checked,
            settingRageSet: document.getElementById('settingRageSet').checked,
            settingPenSet: document.getElementById('settingPenSet').checked,
            settingDefaultUseReforgedStats: document.getElementById('settingDefaultUseReforgedStats').checked,
            settingDefaultUseSubstatMods: document.getElementById('settingDefaultUseSubstatMods').checked,
            settingDefaultLockedItems: document.getElementById('settingDefaultLockedItems').checked,
            settingDefaultEquippedItems: document.getElementById('settingDefaultEquippedItems').checked,
            settingDefaultKeepCurrent: document.getElementById('settingDefaultKeepCurrent').checked,
            settingMaxResults: module.exports.clampMaxResults(module.exports.parseNumberValue('settingMaxResults')),
            settingMaxRamGb: parseInt(module.exports.parseNumberValue('settingMaxRamGb') || 6),
            settingPenDefense: parseInt(module.exports.parseNumberValue('settingPenDefense') || 1_500),
            settingLocatorWidth: parseInt(module.exports.parseNumberValue('settingLocatorWidth') || 5),
            settingAdbPath: document.getElementById('settingAdbPath').value.trim(),
            settingDefaultPath: pathOverride ? pathOverride : defaultPath,
            settingExcludeEquipped: $('#optionsExcludeGearFrom').multipleSelect('getSelects'),
            settingEnhanceLimit: $('#optionsEnhanceLimit').multipleSelect('getSelects'),
            settingDarkMode: document.getElementById('darkSlider').checked,
            settingVersion: Updater.getCurrentVersion(),
            settingArchetypes: GearRating.getArchetypes(),
            settingBackgroundColor: document.getElementById('backgroundColorPicker').value,
            settingTextColorPicker: document.getElementById('textColorPicker').value,
            settingAccentColorPicker: document.getElementById('accentColorPicker').value,
            settingInputColorPicker: document.getElementById('inputColorPicker').value,
            settingGridTextColorPicker: document.getElementById('gridTextColorPicker').value,
            settingRedColorPicker: document.getElementById('redColorPicker').value,
            settingNeutralColorPicker: document.getElementById('neutralColorPicker').value,
            settingGreenColorPicker: document.getElementById('greenColorPicker').value
        };
        defaultOptimizerSettings = {
            settingDefaultUseReforgedStats: settings.settingDefaultUseReforgedStats,
            settingDefaultUseSubstatMods: settings.settingDefaultUseSubstatMods,
            settingDefaultLockedItems: settings.settingDefaultLockedItems,
            settingDefaultEquippedItems: settings.settingDefaultEquippedItems,
            settingDefaultKeepCurrent: settings.settingDefaultKeepCurrent
        }

        excludeSelects = settings.settingExcludeEquipped;
        enhanceLimit = settings.settingEnhanceLimit;

        Files.saveFile(settingsPath, JSON.stringify(settings, null, 2))
        if (Files.isMac()) {
            settings.settingGpu = false;
        }
        Api.setSettings(settings);
        // 后端收到设置后会重新检测 GPU，稍后刷新设置页上的状态提示
        setTimeout(refreshGpuStatus, 1500);
    },
}

/*
 * 显示 GPU 实际是否可用。设置里开着 GPU，但后端检测不通过（例如 Intel 核显、没有 OpenCL）时，
 * 搜索仍然会走 CPU，这里把原因写在开关下面。
 */
async function refreshGpuStatus() {
    const element = document.getElementById('settingGpuStatus');
    const toggle = document.getElementById('settingGpu');
    if (!element || !toggle) {
        return;
    }

    let info;
    try {
        info = await Api.getGpuStatus();
    } catch (e) {
        element.textContent = '';
        return;
    }

    // 设备不支持 GPU 时固定显示原因，并禁止开启开关（与开关是否打开无关）
    const unavailableMessages = {
        intel: 'GPU unavailable on this device (Intel graphics). Searches use the CPU.',
        nocl: 'GPU unavailable (OpenCL not supported). Searches use the CPU.',
        error: 'GPU check failed. Searches use the CPU.',
    };
    const unavailable = unavailableMessages[info.status];
    if (unavailable) {
        element.textContent = i18next.t(unavailable);
        element.className = 'settingGpuStatus settingGpuStatusWarn';
        toggle.checked = false;
        toggle.disabled = true;
    } else {
        element.textContent = '';
        element.className = 'settingGpuStatus';
        toggle.disabled = false;
    }

    if (info.status === 'pending') {
        setTimeout(refreshGpuStatus, 2000);
    }
}
