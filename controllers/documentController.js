import Document from "../models/Document.js";
import { minioClient } from "../config/minio.js";
import mongoose from "mongoose";
import DocumentHistory from "../models/DocumentHistory.js";
import Notification from "../models/Notification.js";
import Category from "../models/Category.js";

// /* ================= CONSTANTS ================= */
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const ALLOWED_MIME_TYPES = {
  "application/pdf": "pdf",

  "image/jpeg": "image",
  "image/png": "image",

  "application/msword": "document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "document",
};

/* ================= HELPERS ================= */
const getDocType = (mimeType) => {
  return ALLOWED_MIME_TYPES[mimeType] || null;
};
const getAssignedPermission = (doc, userId) => {
  return doc.assignedUsers?.find(
    (u) => u.user.toString() === userId.toString()
  );
};
const saveDocumentHistory = async (doc, userId) => {
  await DocumentHistory.create({
    document: doc._id,
    originalName: doc.originalName,
    fileName: doc.fileName,
    filePath: doc.filePath,
    fileType: doc.type,
    updatedBy: userId,
  });
};

/* ================= DASHBOARD ================= */


export const dashboard = async (req, res) => {
  try {
    const isAdmin = req.user.role === "ADMIN";

    /* ================= CATEGORY CARDS ================= */

    const categoryFilter = isAdmin
      ? { visibility: "global" } // admin sees only global categories
      : {
          $or: [
            { visibility: "global" },
            { createdBy: req.user._id },
          ],
        };

    const categories = await Category.find(categoryFilter).lean();

    const categoryStats = await Promise.all(
      categories.map(async (cat) => {
        const count = await Document.countDocuments({
          category: cat._id,
          user: req.user._id, // 🔐 SAME rule for USER & ADMIN
        });

        return {
          categoryId: cat._id,
          categoryName: cat.name,
          count,
        };
      })
    );

    /* ================= RECENT UPLOADS ================= */

    const recent = await Document.find({
      user: req.user._id, // 🔐 ONLY own uploads (admin or user)
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("originalName createdAt _id");

    res.json({
      categories: categoryStats,
      recent,
    });
  } catch (err) {
    console.error("DASHBOARD ERROR:", err);
    res.status(500).json({ message: "Dashboard error" });
  }
};
/* ================= GET BY CATEGORY ================= */
export const getByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;

    const docs = await Document.find({
      category: categoryId,
      user: req.user._id, // 🔐 ONLY documents uploaded by this user/admin
    })
      .sort({ createdAt: -1 })
      .select("originalName createdAt _id type");

    res.json(docs);
  } catch (err) {
    console.error("CATEGORY ERROR:", err);
    res.status(500).json({ message: "Category fetch failed" });
  }
};
/* ================= UPLOAD ================= */
 export const uploadDoc = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const { category } = req.body;
    const file = req.file;
    const userId = req.user._id;

    /* 🔐 SIZE CHECK */
    if (file.size > MAX_FILE_SIZE) {
      return res
        .status(400)
        .json({ message: "File size exceeds 10MB limit" });
    }

    /* 🔐 TYPE CHECK */
    const type = getDocType(file.mimetype);
    if (!type) {
      return res.status(400).json({
        message: "Only PDF, Image, or Word (.doc/.docx) files are allowed",
      });
    }

    const objectName = `${userId}/${Date.now()}-${file.originalname}`;

    await minioClient.putObject(
      process.env.MINIO_BUCKET,
      objectName,
      file.buffer,
      file.size,
      { "Content-Type": file.mimetype }
    );

    const document = await Document.create({
      originalName: file.originalname,
      objectName,
      mimeType: file.mimetype,
      size: file.size,
      type,
      category,
      user: userId,
    });

    res.status(201).json(document);
  } catch (err) {
    console.error("UPLOAD ERROR:", err);
    res.status(500).json({ message: "Upload failed" });
  }
};

/* ================= VIEW ================= */

export const viewDoc = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: "Not found" });
    }

    res.setHeader("Content-Type", doc.mimeType);
    res.setHeader("Content-Disposition", "inline");

    const stream = await minioClient.getObject(
      process.env.MINIO_BUCKET,
      doc.objectName
    );

    stream.pipe(res);
  } catch (err) {
    console.error("VIEW ERROR:", err);
    res.status(500).json({ message: "View failed" });
  }
};
/* ================= DOWNLOAD ================= */

export const downloadDoc = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: "Not found" });
    }

    const stream = await minioClient.getObject(
      process.env.MINIO_BUCKET,
      doc.objectName
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${doc.originalName}"`
    );
    res.setHeader("Content-Type", doc.mimeType);

    stream.pipe(res);
  } catch (err) {
    console.error("DOWNLOAD ERROR:", err);
    res.status(500).json({ message: "Download failed" });
  }
};
/* ================= DELETE ================= */
export const deleteDoc = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    await minioClient.removeObject(
      process.env.MINIO_BUCKET,
      doc.objectName
    );

    await Document.deleteOne({ _id: doc._id });

    res.json({ message: "Deleted successfully" });
  } catch (err) {
    console.error("DELETE ERROR:", err);
    res.status(500).json({ message: "Delete failed" });
  }
};

