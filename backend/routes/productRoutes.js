const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
} = require('../controllers/productController');
const { getProductReviews, createProductReview } = require('../controllers/reviewController');
const { protect, optionalAuth, adminOnly, authRateLimit } = require('../middleware/authMiddleware');

const reviewLimiter = authRateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

router.route('/')
  .get(getProducts)
  .post(protect, adminOnly, createProduct);

router.route('/:id/reviews')
  .get(getProductReviews)
  .post(reviewLimiter, optionalAuth, createProductReview);

router.route('/:id')
  .get(getProductById)
  .put(protect, adminOnly, updateProduct)
  .delete(protect, adminOnly, deleteProduct);

module.exports = router;
