import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    // 👤 OWNER OF CATEGORY
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // 🔐 VISIBILITY CONTROL
    visibility: {
      type: String,
      enum: ["global", "personal"],
      default: "personal",
    },
  },
  { timestamps: true }
);

export default mongoose.model("Category", categorySchema);