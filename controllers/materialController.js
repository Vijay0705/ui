const { getFirestore } = require('../config/firebase');
const admin = require('firebase-admin');

// UPLOAD material (PDF → Firebase Storage)
exports.uploadMaterial = async (req, res) => {
  try {
    const db = getFirestore();
    const bucket = admin.storage().bucket(); // ✅ works now — storageBucket set in firebase.js

    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const allowedMimeTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      return res.status(400).json({ error: "Only PDF, Word, and PowerPoint files allowed" });
    }

    const { title, subject, semester, type = 'notes' } = req.body;

    if (!title || !subject) {
      return res.status(400).json({ error: "Title and subject are required" });
    }

    const safeFileName = file.originalname.replace(/\s+/g, '_');
    const fileName = `materials/${Date.now()}_${safeFileName}`;
    const fileRef = bucket.file(fileName);

    // ✅ Upload using save() instead of write stream for more reliable handling
    await fileRef.save(file.buffer, {
      metadata: { contentType: file.mimetype },
      public: true,
    });

    const fileUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;

    // ✅ BUG FIX: Store all fields including 'type' and 'uploaderName'
    const newMaterial = {
      title,
      subject,
      semester: semester || "N/A",
      type: ['notes', 'qp'].includes(type) ? type : 'notes', // ✅ 'notes' or 'qp'
      fileUrl,
      uploadedBy: req.user?.uid || req.user?.id || "student",
      uploaderName: req.user?.name || "Student",          // ✅ Now stored
      createdAt: new Date().toISOString(),
      downloads: 0,
    };

    const docRef = await db.collection('materials').add(newMaterial);

    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      id: docRef.id,
      fileUrl
    });

  } catch (err) {
    console.error("❌ uploadMaterial error:", err);
    res.status(500).json({ error: err.message });
  }
};

// GET all materials
exports.getMaterials = async (req, res) => {
  try {
    const db = getFirestore();

    let query = db.collection('materials').orderBy('createdAt', 'desc');

    const { type, subject } = req.query;

    if (type && ['notes', 'qp'].includes(type)) {
      query = query.where('type', '==', type);
    }

    const snapshot = await query.get();

    const materials = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      // Normalise old records that might not have type
      type: doc.data().type || 'notes',
      uploaderName: doc.data().uploaderName || doc.data().uploadedByName || 'Student',
    }));

    res.json(materials);

  } catch (err) {
    console.error("❌ getMaterials error:", err);
    res.status(500).json({ error: err.message });
  }
};