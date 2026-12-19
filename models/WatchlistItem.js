const mongoose = require("mongoose");

const watchlistItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    movieId: {
      type: Number,
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },
    posterPath: {
      type: String,
      default: ""
    },
    year: {
      type: String,
      default: ""
    },
    rating: {
      type: Number,
      default: 0
    },
    genreIds: {
      type: [Number],
      default: []
    },
    addedAt: {
      type: Number,
      default: () => Date.now()
    }
  },
  { timestamps: true }
);

watchlistItemSchema.index({ userId: 1, movieId: 1 }, { unique: true });

module.exports = mongoose.model("WatchlistItem", watchlistItemSchema);
