const mongoose = require("mongoose");

const OptionSchema = new mongoose.Schema({
  text: String,
  votes: Number,
});

const PollHistorySchema = new mongoose.Schema({
  question: String,
  options: [OptionSchema],
  duration: Number,
  endedAt: Date,
});

module.exports = mongoose.model("PollHistory", PollHistorySchema);
