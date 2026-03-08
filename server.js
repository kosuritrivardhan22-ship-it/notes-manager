const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const Note = require("./Note");
const Task = require("./Task");
const Quote = require("./Quote");
const bodyParser = require("body-parser");

const fs = require("fs");
const path = require("path");
const dns = require("dns");

// Force Public DNS to bypass local network restrictions
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Keep-alive heartbeat
setInterval(() => {}, 1000000);

process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('UNHANDLED REJECTION at:', promise, 'reason:', reason);
});

const app = express();
const PORT = 5000;

// Storage Fallback Logic
let useJSONFallback = false;
const JSON_FILES = {
    notes: path.join(__dirname, "notes.json"),
    tasks: path.join(__dirname, "tasks.json"),
    quotes: path.join(__dirname, "quotes.json")
};

const readJSON = (type) => {
    try {
        if (!fs.existsSync(JSON_FILES[type])) return [];
        return JSON.parse(fs.readFileSync(JSON_FILES[type]));
    } catch (e) {
        console.error(`Error reading ${type}.json:`, e);
        return [];
    }
};

const writeJSON = (type, data) => {
    try {
        fs.writeFileSync(JSON_FILES[type], JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(`Error writing ${type}.json:`, e);
    }
};

// Smart Reminder Engine
const parseSmartReminder = (text) => {
    if (!text) return null;
    const now = new Date();
    let reminderDate = null;

    // Basic regex patterns for "tomorrow", "next week", "at HH:MM", etc.
    const lowerText = text.toLowerCase();
    
    if (lowerText.includes("tomorrow")) {
        reminderDate = new Date(now);
        reminderDate.setDate(now.getDate() + 1);
        reminderDate.setHours(9, 0, 0, 0); // Default to 9 AM
    } else if (lowerText.includes("next week")) {
        reminderDate = new Date(now);
        reminderDate.setDate(now.getDate() + 7);
        reminderDate.setHours(9, 0, 0, 0);
    }

    // Time detection: "at 5pm" or "at 17:00"
    const timeMatch = lowerText.match(/at (\d{1,2})(:(\d{2}))?\s*(am|pm)?/);
    if (timeMatch && reminderDate) {
        let hours = parseInt(timeMatch[1]);
        const minutes = timeMatch[3] ? parseInt(timeMatch[3]) : 0;
        const ampm = timeMatch[4];
        if (ampm === 'pm' && hours < 12) hours += 12;
        if (ampm === 'am' && hours === 12) hours = 0;
        reminderDate.setHours(hours, minutes, 0, 0);
    } else if (timeMatch && !reminderDate) {
        // Just time mentioned, assume today (or tomorrow if time passed)
        reminderDate = new Date(now);
        let hours = parseInt(timeMatch[1]);
        const minutes = timeMatch[3] ? parseInt(timeMatch[3]) : 0;
        const ampm = timeMatch[4];
        if (ampm === 'pm' && hours < 12) hours += 12;
        if (ampm === 'am' && hours === 12) hours = 0;
        reminderDate.setHours(hours, minutes, 0, 0);
        if (reminderDate < now) reminderDate.setDate(reminderDate.getDate() + 1);
    }

    return reminderDate;
};

// Connect to MongoDB
mongoose.connect("mongodb+srv://prashanthchary0099_db_user:prashanth123@cluster0.owzh6jp.mongodb.net/NotesManager?retryWrites=true&w=majority", {
    serverSelectionTimeoutMS: 5000
})
.then(() => {
    console.log("Connected to MongoDB Atlas");
    useJSONFallback = false;
})
.catch(err => {
    console.error("MongoDB connection failed. Switching to JSON Fallback.");
    useJSONFallback = true;
});

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("."));
app.use(cors());

// --- NOTES ENDPOINTS ---
app.get("/notes", async (req, res) => {
    try {
        if (useJSONFallback) {
            let notes = readJSON("notes");
            if (req.query.category) notes = notes.filter(n => n.category === req.query.category);
            if (req.query.search) {
                const term = req.query.search.toLowerCase();
                notes = notes.filter(n => 
                    (n.title && n.title.toLowerCase().includes(term)) || 
                    (n.content && n.content.toLowerCase().includes(term))
                );
            }
            if (req.query.sort === 'dueDate') notes.sort((a,b) => (new Date(a.dueDate || 0)) - (new Date(b.dueDate || 0)));
            if (req.query.sort === 'createdDate') notes.sort((a,b) => (new Date(b.createdAt || 0)) - (new Date(a.createdAt || 0)));
            return res.json(notes);
        }

        let query = {};
        if (req.query.category) query.category = req.query.category;
        
        let sortObj = {};
        if (req.query.sort === 'dueDate') sortObj.dueDate = 1;
        if (req.query.sort === 'createdDate') sortObj.createdAt = -1;

        let notes = await Note.find(query).sort(sortObj);

        if (req.query.search) {
            const searchTerm = req.query.search.toLowerCase();
            notes = notes.filter(note =>
                note.title.toLowerCase().includes(searchTerm) ||
                (note.content && note.content.toLowerCase().includes(searchTerm))
            );
        }

        res.json(notes);
    } catch (error) {
        console.error("Error in /notes:", error);
        res.status(500).json({ error: "Failed to read notes" });
    }
});

