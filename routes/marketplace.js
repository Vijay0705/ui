const express = require('express');
const { body, param } = require('express-validator');
const {
  upload,
  addProduct,
  getProducts,
  getProductById,
  markSold,
  deleteProduct,
  getMyProducts,
} = require('../controllers/marketplaceController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

router.post(
  '/add-product',
  authenticate,
  upload.single('image'),       // multipart/form-data with optional 'image' field
  addProduct
);

router.get('/products', authenticate, getProducts);
router.get('/my-products', authenticate, getMyProducts);
router.get('/products/:id', authenticate, [param('id').notEmpty()], validate, getProductById);
router.patch('/mark-sold/:id', authenticate, [param('id').notEmpty()], validate, markSold);
router.delete('/products/:id', authenticate, [param('id').notEmpty()], validate, deleteProduct);

module.exports = router;
