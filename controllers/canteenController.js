const { getFirestore } = require('../config/firebase');
const { sendToToken } = require('../utils/notificationService');

const MAX_ORDERS_PER_SLOT = 50;

async function generateOrderId(db) {
  const year = new Date().getFullYear();
  const counterRef = db.collection('counters').doc(`orders_${year}`);

  const result = await db.runTransaction(async (t) => {
    const doc = await t.get(counterRef);
    const current = doc.exists ? (doc.data().count || 0) : 0;
    const next = current + 1;
    t.set(counterRef, { count: next }, { merge: true });
    return next;
  });

  const padded = String(result).padStart(4, '0');
  return `ORD-${year}-${padded}`;
}

// ➕ ADD ITEM (ADMIN/STAFF)
const addItem = async (req, res) => {
  try {
    const db = getFirestore();
    const { name, description = '', price, quantity, category = 'General' } = req.body;
    const today = new Date().toISOString().split('T')[0];
    const ref = db.collection('canteen_items').doc();

    await ref.set({
      id: ref.id,
      name,
      description,
      price: parseFloat(price),
      quantity: parseInt(quantity),
      available_quantity: parseInt(quantity),
      category,
      is_available: true,
      date: today,
      createdAt: new Date().toISOString()
    });

    res.json({ success: true, message: "Item added" });
  } catch (e) {
    console.error('addItem error:', e);
    res.status(500).json({ message: "Error adding item" });
  }
};

// 📋 GET TODAY MENU
const getTodayItems = async (req, res) => {
  try {
    const db = getFirestore();
    const today = new Date().toISOString().split('T')[0];

    const snapshot = await db.collection('canteen_items')
      .where('date', '==', today)
      .where('is_available', '==', true)
      .get();

    const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json({ success: true, data: { items } });
  } catch (e) {
    console.error('getTodayItems error:', e);
    res.status(500).json({ message: "Error fetching menu" });
  }
};

// 🛒 PLACE ORDER
const placeOrder = async (req, res) => {
  try {
    const db = getFirestore();
    const { items, timeSlot = 'now' } = req.body;
    const today = new Date().toISOString().split('T')[0];
    const orderId = await generateOrderId(db);

    const result = await db.runTransaction(async (t) => {
      const slotSnap = await db.collection('orders')
        .where('timeSlot', '==', timeSlot)
        .where('date', '==', today)
        .get();

      if (slotSnap.size >= MAX_ORDERS_PER_SLOT) {
        throw new Error("Time slot full — please try another slot");
      }

      let total = 0;
      const enrichedItems = [];

      for (const item of items) {
        const ref = db.collection('canteen_items').doc(item.item_id);
        const doc = await t.get(ref);

        if (!doc.exists) throw new Error(`Item not found: ${item.item_id}`);

        const data = doc.data();

        if (!data.is_available || data.available_quantity < item.quantity) {
          throw new Error(`"${data.name || 'Item'}" is out of stock`);
        }

        t.update(ref, {
          available_quantity: data.available_quantity - item.quantity,
          is_available: data.available_quantity - item.quantity > 0
        });

        const subtotal = data.price * item.quantity;
        total += subtotal;

        enrichedItems.push({
          item_id: item.item_id,
          name: data.name || '',
          quantity: item.quantity,
          price: data.price,
          subtotal,
        });
      }

      const orderRef = db.collection('orders').doc();
      const order = {
        id: orderRef.id,
        orderId,
        userId: req.user.uid,
        studentName: req.user.name || "Student",
        items: enrichedItems,
        totalPrice: total,
        status: "placed",
        timeSlot,
        date: today,
        createdAt: new Date().toISOString()
      };

      t.set(orderRef, order);
      return order;
    });

    res.json({ success: true, data: result });
  } catch (e) {
    console.error('placeOrder error:', e);
    res.status(400).json({ message: e.message });
  }
};

// 📦 GET ORDERS — students get their own, admins/staff get all
const getOrders = async (req, res) => {
  try {
    const db = getFirestore();
    const today = new Date().toISOString().split('T')[0];

    let snapshot;

    if (req.user.role === 'student') {
      // ✅ FIX: students only see their own orders — ordered by createdAt
      // Note: this composite index must exist in Firestore:
      // collection: orders, fields: userId ASC, createdAt DESC
      // If index doesn't exist yet, Firestore returns an error with a link to create it.
      snapshot = await db.collection('orders')
        .where('userId', '==', req.user.uid)
        .where('date', '==', today)
        .get();
    } else {
      snapshot = await db.collection('orders')
        .where('date', '==', today)
        .get();
    }

    const orders = snapshot.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ success: true, data: { orders } });
  } catch (e) {
    console.error('getOrders error:', e);
    res.status(500).json({ message: "Error fetching orders" });
  }
};

// 📦 GET ALL ORDERS (admin/staff)
const getAllOrders = async (req, res) => {
  try {
    const db = getFirestore();
    const today = new Date().toISOString().split('T')[0];

    const snapshot = await db.collection('orders')
      .where('date', '==', today)
      .get();

    const orders = snapshot.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ success: true, data: { orders } });
  } catch (e) {
    console.error('getAllOrders error:', e);
    res.status(500).json({ message: "Error fetching all orders" });
  }
};

// 🔄 UPDATE ORDER STATUS
const updateOrderStatus = async (req, res) => {
  const flow = ["placed", "preparing", "ready", "completed"];

  try {
    const db = getFirestore();
    const ref = db.collection('orders').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      return res.status(404).json({ message: "Order not found" });
    }

    const current = doc.data().status;
    const next = req.body.status;

    // Allow admin to set any valid status (not strictly sequential)
    if (!flow.includes(next)) {
      return res.status(400).json({ message: `Invalid status: ${next}` });
    }

    await ref.update({ status: next });

    // 🔔 Notify student
    const orderData = doc.data();
    const userId = orderData.userId;

    if (userId) {
      try {
        const userDoc = await db.collection('users').doc(userId).get();
        const fcmToken = userDoc.exists ? userDoc.data()?.fcmToken : null;

        if (fcmToken) {
          const title = `🍔 Order ${next.toUpperCase()}`;
          const body = `Your order ${orderData.orderId || req.params.id} is now ${next}.`;
          await sendToToken(fcmToken, title, body, {
            type: 'canteen_order',
            order_id: req.params.id,
            status: next
          });
        }
      } catch (notifErr) {
        console.error('Notification error (non-fatal):', notifErr.message);
      }
    }

    res.json({ success: true, message: "Updated", status: next });
  } catch (e) {
    console.error('updateOrderStatus error:', e);
    res.status(500).json({ message: "Error updating order" });
  }
};

// ❌ REMOVE ITEM (ADMIN)
const removeItem = async (req, res) => {
  try {
    const db = getFirestore();
    const ref = db.collection('canteen_items').doc(req.params.id);
    await ref.update({ is_available: false });
    res.json({ success: true, message: "Item removed" });
  } catch (e) {
    res.status(500).json({ message: "Error removing item" });
  }
};

module.exports = {
  addItem,
  getTodayItems,
  placeOrder,
  getOrders,
  getAllOrders,
  updateOrderStatus,
  removeItem
};
