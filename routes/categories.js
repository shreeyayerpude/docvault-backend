import express from "express";
import {
  getCategories,
  createCategory,
  deleteCategory,
} from "../controllers/categoryController.js";

import { protect } from "../middleware/authMiddleware.js";
import { adminOnly } from "../middleware/adminMiddleware.js";

const router = express.Router();

/* GET categories (admin + user) */
router.get("/", protect, getCategories);

/* CREATE category
   - USER → personal
   - ADMIN → global
*/
router.post("/", protect, createCategory);

/* DELETE category (ADMIN only) */
router.delete("/:id", protect, deleteCategory);

export default router;