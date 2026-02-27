const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { forwardAuthenticated } = require('../middleware/auth');

router.get('/login', forwardAuthenticated, authController.getLogin);
router.get('/signup', forwardAuthenticated, authController.getSignup);

router.post('/login', authController.postLogin);
router.post('/signup', authController.postSignup);
router.get('/logout', authController.logout);

module.exports = router;
