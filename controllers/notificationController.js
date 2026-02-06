import Notification from "../models/Notification.js";

/* ================= GET RECENT NOTIFICATIONS ================= */
export const getRecentNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({
      user: req.user._id,
      isRead: false,
    })
      .populate("document", "originalName")
      .sort({ createdAt: -1 })
      .limit(5); // 🔥 ONLY RECENT

    res.json(notifications);
  } catch (err) {
    console.error("NOTIFICATION FETCH ERROR:", err);
    res.status(500).json({ message: "Failed to fetch notifications" });
  }
};

/* ================= DELETE NOTIFICATION ================= */
export const deleteNotification = async (req, res) => {
  try {
    await Notification.deleteOne({
      _id: req.params.id,
      user: req.user._id,
    });

    res.json({ message: "Notification deleted" });
  } catch (err) {
    console.error("NOTIFICATION DELETE ERROR:", err);
    res.status(500).json({ message: "Delete failed" });
  }
};