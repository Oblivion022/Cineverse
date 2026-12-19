const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signToken, requireAuth } = require("../middleware/auth");

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9_.-]{2,30}$/;

function isSafeAvatarUrl(value) {
  if (!value) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= 200000;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const avatarUrl = String(req.body.avatarUrl || "").trim();

    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({
        error: "Username must be 2-30 characters (letters, numbers, _, ., -)."
      });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (!isSafeAvatarUrl(avatarUrl)) {
      return res.status(400).json({ error: "Profile picture must be a valid http(s) URL." });
    }

    const existing = await User.findOne({
      $or: [{ email }, { usernameLower: username.toLowerCase() }]
    });

    if (existing) {
      const conflictField = existing.email === email ? "email" : "username";
      return res.status(409).json({
        error: `That ${conflictField} is already taken.`
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      username,
      usernameLower: username.toLowerCase(),
      email,
      passwordHash,
      avatarUrl,
      isDemo: false
    });

    const token = signToken(user._id);
    return res.status(201).json({
      token,
      user: user.toPublicJSON()
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: "That username or email is already taken." });
    }
    console.error("[auth] register error:", err);
    return res.status(500).json({ error: "Could not create account." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signToken(user._id);
    return res.json({
      token,
      user: user.toPublicJSON()
    });
  } catch (err) {
    console.error("[auth] login error:", err);
    return res.status(500).json({ error: "Could not sign in." });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user.toPublicJSON() });
});

// PATCH /api/auth/me
router.patch("/me", requireAuth, async (req, res) => {
  try {
    const updates = {};

    if (req.body.username !== undefined) {
      const username = String(req.body.username || "").trim();
      if (!USERNAME_RE.test(username)) {
        return res.status(400).json({
          error: "Username must be 2-30 characters (letters, numbers, _, ., -)."
        });
      }
      const lower = username.toLowerCase();
      if (lower !== req.user.usernameLower) {
        const taken = await User.findOne({ usernameLower: lower, _id: { $ne: req.user._id } });
        if (taken) {
          return res.status(409).json({ error: "That username is already taken." });
        }
      }
      updates.username = username;
      updates.usernameLower = lower;
    }

    if (req.body.avatarUrl !== undefined) {
      const avatarUrl = String(req.body.avatarUrl || "").trim();
      if (!isSafeAvatarUrl(avatarUrl)) {
        return res.status(400).json({ error: "Profile picture must be a valid http(s) URL." });
      }
      updates.avatarUrl = avatarUrl;
    }

    if (req.body.bio !== undefined) {
      updates.bio = String(req.body.bio || "").trim().slice(0, 240);
    }

    Object.assign(req.user, updates);
    await req.user.save();

    return res.json({ user: req.user.toPublicJSON() });
  } catch (err) {
    console.error("[auth] update profile error:", err);
    return res.status(500).json({ error: "Could not update profile." });
  }
});

const Rating = require("../models/Rating");
const Review = require("../models/Review");
const WatchlistItem = require("../models/WatchlistItem");

// GET /api/auth/activity
router.get("/activity", requireAuth, async (req, res) => {
  try {
    const [ratings, reviews, watchlistCount] = await Promise.all([
      Rating.find({ userId: req.user._id }).sort({ updatedAt: -1 }).lean(),
      Review.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean(),
      WatchlistItem.countDocuments({ userId: req.user._id })
    ]);

    return res.json({
      ratings: ratings.map((r) => ({
        movieId: r.movieId,
        score: r.score,
        updatedAt: r.updatedAt
      })),
      reviews: reviews.map((r) => ({
        id: String(r._id),
        movieId: r.movieId,
        body: r.body,
        likeCount: Array.isArray(r.likes) ? r.likes.length : 0,
        createdAt: r.createdAt
      })),
      watchlistCount
    });
  } catch (err) {
    console.error("[auth] activity error:", err);
    return res.status(500).json({ error: "Could not load activity." });
  }
});

module.exports = router;
