const express = require('express');
const router = express.Router();

const {
  createAnnouncement,
  getAnnouncements,
  updateAnnouncement,
  deleteAnnouncement
} = require('../controllers/announcementController');

const { authenticate, authorize } = require('../middleware/auth');

// GET all
router.get('/', getAnnouncements);

// POST (Admin only)
router.post('/', authenticate, authorize('admin', 'staff'), createAnnouncement);

// PUT (Admin only)
router.put('/item/:id', authenticate, authorize('admin', 'staff'), updateAnnouncement);

// DELETE (Admin only)
router.delete('/item/:id', authenticate, authorize('admin', 'staff'), deleteAnnouncement);

module.exports = router;