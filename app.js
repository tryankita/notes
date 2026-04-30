(function () {
    'use strict';

    const STORAGE_KEY = 'notes_data';
    const SORT_KEY = 'notes_sort';
    const VIEW_KEY = 'notes_view';

    let notes = [];
    let currentSort = localStorage.getItem(SORT_KEY) || 'recent';
    let currentView = localStorage.getItem(VIEW_KEY) || 'grid';
    let editingNoteId = null;
    let draggedCard = null;

    const $ = (s) => document.querySelector(s);
    const $$ = (s) => document.querySelectorAll(s);

    const searchInput = $('#searchInput');
    const searchClear = $('#searchClear');
    const sortBtn = $('#sortBtn');
    const sortDropdown = $('#sortDropdown');
    const sortLabel = $('#sortLabel');
    const viewToggle = $('#viewToggle');

    const composer = $('#composer');
    const composerCollapsed = $('#composerCollapsed');
    const composerExpanded = $('#composerExpanded');
    const composerTitle = $('#composerTitle');
    const composerBody = $('#composerBody');
    const composerClose = $('#composerClose');
    const composerSave = $('#composerSave');
    const checklistBtn = $('#checklistBtn');
    const imageBtn = $('#imageBtn');
    const imageInput = $('#imageInput');

    const pinnedSection = $('#pinnedSection');
    const pinnedGrid = $('#pinnedGrid');
    const othersSection = $('#othersSection');
    const othersLabel = $('#othersLabel');
    const notesGrid = $('#notesGrid');
    const emptyState = $('#emptyState');
    const noResults = $('#noResults');

    const editorOverlay = $('#editorOverlay');
    const editorModal = $('#editorModal');
    const editorTitle = $('#editorTitle');
    const editorBody = $('#editorBody');
    const editorPin = $('#editorPin');
    const editorFullscreen = $('#editorFullscreen');
    const editorClose = $('#editorClose');
    const editorDelete = $('#editorDelete');
    const editorSave = $('#editorSave');
    const editorTimestamp = $('#editorTimestamp');
    const toastContainer = $('#toastContainer');
    const mobileFab = $('#mobileFab');

    function loadNotes() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            notes = raw ? JSON.parse(raw) : [];
        } catch {
            notes = [];
        }
    }

    function saveNotes() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    }

    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function createNote(title, content, color = 'default') {
        const now = Date.now();
        const note = {
            id: generateId(),
            title: title.trim(),
            content: content,
            color: color,
            pinned: false,
            order: notes.length,
            createdAt: now,
            updatedAt: now
        };
        notes.unshift(note);
        saveNotes();
        return note;
    }

    function updateNote(id, updates) {
        const idx = notes.findIndex(n => n.id === id);
        if (idx === -1) return null;
        notes[idx] = { ...notes[idx], ...updates, updatedAt: Date.now() };
        saveNotes();
        return notes[idx];
    }

    function deleteNote(id) {
        notes = notes.filter(n => n.id !== id);
        saveNotes();
    }

    function getFilteredSorted() {
        const query = searchInput.value.trim().toLowerCase();
        let filtered = notes;
        if (query) {
            filtered = notes.filter(n =>
                n.title.toLowerCase().includes(query) ||
                stripHtml(n.content).toLowerCase().includes(query)
            );
        }

        const pinned = filtered.filter(n => n.pinned);
        const others = filtered.filter(n => !n.pinned);

        const sortFn = getSortFn();
        pinned.sort(sortFn);
        others.sort(sortFn);

        return { pinned, others, query };
    }

    function getSortFn() {
        switch (currentSort) {
            case 'created':
                return (a, b) => b.createdAt - a.createdAt;
            case 'alpha':
                return (a, b) => (a.title || '').localeCompare(b.title || '');
            case 'custom':
                return (a, b) => a.order - b.order;
            default:
                return (a, b) => b.updatedAt - a.updatedAt;
        }
    }

    function stripHtml(html) {
        const tmp = document.createElement('div');
        tmp.innerHTML = html;
        return tmp.textContent || '';
    }
}
)