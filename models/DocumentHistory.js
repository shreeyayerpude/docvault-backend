import mongoose from "mongoose";

const documentHistorySchema = new mongoose.Schema(
  {
    document: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },

    originalName: {
      type: String,
      required: true,
    },

    // MinIO object name (same as Document.objectName)
    filePath: {
      type: String,
      required: true,
    },

    mimeType: {
      type: String,
    },

    size: {
      type: Number,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true, // ✅ THIS FIXES INVALID DATE
  }
);

export default mongoose.model(
  "DocumentHistory",
  documentHistorySchema
);