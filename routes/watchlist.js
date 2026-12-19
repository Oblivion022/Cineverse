const express = require("express");
const WatchlistItem = require("../models/WatchlistItem");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);

function toClientEntry(doc) {
  return {
    id: doc.movieId,
    title: doc.title,
    posterPath: doc.posterPath || "",
    year: doc.year || "",
    rating: Number(doc.rating) || 0,
    genreIds: Array.isArray(doc.genreIds) ? doc.genreIds : [],
    addedAt: Number(doc.addedAt) || Date.now()
  };
}

// GET /api/watchlist
router.get("/", async (req, res) => {
  try {
    const items = await WatchlistItem.find({ userId: req.user._id })
      .sort({ addedAt: -1 })
      .lean();
    return res.json({ items: items.map(toClientEntry) });
  } catch (err) {
    console.error("[watchlist] list error:", err);
    return res.status(500).json({ error: "Could not load watchlist." });
  }
});

// POST /api/watchlist
router.post("/", async (req, res) => {
  const movieId = Number(req.body.id || req.body.movieId);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: "Invalid movie ID." });
  }

  const title = String(req.body.title || "Untitled").trim().slice(0, 300);
  const posterPath = typeof req.body.posterPath === "string" ? req.body.posterPath.slice(0, 200) : "";
  const year = String(req.body.year || "").slice(0, 10);
  const rating = Number(req.body.rating) || 0;
  const genreIds = Array.isArray(req.body.genreIds)
    ? req.body.genreIds.map(Number).filter(Number.isFinite).slice(0, 4)
    : [];
  const addedAt = Number(req.body.addedAt) || Date.now();

  try {
    const item = await WatchlistItem.findOneAndUpdate(
      { userId: req.user._id, movieId },
      {
        $setOnInsert: {
          userId: req.user._id,
          movieId,
          title,
          posterPath,
          year,
          rating,
          genreIds,
          addedAt
        }
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({ item: toClientEntry(item) });
  } catch (err) {
    console.error("[watchlist] add error:", err);
    return res.status(500).json({ error: "Could not save movie to watchlist." });
  }
});

// DELETE /api/watchlist/:movieId
router.delete("/:movieId", async (req, res) => {
  const movieId = Number(req.params.movieId);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: "Invalid movie ID." });
  }

  try {
    await WatchlistItem.deleteOne({ userId: req.user._id, movieId });
    return res.json({ deleted: true, id: movieId });
  } catch (err) {
    console.error("[watchlist] remove error:", err);
    return res.status(500).json({ error: "Could not remove movie from watchlist." });
  }
});

module.exports = router;
