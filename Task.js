const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
    id: Number,
    title: { type: String, required: true },
    priority: { type: String, default: 'medium' },
    project: { type: String, default: 'personal' },
    dueDate: Date,
    status: { type: String, default: 'pending' },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Task", taskSchema);
