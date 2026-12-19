const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 30
    },
    usernameLower: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true
    },
    avatarUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200000
    },
    bio: {
      type: String,
      default: "",
      trim: true,
      maxlength: 240
    },
    isDemo: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

userSchema.methods.toPublicJSON = function () {
  return {
    id: String(this._id),
    username: this.username,
    email: this.email,
    avatarUrl: this.avatarUrl || "",
    bio: this.bio || "",
    isDemo: Boolean(this.isDemo),
    createdAt: this.createdAt
  };
};

module.exports = mongoose.model("User", userSchema);
