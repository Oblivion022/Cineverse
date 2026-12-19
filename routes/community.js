const express = require("express");
const mongoose = require("mongoose");
const Rating = require("../models/Rating");
const Review = require("../models/Review");
const Comment = require("../models/Comment");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

function parseMovieId(raw) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function formatUser(user) {
  if (!user) {
    return { id: "", username: "Deleted user", avatarUrl: "", isDemo: false };
  }
  return {
    id: String(user._id),
    username: user.username,
    avatarUrl: user.avatarUrl || "",
    isDemo: Boolean(user.isDemo)
  };
}

function formatComment(comment, currentUserId) {
  const ownerId = comment.userId ? String(comment.userId._id || comment.userId) : "";
  return {
    id: String(comment._id),
    reviewId: String(comment.reviewId),
    body: comment.body,
    isDemo: Boolean(comment.isDemo),
    isOwner: Boolean(currentUserId && ownerId === currentUserId),
    user: formatUser(comment.userId && comment.userId.username ? comment.userId : null),
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt
  };
}

function formatReview(review, currentUserId, commentCount) {
  const ownerId = review.userId ? String(review.userId._id || review.userId) : "";
  const likeIds = Array.isArray(review.likes) ? review.likes.map(String) : [];
  return {
    id: String(review._id),
    movieId: review.movieId,
    body: review.body,
    isDemo: Boolean(review.isDemo),
    isOwner: Boolean(currentUserId && ownerId === currentUserId),
    likeCount: likeIds.length,
    likedByMe: Boolean(currentUserId && likeIds.includes(currentUserId)),
    commentCount: Number(commentCount) || 0,
    user: formatUser(review.userId && review.userId.username ? review.userId : null),
    createdAt: review.createdAt,
    updatedAt: review.updatedAt
  };
}

async function computeRatingSummary(movieId, currentUserId) {
  const agg = await Rating.aggregate([
    { $match: { movieId } },
    {
      $group: {
        _id: "$movieId",
        average: { $avg: "$score" },
        total: { $sum: 1 }
      }
    }
  ]);

  let userRating = null;
  if (currentUserId) {
    const mine = await Rating.findOne({ movieId, userId: currentUserId }).lean();
    if (mine) userRating = mine.score;
  }

  if (!agg.length) {
    return { average: 0, total: 0, userRating };
  }

  return {
    average: Number(agg[0].average.toFixed(1)),
    total: agg[0].total,
    userRating
  };
}

// GET /api/movies/:movieId/community
router.get("/movies/:movieId/community", optionalAuth, async (req, res) => {
  const movieId = parseMovieId(req.params.movieId);
  if (!movieId) return res.status(400).json({ error: "Invalid movie ID." });

  const currentUserId = req.user ? String(req.user._id) : null;

  try {
    const [ratings, reviews] = await Promise.all([
      computeRatingSummary(movieId, currentUserId),
      Review.find({ movieId })
        .sort({ createdAt: -1 })
        .populate("userId", "username avatarUrl isDemo")
        .lean()
    ]);

    const reviewIds = reviews.map((r) => r._id);
    const commentCounts = reviewIds.length
      ? await Comment.aggregate([
          { $match: { reviewId: { $in: reviewIds } } },
          { $group: { _id: "$reviewId", count: { $sum: 1 } } }
        ])
      : [];

    const countMap = new Map(commentCounts.map((c) => [String(c._id), c.count]));

    // Attach each reviewer's star rating for this movie if they have one
    const reviewerIds = [...new Set(reviews.map((r) => r.userId && r.userId._id).filter(Boolean))];
    const reviewerRatings = reviewerIds.length
      ? await Rating.find({ movieId, userId: { $in: reviewerIds } }).lean()
      : [];
    const ratingMap = new Map(reviewerRatings.map((r) => [String(r.userId), r.score]));

    const formattedReviews = reviews.map((r) => {
      const item = formatReview(r, currentUserId, countMap.get(String(r._id)) || 0);
      item.userRating = ratingMap.get(item.user.id) || null;
      return item;
    });

    return res.json({
      movieId,
      ratings,
      reviews: formattedReviews
    });
  } catch (err) {
    console.error("[community] fetch error:", err);
    return res.status(500).json({ error: "Could not load community activity." });
  }
});

