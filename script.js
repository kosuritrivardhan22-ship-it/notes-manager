const API = "http://localhost:5000/notes";
let allNotes = [];
let currentCategory = "All";
let calendar = null;

// --- INITIALIZATION ---
window.onload = function() {
    fetchNotes();
    fetchDashboardStats();
    fetchRandomQuote();
    
    // Check for reminders every minute
    setInterval(checkReminders, 60000);

    // Request notification permission
    if ("Notification" in window && Notification.permission !== "granted") {
        Notification.requestPermission();
    }
};

// --- NAVIGATION ---
function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(sectionId).classList.add('active');
    
    if (sectionId === 'homepage') {
        fetchDashboardStats();
    } else if (sectionId === 'calendar') {
        initCalendar();
    }
}

function filterByCategory(category) {
    currentCategory = category;
    showSection('notes');
    fetchNotes();
}

// --- DATA FETCHING ---
async function fetchNotes() {
    const searchTerm = document.getElementById('searchField').value;
    const sort = document.getElementById('sortControl').value;
    
    let url = `${API}?sort=${sort}`;
    if (currentCategory !== "All") url += `&category=${currentCategory}`;
    if (searchTerm) url += `&search=${searchTerm}`;

    try {
        const res = await fetch(url);
        allNotes = await res.json();
        renderNotes(allNotes);
    } catch (err) {
        console.error("Failed to fetch notes:", err);
    }
}

async function fetchDashboardStats() {
    try {
        const res = await fetch(API);
        const data = await res.json();
        const scount = document.getElementById('totalNotesCount');
        if (scount) scount.textContent = data.length;
        
        const reminders = data.filter(n => n.reminder_time && !n.isCompleted);
        const rcount = document.getElementById('activeRemindersCount');
        if (rcount) rcount.textContent = reminders.length;
        
        renderReminders(reminders);
    } catch (err) {
        console.error("Stats fetch failed");
    }
}

async function fetchRandomQuote() {
    try {
        const res = await fetch("http://localhost:5000/quotes");
        const quotes = await res.json();
        if (quotes.length > 0) {
            const random = quotes[Math.floor(Math.random() * quotes.length)];
            const qtext = document.getElementById('homepageQuoteText');
            if (qtext) qtext.textContent = `"${random.text}"`;
            const qauth = document.getElementById('homepageQuoteAuthor');
            if (qauth) qauth.textContent = `- ${random.author}`;
        }
    } catch (err) {
        console.error("Quote fetch failed");
    }
}

// --- CORE ACTIONS ---
async function addNote() {
    const titleText = document.getElementById('noteTitle');
    const contentText = document.getElementById('noteContent');
    if (!titleText || !contentText) return;

    const title = titleText.value;
    const content = contentText.value;
    const category = document.getElementById('noteCategory').value;
    const priority = document.getElementById('notePriority').value;
    const reminder_time = document.getElementById('manualReminderTime').value;

    if (!title && !content) return alert("Please add some content!");

    const noteData = { title, content, category, priority, reminder_time: reminder_time || null };

    try {
        await fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(noteData)
        });
        
        // Clear inputs
        titleText.value = '';
        contentText.value = '';
        const feedback = document.getElementById('smartReminderFeedback');
        if (feedback) feedback.style.display = 'none';
        
        fetchNotes();
        fetchDashboardStats();
    } catch (err) {
        alert("Failed to save note");
    }
}

async function deleteNote(id) {
    if (!confirm("Delete this note?")) return;
    await fetch(`${API}/${id}`, { method: 'DELETE' });
    fetchNotes();
    fetchDashboardStats();
}

