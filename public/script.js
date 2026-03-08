const API = "http://localhost:5000/notes";
let allNotes = [];

async function loadNotes() {
    try {
        const response = await fetch(API);
        if (!response.ok) throw new Error('Failed to load notes');
        allNotes = await response.json();
        // Filter out archived notes for display
        const activeNotes = allNotes.filter(note => !note.archived);
        displayNotes(activeNotes);
        checkReminders();
    } catch (error) {
        console.error('Error loading notes:', error);
        alert('Failed to load notes. Please check the server.');
    }
}

function displayNotes(notes) {
    const container = document.getElementById("notes");
    container.innerHTML = "";

    notes.forEach(n => {
        const div = document.createElement("div");
        div.className = "note";

        const now = new Date();
        const dueDate = n.dueDate ? new Date(n.dueDate) : null;

        if (n.archived) {
            div.classList.add("archived");
        }

        const meta = `
            <div class="meta">
                Category: ${n.category}
                ${dueDate ? ` | Due: ${dueDate.toLocaleString()}` : ''}
                ${n.reminder ? ' | Reminder Set' : ''}
                ${n.archived ? ' | Archived' : ''}
            </div>
        `;

        const subtasksHtml = n.subtasks && n.subtasks.length > 0 ? `
            <div class="subtasks">
                <strong>Subtasks:</strong>
                <ul>${n.subtasks.map(sub => `<li>${sub}</li>`).join('')}</ul>
            </div>
        ` : '';

        div.innerHTML = `
            ${meta}
            <h3>${n.title}</h3>
            <p>${n.content}</p>
            ${subtasksHtml}
            <button onclick="editNote('${n.id}')">Edit</button>
            ${n.archived ? '<button onclick="unarchiveNote(\'' + n.id + '\')">Unarchive</button>' : '<button onclick="archiveNote(\'' + n.id + '\')">Archive</button>'}
            <button onclick="deleteNote('${n.id}')">Delete</button>
        `;

        container.appendChild(div);
    });

    updateDashboard();
}

function updateDashboard() {
    // Use backend stats endpoint
    fetch(API.replace('/notes', '/stats'))
        .then(response => response.json())
        .then(stats => {
            document.getElementById("totalNotes").textContent = stats.total;

            const categoryStatsDiv = document.getElementById("categoryStats");
            categoryStatsDiv.innerHTML = Object.entries(stats.byCategory).map(([cat, count]) => 
                `<div class="category-stat" onclick="filterByCategory('${cat}')">${cat}: ${count}</div>`
            ).join('');
        })
        .catch(error => console.error('Error loading stats:', error));
}

function filterNotes() {
    const searchTerm = document.getElementById("search").value.toLowerCase();
    const categoryFilter = document.getElementById("filterCategory").value;

    let filtered = allNotes.filter(note => 
        note.title.toLowerCase().includes(searchTerm) ||
        note.content.toLowerCase().includes(searchTerm)
    );

    if (categoryFilter) {
        filtered = filtered.filter(note => note.category === categoryFilter);
    }

    displayNotes(filtered);
}

async function addNote() {
    const title = document.getElementById("title").value.trim();
    const content = document.getElementById("content").value.trim();
    const category = document.getElementById("category").value;
    const dueDate = document.getElementById("dueDate").value;
    const reminder = document.getElementById("reminder").checked;
    const subtasks = Array.from(document.querySelectorAll('.subtask input')).map(input => input.value.trim()).filter(val => val);

    if (!title || !content) {
        alert("Please fill in both title and content.");
        return;
    }

    try {
        const response = await fetch(API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ title, content, category, dueDate, reminder, subtasks })
        });

        if (!response.ok) throw new Error('Failed to add note');

        // Clear the form
        document.getElementById("title").value = "";
        document.getElementById("content").value = "";
        document.getElementById("dueDate").value = "";
        document.getElementById("reminder").checked = false;
        document.getElementById("subtasks").innerHTML = '<button onclick="addSubtask()">Add Subtask</button>';

        loadNotes();
    } catch (error) {
        console.error('Error adding note:', error);
        alert('Failed to add note. Please try again.');
    }
}

function addSubtask() {
    const subtasksDiv = document.getElementById("subtasks");
    const subtaskDiv = document.createElement("div");
    subtaskDiv.className = "subtask";
    subtaskDiv.innerHTML = `
        <input type="text" placeholder="Subtask">
        <button onclick="removeSubtask(this)">Remove</button>
    `;
    subtasksDiv.appendChild(subtaskDiv);
}

function removeSubtask(button) {
    button.parentElement.remove();
}

async function deleteNote(id) {
    if (confirm("Are you sure you want to delete this note?")) {
        await fetch(API + "/" + id, {
            method: "DELETE"
        });
        loadNotes();
    }
}

