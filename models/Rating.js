const mongoose = require("mongoose");

const ratingSchema = new mongoose.Schema(
  {
    movieId: {
      type: Number,
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    score: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    isDemo: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

ratingSchema.index({ movieId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model("Rating", ratingSchema);