app.get("/notes/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            const notes = readJSON("notes");
            const note = notes.find(n => n._id === req.params.id || n.id == req.params.id);
            if (note) return res.json(note);
            return res.status(404).json({ error: "Note not found" });
        }
        const note = await Note.findById(req.params.id);
        if (note) res.json(note);
        else res.status(404).json({ error: "Note not found" });
    } catch (error) {
        res.status(500).json({ error: "Failed to read note" });
    }
});

app.post("/notes", async (req, res) => {
    try {
        const { title, content, category, priority, reminder_time } = req.body;
        const autoReminder = parseSmartReminder(content || title);
        const finalReminder = reminder_time || autoReminder;

        if (useJSONFallback) {
            let notes = readJSON("notes");
            const newNote = {
                _id: Date.now().toString(),
                id: Date.now(),
                title,
                content,
                category: category || "General",
                priority: priority || "medium",
                reminder_time: finalReminder,
                isCompleted: false,
                isArchived: false,
                created_at: new Date()
            };
            notes.push(newNote);
            writeJSON("notes", notes);
            return res.json(newNote);
        }

        const newNote = new Note({
            title,
            content,
            category: category || "General",
            priority: priority || "medium",
            reminder_time: finalReminder,
            isCompleted: false,
            isArchived: false
        });
        const savedNote = await newNote.save();
        res.json(savedNote);
    } catch (error) {
        console.error("Error creating note:", error);
        res.status(500).json({ error: "Failed to create note" });
    }
});

app.put("/notes/:id", async (req, res) => {
    try {
        const { title, content, category, priority, reminder_time, isCompleted, isArchived } = req.body;
        const autoReminder = (content || title) ? parseSmartReminder(content || title) : null;
        
        let updateData = { ...req.body, updated_at: new Date() };
        if (autoReminder && !reminder_time) updateData.reminder_time = autoReminder;

        if (useJSONFallback) {
            let notes = readJSON("notes");
            const index = notes.findIndex(n => n._id === req.params.id || n.id == req.params.id);
            if (index !== -1) {
                notes[index] = { ...notes[index], ...updateData };
                writeJSON("notes", notes);
                return res.json(notes[index]);
            }
            return res.status(404).json({ error: "Note not found" });
        }
        const updatedNote = await Note.findByIdAndUpdate(
            req.params.id, 
            updateData, 
            { new: true }
        );
        if (updatedNote) res.json(updatedNote);
        else res.status(404).json({ error: "Note not found" });
    } catch (error) {
        console.error("Error updating note:", error);
        res.status(500).json({ error: "Failed to update note" });
    }
});

app.delete("/notes/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            let notes = readJSON("notes");
            const initialLength = notes.length;
            notes = notes.filter(n => n._id !== req.params.id && n.id != req.params.id);
            if (notes.length < initialLength) {
                writeJSON("notes", notes);
                return res.json({ message: "Note deleted" });
            }
            return res.status(404).json({ error: "Note not found" });
        }
        const result = await Note.findByIdAndDelete(req.params.id);
        if (result) res.json({ message: "Note deleted" });
        else res.status(404).json({ error: "Note not found" });
    } catch (error) {
        res.status(500).json({ error: "Failed to delete note" });
    }
});

app.patch("/notes/:id/archive", async (req, res) => {
    try {
        if (useJSONFallback) {
            let notes = readJSON("notes");
            const index = notes.findIndex(n => n._id === req.params.id || n.id == req.params.id);
            if (index !== -1) {
                notes[index].archived = true;
                notes[index].updatedAt = new Date();
                writeJSON("notes", notes);
                return res.json(notes[index]);
            }
            return res.status(404).json({ error: "Note not found" });
        }
        const updatedNote = await Note.findByIdAndUpdate(
            req.params.id, 
            { archived: true, updatedAt: new Date() }, 
            { new: true }
        );
        if (updatedNote) res.json(updatedNote);
        else res.status(404).json({ error: "Note not found" });
    } catch (error) {
        res.status(500).json({ error: "Failed to archive note" });
    }
});

app.delete("/notes", async (req, res) => {
    try {
        const { ids } = req.body;
        if (useJSONFallback) {
            let notes = readJSON("notes");
            const initialLength = notes.length;
            notes = notes.filter(n => !ids.includes(n._id) && !ids.includes(n.id?.toString()));
            writeJSON("notes", notes);
            return res.json({ message: `${initialLength - notes.length} notes deleted` });
        }
        const result = await Note.deleteMany({ _id: { $in: ids } });
        res.json({ message: `${result.deletedCount} notes deleted` });
    } catch (error) {
        res.status(500).json({ error: "Failed to delete notes" });
    }
});