async function archiveNote(id) {
    if (confirm("Are you sure you want to archive this note?")) {
        await fetch(API + "/" + id + "/archive", {
            method: "PATCH"
        });
        loadNotes();
    }
}

async function unarchiveNote(id) {
    // To unarchive, we can update the note with archived: false
    await fetch(API + "/" + id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: false })
    });
    loadNotes();
}

function editNote(id) {
    const note = allNotes.find(n => n.id == id);
    if (!note) return;

    const noteDiv = event.target.closest('.note');
    noteDiv.innerHTML = `
        <div class="edit-form">
            <input type="text" id="edit-title-${id}" value="${note.title}">
            <textarea id="edit-content-${id}">${note.content}</textarea>
            <select id="edit-category-${id}">
                <option value="General" ${note.category === 'General' ? 'selected' : ''}>General</option>
                <option value="Work" ${note.category === 'Work' ? 'selected' : ''}>Work</option>
                <option value="Personal" ${note.category === 'Personal' ? 'selected' : ''}>Personal</option>
                <option value="Ideas" ${note.category === 'Ideas' ? 'selected' : ''}>Ideas</option>
                <option value="Reminders" ${note.category === 'Reminders' ? 'selected' : ''}>Reminders</option>
            </select>
            <input id="edit-dueDate-${id}" type="datetime-local" value="${note.dueDate ? new Date(note.dueDate).toISOString().slice(0,16) : ''}">
            <label><input id="edit-reminder-${id}" type="checkbox" ${note.reminder ? 'checked' : ''}> Set Reminder</label>
            <button onclick="saveEdit('${id}')">Save</button>
            <button onclick="cancelEdit('${id}')">Cancel</button>
        </div>
    `;
}

async function saveEdit(id) {
    const title = document.getElementById(`edit-title-${id}`).value.trim();
    const content = document.getElementById(`edit-content-${id}`).value.trim();
    const category = document.getElementById(`edit-category-${id}`).value;
    const dueDate = document.getElementById(`edit-dueDate-${id}`).value;
    const reminder = document.getElementById(`edit-reminder-${id}`).checked;

    if (!title || !content) {
        alert("Please fill in both title and content.");
        return;
    }

    await fetch(API + "/" + id, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ title, content, category, dueDate, reminder })
    });

    loadNotes();
}

function cancelEdit(id) {
    loadNotes();
}

function checkReminders() {
    if ('Notification' in window) {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                allNotes.forEach(note => {
                    if (note.reminder && note.dueDate) {
                        const dueDate = new Date(note.dueDate);
                        const now = new Date();
                        if (dueDate > now) {
                            const timeDiff = dueDate - now;
                            setTimeout(() => {
                                new Notification(`Reminder: ${note.title}`, {
                                    body: note.content,
                                    icon: '/favicon.ico' // Add an icon if you have one
                                });
                            }, timeDiff);
                        }
                    }
                });
            }
        });
    }
}

function exportNotes() {
    const dataStr = JSON.stringify(allNotes, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = 'notes_export.json';
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
}

function changeTheme() {
    const theme = document.getElementById('themeSelect').value;
    document.body.className = theme;
    localStorage.setItem('theme', theme);
}

// Load theme on start
window.onload = function() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.getElementById('themeSelect').value = savedTheme;
    document.body.className = savedTheme;
    loadNotes();
    showDashboard(); // Default view
};

function showAddForm() {
    hideAllSections();
    document.getElementById('add-form').classList.add('active');
}

function showDashboard() {
    hideAllSections();
    document.getElementById('dashboard').classList.add('active');
    updateDashboard();
}

function showAllNotes() {
    hideAllSections();
    document.getElementById('notes-section').classList.add('active');
    displayNotes(allNotes.filter(note => !note.archived));
    
    // Toggle sub-options
    const subOptions = document.getElementById('all-notes-options');
    subOptions.classList.toggle('show');
}

function hideAllSections() {
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
}

function filterByCategory(category) {
    showAllNotes();
    document.getElementById('filterCategory').value = category;
    filterNotes();
}

function clearCompleted() {
    const overdueIds = allNotes.filter(n => n.dueDate && new Date(n.dueDate) < new Date()).map(n => n.id);
    if (overdueIds.length === 0) {
        alert('No overdue notes to delete.');
        return;
    }
    if (confirm(`Are you sure you want to delete ${overdueIds.length} overdue notes?`)) {
        fetch(API, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: overdueIds })
        })
        .then(() => loadNotes())
        .catch(error => console.error('Error deleting notes:', error));
    }
}

function showArchivedNotes() {
    hideAllSections();
    document.getElementById('notes-section').classList.add('active');
    const archivedNotes = allNotes.filter(note => note.archived);
    displayNotes(archivedNotes);
}

