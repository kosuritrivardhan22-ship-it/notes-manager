const mongoose = require("mongoose");

const NoteSchema = new mongoose.Schema({
    title: { type: String, required: true },
    content: { type: String },
    category: { type: String, default: 'General' },
    priority: { type: String, default: 'medium' },
    reminder_time: { type: Date },
    isCompleted: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Note", NoteSchema);