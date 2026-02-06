import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { dashboard } from "../controllers/documentController.js";

const router = express.Router();

router.get("/", protect, dashboard);

export default router;