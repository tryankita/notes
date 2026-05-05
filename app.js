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

    const supabaseUrl = '';
    const supabaseKey = '';
    const isLocalMode = !window.supabase?.createClient || !supabaseUrl || !supabaseKey;

    const createLocalSupabaseClient = () => ({
        auth: {
            getSession: async () => ({ data: { session } }),
            signUp: async () => ({ error: null }),
            signInWithPassword: async () => ({ error: null }),
            signOut: async () => ({ error: null })
        },
        channel: () => ({
            on() { return this; },
            subscribe() { return this; }
        }),
        from: () => ({
            select: () => ({ order: async () => ({ data: notes, error: null }) }),
            insert: async () => ({ error: null }),
            update: () => ({ eq: async () => ({ error: null }) }),
            delete: () => ({ eq: async () => ({ error: null }) })
        })
    });

    const supabase = isLocalMode ? createLocalSupabaseClient() : window.supabase.createClient(supabaseUrl, supabaseKey);
    let session = isLocalMode ? { user: { id: 'local', email: 'Local Notes' } } : null;
    
    const authForm = $('#authForm');
    const authEmail = $('#authEmail');
    const authPassword = $('#authPassword');
    const signupBtn = $('#signupBtn');
    const userProfile = $('#userProfile');
    const userEmailDisplay = $('#userEmail');
    const logoutBtn = $('#logoutBtn');

    async function checkUser(loadOnStart = false) {
        if (isLocalMode) {
            if (authForm) authForm.style.display = 'none';
            if (userProfile) userProfile.style.display = 'none';
            if (loadOnStart) loadNotes();
            return;
        }

        const { data } = await supabase.auth.getSession();
        session = data.session;
        if (session) {
            if (authForm) authForm.style.display = 'none';
            if (userProfile) userProfile.style.display = 'flex'; 
            if (userEmailDisplay) userEmailDisplay.textContent = session.user.email;
            if(loadOnStart) loadNotes(); 
        } else {
            if (authForm) authForm.style.display = 'block';
            if (userProfile) userProfile.style.display = 'none';
            notes = [];
            render();
        }
    }

    if (signupBtn && authEmail && authPassword) {
        signupBtn.addEventListener('click', async () => {
            const { error } = await supabase.auth.signUp({
                email: authEmail.value,
                password: authPassword.value,
            });
            if (error) alert(error.message);
            else alert('Account created! Depending on Settings, please check your email.');
        });
    }

    if (authForm && authEmail && authPassword) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const { error } = await supabase.auth.signInWithPassword({
                email: authEmail.value,
                password: authPassword.value,
            });
            if (error) alert(error.message);
            else checkUser(true);
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await supabase.auth.signOut();
            checkUser();
        });
    }

    checkUser(true);

    supabase.channel('public:notes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, payload => {
            if (payload.eventType === 'INSERT') {
                if (!notes.find(n => n.id === payload.new.id)) notes.unshift(payload.new);
            } else if (payload.eventType === 'UPDATE') {
                const idx = notes.findIndex(n => n.id === payload.new.id);
                if (idx !== -1) notes[idx] = payload.new;
            } else if (payload.eventType === 'DELETE') {
                notes = notes.filter(n => n.id !== payload.old.id);
            }
            render();
        }).subscribe();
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

    async function loadNotes() {
        if (isLocalMode) {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                notes = raw ? JSON.parse(raw) : [];
            } catch {
                notes = [];
            }
            render();
            return;
        }

        if (!session) return;
        const { data, error } = await supabase
            .from('notes')
            .select('*')
            .order('updatedAt', { ascending: false });
        
        if (!error && data) {
            notes = data;
            render();
        }
    }

    function saveNotes() {
        if (isLocalMode) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        }
    }

    async function createNote(title, content, color = 'default') {
        if (!session) { alert('Please login first'); return null; }
        
        const now = Date.now();
        const note = {
            id: generateId(),
            title: title.trim(),
            content: content,
            color: color,
            pinned: false,
            order: notes.length,
            createdAt: now,
            updatedAt: now,
            user_id: session.user.id 
        };
        
        notes.unshift(note);
        render(); 
        
        if (!isLocalMode) {
            await supabase.from('notes').insert([note]);
        }
        return note;
    }

    async function updateNote(id, updates) {
        if (!session) return null;
        
        const idx = notes.findIndex(n => n.id === id);
        if (idx === -1) return null;
        
        notes[idx] = { ...notes[idx], ...updates, updatedAt: Date.now() };
        render(); 
        
        if (!isLocalMode) {
            await supabase.from('notes').update({ ...updates, updatedAt: Date.now() }).eq('id', id);
        }
        return notes[idx];
    }

    async function deleteNote(id) {
        if (!session) return;
        
        notes = notes.filter(n => n.id !== id);
        render(); 
        
        if (!isLocalMode) {
            await supabase.from('notes').delete().eq('id', id);
        }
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

    function render() {
        const { pinned, others, query } = getFilteredSorted();
        const total = pinned.length + others.length;

        if (total === 0 && !query) {
            emptyState.style.display = '';
            noResults.style.display = 'none';
            pinnedSection.style.display = 'none';
            othersSection.style.display = 'none';
            return;
        }

        emptyState.style.display = 'none';

        if (total === 0 && query) {
            noResults.style.display = '';
            pinnedSection.style.display = 'none';
            othersSection.style.display = 'none';
            return;
        }

        noResults.style.display = 'none';

        if (pinned.length > 0) {
            pinnedSection.style.display = '';
            pinnedGrid.innerHTML = pinned.map(noteCardHTML).join('');
            attachCardEvents(pinnedGrid);
            othersLabel.style.display = others.length > 0 ? '' : 'none';
        } else {
            pinnedSection.style.display = 'none';
            othersLabel.style.display = 'none';
        }

        othersSection.style.display = '';
        notesGrid.innerHTML = others.map(noteCardHTML).join('');
        attachCardEvents(notesGrid);

        applyView();
    }

    function noteCardHTML(note) {
        const preview = truncateHtml(note.content, 200);
        const date = formatDate(note.updatedAt);
        return `
        <div class="note-card" data-id="${note.id}" data-color="${note.color}" draggable="true" style="animation-delay: ${Math.random() * 0.1}s">
            <div class="note-card-header">
                ${note.title ? `<div class="note-card-title">${escapeHtml(note.title)}</div>` : '<div class="note-card-title" style="opacity:0.4">Untitled</div>'}
                <button class="note-card-pin ${note.pinned ? 'pinned' : ''}" data-action="pin" aria-label="${note.pinned ? 'Unpin' : 'Pin'}" title="${note.pinned ? 'Unpin' : 'Pin'}">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="${note.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M15.477 3.636l4.887 4.887a1 1 0 0 1-.187 1.556l-4.244 2.544a1 1 0 0 0-.448.567l-1.09 3.636a1 1 0 0 1-1.659.452L9.8 14.342l-4.95 4.95a.5.5 0 0 1-.707-.707l4.95-4.95-2.936-2.936a1 1 0 0 1 .452-1.659l3.636-1.09a1 1 0 0 0 .567-.448l2.544-4.244a1 1 0 0 1 1.556-.187z"/></svg>
                </button>
            </div>
            <div class="note-card-body">${preview}</div>
            <div class="note-card-footer">
                <span class="note-card-date">${date}</span>
                <button class="note-card-delete" data-action="delete" aria-label="Delete" title="Delete">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
            </div>
        </div>`;
    }
    function truncateHtml(html, maxLen) {
        const tmp = document.createElement('div');
        tmp.innerHTML = html || '';
        const images = tmp.querySelectorAll('img');
        images.forEach(img => {
            img.style.maxHeight = '80px';
            img.style.objectFit = 'cover';
        });
        const text = tmp.innerHTML;
        if (text.length > maxLen) {
            return text.substring(0, maxLen) + '...';
        }
        return text;
}

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function formatDate(ts) {
        const d = new Date(ts);
        const now = new Date();
        const diff = now - d;
        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
        if (d.getFullYear() === now.getFullYear()) {
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
        return d.toLocaleDateStrinateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function formatFullDate(ts) {
        return new Date(ts).toLocaleDateString('en-US', {
            month: 'long', day: 'numeric', year: 'numeric',
            hour: 'numeric', minute: '2-digit'
        });
    }

    function applyView() {
        const isListView = currentView === 'list';
        pinnedGrid.classList.toggle('list-view', isListView);
        notesGrid.classList.toggle('list-view', isListView);
        const gridIcon = viewToggle.querySelector('.view-grid-icon');
        const listIcon = viewToggle.querySelector('.view-list-icon');
        gridIcon.style.display = isListView ? 'none' : '';
        listIcon.style.display = isListView ? '' : 'none';
    }

    function attachCardEvents(container) {
        container.querySelectorAll('.note-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const action = e.target.closest('[data-action]');
                if (action) {
                    e.stopPropagation();
                    const id = card.dataset.id;
                    if (action.dataset.action === 'pin') {
                        const note = notes.find(n => n.id === id);
                        if (note) {
                            updateNote(id, { pinned: !note.pinned });
                            render();
                            showToast(note.pinned ? 'Note unpinned' : 'Note pinned');
                        }
                    } else if (action.dataset.action === 'delete') {
                        deleteNote(id);
                        render();
                        showToast('Note deleted');
                    }
                    return;
                }
                openEditor(card.dataset.id);
            });
       

            card.addEventListener('dragstart', (e) => {
                draggedCard = card;
                card.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', card.dataset.id);
            });

            card.addEventListener('dragend', () => {
                card.classList.remove('dragging');
                document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
                draggedCard = null;
            });

            card.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (draggedCard && draggedCard !== card) {
                    card.classList.add('drag-over');
                }
            });

            card.addEventListener('dragleave', () => {
                card.classList.remove('drag-over');
            });

            card.addEventListener('drop', (e) => {
                e.preventDefault();
                card.classList.remove('drag-over');
                if (!draggedCard || draggedCaraggedCard === card) return;

                const fromId = draggedCard.dataset.id;
                const toId = card.dataset.id;
                const fromIdx = notes.findIndex(n => n.id === fromId);
                const toIdx = notes.findIndex(n => n.id === toId);

                if (fromIdx !== -1 && toIdx !== -1) {
                    const [moved] = notes.splice(fromIdx, 1);
                    notes.splice(toIdx, 0, moved);
                    notes.forEach((n, i) => n.order = i);
                    saveNotes();
                    render();
                    showToast('Note reordered');
                }
            });
        });
    }

    composerCollapsed.addEventListener('click', () => {
        composer.classList.add('active');
        composerTitle.focus();
    });

    composerClose.addEventListener('click', closeComposer);

    composerSave.addEventListener('click', () => {
        const title = composerTitle.value;
        const content = composerBody.innerHTML;
        if (!title.trim() && !stripHtml(content).trim() && !content.includes('<img')) {
            showToast('Note is empty');
            return;
        }
        createNote(title, content);
        closeComposer();
      render();
        showToast('Note created');
    });

    function closeComposer() {
        composer.classList.remove('active');
        composerTitle.value = '';
        composerBody.innerHTML = '';
    }

    document.querySelectorAll('.composer-toolbar .toolbar-btn[data-command]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            composerBody.focus();
            document.execCommand(btn.dataset.command, false, null);
        });
    });

    checklistBtn.addEventListener('click', () => {
        composerBody.focus();
        insertChecklist(composerBody);
    });

    imageBtn.addEventListener('click', () => imageInput.click());
    imageInput.addEventListener('change', (e) => {
        handleImageUpload(e.target.files[0], composerBody);
        imageInput.value = '';
    });

    document.addEventListener('click', (e) => {
        if (composer.classList.contains('active') && !composer.contains(e.target)) {
            const title = composerTitle.value;
            const content = composerBody.innerHTML;
            if (title.trim() || stripHtml(content).trim() || content.includes('<img')) {
                createNote(title, content);
                render();
                showToast('Note created');
            }
            closeComposer();
        }
    });
    function closeComposer() {
        composer.classList.remove('active');
        composerTitle.value = '';
        composerBody.innerHTML = '';
    }

    document.querySelectorAll('.composer-toolbar .toolbar-btn[data-command]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            composerBody.focus();
            document.execCommand(btn.dataset.command, false, null);
        });
    });

    checklistBtn.addEventListener('click', () => {
        composerBody.focus();
        insertChecklist(composerBody);
    });

    imageBtn.addEventListener('click', () => imageInput.click());
    imageInput.addEventListener('change', (e) => {
        handleImageUpload(e.target.files[0], composerBody);
        imageInput.value = '';
    });

    document.addEventListener('click', (e) => {
        if (composer.classList.contains('active') && !composer.contains(e.target)) {
            const title = composerTitle.value;
            const content = composerBody.innerHTML;
            if (title.trim() || stripHtml(content).trim() || content.includes('<img')) {
                createNote(title, content);
                render();
                showToast('Note created');
            }
            closeComposer();
        }
    });

    function openEditor(id) {
        const note = notes.find(n => n.id === id);
        if (!note) return;
        editingNoteId = id;
        editorTitle.value = note.title || '';
        editorBody.innerHTML = note.content || '';
        editorTimestamp.textContent = formatFullDate(note.updatedAt);

        toggle('pinned', note.pinned);

        editorModal.querySelectorAll('.color-dot').forEach(dot => {
            dot.classList.toggle('active', dot.dataset.color === note.color);
        });

        setModalColor(note.color);

        editorOverlay.classList.add('open');
        document.body.style.overflow = 'hidden';

        if (window.innerWidth <= 768) {
            setFullscreen(true);
        } else {
            setFullscreen(false);
        }

        bindChecklistEvents(editorBody);
    }

    function closeEditor() {
        editorOverlay.classList.remove('open');
        editorOverlay.classList.remove('fullscreen');
        document.body.style.overflow = '';
        editingNoteId = null;
    }

    function setFullscreen(on) {
        editorOverlay.classList.toggle('fullscreen', on);
        const expandIcon = editorFullscreen.querySelector('.fs-expand-icon');
        const collapseIcon = editorFullscreen.querySelector('.fs-collapse-icon');
        expandIcon.style.display = on ? 'none' : '';
        collapseIcon.style.display = on ? '' : 'none';
    
    }

    editorFullscreen.addEventListener('click', () => {
        const isFullscreen = editorOverlay.classList.contains('fullscreen');
        setFullscreen(!isFullscreen);
    });

    editorClose.addEventListener('click', () => {
        saveEditorChanges();
        closeEditor();
    });

    editorSave.addEventListener('click', () => {
        saveEditorChanges();
        closeEditor();
    });

    editorDelete.addEventListener('click', () => {
        if (editingNoteId) {
            deleteNote(editingNoteId);
            closeEditor();
            render();
            showToast('Note deleted');
        }
    });

    editorPin.addEventListener('click', () => {
        if (!editingNoteId) return;
        const note = notes.find(n => n.id === editingNoteId);
        if (note) {
            note.pinned = !note.pinned;
            editorPin.classList.toggle('pinned', note.pinned);
            saveNotes();
            showToast(note.pinned ? 'Note pinned' : 'Note unpinned');
        }
    });

    editorModal.querySelectorAll('.color-dot').forEach(dot => {
        dot.addEventListener('click', () => {
            editorModal.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
            dot.classList.add('active');
            const color = dot.dataset.color;
            setModalColor(color);
            if (editingNoteId) {
                updateNote(editingNoteId, { color });
            }
        });
    });

    function setModalColor(color) {
        const colorMap = {
            default: 'var(--note-default)',
            rose: 'var(--note-rose)',
            sage: 'var(--note-sage)',
            sky: 'var(--note-sky)',
            lavender: 'var(--note-lavender)',
            sand: 'var(--note-sand)'
        };
        editorModal.style.background = colorMap[color] || colorMap.default;
    }

    function saveEditorChanges() {
        if (!editingNoteId) return;
        const title = editorTitle.value;
        const content = editorBody.innerHTML;
        updateNote(editingNoteId, { title: title.trim(), content });
        render();
    }

    editorModal.querySelectorAll('.modal-toolbar .toolbar-btn[data-command]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            editorBody.focus();
            document.execCommand(btn.dataset.command, false, null);
        });
    });

    editorModal.querySelector('.modal-checklist-btn').addEventListener('click', () => {
        editorBody.focus();
        insertChecklist(editorBody);
    });

    const modalImageBtn = editorModal.querySelector('.modal-image-btn');
    const modalImageInput = editorModal.querySelector('.modal-image-input');
    modalImageBtn.addEventListener('click', () => modalImageInput.click());
    modalImageInput.addEventListener('change', (e) => {
        handleImageUpload(e.target.files[0], editorBody);
        modalImageInput.value = '';
    });

    editorOverlay.addEventListener('click', (e) => {
        if (e.target === editorOverlay) {
            saveEditorChanges();
            closeEditor();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && editorOverlay.classList.contains('open')) {
            saveEditorChanges();
            closeEditor();
        }
    });

    function insertChecklist(target) {
        const item = document.createElement('div');
        item.className = 'checklist-item';
        item.innerHTML = '<input type="checkbox"><span contenteditable="true">New item</span>';
        target.appendChild(item);

        const span = item.querySelector('span');
        const range = document.createRange();
        range.selectNodeContents(span);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);

        bindChecklistEvents(target);
    }

    function bindChecklistEvents(container) {
        container.querySelectorAll('.checklist-item input[type="checkbox"]').forEach(cb => {
            cb.onchange = () => {
                cb.closest('.checklist-item').classList.toggle('checked', cb.checked);
            };
        });

        container.querySelectorAll('.checklist-item span').forEach(span => {
            span.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    insertChecklist(container);
                }
            });
        });
    }
    function handleImageUpload(file, target) {
        if (!file || !file.type.startsWith('image/')) return;

        const maxSize = 2 * 1024 * 1024;
        if (file.size > maxSize) {
            showToast('Image too large (max 2MB)');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = document.createElement('img');
            img.src = e.target.result;
            img.style.maxWidth = '100%';
            img.style.borderRadius = '8px';
            img.style.margin = '8px 0';
            target.appendChild(img);
            target.appendChild(document.createElement('br'));
            target.focus();
        };
        reader.readAsDataURL(file);
    }

    [composerBody, editorBody].forEach(el => {
        el.addEventListener('paste', (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    e.preventDefault();
                    handleImageUpload(item.getAsFile(), el);
                    return;
                }
            }
        });
    });

    searchInput.addEventListener('input', () => {
        render();
    });

    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        render();
        searchInput.focus();
    });

    sortBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sortDropdown.classList.toggle('open');
    });

    sortDropdown.querySelectorAll('.sort-option').forEach(opt => {
        opt.addEventListener('click', () => {
            sortDropdown.querySelectorAll('.sort-option').forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
            currentSort = opt.dataset.sort;
            localStorage.setItem(SORT_KEY, currentSort);
            sortLabel.textContent = opt.textContent;
            sortDropdown.classList.remove('open');
            render();
        });
    });

    document.addEventListener('click', () => {
        sortDropdown.classList.remove('open');
    });

    viewToggle.addEventListener('click', () => {
        currentView = currentView === 'grid' ? 'list' : 'grid';
        localStorage.setItem(VIEW_KEY, currentView);
        applyView();
    });

    function showToast(msg) {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = msg;
        toastContainer.appendChild(toast);
        setTimeout(() => toast.remove(), 2600);
    }

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === '/') {
            e.preventDefault();
            searchInput.focus();
        }
    });

    mobileFab.addEventListener('click', (e) => {
        e.stopPropagation();
        composer.classList.add('active');
        composerTitle.focus();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    function init() {
        loadNotes();
        const activeSortOpt = sortDropdown.querySelector(`[data-sort="${currentSort}"]`);
        if (activeSortOpt) {
            sortDropdown.querySelectorAll('.sort-option').forEach(o => o.classList.remove('active'));
            activeSortOpt.classList.add('active');
            sortLabel.textContent = activeSortOpt.textContent;
        }
        render();
    }

    init();
})()