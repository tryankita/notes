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

    const supabaseUrl = 'https://otyaweurwotighotqbsr.supabase.co';
    const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im90eWF3ZXVyd290aWdob3RxYnNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5MTI0MTAsImV4cCI6MjA5MzQ4ODQxMH0.wJy8_p3edByzQhqaiSXxIwzYI8Ke2oK8425laz9my4Q';
    const supabase = window.supabase ? window.supabase.createClient(supabaseUrl, supabaseKey) : null;
    
    let session = null;
    let isGuest = getCookie('guestMode') === 'true';

    const authOverlay = $('#authOverlay');
    const authForm = $('#authForm');
    const authTitle = $('#authTitle');
    const authSubtitle = $('#authSubtitle');
    const authSubmitBtn = $('#authSubmitBtn');
    const authToggleText = $('#authToggleText');
    const authToggleLink = $('#authToggleLink');
    const guestBtn = $('#guestBtn');
    const logoutBtn = $('#logoutBtn');

    let isSignUpMode = false;

    if (authToggleLink) {
        authToggleLink.addEventListener('click', (e) => {
            e.preventDefault();
            isSignUpMode = !isSignUpMode;
            if (isSignUpMode) {
                authTitle.textContent = 'Create an Account';
                authSubtitle.textContent = 'Start syncing your notes today.';
                authSubmitBtn.textContent = 'Sign Up';
                authToggleText.textContent = 'Already have an account?';
                authToggleLink.textContent = 'Login';
            } else {
                authTitle.textContent = 'Login to Notes';
                authSubtitle.textContent = 'Welcome back! Please enter your details.';
                authSubmitBtn.textContent = 'Login';
                authToggleText.textContent = "Don't have an account?";
                authToggleLink.textContent = 'Sign Up';
            }
        });
    }

    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    }

    function setCookie(name, value, days) {
        let expires = "";
        if (days) {
            const date = new Date();
            date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
            expires = "; expires=" + date.toUTCString();
        }
        document.cookie = name + "=" + (value || "") + expires + "; path=/";
    }

    function getCookie(name) {
        const nameEQ = name + "=";
        const ca = document.cookie.split(';');
        for(let i = 0; i < ca.length; i++) {
            let c = ca[i];
            while (c.charAt(0) === ' ') c = c.substring(1, c.length);
            if (c.indexOf(nameEQ) === 0) return c.substring(nameEQ.length, c.length);
        }
        return null;
    }

    async function checkUser() {
        if (isGuest) {
            if (authOverlay) authOverlay.classList.remove('open');
            if (logoutBtn) logoutBtn.style.display = 'flex';
            loadNotes();
            return;
        }

        if (supabase) {
            const { data } = await supabase.auth.getSession();
            session = data.session;
            
            if (session) {
                if (authOverlay) authOverlay.classList.remove('open');
                if (logoutBtn) logoutBtn.style.display = 'flex';
                loadNotes();
            } else {
                if (authOverlay) authOverlay.classList.add('open');
                if (logoutBtn) logoutBtn.style.display = 'none';
            }
        }
    }

    if (guestBtn) {
        guestBtn.addEventListener('click', () => {
            isGuest = true;
            setCookie('guestMode', 'true', 365);
            checkUser();
            showToast('Continuing as Guest');
        });
    }

    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = $('#authEmail').value;
            const password = $('#authPassword').value;

            if (isSignUpMode) {
                if (!email || !email.includes('@')) return showToast('Please enter a valid email');
                if (!password || password.length < 6) return showToast('Password must be at least 6 characters');
                
                const { error } = await supabase.auth.signUp({ email, password });
                if (error) {
                    showToast(error.message);
                } else {
                    showToast('Account created! Depending on your Supabase settings you might be automatically logged in.');
                    // Switch back to login mode intuitively just in case email verification is required
                    authToggleLink.click();
                }
            } else {
                const { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) {
                    showToast(error.message);
                } else {
                    isGuest = false;
                    setCookie('guestMode', 'false', -1);
                    checkUser();
                }
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            if (!isGuest && supabase) {
                await supabase.auth.signOut();
            }
            isGuest = false;
            setCookie('guestMode', 'false', -1);
            notes = [];
            render();
            checkUser();
            showToast('Logged out');
        });
    }

    checkUser();

    if (supabase) {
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
    }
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
        if (isGuest) {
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
        if (isGuest) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        }
    }

    async function createNote(title, content, color = 'default') {
        if (!isGuest && !session) { alert('Please login first'); return null; }
        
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
            user_id: !isGuest && session ? session.user.id : 'local'
        };
        
        notes.unshift(note);
        render(); 
        
        if (!isGuest) {
            await supabase.from('notes').insert([note]);
        } else {
            saveNotes();
        }
        return note;
    }

    async function updateNote(id, updates) {
        if (!isGuest && !session) return null;
        
        const idx = notes.findIndex(n => n.id === id);
        if (idx === -1) return null;
        
        notes[idx] = { ...notes[idx], ...updates, updatedAt: Date.now() };
        render(); 
        
        if (!isGuest) {
            await supabase.from('notes').update({ ...updates, updatedAt: Date.now() }).eq('id', id);
        } else {
            saveNotes();
        }
        return notes[idx];
    }

    async function deleteNote(id) {
        if (!isGuest && !session) return;
        
        notes = notes.filter(n => n.id !== id);
        render(); 
        
        if (!isGuest) {
            await supabase.from('notes').delete().eq('id', id);
        } else {
            saveNotes();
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
        
        let imgHtml = '';
        const images = tmp.querySelectorAll('img');
        if (images.length > 0) {
            const img = images[0];
            img.style.maxHeight = '140px';
            img.style.width = '100%';
            img.style.objectFit = 'cover';
            img.style.borderRadius = '4px';
            img.style.marginBottom = '8px';
            imgHtml = img.outerHTML;
        }

        tmp.querySelectorAll('img').forEach(img => img.remove());
        
        let text = tmp.textContent.trim();
        if (text.length > maxLen) {
            text = text.substring(0, maxLen) + '...';
        }
        
        // Escape the plain text to prevent script injection but keep HTML formatting clean for preview
        return imgHtml + (text ? `<div>${escapeHtml(text)}</div>` : '');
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

        editorPin.classList.toggle('pinned', note.pinned);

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