const express = require('express');
const router = express.Router();
const { markReviewHelpful } = require('../controllers/reviewController');

router.post('/:reviewId/helpful', markReviewHelpful);

module.exports = router;
