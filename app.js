// ==========================================================================
// 1. App State & Local Storage Initialization
// ==========================================================================
let localTasksStore = JSON.parse(localStorage.getItem('tasker_items')) || [];

// Active global filter, sort, and search states
let currentSortCriteria = 'created'; 
let currentSearchQuery = '';
let currentFilter = 'all'; 

const taskModalLayer = document.getElementById('task-modal');
const activeFormElement = document.getElementById('task-form');
const emptyViewWrapper = document.getElementById('empty-state-view');
const dynamicFeedContainer = document.getElementById('tasks-feed-list');
const searchBarInput = document.getElementById('search-bar');

// Drag and Drop Tracking Reference Token
let draggedTaskElement = null;

// ==========================================================================
// 2. Overlay Modal Window Display Interfacing
// ==========================================================================
function openModalInterface() {
    activeFormElement.reset();
    
    const idField = document.getElementById('task-id-field');
    if (idField) idField.value = ''; 
    
    const headingTitle = document.getElementById('modal-heading-title');
    const submitBtn = document.getElementById('submit-modal-btn');
    if (headingTitle) headingTitle.innerText = "New task";
    if (submitBtn) submitBtn.innerText = "Create task";
    
    selectedTaskDateString = '';
    if(document.getElementById('task-due-date')) document.getElementById('task-due-date').value = '';
    if(document.getElementById('selected-date-label')) document.getElementById('selected-date-label').innerText = 'Pick a date';
    calendarCurrentDate = new Date(2026, 6, 1);
    generateCalendarGridStructure();

    if(document.getElementById('task-category')) document.getElementById('task-category').value = 'Personal';
    if(document.getElementById('selected-category-label')) document.getElementById('selected-category-label').innerText = 'Personal';
    if(document.getElementById('custom-category-input-block')) document.getElementById('custom-category-input-block').classList.add('hidden');
    renderCategoryOptions();
    
    taskModalLayer.classList.remove('hidden');
}

function closeModalInterface() {
    taskModalLayer.classList.add('hidden');
}

document.querySelectorAll('.open-modal-trigger').forEach(triggerBtn => {
    triggerBtn.removeEventListener('click', openModalInterface);
    triggerBtn.addEventListener('click', openModalInterface);
});

const closeBtn = document.getElementById('close-modal-btn');
const cancelBtn = document.getElementById('cancel-modal-btn');
if (closeBtn) closeBtn.addEventListener('click', closeModalInterface);
if (cancelBtn) cancelBtn.addEventListener('click', closeModalInterface);

taskModalLayer.addEventListener('click', (e) => {
    if (e.target === taskModalLayer) closeModalInterface();
});

// ==========================================================================
// 3. Form Input Capturing Action & Core State Router
// ==========================================================================
activeFormElement.addEventListener('submit', (event) => {
    event.preventDefault();
    
    const idField = document.getElementById('task-id-field');
    const targetId = idField ? idField.value.trim() : '';
    
    const taskPayload = {
        id: targetId || Date.now().toString(),
        title: document.getElementById('task-title').value.trim(),
        description: document.getElementById('task-description') ? document.getElementById('task-description').value.trim() : '',
        priority: document.getElementById('task-priority').value,
        dueDate: document.getElementById('task-due-date') ? document.getElementById('task-due-date').value : '',
        category: document.getElementById('task-category').value,
        completed: targetId ? (localTasksStore.find(t => t.id === targetId)?.completed || false) : false
    };

    if (targetId && targetId !== '') {
        localTasksStore = localTasksStore.map(taskItem => taskItem.id === targetId ? taskPayload : taskItem);
    } else {
        localTasksStore.push(taskPayload);
    }

    localStorage.setItem('tasker_items', JSON.stringify(localTasksStore));
    closeModalInterface();
    executeTaskSortEngine(currentSortCriteria);
});

