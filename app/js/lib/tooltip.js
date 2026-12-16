/* eslint-disable */
const tippy = require('tippy.js').default;

// SEC1/2/3 过滤标签的动态 tooltip 实例（内容随技能效果选择变化）
const secFilterLabelTooltips = {};

tippy.setDefaultProps({
    allowHTML: true,
    placement: 'auto',
    maxWidth: 550,
    delay: 0,
});

module.exports = {
    displayItem: (element, html) => {
        tippy('#' + element, {
            allowHTML: true,
            placement: 'auto',
            maxWidth: 550,
            content: html
        })
    },

    initialize: () => {
//         tippy('#forceModeTooltip', {
//             content:
// `
// '<p>'+i18next.t("
// Choose how many substats you want to match the force filters.
// "Force at least 2 substats" means to search only gears matching at least 2 stat rows from the force panel.
// ")+'</p>'
// '<p>'+i18next.t("
// The substat priority filter should be doing most of the filtering for you. Only this when you have have a very specific substat requirement.
// ")+'</p>'

// '<p>'+i18next.t("
// Examples:</br>
// Force at least one: Speed > 10 for speed units.</br>
// Force at least one: Hp % / Def % / Speed, for tanks.</br>
// Force at least two: Atk / Atk % / Cr / Cd / Speed, for dps units.</br>
// ")+'</p>'
// `
//         });

        tippy('#accessoryMainStatsTooltip', {
          content: '<p>'+i18next.t("Choose the desired main stats for accessories. Multiple options can be selected per slot.")+'</p>'
        });

        tippy('#setsTooltip', {
          content: '<p>'+i18next.t("Choose the desired gear sets. Multiple options can be selected per slot. The first slot must be either only 4 piece or 2 piece sets.")+'</p>'
        });

        tippy('#excludeTooltip', {
          content: '<p>'+i18next.t("Choose any sets you don't want included in the search.")+'</p>'
        });

//         tippy('#forceTooltip', {
//             content:
// `
// '<p>'+i18next.t("
// See the force mode tooltip for more info.
// ")+'</p>'

// '<p>'+i18next.t("
// Select required substats to use with the force mode. Left column is min (inclusive) and right column is max (inclusive).
// ")+'</p>'

// '<p>'+i18next.t("
// Force filter is automatically disabled when no forced substats are specified.
// ")+'</p>'
// `
//         });

        tippy('#filterStatsTooltip', {
            content: '<p>'+i18next.t("Select substat filters to filter results by. Left column is min (inclusive) and right column is max (inclusive).")+'</p>'
                +'<p>'+i18next.t("Before Top X% filtering, gear is compared only with gear in the same slot and set. An item is removed only when another item is no worse on every compared stat and better on at least one.")+'</p>'
                +'<p>'+i18next.t("Flat Attack, Defense, and Health are converted to equivalent percentages using the selected hero's base stats before comparison.")+'</p>'
                +'<p>'+i18next.t("Without a maximum: an empty minimum prefers higher values (lower for stats marked as dislike), a minimum of 0 ignores the stat, and a positive minimum prefers higher values (exactly equal values for stats marked as dislike).")+'</p>'
                +'<p>'+i18next.t("With a maximum: values must match exactly for dominance, except for stats marked as dislike with an empty or 0 minimum, which prefer lower values.")+'</p>'
                +'<p>'+i18next.t("<b>Ehp - </b> Effective Hp, for comparing how much damage a unit can take. Formula: HP * (Defense/300 + 1).")+'</p>'
                +'<p>'+i18next.t("<b>Upg - </b> Number of items to upgrade - including reforges and enhances. When substat mods are enabled, modified gear is considered upgradable.")+'</p>'
                +'<p>'+i18next.t("<b>Eq - </b> Number of items that must be replaced - the results where nothing changes are filtered out.")+'</p>'});

        tippy('#substatPriorityTooltip', {
            content:

'<p>'+i18next.t("<b>This is the most useful filter but please read before using it. Using this wrong can exclude good results from the search.</b>")+'</p>'

+'<p>'+i18next.t("Assign a priority to each substat type from -1 to 3. This will go through every gear, and calculates the # of max rolls of each stat. The # of rolls is then multiplied by the stat priority you chose. It adds up all the stat scores for a gear, and sorts your gear by their highest substat score.")+'</p>'

+'<p>'+i18next.t("After that, it chooses only the Top X% of scored gears to use for the search.For example, if you select Atk: 3 / Cr: 3 / Cd: 3 / Top 40%, this will use only the best 40% of your gears sorted by Atk / Cr / Cd substats.")+'</p>'

+'<p>'+i18next.t("This filter does nothing when Top X% is 100. I find 40-50% to be a good range to start with, and adjust the Top X% lower/higher based on your own gear and the results you get. Lowering the percent narrows down your best gears to make the search faster, but going too low will exclude possible good builds and will be less optimal.")+'</p>'

+'<p>'+i18next.t("This works best when accessory stats and set options are selected.")+'</p>'

        });

        tippy('#heroTooltip', {
            content:

'<p>'+i18next.t("Select the hero you want to optimize.")+'</p>'
+'<p>'+i18next.t("<b>Start - </b> Start a search using the current settings.")+'</p>'
+'<p>'+i18next.t("<b>Filter - </b> Keep the current optimization results, but re-apply the stat and rating filters. Useful for narrowing down a search.")+'</p>'
+'<p>'+i18next.t("<b>Cancel - </b> Attempts to cancel an ongoing search. This won't always cancel immediately, if the process is busy.")+'</p>'
+'<p>'+i18next.t("<b>Reset filters - </b> Resets all optimization filters to their default values.")+'</p>'

        });

        tippy('#previewTooltip', {
            content:

'<p>'+i18next.t("The left shows your unit's current stats. The middle shows the stats after the stat change. Right side shows the difference.")+'</p>'

        });

        tippy('#optionsTooltip', {
            content:

'<p>'+i18next.t("<b>Use reforged stats - </b> Predict the reforged stats on +15 level 85 gear to use in the search. Warning: the substat prediction is not always accurate.")+'</p>'
+'<p>'+i18next.t("<b>Use substat mods - </b> Run the optimization using substat modification stones. Each hero's optimization settings must first be selected on the heroes tab before this can be used.")+'</p>'
// +'<p>'+i18next.t("<b>Only maxed gear - </b> Search only for builds that contain all +15 and reforged gear.")+'</p>'
+'<p>'+i18next.t("<b>Locked items - </b> Allow locked items in the search.")+'</p>'
+'<p>'+i18next.t("<b>Equipped items - </b> Allow items equipped by other heroes in the search.")+'</p>'
+'<p>'+i18next.t("<b>Keep current - </b> Keep any existing gears on the unit, and search only for the missing gear pieces.")+'</p>'
+'<p>'+i18next.t("<b>Exclude equipped - </b> Ignores the dropdown selected units' currently equipped gear in optimization. Only works when 'Equipped items' is checked.")+'</p>'

        });

        tippy('#filterDetailsTooltip', {
            content:

'<p>'+i18next.t("Shows how many pieces of gear will be used in the search, after filters are applied.")+'</p>'
+'<p>'+i18next.t("The number in parentheses after each filtered gear count is the number of items removed by dominance filtering before Top K is applied. It only counts items removed after the other gear filters have been applied.")+'</p>'
+'<p>'+i18next.t("If you notice for example, you only have 2 rings being used, try expanding your filters to use more ring options. Or if you see too much gear being used, reduce your Top K filter to be more selective.")+'</p>'
+'<p>'+i18next.t("<b>Permutations - </b> Number of permutations of the filtered gear that need to be searched. Make this number lower to make searches faster, but you will be searching less options.")+'</p>'
+'<p>'+i18next.t("<b>Searched - </b> Number of permutations actually evaluated. Permutations excluded early by the set filter are not counted, so this can be much smaller than Permutations, which is only the product of the gear counts above and ignores the set filter. A smaller number does not mean the search was incomplete.")+'</p>'
+'<p>'+i18next.t("<b>Results - </b> Number of matching builds found. The backend searches all permutations and retains the best Top-K results to control memory usage.")+'</p>'

        });

        tippy('#actionsTooltip', {
            content:

'<p>'+i18next.t("<b>Equip/Unequip Items - </b> Equips/Unequip the current selected gears onto your hero. Automatically saves the build.")+'</p>'
+'<p>'+i18next.t("<b>Save/Remove Build - </b> Saves/Removes the currently selected row as a build. This will mark it with a star, and the build will be visible on the Heroes tab.")+'</p>'

        });

        tippy('#gearTableTooltip', {
            content:

'<p>'+i18next.t("View and edit gears here. Multiple gears can be selected with Ctrl + click or Shift + click. The number of selected gear can be found in the top right corner.")+'</p>'

+'<p>'+i18next.t("Score - Gear score. This score measures how well your gear rolled, scaled by the max roll for 85 gear (assuming 4 for speed). Similar to WSS, except flat stats rolls are included. Flat stats account to percentage equivalent was determined using the average stats of 5* units divided by the average flat roll. By this metric, a single flat roll corresponds to ~3.5 Atk %, ~5.0 Def %, ~3.1 Hp %.")+'</p>'

+'<code>'
+i18next.t("Score = Attack %</br>")
+i18next.t("+ Defense %</br>")
+i18next.t("+ Hp %</br>")
+i18next.t("+ Effectiveness</br>")
+i18next.t("+ Effect Resistance</br>")
+i18next.t("+ Speed * 2</br>")
+i18next.t("+ Crit Damage * 1.125</br>")
+i18next.t("+ Crit Chance * 1.5</br>")
+i18next.t("+ Flat Attack * 3.46 / 39</br>")
+i18next.t("+ Flat Defense * 4.99 / 31</br>")
+i18next.t("+ Flat Hp * 3.09 / 174</br>")
+'</code>'

        });

        tippy('#gearActionsTooltip', {
            content:

'<p>'+i18next.t("Right-click a gear row to edit, reforge, or delete it.")+'</p>'
+'<p>'+i18next.t("Add New Item - Create a new item and fill in its stats.")+'</p>'
+'<p>'+i18next.t("Unequip All Items - Unequips every equipped item from all units.")+'</p>'

        });

        tippy('#gearFiltersTooltip', {
            content:

'<p>'+i18next.t("Select filters to filter the gear table by. Only one filter allowed per section for now.")+'</p>'
+'<p>'+i18next.t("Use the Duplicates filter to find gear with the same stats, and remove if they were mistakenly added.")+'</p>'

        });
    },

    // 更新「数据过滤」里 SEC1/2/3 标签的 tooltip，显示当前选择的技能效果（未选择时不显示）
    setSecFilterTooltips: (selections) => {
        [1, 2, 3].forEach(n => {
            const label = document.getElementById(`sec${n}FilterLabel`);
            if (!label) {
                return;
            }

            const text = selections && selections[`sec${n}`];
            if (text) {
                label.dataset.secTooltip = text;
            } else {
                delete label.dataset.secTooltip;
            }

            let instance = secFilterLabelTooltips[n];
            if (!instance) {
                instance = tippy(label, {
                    content: '',
                    onShow: (tip) => tip.setContent(tip.reference.dataset.secTooltip || ''),
                });
                secFilterLabelTooltips[n] = instance;
            }

            if (text) {
                instance.enable();
            } else {
                instance.disable();
            }
        });
    },
}
