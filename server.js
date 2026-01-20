require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const mongoose = require("mongoose");

const PollHistory = require("./models/PollHistory");

const app = express();
app.use(cors());
app.use(express.json());

// ===== MongoDB Atlas Connection =====
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// ===== POLL STATE =====
let activePoll = null;
let pollTimer = null;
let votedStudents = {};

// ===== SOCKET.IO =====
io.on("connection", (socket) => {
  if (activePoll && activePoll.status === "ACTIVE") {
    const elapsed = Math.floor(
      (Date.now() - activePoll.startTime) / 1000
    );

    socket.emit("poll_update", {
      ...activePoll,
      remainingTime: Math.max(activePoll.duration - elapsed, 0),
    });
  } else {
    socket.emit("poll_update", activePoll);
  }

  // CREATE POLL
  socket.on("create_poll", (poll) => {
    if (activePoll && activePoll.status === "ACTIVE") return;

    activePoll = {
      question: poll.question,
      options: poll.options.map((o) => ({ text: o, votes: 0 })),
      duration: poll.duration || 60,
      startTime: Date.now(),
      status: "ACTIVE",
    };

    votedStudents = {};

    io.emit("poll_update", {
      ...activePoll,
      remainingTime: activePoll.duration,
    });

    pollTimer = setTimeout(async () => {
      activePoll.status = "ENDED";

      await PollHistory.create({
        question: activePoll.question,
        options: activePoll.options,
        duration: activePoll.duration,
        endedAt: new Date(),
      });

      io.emit("poll_ended", activePoll);
    }, activePoll.duration * 1000);
  });

  // VOTE
  socket.on("vote", ({ optionIndex, studentName }) => {
    if (!activePoll || activePoll.status !== "ACTIVE") return;
    if (votedStudents[studentName]) return;

    activePoll.options[optionIndex].votes += 1;
    votedStudents[studentName] = true;

    io.emit("poll_update", activePoll);
  });
});

// ===== POLL HISTORY API =====
app.get("/poll/history", async (req, res) => {
  const history = await PollHistory.find().sort({ endedAt: -1 });
  res.json(history);
});

// ===== START SERVER =====
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Backend running on port ${PORT}`);
});
