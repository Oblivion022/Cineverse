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

let lastDbError = null;
let connectPromise = null;

function getMongoUri() {
  return (process.env.MONGODB_URI || "").trim().replace(/^["']|["']$/g, "");
}

async function connectMongo() {
  if (mongoose.connection.readyState === 1) return true;
  if (connectPromise) return connectPromise;

  const uri = getMongoUri();
  if (!uri) {
    lastDbError = "MONGODB_URI is not set.";
    return false;
  }

  connectPromise = mongoose
    .connect(uri, { serverSelectionTimeoutMS: 10000 })
    .then(() => {
      lastDbError = null;
      console.log("[cinescope] Connected to MongoDB");
      return true;
    })
    .catch((err) => {
      lastDbError = err && err.message ? String(err.message) : "Connection failed";
      console.error("[cinescope] MongoDB connection failed:", lastDbError);
      return false;
    })
    .finally(() => {
      connectPromise = null;
    });

  return connectPromise;
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    dbConfigured: Boolean(getMongoUri()),
    dbReadyState: mongoose.connection.readyState,
    dbError: mongoose.connection.readyState === 1 ? null : lastDbError,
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
async function requireDb(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    await connectMongo();
  }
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
  if (getMongoUri()) {
    await connectMongo();
  } else {
    console.warn("[cinescope] MONGODB_URI is not set — running with TMDB proxy & static frontend only.");
  }

  app.listen(PORT, () => {
    console.log(`[cinescope] Server running at http://localhost:${PORT}`);
  });
}

start();
