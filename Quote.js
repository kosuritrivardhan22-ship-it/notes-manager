const mongoose = require("mongoose");

const quoteSchema = new mongoose.Schema({
    id: Number,
    text: { type: String, required: true },
    author: { type: String, default: 'Unknown' },
    category: { type: String, default: 'motivation' },
    favorite: { type: Boolean, default: false },
    dateAdded: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Quote", quoteSchema);
