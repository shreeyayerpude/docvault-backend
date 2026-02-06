import express from "express";
import multer from "multer";
import { protect } from "../middleware/authMiddleware.js";

import {
  uploadDoc,
  viewDoc,
  downloadDoc,
  deleteDoc,
  getByCategory,
  updateDoc,
  dashboard,
  getAllDocuments,
  assignUsersToDocument,
  getAssignedDocuments,
  getUserDocumentsForAdmin,
  removeUserFromDocument,
  getDocumentHistory,
  deleteHistoryVersion,
  getSingleDocument,
  viewHistoryVersion,
  downloadHistoryVersion,
  bulkDeleteDocuments, // ✅ IMPORTED
} from "../controllers/documentController.js";

const router = express.Router();

/* ================= MULTER ================= */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

/* ================= ROUTES ================= */

// DASHBOARD
router.get("/dashboard", protect, dashboard);

// ASSIGNED DOCUMENTS
router.get("/assigned", protect, getAssignedDocuments);

// GET ALL DOCUMENTS
router.get("/", protect, getAllDocuments);
router.get("/all", protect, getAllDocuments);

// UPLOAD
router.post("/upload", protect, upload.single("file"), uploadDoc);

// ASSIGN USERS
router.post("/:documentId/assign", protect, assignUsersToDocument);

// UPDATE
router.put("/:id", protect, upload.single("file"), updateDoc);

// CATEGORY
router.get("/category/:categoryId", protect, getByCategory);

// ================= BULK DELETE (IMPORTANT: BEFORE :id) =================
router.post("/bulk-delete", protect, bulkDeleteDocuments);

// VIEW
router.get("/:id/view", protect, viewDoc);

// DOWNLOAD
router.get("/:id/download", protect, downloadDoc);

// DELETE (single)
router.delete("/:id", protect, deleteDoc);

// ADMIN → USER DOCS
router.get("/admin/user/:userId", protect, getUserDocumentsForAdmin);

// REMOVE USER FROM DOCUMENT
router.delete(
  "/:documentId/assign/:userId",
  protect,
  removeUserFromDocument
);

// DOCUMENT HISTORY
router.get("/:id/history", protect, getDocumentHistory);
router.delete("/history/:historyId", protect, deleteHistoryVersion);

// HISTORY VIEW / DOWNLOAD
router.get("/history/view/:historyId", protect, viewHistoryVersion);
router.get(
  "/history/download/:historyId",
  protect,
  downloadHistoryVersion
);

// SINGLE DOCUMENT
router.get("/:id", protect, getSingleDocument);

export default router;