// ==========================================================================
// 4. Core Render Engine & Multi-Filter Synchronization
// ==========================================================================
function syncUIVisualState() {
    const todayStr = new Date().toISOString().split('T')[0];

    const total = localTasksStore.length;
    const completedCount = localTasksStore.filter(t => t.completed).length;
    const pendingCount = total - completedCount;
    const dueTodayCount = localTasksStore.filter(t => !t.completed && t.dueDate === todayStr).length;
    const overdueCount = localTasksStore.filter(t => !t.completed && t.dueDate && t.dueDate < todayStr).length;
    
    const progressPercent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

    if(document.getElementById('total-count')) document.getElementById('total-count').innerText = total;
    if(document.getElementById('completed-count')) document.getElementById('completed-count').innerText = completedCount;
    if(document.getElementById('pending-count')) document.getElementById('pending-count').innerText = pendingCount;
    if(document.getElementById('due-count')) document.getElementById('due-count').innerText = dueTodayCount;
    if(document.getElementById('overdue-count')) document.getElementById('overdue-count').innerText = overdueCount;
    if(document.getElementById('progress-count')) document.getElementById('progress-count').innerText = `${progressPercent}%`;
    
    const progressFill = document.getElementById('progress-fill');
    if (progressFill) progressFill.style.width = `${progressPercent}%`;

    if (total === 0) {
        emptyViewWrapper.classList.remove('hidden');
        dynamicFeedContainer.classList.add('hidden');
        return;
    }

    const query = currentSearchQuery.toLowerCase().trim();
    let computedTasks = localTasksStore.filter(task => {
        const titleMatch = task.title.toLowerCase().includes(query);
        const descMatch = (task.description || '').toLowerCase().includes(query);
        const catMatch = task.category.toLowerCase().includes(query);
        return titleMatch || descMatch || catMatch;
    });

    if (currentFilter === 'active') {
        computedTasks = computedTasks.filter(t => !t.completed);
    } else if (currentFilter === 'completed') {
        computedTasks = computedTasks.filter(t => t.completed);
    } else if (currentFilter === 'high') {
        computedTasks = computedTasks.filter(t => t.priority === 'high');
    } else if (currentFilter === 'today') {
        computedTasks = computedTasks.filter(t => t.dueDate === todayStr);
    } else if (currentFilter === 'overdue') {
        computedTasks = computedTasks.filter(t => !t.completed && t.dueDate && t.dueDate < todayStr);
    }

    if (computedTasks.length === 0) {
        emptyViewWrapper.classList.add('hidden');
        dynamicFeedContainer.classList.remove('hidden');
        dynamicFeedContainer.innerHTML = `
            <div class="empty-state animate-pop-in" style="margin: 40px auto; border: none;">
                <div class="workspace-illustration">📋</div>
                <h2>No matching tasks</h2>
                <p>No items match the active criteria layout. Try shifting your filters.</p>
            </div>`;
        return;
    }

    emptyViewWrapper.classList.add('hidden');
    dynamicFeedContainer.classList.remove('hidden');
    dynamicFeedContainer.innerHTML = ''; 

    computedTasks.forEach(task => {
        const card = document.createElement('div');
        card.className = `task-row-card animate-pop-in ${task.completed ? 'task-done-state' : ''}`;
        
        // Native attributes assigned to link each card layout to its state item token
        card.setAttribute('draggable', 'true');
        card.setAttribute('data-id', task.id);
        
        let dateBadgeHtml = '';
        if (task.dueDate) {
            const dateObj = new Date(task.dueDate);
            const formattedDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
            dateBadgeHtml = `
                <div class="badge-pill badge-date">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    <span>${formattedDate}</span>
                </div>`;
        }

        card.innerHTML = `
            <div class="task-card-left">
                <div class="drag-handle-dots">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><circle cx="9" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>
                </div>
                
                <button type="button" class="checkbox-circle-toggle ${task.completed ? 'checked' : ''}" onclick="toggleComplete('${task.id}')">
                    ${task.completed ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                </button>

                <div class="task-contents-details">
                    <h3 class="task-item-title">${escapeHTML(task.title)}</h3>
                    ${task.description ? `<p class="task-item-desc" style="margin-top: 2px;">${escapeHTML(task.description)}</p>` : ''}
                    
                    <div class="task-badges-row">
                        <div class="badge-pill badge-priority priority-${task.priority}">${task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}</div>
                        <div class="badge-pill badge-cat">${escapeHTML(task.category)}</div>
                        ${dateBadgeHtml}
                    </div>
                </div>
            </div>

            <div class="task-card-right-actions">
                <button type="button" class="action-row-btn" onclick="openForEditing('${task.id}')" aria-label="Edit task">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                </button>
                <button type="button" class="action-row-btn" onclick="duplicateTask('${task.id}')" aria-label="Duplicate task">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                </button>
                <button type="button" class="action-row-btn action-delete-btn" onclick="deleteItem('${task.id}')" aria-label="Delete task">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
            </div>
        `;
        
        // Attach HTML Drag and Drop Events to each individual row item context
        setupDragAndDropEvents(card);
        
        dynamicFeedContainer.appendChild(card);
    });
}

