const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const mongoose = require('mongoose');

let inMemoryReviews = [];

const resolveProductDoc = async (id) => {
  if (mongoose.connection.readyState !== 1) return null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    const byId = await Product.findById(id);
    if (byId) return byId;
  }
  return await Product.findOne({ slug: id });
};

// @desc    Get all reviews for a product (by ObjectId or slug)
// @route   GET /api/products/:id/reviews
// @access  Public
const getProductReviews = async (req, res) => {
  try {
    const { id } = req.params;

    if (mongoose.connection.readyState === 1) {
      const product = await resolveProductDoc(id);
      const filter = product
        ? { $or: [{ product: product._id }, { productIdString: id }, ...(product.slug ? [{ productIdString: product.slug }] : [])] }
        : { productIdString: id };

      const reviews = await Review.find(filter).sort({ createdAt: -1 });
      return res.json(reviews);
    }

    res.json(inMemoryReviews.filter((r) => r.productIdString === id || r.product === id));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create a product review and recalculate product rating
// @route   POST /api/products/:id/reviews
// @access  Public (attaches user FK if authenticated)
const createProductReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { userName, rating, title, comment } = req.body;
    const numericRating = Number(rating);

    if (!userName || !String(userName).trim()) {
      return res.status(400).json({ message: 'Please provide your name' });
    }
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }
    if (!comment || !String(comment).trim()) {
      return res.status(400).json({ message: 'Please write a review comment' });
    }

    const actorId = req.user?._id || req.user?.id;
    const userId = actorId && mongoose.Types.ObjectId.isValid(actorId) ? actorId : null;

    if (mongoose.connection.readyState === 1) {
      const product = await resolveProductDoc(id);
      if (!product) {
        return res.status(404).json({ message: 'Product not found' });
      }

      let verifiedPurchase = false;
      if (userId) {
        const bought = await Order.findOne({
          user: userId,
          $or: [{ 'items.product': product._id }, { 'items.title': product.title }]
        });
        verifiedPurchase = Boolean(bought);
      }

      const review = await Review.create({
        product: product._id,
        productIdString: product.slug || String(product._id),
        user: userId,
        userName: String(userName).trim(),
        rating: numericRating,
        title: title ? String(title).trim() : '',
        comment: String(comment).trim(),
        verifiedPurchase
      });

      const allReviews = await Review.find({ product: product._id });
      const count = allReviews.length;
      const avg = count > 0
        ? Number((allReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
        : numericRating;

      product.rating = avg;
      product.ratingCount = count;
      await product.save();

      return res.status(201).json(review);
    }

    const fallbackReview = {
      _id: `rev-${Date.now()}`,
      product: id,
      productIdString: id,
      user: userId,
      userName: String(userName).trim(),
      rating: numericRating,
      title: title ? String(title).trim() : '',
      comment: String(comment).trim(),
      verifiedPurchase: false,
      helpfulCount: 0,
      createdAt: new Date().toISOString()
    };
    inMemoryReviews.unshift(fallbackReview);
    res.status(201).json(fallbackReview);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Increment helpfulness vote on a review
// @route   POST /api/reviews/:reviewId/helpful
// @access  Public
const markReviewHelpful = async (req, res) => {
  try {
    const { reviewId } = req.params;

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(reviewId)) {
      const updated = await Review.findByIdAndUpdate(
        reviewId,
        { $inc: { helpfulCount: 1 } },
        { returnDocument: 'after' }
      );
      if (updated) return res.json(updated);
    }

    const idx = inMemoryReviews.findIndex((r) => r._id === reviewId);
    if (idx !== -1) {
      inMemoryReviews[idx].helpfulCount += 1;
      return res.json(inMemoryReviews[idx]);
    }

    res.status(404).json({ message: 'Review not found' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  getProductReviews,
  createProductReview,
  markReviewHelpful
};
