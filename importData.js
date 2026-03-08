const mongoose = require("mongoose");
const fs = require("fs");
const dns = require("dns");

// Force Public DNS
dns.setServers(['8.8.8.8', '1.1.1.1']);

const Note = require("./Note");
const Task = require("./Task");
const Quote = require("./Quote");

mongoose.connect("mongodb+srv://prashanthchary0099_db_user:prashanth123@cluster0.owzh6jp.mongodb.net/NotesManager?retryWrites=true&w=majority", {
    serverSelectionTimeoutMS: 5000
})
    .then(async () => {
    console.log("Connected to MongoDB Atlas for Migration");

    if (fs.existsSync("notes.json")) {
        const notes = JSON.parse(fs.readFileSync("notes.json"));
        if (notes.length > 0 && await Note.countDocuments() === 0) {
            await Note.insertMany(notes);
            console.log(`Migrated ${notes.length} Notes`);
        }
    }

    if (fs.existsSync("tasks.json")) {
        const tasks = JSON.parse(fs.readFileSync("tasks.json"));
        if (tasks.length > 0 && await Task.countDocuments() === 0) {
            await Task.insertMany(tasks);
            console.log(`Migrated ${tasks.length} Tasks`);
        }
    }

    if (fs.existsSync("quotes.json")) {
        const quotes = JSON.parse(fs.readFileSync("quotes.json"));
        if (quotes.length > 0 && await Quote.countDocuments() === 0) {
            await Quote.insertMany(quotes);
            console.log(`Migrated ${quotes.length} Quotes`);
        }
    }

    console.log("Migration Complete!");
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
