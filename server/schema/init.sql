CREATE DATABASE IF NOT EXISTS event_sync_engine;
USE event_sync_engine;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('student', 'admin') DEFAULT 'student',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    total_seats INT NOT NULL,
    available_seats INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    event_id INT NOT NULL,
    registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY user_event_unique (user_id, event_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

-- Initial seed data
INSERT INTO users (name, email, password, role) VALUES 
('Admin User', 'admin@college.edu', '$2b$10$wT.MpsXh/T.gBOnG7vLGeOGT/m4GNTy419yN.2wY5Lh.6f.E9wJm.', 'admin'), -- password is 'admin123'
('Student One', 'student1@college.edu', '$2b$10$wT.MpsXh/T.gBOnG7vLGeOGT/m4GNTy419yN.2wY5Lh.6f.E9wJm.', 'student'),
('Student Two', 'student2@college.edu', '$2b$10$wT.MpsXh/T.gBOnG7vLGeOGT/m4GNTy419yN.2wY5Lh.6f.E9wJm.', 'student');

INSERT INTO events (title, description, total_seats, available_seats) VALUES
('AI Workshop', 'Introduction to Machine Learning', 50, 50),
('Web Dev Bootcamp', 'Learn React & Node.js in 2 days', 30, 30);
