const Swal = require('sweetalert2');
const Sortable = require('sortablejs');
const tippy = require('tippy.js').default;
const ResultPriority = require('./resultPriority');

function escapeAttribute(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Opens the result-priority drag-and-drop dialog.
 *
 * @param {{order?: string[], disliked?: string[]}} state saved priority state
 * @param {string[]} disabledFields fields that cannot be prioritized (e.g. disabled SEC slots)
 * @param {Object<string, string>} secTooltips SEC 槽当前选择的技能效果，用于 hover 提示
 * @returns {Promise<{order: string[], disliked: string[]}|null>}
 */
async function editResultPriorityDialog(state, disabledFields = [], secTooltips = {}) {
    const normalized = ResultPriority.normalizeState(state);
    // 未启用的字段不允许进入结果优先级
    const normalizedState = {
        order: normalized.order.filter(field => !disabledFields.includes(field)),
        disliked: normalized.disliked.filter(field => !disabledFields.includes(field)),
    };
    // SEC 项带上当前选择的技能效果，方便区分具体是哪个技能
    const tooltipAttr = (field) => {
        const text = secTooltips[field];
        return text ? ` data-tippy-content="${escapeAttribute(text)}"` : '';
    };
    const renderAvailableItems = (fields) => fields.map(field => {
        const label = ResultPriority.FIELD_NAMES[field];
        const disabledClass = disabledFields.includes(field) ? ' resultPriorityDisabled' : '';
        return `<div class="resultPriorityItem${disabledClass}" data-id="${field}"${tooltipAttr(field)}>${i18next.t(label)}</div>`;
    }).join('');
    const renderSelectedItems = (fields) => fields.map(field => {
        const label = ResultPriority.FIELD_NAMES[field];
        const disliked = normalizedState.disliked.includes(field);
        return `<div class="resultPrioritySelectedItem" data-id="${field}"${tooltipAttr(field)}>
            <span>${i18next.t(label)}</span>
            <button type="button" class="resultPriorityDirection${disliked ? ' disliked' : ''}">${i18next.t(disliked ? 'Dislike' : 'Prefer')}</button>
        </div>`;
    }).join('');

    const result = await Swal.fire({
        title: i18next.t('Result priority'),
        width: 600,
        html: `
            <div class="groupContainer resultPriorityDialog">
                <div class="groupColumn resultPriorityDataColumn">
                    <div class="dragOrderList">
                        <div class="draggableColumnLabel">${i18next.t('Data type')}</div>
                        <div id="resultPriorityAvailableList" class="draggableMovableContainer resultPriorityDataList">${renderAvailableItems(ResultPriority.getAvailableFields(normalizedState))}</div>
                    </div>
                </div>
                <div class="groupColumn resultPriorityOrderColumn">
                    <div class="dragOrderList">
                        <div class="draggableColumnLabel">${i18next.t('Result order')}</div>
                        <div id="resultPriorityOrderList" class="draggableMovableContainer resultPriorityOrderList">${renderSelectedItems(normalizedState.order)}</div>
                    </div>
                </div>
            </div>
        `,
        didOpen: () => {
            const availableList = document.getElementById('resultPriorityAvailableList');
            const orderList = document.getElementById('resultPriorityOrderList');
            const sortableOptions = {
                group: 'resultPriority',
                animation: 100,
                fallbackOnBody: true,
            };

            Sortable.create(availableList, {
                ...sortableOptions,
                filter: '.resultPriorityDisabled',
                preventOnFilter: true,
                onAdd: event => {
                    event.item.className = 'resultPriorityItem';
                    event.item.innerHTML = i18next.t(ResultPriority.FIELD_NAMES[event.item.dataset.id]);
                },
            });
            Sortable.create(orderList, {
                ...sortableOptions,
                onAdd: event => {
                    event.item.className = 'resultPrioritySelectedItem';
                    event.item.innerHTML = `<span>${i18next.t(ResultPriority.FIELD_NAMES[event.item.dataset.id])}</span><button type="button" class="resultPriorityDirection">${i18next.t('Prefer')}</button>`;
                },
                onRemove: event => {
                    event.item.className = 'resultPriorityItem';
                    event.item.innerHTML = i18next.t(ResultPriority.FIELD_NAMES[event.item.dataset.id]);
                },
            });

            orderList.addEventListener('click', event => {
                if (!event.target.classList.contains('resultPriorityDirection')) {
                    return;
                }

                event.stopPropagation();
                event.preventDefault();
                const button = event.target;
                const disliked = button.classList.toggle('disliked');
                button.textContent = i18next.t(disliked ? 'Dislike' : 'Prefer');
            });

            // SEC 项 hover 时显示当前选择的技能效果
            tippy('#resultPriorityAvailableList [data-tippy-content], #resultPriorityOrderList [data-tippy-content]', {
                placement: 'auto',
                delay: 0,
            });
        },
        focusConfirm: false,
        showCancelButton: true,
        confirmButtonText: i18next.t('Save'),
        cancelButtonText: i18next.t('Cancel'),
        preConfirm: () => {
            const orderItems = Array.from(document.querySelectorAll('#resultPriorityOrderList .resultPrioritySelectedItem'));
            return {
                order: orderItems
                    .map(item => item.dataset.id)
                    .filter(field => !disabledFields.includes(field)),
                disliked: orderItems
                    .filter(item => item.querySelector('.resultPriorityDirection').classList.contains('disliked'))
                    .map(item => item.dataset.id)
                    .filter(field => !disabledFields.includes(field)),
            };
        },
    });

    return result.isConfirmed ? result.value : null;
}

module.exports = {
    editResultPriorityDialog,
};