// PUT /api/movies/:movieId/rating
router.put("/movies/:movieId/rating", requireAuth, async (req, res) => {
  const movieId = parseMovieId(req.params.movieId);
  if (!movieId) return res.status(400).json({ error: "Invalid movie ID." });

  const score = Number(req.body.score);
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return res.status(400).json({ error: "Rating must be a whole number between 1 and 5." });
  }

  try {
    await Rating.findOneAndUpdate(
      { movieId, userId: req.user._id },
      { $set: { score, isDemo: false } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const ratings = await computeRatingSummary(movieId, String(req.user._id));
    return res.json({ ratings });
  } catch (err) {
    console.error("[community] rating error:", err);
    return res.status(500).json({ error: "Could not save rating." });
  }
});

// POST /api/movies/:movieId/reviews
router.post("/movies/:movieId/reviews", requireAuth, async (req, res) => {
  const movieId = parseMovieId(req.params.movieId);
  if (!movieId) return res.status(400).json({ error: "Invalid movie ID." });

  const body = String(req.body.body || "").trim();
  if (body.length < 3 || body.length > 2000) {
    return res.status(400).json({ error: "Review must be between 3 and 2,000 characters." });
  }

  try {
    const review = await Review.create({
      movieId,
      userId: req.user._id,
      body,
      likes: [],
      isDemo: false
    });

    await review.populate("userId", "username avatarUrl isDemo");
    const myRating = await Rating.findOne({ movieId, userId: req.user._id }).lean();

    const formatted = formatReview(review, String(req.user._id), 0);
    formatted.userRating = myRating ? myRating.score : null;

    return res.status(201).json({ review: formatted });
  } catch (err) {
    console.error("[community] create review error:", err);
    return res.status(500).json({ error: "Could not post review." });
  }
});

// PATCH /api/reviews/:id
router.patch("/reviews/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }

  const body = String(req.body.body || "").trim();
  if (body.length < 3 || body.length > 2000) {
    return res.status(400).json({ error: "Review must be between 3 and 2,000 characters." });
  }

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ error: "Review not found." });

    if (String(review.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: "You can only edit your own reviews." });
    }

    review.body = body;
    await review.save();
    await review.populate("userId", "username avatarUrl isDemo");

    const [commentCount, myRating] = await Promise.all([
      Comment.countDocuments({ reviewId: review._id }),
      Rating.findOne({ movieId: review.movieId, userId: req.user._id }).lean()
    ]);

    const formatted = formatReview(review, String(req.user._id), commentCount);
    formatted.userRating = myRating ? myRating.score : null;

    return res.json({ review: formatted });
  } catch (err) {
    console.error("[community] edit review error:", err);
    return res.status(500).json({ error: "Could not update review." });
  }
});

// DELETE /api/reviews/:id
router.delete("/reviews/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ error: "Review not found." });

    if (String(review.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: "You can only delete your own reviews." });
    }

    await Promise.all([
      Comment.deleteMany({ reviewId: review._id }),
      Review.deleteOne({ _id: review._id })
    ]);

    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    console.error("[community] delete review error:", err);
    return res.status(500).json({ error: "Could not delete review." });
  }
});

// POST /api/reviews/:id/like
router.post("/reviews/:id/like", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }

  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ error: "Review not found." });

    const uid = String(req.user._id);
    const alreadyLiked = review.likes.some((id) => String(id) === uid);

    const updated = await Review.findByIdAndUpdate(
      req.params.id,
      alreadyLiked
        ? { $pull: { likes: req.user._id } }
        : { $addToSet: { likes: req.user._id } },
      { new: true }
    );

    return res.json({
      reviewId: String(updated._id),
      likedByMe: !alreadyLiked,
      likeCount: updated.likes.length
    });
  } catch (err) {
    console.error("[community] like error:", err);
    return res.status(500).json({ error: "Could not update like." });
  }
});

// GET /api/reviews/:id/comments
router.get("/reviews/:id/comments", optionalAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }

  const currentUserId = req.user ? String(req.user._id) : null;

  try {
    const comments = await Comment.find({ reviewId: req.params.id })
      .sort({ createdAt: 1 })
      .populate("userId", "username avatarUrl isDemo")
      .lean();

    return res.json({
      comments: comments.map((c) => formatComment(c, currentUserId))
    });
  } catch (err) {
    console.error("[community] get comments error:", err);
    return res.status(500).json({ error: "Could not load comments." });
  }
});

// POST /api/reviews/:id/comments
router.post("/reviews/:id/comments", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid review ID." });
  }

  const body = String(req.body.body || "").trim();
  if (body.length < 1 || body.length > 800) {
    return res.status(400).json({ error: "Comment must be between 1 and 800 characters." });
  }

  try {
    const exists = await Review.exists({ _id: req.params.id });
    if (!exists) return res.status(404).json({ error: "Review not found." });

    const comment = await Comment.create({
      reviewId: req.params.id,
      userId: req.user._id,
      body,
      isDemo: false
    });
    await comment.populate("userId", "username avatarUrl isDemo");

    const commentCount = await Comment.countDocuments({ reviewId: req.params.id });

    return res.status(201).json({
      comment: formatComment(comment, String(req.user._id)),
      commentCount
    });
  } catch (err) {
    console.error("[community] create comment error:", err);
    return res.status(500).json({ error: "Could not post comment." });
  }
});

// PATCH /api/comments/:id
router.patch("/comments/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid comment ID." });
  }

  const body = String(req.body.body || "").trim();
  if (body.length < 1 || body.length > 800) {
    return res.status(400).json({ error: "Comment must be between 1 and 800 characters." });
  }

  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ error: "Comment not found." });

    if (String(comment.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: "You can only edit your own comments." });
    }

    comment.body = body;
    await comment.save();
    await comment.populate("userId", "username avatarUrl isDemo");

    return res.json({ comment: formatComment(comment, String(req.user._id)) });
  } catch (err) {
    console.error("[community] edit comment error:", err);
    return res.status(500).json({ error: "Could not update comment." });
  }
});

// DELETE /api/comments/:id
router.delete("/comments/:id", requireAuth, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid comment ID." });
  }

  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ error: "Comment not found." });

    if (String(comment.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: "You can only delete your own comments." });
    }

    const reviewId = comment.reviewId;
    await Comment.deleteOne({ _id: comment._id });
    const commentCount = await Comment.countDocuments({ reviewId });

    return res.json({ deleted: true, id: req.params.id, reviewId: String(reviewId), commentCount });
  } catch (err) {
    console.error("[community] delete comment error:", err);
    return res.status(500).json({ error: "Could not delete comment." });
  }
});

module.exports = router;
