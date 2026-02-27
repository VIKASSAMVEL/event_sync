const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');
const { isAdmin } = require('../middleware/auth');

// @route   GET /api/admin/users
// @desc    Get all users
// @access  Admin
router.get('/users', auth, isAdmin, async (req, res) => {
    try {
        const [users] = await db.execute('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC');
        res.json(users);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error retrieving users' });
    }
});

// @route   GET /api/admin/events/:eventId/attendees
// @desc    Get all users registered for a specific event
// @access  Admin
router.get('/events/:eventId/attendees', auth, isAdmin, async (req, res) => {
    const { eventId } = req.params;
    try {
        const query = `
            SELECT u.id, u.name, u.email, r.registered_at 
            FROM users u
            JOIN registrations r ON u.id = r.user_id
            WHERE r.event_id = ?
            ORDER BY r.registered_at DESC
        `;
        const [attendees] = await db.execute(query, [eventId]);
        res.json(attendees);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error retrieving attendees' });
    }
});

// @route   DELETE /api/admin/events/:eventId/attendees/:userId
// @desc    Admin removes a user from an event
// @access  Private (Admin only)
router.delete('/events/:eventId/attendees/:userId', [auth, isAdmin], async (req, res) => {
    const eventId = req.params.eventId;
    const userId = req.params.userId;

    try {
        await db.execute('START TRANSACTION');

        const [existingReg] = await db.execute('SELECT * FROM registrations WHERE event_id = ? AND user_id = ? FOR UPDATE', [eventId, userId]);

        if (existingReg.length === 0) {
            await db.execute('ROLLBACK');
            return res.status(404).json({ message: 'User is not registered for this event' });
        }

        // Remove registration
        await db.execute('DELETE FROM registrations WHERE event_id = ? AND user_id = ?', [eventId, userId]);

        // Increment available seats
        await db.execute('UPDATE events SET available_seats = available_seats + 1 WHERE id = ?', [eventId]);

        await db.execute('COMMIT');

        // Fetch updated event to emit real-time update
        const [eventResult] = await db.execute('SELECT * FROM events WHERE id = ?', [eventId]);

        req.io.emit('seatUpdate', {
            eventId: eventId,
            available_seats: eventResult[0].available_seats
        });

        res.json({ message: 'User successfully removed from event' });
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({ message: 'Server error removing attendee' });
    }
});

module.exports = router;
