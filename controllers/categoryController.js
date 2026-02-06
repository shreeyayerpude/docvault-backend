import Category from "../models/Category.js";
import Document from "../models/Document.js";

/* ================= GET CATEGORIES ================= */
export const getCategories = async (req, res) => {
  try {
    let categoryQuery = {};

    // 🔐 ADMIN → only GLOBAL categories
    if (req.user.role === "ADMIN") {
      categoryQuery = { visibility: "global" };
    } 
    // 👤 USER → global + own personal
    else {
      categoryQuery = {
        $or: [
          { visibility: "global" },
          { createdBy: req.user._id },
        ],
      };
    }

    const categories = await Category.find(categoryQuery).lean();

    const result = await Promise.all(
      categories.map(async (category) => {
        let countQuery = { category: category._id };

        // USER → count only own + assigned docs
        if (req.user.role === "USER") {
          countQuery = {
            category: category._id,
            $or: [
              { user: req.user._id },
              { "assignedUsers.user": req.user._id },
            ],
          };
        }

        const count = await Document.countDocuments(countQuery);

        return {
          _id: category._id,
          name: category.name,
          visibility: category.visibility,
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
    });

    if (docCount > 0) {
      return res.status(400).json({
        message: "Category contains documents. Delete documents first.",
      });
    }

    // ✅ ADMIN → delete any
    if (req.user.role === "ADMIN") {
      await category.deleteOne();
      return res.json({ message: "Category deleted" });
    }

    // ✅ USER → only own personal
    if (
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