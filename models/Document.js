import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    objectName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },

    type: {
      type: String,
      enum: ["pdf", "image", "document"],
      required: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    // 👤 OWNER
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // 🔐 ASSIGNED USERS WITH PERMISSIONS
    assignedUsers: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        permissions: {
          view: { type: Boolean, default: true },
          download: { type: Boolean, default: false },
          update: { type: Boolean, default: false },
        },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("Document", documentSchema);