/**
 * Bano Qabil DevOps Roadmap - Core Logic
 * Version: 2.4.0 (Titanium)
 * Author: Talha Asim
 */

'use strict';

// --- State Management ---
const AppState = {
    data: [],           // Raw JSON data
    filter: 'all',      // Current category filter
    search: '',         // Current search query
    activeModal: null   // Currently open module ID
};

// --- DOM Cache (Performance Optimization) ---
const DOM = {
    grid: document.getElementById('roadmapGrid'),
    searchInput: document.getElementById('searchInput'),
    filterContainer: document.getElementById('filterContainer'),
    statsModules: document.getElementById('stat-modules'),
    statsHours: document.getElementById('stat-hours'),

    // Modal Elements
    modalOverlay: document.getElementById('modalOverlay'),
    modalTitle: document.getElementById('mTitle'),
    modalIcon: document.getElementById('mIcon'),
    modalTime: document.getElementById('mTime'),
    modalLevel: document.getElementById('mLevel'),
    closeBtn: document.getElementById('closeBtn'),
    tabNav: document.querySelector('.tab-nav'),

    // Tab Injection Points
    viewSyllabus: document.getElementById('inject-syllabus'),
    viewCommands: document.getElementById('inject-commands'),
    viewLabs: document.getElementById('inject-labs'),
    viewResources: document.getElementById('inject-resources'),

    // Tab Panes
    panes: document.querySelectorAll('.tab-pane'),
    tabs: document.querySelectorAll('.tab-btn')
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', init);

async function init() {
    try {
        // 1. Fetch Data
        const response = await fetch('data.json');
        if (!response.ok) throw new Error('Failed to load curriculum');
        AppState.data = await response.json();

        // 2. Initial Render
        calculateStats();
        renderFilters(); // Generate filter buttons based on data tags
        renderGrid();    // Render cards

        // 3. Bind Global Events
        bindEvents();

    } catch (error) {
        console.error(error);
        DOM.grid.innerHTML = `
            <div class="error-state">
                <h3>System Error</h3>
                <p>Could not load curriculum data. Please check connection.</p>
            </div>`;
    }
}

// --- Core Logic ---

function calculateStats() {
    // Dynamic Reducer to count total hours (parses "40 Hours" -> 40)
    const totalHours = AppState.data.reduce((acc, item) => {
        const hours = parseInt(item.hours) || 0;
        return acc + hours;
    }, 0);

    // Animation for numbers
    animateValue(DOM.statsModules, 0, AppState.data.length, 1000);
    animateValue(DOM.statsHours, 0, totalHours, 1500);
}

function renderFilters() {
    // Extract unique categories for filter buttons
    const categories = ['all', ...new Set(AppState.data.map(item => item.category))];

    DOM.filterContainer.innerHTML = categories.map(cat => `
        <button class="filter-chip ${cat === 'all' ? 'active' : ''}" data-filter="${cat}">
            ${capitalize(cat)}
        </button>
    `).join('');
}

function renderGrid() {
    // 1. Filter Logic
    const filtered = AppState.data.filter(item => {
        const matchesCategory = AppState.filter === 'all' || item.category === AppState.filter;
        const searchLower = AppState.search.toLowerCase();
        const matchesSearch = item.title.toLowerCase().includes(searchLower) ||
                              item.desc.toLowerCase().includes(searchLower) ||
                              (item.keywords && item.keywords.some(k => k.toLowerCase().includes(searchLower)));
        return matchesCategory && matchesSearch;
    });

    // 2. Empty State
    if (filtered.length === 0) {
        DOM.grid.innerHTML = `
            <div class="empty-state">
                <i class="ph ph-magnifying-glass"></i>
                <p>No modules found matching "${AppState.search}"</p>
            </div>`;
        return;
    }

    // 3. Render Cards (Using Map + Join for performance)
    DOM.grid.innerHTML = filtered.map(item => `
        <article class="module-card" data-id="${item.id}">
            <div class="card-top">
                <div class="card-icon">${item.icon}</div>
                <div class="card-meta">
                    <span class="meta-badge">${item.category}</span>
                </div>
            </div>
            <h3 class="card-title">${item.title}</h3>
            <p class="card-desc">${item.desc}</p>
            <div class="card-footer">
                <div class="footer-stat"><i class="ph-bold ph-clock"></i> ${item.hours}</div>
                <div class="footer-stat"><i class="ph-bold ph-stairs"></i> ${item.difficulty || 'Intermediate'}</div>
            </div>
            <div class="card-hover-effect"></div>
        </article>
    `).join('');
}

// --- Modal System ---

function openModal(id) {
    const item = AppState.data.find(i => i.id == id);
    if (!item) return;

    AppState.activeModal = item;

    // 1. Populate Header
    DOM.modalTitle.innerText = item.title;
    DOM.modalIcon.innerHTML = item.icon;
    DOM.modalTime.innerHTML = `<i class="ph ph-clock"></i> ${item.hours}`;
    DOM.modalLevel.innerHTML = `<i class="ph ph-stairs"></i> ${item.difficulty || 'Intermediate'}`;

    // 2. Reset Tabs (Always start at Syllabus)
    switchTab('syllabus');

    // 3. Inject Content Logic

    // A. Syllabus Injection
    DOM.viewSyllabus.innerHTML = (item.details || []).map(section => `
        <div class="syllabus-group">
            <h4 class="group-title"><span class="bullet"></span> ${section.category}</h4>
            <div class="group-items">
                ${section.items.map(topic => `<div class="topic-item">${topic}</div>`).join('')}
            </div>
        </div>
    `).join('');

    // B. Commands Injection
    if (item.commands && item.commands.length > 0) {
        DOM.viewCommands.innerHTML = item.commands.map(cmd => `
            <div class="cmd-block">
                <div class="cmd-desc"># ${cmd.desc}</div>
                <div class="cmd-row">
                    <code>${cmd.code}</code>
                    <button class="copy-btn" onclick="copyToClipboard('${cmd.code}')" title="Copy">
                        <i class="ph ph-copy"></i>
                    </button>
                </div>
            </div>
        `).join('');
    } else {
        DOM.viewCommands.innerHTML = '<div class="empty-tab">No specific commands for this module.</div>';
    }

    // C. Labs Injection
    if (item.labs && item.labs.length > 0) {
        DOM.viewLabs.innerHTML = item.labs.map(lab => `
            <div class="lab-card">
                <div class="lab-icon"><i class="ph-duotone ph-flask"></i></div>
                <div class="lab-info">
                    <h5>${lab.title}</h5>
                    <p>${lab.desc}</p>
                </div>
            </div>
        `).join('');
    } else {
        DOM.viewLabs.innerHTML = '<div class="empty-tab">Practical labs coming soon.</div>';
    }

    // D. Resources Injection
    if (item.resources && item.resources.length > 0) {
        DOM.viewResources.innerHTML = item.resources.map(res => `
            <a href="${res.url}" target="_blank" class="resource-link">
                <i class="ph ph-link"></i>
                <span>${res.title}</span>
                <i class="ph ph-arrow-square-out external"></i>
            </a>
        `).join('');
    } else {
        DOM.viewResources.innerHTML = '<div class="empty-tab">No external resources linked.</div>';
    }

    // 4. Show Modal
    DOM.modalOverlay.classList.add('active');
    document.body.style.overflow = 'hidden'; // Prevent background scrolling
}

function closeModal() {
    DOM.modalOverlay.classList.remove('active');
    document.body.style.overflow = '';
}

function switchTab(tabId) {
    // 1. Update Buttons
    DOM.tabs.forEach(btn => {
        if(btn.dataset.tab === tabId) btn.classList.add('active');
        else btn.classList.remove('active');
    });

    // 2. Update Panes
    DOM.panes.forEach(pane => {
        pane.classList.remove('active');
    });
    document.getElementById(`view-${tabId}`).classList.add('active');
}

// --- Utilities ---

function bindEvents() {
    // Search
    DOM.searchInput.addEventListener('input', (e) => {
        AppState.search = e.target.value;
        renderGrid();
    });

    // Filters (Event Delegation)
    DOM.filterContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-chip')) {
            // UI Update
            document.querySelectorAll('.filter-chip').forEach(el => el.classList.remove('active'));
            e.target.classList.add('active');

            // Logic Update
            AppState.filter = e.target.dataset.filter;
            renderGrid();
        }
    });

    // Grid Clicks (Event Delegation for Modals)
    DOM.grid.addEventListener('click', (e) => {
        const card = e.target.closest('.module-card');
        if (card) {
            openModal(card.dataset.id);
        }
    });

    // Modal Events
    DOM.closeBtn.addEventListener('click', closeModal);
    DOM.modalOverlay.addEventListener('click', (e) => {
        if (e.target === DOM.modalOverlay) closeModal();
    });

    // Tab Switching (Delegation)
    DOM.tabNav.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (btn) {
            switchTab(btn.dataset.tab);
        }
    });

    // Escape Key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && DOM.modalOverlay.classList.contains('active')) {
            closeModal();
        }
    });
}

// Helper: Copy to Clipboard
window.copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
        // Simple toast could go here
        alert('Command copied to clipboard!');
    });
};

// Helper: Number Animation
function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// Helper: Capitalize
function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
}