/* ================= GET ALL DOCUMENTS================= */
export const getAllDocuments = async (req, res) => {
  try {
    let docs;

    if (req.user.role === "ADMIN") {
      docs = await Document.find().sort({ createdAt: -1 });
    } else {
      docs = await Document.find({
        $or: [
          { user: req.user._id },
          { "assignedUsers.user": req.user._id }, // ✅ FIX
        ],
      }).sort({ createdAt: -1 });
    }

    res.json(docs);
  } catch (err) {
    console.error("GET ALL DOCS ERROR:", err);
    res.status(500).json({ message: "Fetch failed" });
  }
};
/* ================= UPDATE ================= */
export const updateDoc = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    // 1️⃣ SAVE CURRENT VERSION INTO HISTORY (DO NOT DELETE FILE)
    await DocumentHistory.create({
      document: doc._id,
      originalName: doc.originalName,
      filePath: doc.objectName, // ✅ KEEP OLD FILE
      mimeType: doc.mimeType,
      size: doc.size,
      updatedBy: req.user._id,
    });

    // 2️⃣ UPLOAD NEW FILE (NEW OBJECT)
    const newObjectName = `${req.user._id}/${Date.now()}-${req.file.originalname}`;

    await minioClient.putObject(
      process.env.MINIO_BUCKET,
      newObjectName,
      req.file.buffer,
      req.file.size,
      { "Content-Type": req.file.mimetype }
    );

    // 3️⃣ UPDATE DOCUMENT POINTER
    doc.originalName = req.file.originalname;
    doc.objectName = newObjectName;
    doc.mimeType = req.file.mimetype;
    doc.size = req.file.size;

    await doc.save();

    res.json({
      message: "Document updated successfully",
      document: doc,
    });
  } catch (err) {
    console.error("UPDATE ERROR:", err);
    res.status(500).json({
      message: "Update failed",
      error: err.message,
    });
  }
};
/* ================= ASSIGN USERS TO DOCUMENT ================= */
export const assignUsersToDocument = async (req, res) => {
  try {
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Admin only" });
    }

    const { assignments } = req.body;

    const doc = await Document.findById(req.params.documentId);
    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    // 1️⃣ Assign users
    doc.assignedUsers = assignments.map((a) => ({
      user: new mongoose.Types.ObjectId(a.user),
      permissions: {
        view: !!a.permissions.view,
        download: !!a.permissions.download,
        update: !!a.permissions.update,
      },
    }));

    await doc.save();

    // 2️⃣ CREATE NOTIFICATION FOR EACH USER (IMPORTANT)
    const notifications = assignments.map((a) => ({
      user: a.user,
      document: doc._id,
      type: "ASSIGNED",
    }));

    await Notification.insertMany(notifications);

    res.json({ message: "Assigned & notifications sent" });
  } catch (err) {
    console.error("ASSIGN ERROR:", err);
    res.status(500).json({ message: "Assignment failed" });
  }
};

/* ================= REMOVE USER FROM DOCUMENT (ADMIN) ================= */

export const removeUserFromDocument = async (req, res) => {
  try {
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Admin only" });
    }

    const { documentId, userId } = req.params;

    const document = await Document.findById(documentId);
    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    // remove user from assignedUsers array
    document.assignedUsers = document.assignedUsers.filter(
      (a) => String(a.user) !== String(userId)
    );

    await document.save();

    res.json({ message: "User unassigned successfully" });
  } catch (err) {
    console.error("REMOVE ASSIGNMENT ERROR:", err);
    res.status(500).json({ message: "Failed to remove assignment" });
  }
};
/* ================= ASSIGNED DOCUMENTS (USER) ================= */
export const getAssignedDocuments = async (req, res) => {
  try {
    const userId = req.user._id;

   const docs = await Document.find({
  "assignedUsers.user": userId,
})
  .populate("user", "firstName lastName email")
  .populate("assignedUsers.user", "_id firstName lastName email") // 🔥🔥🔥 FIX
  .lean();
    res.json(docs);
  } catch (err) {
    console.error("GET ASSIGNED DOCS ERROR:", err);
    res.status(500).json({
      message: "Failed to fetch assigned documents",
    });
  }
};
/* ================= ADMIN: USER DOCUMENT OVERVIEW ================= */
export const getUserDocumentsForAdmin = async (req, res) => {
  try {
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Admin only" });
    }

    const { userId } = req.params;

    // 1️⃣ Documents uploaded by user
    const uploaded = await Document.find({ user: userId })
      .populate("category", "name")
      .lean();

    // 2️⃣ Documents assigned to user
    const assigned = await Document.find({
      "assignedUsers.user": userId,
    })
      .populate("category", "name")
      .populate("user", "firstName lastName email")
      .lean();

    res.json({ uploaded, assigned });
  } catch (err) {
    console.error("ADMIN USER DOC ERROR:", err);
    res.status(500).json({ message: "Failed to fetch user documents" });
  }
};
/* ================= RESTORE DOCUMENT VERSION ================= */
export const restoreDocumentVersion = async (req, res) => {
  try {
    const history = await DocumentHistory.findById(req.params.historyId);
    if (!history) {
      return res.status(404).json({ message: "History version not found" });
    }

    const document = await Document.findById(history.document);
    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    // 1️⃣ SAVE CURRENT VERSION TO HISTORY
    await DocumentHistory.create({
      document: document._id,
      originalName: document.originalName,
      filePath: document.objectName, // ✅ REQUIRED
      mimeType: document.mimeType,
      size: document.size,
      updatedBy: req.user._id,
    });

    // 2️⃣ RESTORE OLD VERSION
    document.originalName = history.originalName;
    document.objectName = history.filePath;

    await document.save();

    res.json({ message: "Document restored successfully" });
  } catch (err) {
    console.error("RESTORE ERROR:", err);
    res.status(500).json({ message: "Restore failed" });
  }
};
/* ================= GET DOCUMENT HISTORY ================= */
export const getDocumentHistory = async (req, res) => {
  try {
    const history = await DocumentHistory.find({
      document: req.params.id,
    })
      .populate("updatedBy", "firstName lastName email")
      .sort({ createdAt: -1 });

    res.json(history);
  } catch (err) {
    console.error("HISTORY FETCH ERROR:", err);
    res.status(500).json({ message: "Failed to fetch history" });
  }
};

