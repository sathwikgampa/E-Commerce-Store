const express = require('express');
const router = express.Router();
const { markReviewHelpful } = require('../controllers/reviewController');
const { authRateLimit } = require('../middleware/authMiddleware');

const voteLimiter = authRateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

router.post('/:reviewId/helpful', voteLimiter, markReviewHelpful);

module.exports = router;
