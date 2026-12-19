require("dotenv").config();

const path = require("path");
const express = require("express");
const mongoose = require("mongoose");

const tmdbRoutes = require("./routes/tmdb");
const omdbRoutes = require("./routes/omdb");
const authRoutes = require("./routes/auth");
const communityRoutes = require("./routes/community");
const watchlistRoutes = require("./routes/watchlist");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "256kb" }));

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    tmdbConfigured: Boolean(
      (process.env.TMDB_READ_TOKEN || "").trim() ||
      (process.env.TMDB_API_KEY || "").trim()
    )
  });
});

// TMDB proxy (preserves existing frontend /api/tmdb/* contract)
app.use("/api/tmdb", tmdbRoutes);

// OMDb proxy for external ratings (IMDb, Rotten Tomatoes, Metacritic)
app.use("/api/omdb", omdbRoutes);

// Database-backed API routes guard when MONGODB_URI is not configured yet
function requireDb(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error: "Database is not connected. Please configure MONGODB_URI in .env."
    });
  }
  next();
}

app.use("/api/auth", requireDb, authRoutes);
app.use("/api/watchlist", requireDb, watchlistRoutes);
app.use("/api", requireDb, communityRoutes);

// Serve only the static frontend assets (never .env, models, routes, etc.)
app.use("/css", express.static(path.join(__dirname, "css")));
app.use("/js", express.static(path.join(__dirname, "js")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});
app.get("/index.html", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

async function start() {
  const uri = (process.env.MONGODB_URI || "").trim();
  if (uri) {
    try {
      await mongoose.connect(uri);
      console.log("[cinescope] Connected to MongoDB");
    } catch (err) {
      console.error("[cinescope] MongoDB connection failed:", err.message);
    }
  } else {
    console.warn("[cinescope] MONGODB_URI is not set — running with TMDB proxy & static frontend only.");
  }

  app.listen(PORT, () => {
    console.log(`[cinescope] Server running at http://localhost:${PORT}`);
  });
}

start();
