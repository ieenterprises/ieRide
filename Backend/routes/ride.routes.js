const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const rideController = require('../controllers/ride.controller');
const authMiddleware = require('../middlewares/auth.middleware');

router.get('/chat-details/:id', rideController.chatDetails)

router.post('/create',
    authMiddleware.authUser,
    body('pickup').isString().isLength({ min: 3 }).withMessage('Invalid pickup address'),
    body('destination').isString().isLength({ min: 3 }).withMessage('Invalid destination address'),
    body('vehicleType').isString().isIn([ 'auto', 'car', 'bike', 'bus' ]).withMessage('Invalid vehicle type'),
    rideController.createRide
)

router.get('/get-fare',
    authMiddleware.authUser,
    query('pickup').isString().isLength({ min: 3 }).withMessage('Invalid pickup address'),
    query('destination').isString().isLength({ min: 3 }).withMessage('Invalid destination address'),
    rideController.getFare
)

router.post('/confirm',
    authMiddleware.authCaptain,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    rideController.confirmRide
)


router.get('/cancel',
    query('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    rideController.cancelRide
)


router.get('/start-ride',
    authMiddleware.authCaptain,
    query('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    query('otp').isString().isLength({ min: 6, max: 6 }).withMessage('Invalid OTP'),
    rideController.startRide
)

router.post('/end-ride',
    authMiddleware.authCaptain,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    rideController.endRide
)

router.post('/rate',
    authMiddleware.authUser,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    rideController.rateRide
)

router.post('/update-bid',
    authMiddleware.authUser,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    body('fare').isNumeric().withMessage('Valid fare is required'),
    rideController.updateUserBid
)

router.post('/driver-bid',
    authMiddleware.authCaptain,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    body('fare').isNumeric().withMessage('Valid fare is required'),
    rideController.placeDriverBid
)

router.post('/accept-bid',
    authMiddleware.authUser,
    body('rideId').isString().notEmpty().withMessage('Invalid ride id'),
    body('captainId').isString().notEmpty().withMessage('Invalid captain id'),
    rideController.acceptDriverBid
)


module.exports = router;