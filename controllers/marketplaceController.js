const { getFirestore } = require('../config/firebase');
const admin = require('firebase-admin');
const multer = require('multer');

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

// ➕ ADD PRODUCT
const addProduct = async (req, res) => {
  try {
    const db = getFirestore();

    if (!req.body.name || req.body.name.trim() === '') {
      return res.status(400).json({ message: "name is required" });
    }

    let imageUrl = '';

    if (req.file) {
      try {
        const bucket = admin.storage().bucket();
        const fileName = `marketplace/${Date.now()}_${req.file.originalname.replace(/\s+/g, '_')}`;
        const fileRef = bucket.file(fileName);

        await fileRef.save(req.file.buffer, {
          metadata: { contentType: req.file.mimetype },
          public: true,
        });

        imageUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
      } catch (uploadErr) {
        console.error('Image upload failed (non-fatal):', uploadErr.message);
        // Continue without image rather than failing the whole request
      }
    }

    const snapshot = await db.collection('products')
      .where('seller_id', '==', req.user.uid)
      .where('status', '==', 'active')
      .get();

    if (snapshot.size >= 10) {
      return res.status(400).json({ message: "You can have at most 10 active listings" });
    }

    const ref = db.collection('products').doc();

    await ref.set({
      id: ref.id,
      name: req.body.name.trim(),
      price: parseFloat(req.body.price) || 0,
      description: req.body.description || '',
      category: req.body.category || 'Other',
      condition: req.body.condition || 'used',
      imageUrl,
      seller_id: req.user.uid,
      sellerName: req.user.name || 'Campus Seller',
      status: "active",
      isSold: false,
      createdAt: new Date().toISOString()
    });

    res.json({ success: true, message: "Product added", imageUrl });
  } catch (e) {
    console.error('addProduct error:', e);
    res.status(500).json({ message: "Error adding product", error: e.message });
  }
};

// 📋 GET ALL PRODUCTS
const getProducts = async (req, res) => {
  try {
    const db = getFirestore();
    const { category } = req.query;

    // ✅ FIX: Don't combine where + orderBy without composite index
    // Fetch active products and sort in memory
    let query = db.collection('products').where('status', '==', 'active');

    if (category && category !== 'All') {
      query = query.where('category', '==', category);
    }

    const snapshot = await query.get();

    const products = snapshot.docs
      .map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          // ✅ FIX: normalize isSold field — backend stores 'status', Flutter reads 'isSold'
          isSold: data.status === 'sold' || data.isSold === true,
        };
      })
      // Sort by createdAt desc in memory
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ success: true, data: { products } });
  } catch (e) {
    console.error('getProducts error:', e);
    res.status(500).json({ message: "Error fetching products" });
  }
};

// 📦 GET SINGLE PRODUCT
const getProductById = async (req, res) => {
  try {
    const db = getFirestore();
    const doc = await db.collection('products').doc(req.params.id).get();

    if (!doc.exists) {
      return res.status(404).json({ message: "Product not found" });
    }

    const data = doc.data();
    res.json({ success: true, data: { product: { ...data, isSold: data.status === 'sold' || data.isSold === true } } });
  } catch (e) {
    res.status(500).json({ message: "Error fetching product" });
  }
};

// 🏷️ MARK AS SOLD
const markSold = async (req, res) => {
  try {
    const db = getFirestore();
    const ref = db.collection('products').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) return res.status(404).json({ message: "Not found" });

    const product = doc.data();

    if (product.seller_id !== req.user.uid && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Not allowed" });
    }

    if (product.status === "sold") {
      return res.status(400).json({ message: "Already sold" });
    }

    await ref.update({ status: "sold", isSold: true });

    res.json({ success: true, message: "Marked sold" });
  } catch (e) {
    res.status(500).json({ message: "Error updating product" });
  }
};

// ❌ DELETE PRODUCT
const deleteProduct = async (req, res) => {
  try {
    const db = getFirestore();
    const ref = db.collection('products').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) return res.status(404).json({ message: "Not found" });

    const product = doc.data();

    if (product.seller_id !== req.user.uid && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Not allowed" });
    }

    await ref.delete();

    res.json({ success: true, message: "Deleted" });
  } catch (e) {
    res.status(500).json({ message: "Error deleting product" });
  }
};

// 👤 GET MY PRODUCTS
const getMyProducts = async (req, res) => {
  try {
    const db = getFirestore();

    const snapshot = await db.collection('products')
      .where('seller_id', '==', req.user.uid)
      .get();

    const products = snapshot.docs
      .map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          isSold: data.status === 'sold' || data.isSold === true,
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ success: true, data: { products } });
  } catch (e) {
    res.status(500).json({ message: "Error fetching user products" });
  }
};

module.exports = {
  upload,
  addProduct,
  getProducts,
  getProductById,
  markSold,
  deleteProduct,
  getMyProducts
};
