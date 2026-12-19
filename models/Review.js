const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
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
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 2000
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],
    isDemo: {
      type: Boolean,
      default: false
    },
    seedKey: {
      type: String,
      default: undefined,
      sparse: true,
      unique: true
    }
  },
  { timestamps: true }
);

reviewSchema.index({ movieId: 1, createdAt: -1 });

module.exports = mongoose.model("Review", reviewSchema);