// ==========================================================================
// 5. Native HTML5 Drag and Drop Handlers Integration (New Section)
// ==========================================================================
function setupDragAndDropEvents(cardElement) {
    cardElement.addEventListener('dragstart', function(e) {
        draggedTaskElement = this;
        this.style.opacity = '0.4'; // Dims row card element visually when active drag triggers
        e.dataTransfer.effectAllowed = 'move';
    });

    cardElement.addEventListener('dragend', function() {
        draggedTaskElement = null;
        this.style.opacity = '1';
        
        // Persist the updated, manually rearranged position state down to local storage arrays
        const updatedOrderedIds = Array.from(document.querySelectorAll('.task-row-card')).map(el => el.getAttribute('data-id'));
        
        const sortedStoreArray = [];
        updatedOrderedIds.forEach(id => {
            const matchTaskItem = localTasksStore.find(t => t.id === id);
            if (matchTaskItem) sortedStoreArray.push(matchTaskItem);
        });
        
        localTasksStore = sortedStoreArray;
        localStorage.setItem('tasker_items', JSON.stringify(localTasksStore));
    });

    cardElement.addEventListener('dragover', function(e) {
        e.preventDefault(); // Required authorization to permit drag drops natively
        e.dataTransfer.dropEffect = 'move';
        
        if (draggedTaskElement && draggedTaskElement !== this) {
            // Compute hover bounding coordinates to determine directional swapping offsets shifts
            const targetBoundingRect = this.getBoundingClientRect();
            const hoverClientY = e.clientY - targetBoundingRect.top;
            const targetHeightMiddle = targetBoundingRect.height / 2;
            
            if (hoverClientY < targetHeightMiddle) {
                dynamicFeedContainer.insertBefore(draggedTaskElement, this);
            } else {
                dynamicFeedContainer.insertBefore(draggedTaskElement, this.nextSibling);
            }
        }
    });
}

// ==========================================================================
// 6. Global Action Methods Routing Layout
// ==========================================================================
window.toggleComplete = function(id) {
    localTasksStore = localTasksStore.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    localStorage.setItem('tasker_items', JSON.stringify(localTasksStore));
    executeTaskSortEngine(currentSortCriteria);
};

window.deleteItem = function(id) {
    localTasksStore = localTasksStore.filter(t => t.id !== id);
    localStorage.setItem('tasker_items', JSON.stringify(localTasksStore));
    executeTaskSortEngine(currentSortCriteria);
};

window.duplicateTask = function(id) {
    const original = localTasksStore.find(t => t.id === id);
    if (original) {
        const copy = { 
            ...original, 
            id: Date.now().toString(), 
            title: `${original.title} (Copy)` 
        };
        localTasksStore.push(copy);
        localStorage.setItem('tasker_items', JSON.stringify(localTasksStore));
        executeTaskSortEngine(currentSortCriteria);
    }
};

window.openForEditing = function(id) {
    const target = localTasksStore.find(t => t.id === id);
    if (target) {
        const idField = document.getElementById('task-id-field');
        if (idField) idField.value = target.id;
        
        document.getElementById('task-title').value = target.title;
        if (document.getElementById('task-description')) {
            document.getElementById('task-description').value = target.description || '';
        }
        document.getElementById('task-priority').value = target.priority;
        
        hiddenCategoryInput.value = target.category || 'Personal';
        selectedCategoryLabel.innerText = target.category || 'Personal';
        if (!applicationCategories.includes(hiddenCategoryInput.value)) {
            applicationCategories.push(hiddenCategoryInput.value);
        }
        renderCategoryOptions();

        if (target.dueDate) {
            selectedTaskDateString = target.dueDate;
            hiddenDueDateInput.value = target.dueDate;
            const dateObj = new Date(target.dueDate);
            selectedDateLabel.innerText = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
            calendarCurrentDate = new Date(dateObj);
        } else {
            selectedTaskDateString = '';
            hiddenDueDateInput.value = '';
            selectedDateLabel.innerText = 'Pick a date';
            calendarCurrentDate = new Date(2026, 6, 1);
        }
        generateCalendarGridStructure();
        
        const headingTitle = document.getElementById('modal-heading-title');
        const submitBtn = document.getElementById('submit-modal-btn');
        if (headingTitle) headingTitle.innerText = "Edit task";
        if (submitBtn) submitBtn.innerText = "Save changes";
        
        if(customCatInputBlock) customCatInputBlock.classList.add('hidden');
        taskModalLayer.classList.remove('hidden');
    }
};

function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
}

// ==========================================================================
// 7. Custom Interactive Sort Dropdown Operations
// ==========================================================================
const sortTrigger = document.getElementById('sort-trigger');
const sortMenu = document.getElementById('sort-menu');
const currentSortLabel = document.getElementById('current-sort-label');

