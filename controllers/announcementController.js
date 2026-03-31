const { getFirestore } = require('../config/firebase');
const { sendToTopic } = require('../utils/notificationService');

// CREATE announcement
exports.createAnnouncement = async (req, res) => {
  try {
    const db = getFirestore();
    const { title, description, priority, department } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: "Title and description are required" });
    }

    // ✅ FIX: store createdByName from the authenticated user
    const newAnnouncement = {
      title,
      description,
      priority: priority || "low",
      department: department || "ALL",
      createdBy: req.user?.uid || "admin",
      createdByName: req.user?.name || "Staff",   // <-- was missing, showed "Staff" always
      createdAt: new Date().toISOString(),
      isPinned: false
    };

    const docRef = await db.collection('announcements').add(newAnnouncement);

    // 🔔 Send push notification (non-fatal if FCM not configured)
    try {
      await sendToTopic('announcements', `📢 ${title}`, description, {
        type: 'announcement',
        priority: priority || 'low',
        announcement_id: docRef.id
      });
    } catch (notifErr) {
      console.error('Notification error (non-fatal):', notifErr.message);
    }

    res.status(201).json({
      success: true,
      message: "Announcement created",
      id: docRef.id
    });

  } catch (err) {
    console.error("❌ createAnnouncement error:", err);
    res.status(500).json({ error: err.message });
  }
};

// GET all announcements
exports.getAnnouncements = async (req, res) => {
  try {
    const db = getFirestore();

    const snapshot = await db
      .collection('announcements')
      .orderBy('createdAt', 'desc')
      .get();

    const announcements = snapshot.docs.map(doc => {
      const data = doc.data();
      if (data.createdAt && typeof data.createdAt.toDate === 'function') {
        data.createdAt = data.createdAt.toDate().toISOString();
      }
      return { id: doc.id, ...data };
    });

    res.json(announcements);

  } catch (err) {
    console.error("❌ getAnnouncements error:", err);
    res.status(500).json({ error: err.message });
  }
};

// UPDATE announcement
exports.updateAnnouncement = async (req, res) => {
  try {
    const db = getFirestore();
    const { id } = req.params;
    const { title, description, priority, department } = req.body;

    const docRef = db.collection('announcements').doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ error: "Announcement not found" });
    }

    const updates = { updatedAt: new Date().toISOString() };
    if (title) updates.title = title;
    if (description) updates.description = description;
    if (priority) updates.priority = priority;
    if (department) updates.department = department;

    await docRef.update(updates);

    res.json({ success: true, message: "Announcement updated" });
  } catch (err) {
    console.error("❌ updateAnnouncement error:", err);
    res.status(500).json({ error: err.message });
  }
};

// DELETE announcement
exports.deleteAnnouncement = async (req, res) => {
  try {
    const db = getFirestore();
    const { id } = req.params;

    const docRef = db.collection('announcements').doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ error: "Announcement not found" });
    }

    await docRef.delete();

    res.json({ success: true, message: "Announcement deleted" });
  } catch (err) {
    console.error("❌ deleteAnnouncement error:", err);
    res.status(500).json({ error: err.message });
  }
};
