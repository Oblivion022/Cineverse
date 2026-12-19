const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
  {
    reviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Review",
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
      minlength: 1,
      maxlength: 800
    },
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

commentSchema.index({ reviewId: 1, createdAt: 1 });

module.exports = mongoose.model("Comment", commentSchema);
