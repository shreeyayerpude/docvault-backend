import express from "express";
import {
  getProfile,
  getUsers,
  createUserByAdmin,
  updateUser,
  deleteUser,
} from "../controllers/userController.js";

import { protect } from "../middleware/authMiddleware.js";
import { adminOnly } from "../middleware/adminMiddleware.js";

const router = express.Router();

/* PROFILE */
router.get("/profile", protect, getProfile);

/* ADMIN ONLY */
router.get("/", protect, adminOnly, getUsers);
router.post("/", protect, adminOnly, createUserByAdmin);
router.put("/:id", protect, adminOnly, updateUser);
router.delete("/:id", protect, adminOnly, deleteUser);

export default router;