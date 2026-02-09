import Category from "../models/Category.js";
import Document from "../models/Document.js";

/* ================= GET CATEGORIES ================= */
export const getCategories = async (req, res) => {
  try {
    const isAdmin = req.user.role === "ADMIN";

    /* -------- CATEGORY VISIBILITY -------- */
    const categoryQuery = {
      $or: [
        { visibility: "global" },
        { createdBy: req.user._id },
      ],
    };

    const categories = await Category.find(categoryQuery).lean();

    const result = await Promise.all(
      categories.map(async (category) => {
        let countQuery = {
          category: category._id,
        };

        if (isAdmin) {
          // 👑 ADMIN → only documents uploaded by admin
          countQuery.user = req.user._id;
        } else {
          // 👤 USER → only documents uploaded by user
          countQuery.user = req.user._id;
        }

        const count = await Document.countDocuments(countQuery);

        return {
          _id: category._id,
          name: category.name,
          visibility: category.visibility,
          createdBy: category.createdBy,
          documentCount: count,
        };
      })
    );

    res.json(result);
  } catch (err) {
    console.error("GET CATEGORIES ERROR:", err);
    res.status(500).json({ message: "Failed to fetch categories" });
  }
};

/* ================= CREATE CATEGORY ================= */
export const createCategory = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Category name is required" });
    }

    const category = await Category.create({
      name: name.trim(),
      createdBy: req.user._id,
      visibility: req.user.role === "ADMIN" ? "global" : "personal",
    });

    res.status(201).json(category);
  } catch (err) {
    console.error("CREATE CATEGORY ERROR:", err);
    res.status(500).json({ message: "Failed to create category" });
  }
};

/* ================= DELETE CATEGORY ================= */
export const deleteCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    const docCount = await Document.countDocuments({
      category: category._id,
      user: req.user._id, // 🔒 safety
    });

    if (docCount > 0) {
      return res.status(400).json({
        message: "Category contains documents. Delete documents first.",
      });
    }

    // 👑 ADMIN → only delete categories created by admin
    if (
      req.user.role === "ADMIN" &&
      String(category.createdBy) === String(req.user._id)
    ) {
      await category.deleteOne();
      return res.json({ message: "Category deleted" });
    }

    // 👤 USER → only delete own personal categories
    if (
      req.user.role === "USER" &&
      category.visibility === "personal" &&
      String(category.createdBy) === String(req.user._id)
    ) {
      await category.deleteOne();
      return res.json({ message: "Category deleted" });
    }

    return res.status(403).json({ message: "Not authorized" });
  } catch (err) {
    console.error("DELETE CATEGORY ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
};