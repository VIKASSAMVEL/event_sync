const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const { isAdmin, JWT_SECRET } = require('../middleware/auth');

// Optional Auth Middleware for Public Routes
const optionalAuth = (req, res, next) => {
    const tokenHeader = req.header('Authorization');
    if (tokenHeader) {
        const token = tokenHeader.split(' ')[1];
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            req.user = decoded.user;
        } catch (err) { }
    }
    next();
};

// @route   GET /api/events
// @desc    Get all events (and user registration status if logged in)
// @access  Public (Optional Auth)
router.get('/', optionalAuth, async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT * FROM events ORDER BY created_at DESC');

        // If user is logged in, attach registration status
        if (req.user) {
            const userId = req.user.id;
            const [registrations] = await db.execute('SELECT event_id FROM registrations WHERE user_id = ?', [userId]);
            const registeredEventIds = new Set(registrations.map(r => r.event_id));

            rows.forEach(event => {
                event.is_registered = registeredEventIds.has(event.id);
            });
        }
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error retrieving events' });
    }
});

// @route   POST /api/events
// @desc    Create new event
// @access  Admin
router.post('/', auth, isAdmin, async (req, res) => {
    // Basic validation
    const { title, description, total_seats } = req.body;
    if (!title || !total_seats) return res.status(400).json({ message: 'Missing fields' });

    try {
        const [result] = await db.execute(
            'INSERT INTO events (title, description, total_seats, available_seats) VALUES (?, ?, ?, ?)',
            [title, description, total_seats, total_seats] // initially available = total
        );

        const newEvent = {
            id: result.insertId,
            title,
            description,
            total_seats,
            available_seats: total_seats
        };

        // Real-Time Emit: Notify all connected clients a new event has dropped!
        req.io.emit('eventCreated', newEvent);

        res.status(201).json(newEvent);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Failed to create event' });
    }
});

// @route   PUT /api/events/:id
// @desc    Edit existing event
// @access  Admin
router.put('/:id', auth, isAdmin, async (req, res) => {
    const { id } = req.params;
    const { title, description, total_seats } = req.body;

    try {
        // Fetch current event to calculate delta in available seats if total_seats changed
        const [events] = await db.execute('SELECT * FROM events WHERE id = ?', [id]);
        if (events.length === 0) return res.status(404).json({ message: 'Event not found' });

        const currentEvent = events[0];

        let new_available = currentEvent.available_seats;
        if (total_seats) {
            const seatsRegistered = currentEvent.total_seats - currentEvent.available_seats;
            new_available = total_seats - seatsRegistered;
            if (new_available < 0) {
                return res.status(400).json({ message: 'Cannot reduce total seats below current number of registrations.' });
            }
        }

        await db.execute(
            'UPDATE events SET title = COALESCE(?, title), description = COALESCE(?, description), total_seats = COALESCE(?, total_seats), available_seats = ? WHERE id = ?',
            [title, description, total_seats, new_available, id]
        );

        // Notify clients about the seat/detail update
        req.io.emit('eventUpdated', { id, title, description, total_seats, available_seats: new_available });
        res.json({ message: 'Event updated' });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Failed to update event' });
    }
});

// @route   DELETE /api/events/:id/register
// @desc    Unregister the current user from an event
// @access  Private
router.delete('/:id/register', auth, async (req, res) => {
    const eventId = req.params.id;
    const userId = req.user.id;

    try {
        await db.execute('START TRANSACTION');

        const [existingReg] = await db.execute('SELECT * FROM registrations WHERE event_id = ? AND user_id = ? FOR UPDATE', [eventId, userId]);

        if (existingReg.length === 0) {
            await db.execute('ROLLBACK');
            return res.status(400).json({ message: 'You are not registered for this event' });
        }

        // Remove registration
        await db.execute('DELETE FROM registrations WHERE event_id = ? AND user_id = ?', [eventId, userId]);

        // Increment available seats
        await db.execute('UPDATE events SET available_seats = available_seats + 1 WHERE id = ?', [eventId]);

        await db.execute('COMMIT');

        // Fetch updated event to emit
        const [eventResult] = await db.execute('SELECT * FROM events WHERE id = ?', [eventId]);

        req.io.emit('seatUpdate', {
            eventId: eventId,
            available_seats: eventResult[0].available_seats
        });

        res.json({ message: 'Successfully unregistered from event' });
    } catch (error) {
        await db.execute('ROLLBACK');
        console.error(error);
        res.status(500).json({ message: 'Server error during unregistration' });
    }
});

module.exports = router;