app.get("/stats", async (req, res) => {
    try {
        let notes = [];
        if (useJSONFallback) {
            notes = readJSON("notes");
        } else {
            notes = await Note.find({});
        }
        const stats = {
            total: notes.length,
            byCategory: {},
            overdue: 0,
            upcoming: 0
        };

        const now = new Date();
        notes.forEach(note => {
            const cat = note.category || 'General';
            stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;
            if (note.dueDate) {
                const dueDate = new Date(note.dueDate);
                if (dueDate < now) stats.overdue++;
                else if (dueDate - now < 24 * 60 * 60 * 1000) stats.upcoming++;
            }
        });

        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: "Failed to get stats" });
    }
});

// --- QUOTES ENDPOINTS ---
app.get("/quotes", async (req, res) => {
    try {
        if (useJSONFallback) return res.json(readJSON("quotes"));
        const quotes = await Quote.find({});
        res.json(quotes);
    } catch (error) {
        res.status(500).json({ error: "Failed to read quotes" });
    }
});

app.post("/quotes", async (req, res) => {
    try {
        if (useJSONFallback) {
            const quotes = readJSON("quotes");
            const newQuote = { ...req.body, _id: Date.now().toString() };
            quotes.push(newQuote);
            writeJSON("quotes", quotes);
            return res.json(newQuote);
        }
        const newQuote = new Quote(req.body);
        const savedQuote = await newQuote.save();
        res.json(savedQuote);
    } catch (error) {
        res.status(500).json({ error: "Failed to create quote" });
    }
});

app.delete("/quotes/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            let quotes = readJSON("quotes");
            quotes = quotes.filter(q => q._id !== req.params.id && q.id != req.params.id);
            writeJSON("quotes", quotes);
            return res.json({ message: "Quote deleted" });
        }
        const result = await Quote.findOneAndDelete({ $or: [{ _id: req.params.id }, { id: parseInt(req.params.id) }] }).catch(() => null);
        if (!result) await Quote.findByIdAndDelete(req.params.id);
        res.json({ message: "Quote deleted" });
    } catch (error) {
        res.status(500).json({ error: "Failed to delete quote" });
    }
});

app.put("/quotes/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            let quotes = readJSON("quotes");
            const index = quotes.findIndex(q => q._id === req.params.id || q.id == req.params.id);
            if (index !== -1) {
                quotes[index] = { ...quotes[index], ...req.body };
                writeJSON("quotes", quotes);
                return res.json(quotes[index]);
            }
            return res.status(404).json({ error: "Quote not found" });
        }
        const updatedQuote = await Quote.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json(updatedQuote);
    } catch (error) {
        res.status(500).json({ error: "Failed to update quote" });
    }
});

// --- TASKS ENDPOINTS ---
app.get("/tasks", async (req, res) => {
    try {
        if (useJSONFallback) return res.json(readJSON("tasks"));
        const tasks = await Task.find({});
        res.json(tasks);
    } catch (error) {
        res.status(500).json({ error: "Failed to read tasks" });
    }
});

app.post("/tasks", async (req, res) => {
    try {
        if (useJSONFallback) {
            const tasks = readJSON("tasks");
            const newTask = { ...req.body, _id: Date.now().toString() };
            tasks.push(newTask);
            writeJSON("tasks", tasks);
            return res.json(newTask);
        }
        const newTask = new Task(req.body);
        const savedTask = await newTask.save();
        res.json(savedTask);
    } catch (error) {
        res.status(500).json({ error: "Failed to create task" });
    }
});

app.put("/tasks/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            let tasks = readJSON("tasks");
            const index = tasks.findIndex(t => t._id === req.params.id || t.id == req.params.id);
            if (index !== -1) {
                tasks[index] = { ...tasks[index], ...req.body };
                writeJSON("tasks", tasks);
                return res.json(tasks[index]);
            }
            return res.status(404).json({ error: "Task not found" });
        }
        let updatedTask = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true }).catch(() => null);
        if (!updatedTask) updatedTask = await Task.findOneAndUpdate({ id: parseInt(req.params.id) }, req.body, { new: true });
        res.json(updatedTask);
    } catch (error) {
        res.status(500).json({ error: "Failed to update task" });
    }
});

app.delete("/tasks/:id", async (req, res) => {
    try {
        if (useJSONFallback) {
            let tasks = readJSON("tasks");
            tasks = tasks.filter(t => t._id !== req.params.id && t.id != req.params.id);
            writeJSON("tasks", tasks);
            return res.json({ message: "Task deleted" });
        }
        let result = await Task.findByIdAndDelete(req.params.id).catch(() => null);
        if (!result) result = await Task.findOneAndDelete({ id: parseInt(req.params.id) });
        res.json({ message: "Task deleted" });
    } catch (error) {
        res.status(500).json({ error: "Failed to delete task" });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});