if (sortTrigger && sortMenu) {
    sortTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        sortMenu.classList.toggle('hidden');
    });

    document.querySelectorAll('#sort-menu .dropdown-item').forEach(item => {
        item.addEventListener('click', function(e) {
            e.stopPropagation();
            
            document.querySelectorAll('#sort-menu .dropdown-item').forEach(i => i.classList.remove('active'));
            document.querySelectorAll('#sort-menu .check-icon').forEach(icon => icon.remove());
            
            this.classList.add('active');
            const labelText = this.querySelector('span').innerText;
            currentSortLabel.innerText = labelText;
            
            const checkIconSvg = `
                <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>`;
            this.insertAdjacentHTML('beforeend', checkIconSvg);
            
            sortMenu.classList.add('hidden');
            
            currentSortCriteria = this.getAttribute('data-value');
            executeTaskSortEngine(currentSortCriteria);
        });
    });

    document.addEventListener('click', () => {
        sortMenu.classList.add('hidden');
    });
}

function executeTaskSortEngine(criteria) {
    if (criteria === 'created') {
        localTasksStore.sort((a, b) => b.id.localeCompare(a.id));
    } else if (criteria === 'due') {
        localTasksStore.sort((a, b) => {
            if (!a.dueDate) return 1;
            if (!b.dueDate) return -1;
            return new Date(a.dueDate) - new Date(b.dueDate);
        });
    } else if (criteria === 'priority') {
        const rank = { high: 3, medium: 2, low: 1 };
        localTasksStore.sort((a, b) => rank[b.priority] - rank[a.priority]);
    } else if (criteria === 'alphabetical') {
        localTasksStore.sort((a, b) => a.title.localeCompare(b.title));
    }
    
    syncUIVisualState();
}

// ==========================================================================
// 8. Live Text Search Bar Action Input Capture
// ==========================================================================
if (searchBarInput) {
    searchBarInput.addEventListener('input', (event) => {
        currentSearchQuery = event.target.value;
        syncUIVisualState();
    });
}

// ==========================================================================
// 9. Dynamic Pill Filters Initialization
// ==========================================================================
document.querySelectorAll('.filters-row .filter-pill').forEach(pillBtn => {
    pillBtn.addEventListener('click', function() {
        document.querySelectorAll('.filters-row .filter-pill').forEach(p => p.classList.remove('active'));
        this.classList.add('active');
        
        const pillText = this.innerText.toLowerCase().trim();
        if (pillText === 'all') currentFilter = 'all';
        else if (pillText === 'active') currentFilter = 'active';
        else if (pillText === 'completed') currentFilter = 'completed';
        else if (pillText === 'high priority') currentFilter = 'high';
        else if (pillText === 'due today') currentFilter = 'today';
        else if (pillText === 'overdue') currentFilter = 'overdue';
        
        syncUIVisualState();
    });
});

// ==========================================================================
// 10. Custom Inline Datepicker Popover Mechanics
// ==========================================================================
const datepickerTrigger = document.getElementById('datepicker-trigger');
const datepickerPopover = document.getElementById('datepicker-popover');
const calendarDaysGrid = document.getElementById('calendar-days-grid');
const calMonthYearTitle = document.getElementById('cal-month-year-title');
const hiddenDueDateInput = document.getElementById('task-due-date');
const selectedDateLabel = document.getElementById('selected-date-label');

let calendarCurrentDate = new Date(2026, 6, 1); 
let selectedTaskDateString = '';

if (datepickerTrigger && datepickerPopover) {
    datepickerTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        datepickerPopover.classList.toggle('hidden');
    });

    document.getElementById('cal-prev-month').addEventListener('click', (e) => {
        e.stopPropagation();
        calendarCurrentDate.setMonth(calendarCurrentDate.getMonth() - 1);
        generateCalendarGridStructure();
    });

    document.getElementById('cal-next-month').addEventListener('click', (e) => {
        e.stopPropagation();
        calendarCurrentDate.setMonth(calendarCurrentDate.getMonth() + 1);
        generateCalendarGridStructure();
    });

    document.addEventListener('click', () => {
        datepickerPopover.classList.add('hidden');
    });
}

