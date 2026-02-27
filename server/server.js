const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

// Socket.io setup for real-time Sync Engine
const io = new Server(server, {
    cors: {
        origin: '*', // For demo purposes, open CORS
        methods: ['GET', 'POST']
    }
});

app.use(cors());
app.use(express.json());

// Pass IO instance to routes
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Import Routes
const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const registerRoutes = require('./routes/register');
const adminRoutes = require('./routes/admin');

// Use Routes
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/register', registerRoutes);
app.use('/api/admin', adminRoutes);

// Socket.io Connection Handler
io.on('connection', (socket) => {
    console.log(`User Connected: ${socket.id}`);

    socket.on('disconnect', () => {
        console.log(`User Disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
