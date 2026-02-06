import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  getRecentNotifications,
  deleteNotification,
} from "../controllers/notificationController.js";

const router = express.Router();

router.get("/", protect, getRecentNotifications);
router.delete("/:id", protect, deleteNotification);

export default router;