function generateCalendarGridStructure() {
    if(!calendarDaysGrid) return;
    calendarDaysGrid.innerHTML = '';
    
    const year = calendarCurrentDate.getFullYear();
    const month = calendarCurrentDate.getMonth();
    
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if(calMonthYearTitle) calMonthYearTitle.innerText = `${monthNames[month]} ${year}`;
    
    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    
    for (let i = 0; i < firstDayIndex; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'calendar-day-cell empty-cell';
        calendarDaysGrid.appendChild(emptyCell);
    }
    
    for (let day = 1; day <= totalDaysInMonth; day++) {
        const dayCell = document.createElement('div');
        dayCell.className = 'calendar-day-cell';
        dayCell.innerText = day;
        
        const computedMonthStr = String(month + 1).padStart(2, '0');
        const computedDayStr = String(day).padStart(2, '0');
        const loopDateISOString = `${year}-${computedMonthStr}-${computedDayStr}`;
        
        if (loopDateISOString === selectedTaskDateString) {
            dayCell.classList.add('selected-day');
        }
        
        dayCell.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedTaskDateString = loopDateISOString;
            hiddenDueDateInput.value = loopDateISOString;
            
            const dateObj = new Date(loopDateISOString);
            selectedDateLabel.innerText = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
            
            datepickerPopover.classList.add('hidden');
        });
        
        calendarDaysGrid.appendChild(dayCell);
    }
}

// ==========================================================================
// 11. Custom Category Dropdown & Dynamic Tag Creation Engine
// ==========================================================================
let applicationCategories = ['Personal', 'Work', 'Study', 'Shopping', 'Health'];

const categoryTrigger = document.getElementById('category-trigger');
const categoryMenu = document.getElementById('category-menu');
const categoryOptionsList = document.getElementById('category-options-list');
const hiddenCategoryInput = document.getElementById('task-category');
const selectedCategoryLabel = document.getElementById('selected-category-label');

const addCustomCatBtn = document.getElementById('add-custom-cat-btn');
const customCatInputBlock = document.getElementById('custom-category-input-block');
const newCustomCatInput = document.getElementById('new-custom-category-input');
const confirmCatCreationBtn = document.getElementById('confirm-cat-creation');
const cancelCatCreationBtn = document.getElementById('cancel-cat-creation');

if (categoryTrigger && categoryMenu) {
    categoryTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        categoryMenu.classList.toggle('hidden');
        if(customCatInputBlock) customCatInputBlock.classList.add('hidden'); 
    });

    document.addEventListener('click', () => {
        categoryMenu.classList.add('hidden');
    });
}

function renderCategoryOptions() {
    if(!categoryOptionsList) return;
    categoryOptionsList.innerHTML = '';
    const currentActiveValue = hiddenCategoryInput.value;

    applicationCategories.forEach(cat => {
        const item = document.createElement('div');
        item.className = `category-option-item ${cat === currentActiveValue ? 'selected' : ''}`;
        item.innerText = cat;

        item.addEventListener('click', (e) => {
            e.stopPropagation();
            hiddenCategoryInput.value = cat;
            selectedCategoryLabel.innerText = cat;
            categoryMenu.classList.add('hidden');
        });

        categoryOptionsList.appendChild(item);
    });
}

if (addCustomCatBtn) {
    addCustomCatBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        customCatInputBlock.classList.toggle('hidden');
        categoryMenu.classList.add('hidden'); 
        newCustomCatInput.value = '';
        newCustomCatInput.focus();
    });
}

if (cancelCatCreationBtn) {
    cancelCatCreationBtn.addEventListener('click', () => {
        customCatInputBlock.classList.add('hidden');
        newCustomCatInput.value = '';
    });
}

if (confirmCatCreationBtn) {
    confirmCatCreationBtn.addEventListener('click', () => {
        const newCatName = newCustomCatInput.value.trim();
        if (newCatName && !applicationCategories.includes(newCatName)) {
            applicationCategories.push(newCatName);
            hiddenCategoryInput.value = newCatName;
            selectedCategoryLabel.innerText = newCatName;
            renderCategoryOptions();
        }
        customCatInputBlock.classList.add('hidden');
        newCustomCatInput.value = '';
    });
}

// ==========================================================================
// 12. Live Real-Time Dashboard Date Sync Engine
// ==========================================================================
function refreshDashboardLiveDate() {
    const dateDisplayField = document.getElementById('live-dashboard-date');
    if (!dateDisplayField) return;

    const todayDateObj = new Date();
    const baselineOptions = { weekday: 'long', month: 'short', day: 'numeric' };
    const formattedDateString = todayDateObj.toLocaleDateString('en-US', baselineOptions);

    dateDisplayField.innerText = `${formattedDateString} • Stay focused today`;
}

refreshDashboardLiveDate();

// Initial script orchestration setup run on load window paint bounds loop
executeTaskSortEngine(currentSortCriteria);