/* ================= DELETE HISTORY VERSION ================= */
export const deleteHistoryVersion = async (req, res) => {
  try {
    const history = await DocumentHistory.findById(req.params.historyId);
    if (!history) {
      return res.status(404).json({ message: "History not found" });
    }

    await minioClient.removeObject(
      process.env.MINIO_BUCKET,
      history.filePath // ✅ correct
    );

    await history.deleteOne();

    res.json({ message: "History version deleted" });
  } catch (err) {
    console.error("HISTORY DELETE ERROR:", err);
    res.status(500).json({ message: "Failed to delete history" });
  }
};
// ============================GET SINGLE Document===================================
export const getSingleDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).populate(
      "category",
      "_id name"
    );

    if (!doc) {
      return res.status(404).json({ message: "Document not found" });
    }

    res.json(doc);
  } catch (err) {
    res.status(500).json({ message: "Fetch document failed" });
  }
};

/* ================= VIEW HISTORY VERSION ================= */
export const viewHistoryVersion = async (req, res) => {
  try {
    const history = await DocumentHistory.findById(req.params.historyId);

    if (!history) {
      return res.status(404).json({ message: "History not found" });
    }

    const stream = await minioClient.getObject(
      process.env.MINIO_BUCKET,
      history.filePath
    );

    // ✅ IMPORTANT HEADERS
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "inline");

    stream.pipe(res);
  } catch (err) {
    console.error("VIEW HISTORY ERROR:", err);
    res.status(500).json({ message: "View failed" });
  }
};

/* ================= DOWNLOAD HISTORY VERSION ================= */
export const downloadHistoryVersion = async (req, res) => {
  try {
    const history = await DocumentHistory.findById(req.params.historyId);

    if (!history) {
      return res.status(404).json({ message: "History not found" });
    }

    const stream = await minioClient.getObject(
      process.env.MINIO_BUCKET,
      history.filePath
    );

    // ✅ DOWNLOAD HEADER
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${history.originalName}"`
    );
    res.setHeader("Content-Type", "application/octet-stream");

    stream.pipe(res);
  } catch (err) {
    console.error("DOWNLOAD HISTORY ERROR:", err);
    res.status(500).json({ message: "Download failed" });
  }
};
// ==================DELETE BUTTON=====================================
export const bulkDeleteDocuments = async (req, res) => {
  try {
    const { documentIds } = req.body;
    const userId = req.user._id;
    const role = req.user.role;

    if (!Array.isArray(documentIds) || documentIds.length === 0) {
      return res.status(400).json({ message: "No documents selected" });
    }

    // fetch documents
    const docs = await Document.find({ _id: { $in: documentIds } });

    const allowedDocs = docs.filter((doc) => {
      if (role === "ADMIN") return true;

      // owner
      if (String(doc.user) === String(userId)) return true;

      // assigned with update permission
      const assigned = doc.assignedUsers?.find(
        (a) => String(a.user) === String(userId)
      );

      return assigned?.permissions?.update === true;
    });

    // delete from MinIO
    for (const doc of allowedDocs) {
      await minioClient.removeObject(
        process.env.MINIO_BUCKET,
        doc.objectName
      );
    }

    // delete from DB
    await Document.deleteMany({
      _id: { $in: allowedDocs.map((d) => d._id) },
    });

    res.json({
      message: "Documents deleted successfully",
      deletedCount: allowedDocs.length,
    });
  } catch (err) {
    console.error("BULK DELETE ERROR:", err);
    res.status(500).json({ message: "Bulk delete failed" });
  }
};
