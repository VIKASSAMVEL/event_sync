const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// Add registration for a student to an event
router.post('/', auth, async (req, res) => {
    const user_id = req.user.id;
    const { event_id } = req.body;
    if (!event_id) return res.status(400).json({ message: 'Missing event' });

    let connection;
    try {
        // We use a transaction to cleanly decrement seats
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check if event exists and has seats
        const [events] = await connection.execute(
            'SELECT available_seats FROM events WHERE id = ? FOR UPDATE',
            [event_id]
        );

        if (events.length === 0) throw new Error('Event not found');
        const available_seats = events[0].available_seats;

        if (available_seats <= 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Event is sold out.' });
        }

        // Check if already registered
        const [existing] = await connection.execute(
            'SELECT * FROM registrations WHERE user_id = ? AND event_id = ?',
            [user_id, event_id]
        );

        if (existing.length > 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Already registered for this event.' });
        }

        // 1. Insert Registration
        await connection.execute(
            'INSERT INTO registrations (user_id, event_id) VALUES (?, ?)',
            [user_id, event_id]
        );

        // 2. Decrement Seats
        const new_available_count = available_seats - 1;
        await connection.execute(
            'UPDATE events SET available_seats = ? WHERE id = ?',
            [new_available_count, event_id]
        );

        // Commit transaction
        await connection.commit();

        // --- REAL-TIME ENGINE BROADCAST ---
        // Emit payload to all connected clients that an event's seat count dropped
        req.io.emit('seatUpdate', {
            event_id: event_id,
            available_seats: new_available_count
        });

        res.json({ message: 'Successfully registered', available_seats: new_available_count });

    } catch (error) {
        if (connection) await connection.rollback();
        console.error(error);
        res.status(500).json({ message: error.message || 'Server error during registration' });
    } finally {
        if (connection) connection.release();
    }
});

module.exports = router;
