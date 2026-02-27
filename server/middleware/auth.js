const jwt = require('jsonwebtoken');

// A robust JWT secret should be in .env. Using fallback for dev.
const JWT_SECRET = process.env.JWT_SECRET || 'prototype-super-secret-key-123!';

module.exports = function (req, res, next) {
    // Get token from the Authorization header
    const tokenHeader = req.header('Authorization');

    // Check if no header
    if (!tokenHeader) {
        return res.status(401).json({ message: 'No token, authorization denied' });
    }

    // Usually "Bearer <token>" format
    const token = tokenHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Token format invalid, authorization denied' });
    }

    try {
        // Verify token
        const decoded = jwt.verify(token, JWT_SECRET);

        // Add user payload to the request for the route to use
        req.user = decoded.user;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Token is not valid' });
    }
};

module.exports.isAdmin = async (req, res, next) => {
    try {
        if (req.user && req.user.role === 'admin') {
            next();
        } else {
            res.status(403).json({ message: 'Access denied. Admin only.' });
        }
    } catch (err) {
        res.status(500).json({ message: 'Server Error' });
    }
};

module.exports.JWT_SECRET = JWT_SECRET;