async function toggleComplete(id, currentStatus) {
    await fetch(`${API}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted: !currentStatus })
    });
    fetchNotes();
    fetchDashboardStats();
    if (calendar) initCalendar(); // Update calendar if active
}

// --- RENDERERS ---
function renderNotes(notes) {
    const container = document.getElementById('notes-list');
    if (!container) return;
    container.innerHTML = '';
    
    notes.forEach(note => {
        const card = document.createElement('div');
        card.className = `glass-card note ${note.category}`;
        
        const dateStr = note.reminder_time ? new Date(note.reminder_time).toLocaleString() : '';
        const priorityIcon = note.priority === 'high' ? '🔥' : (note.priority === 'medium' ? '⚡' : '🌱');
        const categoryIcon = note.category === 'Work' ? '💼' : (note.category === 'Personal' ? '🏠' : (note.category === 'Ideas' ? '💡' : '📝'));
        
        card.innerHTML = `
            <div class="note-title">${note.title || 'Untitled'}</div>
            <div class="text-secondary" style="margin-bottom: 15px;">${note.content || ''}</div>
            <div class="note-meta">
                <div class="note-meta-item">
                    <span>${categoryIcon}</span>
                    <span>${note.category}</span>
                </div>
                <div class="note-meta-item">
                    <span>${priorityIcon}</span>
                    <span>${note.priority.toUpperCase()}</span>
                </div>
                ${dateStr ? `
                <div class="note-meta-item">
                    <span>⏰</span>
                    <span>${dateStr}</span>
                </div>` : ''}
            </div>
            <div style="margin-top: 15px; display: flex; gap: 10px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 12px;">
                <button class="secondary" style="flex: 1; font-size: 0.85em;" onclick="toggleComplete('${note._id || note.id}', ${note.isCompleted})">
                    ${note.isCompleted ? 'Undo' : 'Complete'}
                </button>
                <button class="secondary" style="color: #ff4d4d; border-color: rgba(255, 77, 77, 0.2);" onclick="deleteNote('${note._id || note.id}')">🗑️</button>
            </div>
        `;
        container.appendChild(card);
    });
}

function renderReminders(reminders) {
    const container = document.getElementById('active-reminders-list');
    if (!container) return;
    container.innerHTML = '';
    
    reminders.forEach(r => {
        const div = document.createElement('div');
        div.className = `glass-card reminder-item ${r.priority === 'high' ? 'priority-high' : ''}`;
        div.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <strong>${r.title || 'Untitled'}</strong>
                    <div class="text-secondary">${new Date(r.reminder_time).toLocaleString()}</div>
                </div>
                <button class="secondary" onclick="toggleComplete('${r._id || r.id}', false)">Dismiss</button>
            </div>
        `;
        container.appendChild(div);
    });
}

// --- SMART FEATURES ---
function handleSmartReminderDetection() {
    const contentText = document.getElementById('noteContent');
    if (!contentText) return;
    const content = contentText.value.toLowerCase();
    const feedback = document.getElementById('smartReminderFeedback');
    const timeText = document.getElementById('detectedTimeText');

    if (!feedback || !timeText) return;

    if (content.includes("tomorrow")) {
        feedback.style.display = 'block';
        timeText.textContent = "Tomorrow at 9:00 AM";
    } else if (content.includes("at ")) {
        const match = content.match(/at (\d{1,2}(:\d{2})?\s*(am|pm)?)/);
        if (match) {
            feedback.style.display = 'block';
            timeText.textContent = "Today " + match[0];
        }
    } else {
        feedback.style.display = 'none';
    }
}

function checkReminders() {
    const now = new Date();
    allNotes.forEach(note => {
        if (note.reminder_time && !note.isCompleted) {
            const rTime = new Date(note.reminder_time);
            if (Math.abs(now - rTime) < 30000) { // Within 30 seconds
                notifyUser(note);
            }
        }
    });
}

function notifyUser(note) {
    if (Notification.permission === "granted") {
        new Notification(`Reminder: ${note.title || 'Note'}`, {
            body: note.content,
        });
    }
    // Simple alert fallback
    alert(`⏰ REMINDER: ${note.title}\n${note.content}`);
}

// --- CALENDAR LOGIC ---
function initCalendar() {
    const calendarEl = document.getElementById('calendar-el');
    if (!calendarEl) return;
    
    const events = allNotes
        .filter(n => n.reminder_time && !n.isArchived && !n.isCompleted)
        .map(n => ({
            id: n._id || n.id,
            title: n.title,
            start: new Date(n.reminder_time).toISOString(),
            backgroundColor: getCategoryColorEvent(n.category),
            borderColor: 'transparent',
            extendedProps: {
                content: n.content,
                category: n.category
            }
        }));

    if (calendar) {
        calendar.removeAllEvents();
        calendar.addEventSource(events);
        calendar.render();
        return;
    }

    calendar = new FullCalendar.Calendar(calendarEl, {
        initialView: 'dayGridMonth',
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
        },
        events: events,
        eventClick: function(info) {
            alert('Note: ' + info.event.title + '\nCategory: ' + (info.event.extendedProps.category || 'General'));
        }
    });
    calendar.render();
}

function getCategoryColorEvent(category) {
    switch (category) {
        case 'Work': return '#00d2ff';
        case 'Personal': return '#9d50bb';
        case 'Ideas': return '#ffd700';
        default: return 'rgba(255,255,255,0.2)';
    }
}