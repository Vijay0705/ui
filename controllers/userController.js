const { getFirestore } = require('../config/firebase');

// UPDATE USER PROFILE
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    // ✅ FIX: accept both 'dept' and 'department' from Flutter
    const { name, phone, email, dept, department, year } = req.body;
    const db = getFirestore();

    if (req.user.uid !== id && req.user.role !== 'admin' && req.user.role !== 'staff') {
      return res.status(403).json({ message: "Forbidden" });
    }

    const userRef = db.collection('users').doc(id);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ message: "User not found" });
    }

    const updateData = { updatedAt: new Date().toISOString() };
    if (name) updateData.name = name.trim();
    if (phone !== undefined) updateData.phone = phone;
    if (email) updateData.email = email.toLowerCase().trim();
    // ✅ FIX: accept 'department' OR 'dept' — store as both for compatibility
    const deptValue = dept || department;
    if (deptValue !== undefined) {
      updateData.dept = deptValue;
      updateData.department = deptValue;
    }
    if (year !== undefined) updateData.year = year;

    await userRef.update(updateData);

    const updatedUserDoc = await userRef.get();
    const updatedData = updatedUserDoc.data();
    const { password, ...safeUser } = updatedData;

    res.json({
      success: true,
      message: "Profile updated successfully",
      data: { user: safeUser },
    });
  } catch (err) {
    console.error("Update user error:", err);
    res.status(500).json({ message: "Failed to update user profile" });
  }
};
