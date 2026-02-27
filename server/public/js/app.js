// Constants
const API_URL = 'http://localhost:3000/api';
let currentUser = null;
let socket = null;

// DOM Elements
const authView = document.getElementById('auth-view');
const dashboardView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const showLoginBtn = document.getElementById('show-login');
const showSignupBtn = document.getElementById('show-signup');
const authError = document.getElementById('auth-error');
const signupError = document.getElementById('signup-error');
const authSubtitle = document.getElementById('auth-subtitle');
const userDisplay = document.getElementById('user-display');
const logoutBtn = document.getElementById('logout-btn');
const eventsGrid = document.getElementById('events-grid');
const createEventBtn = document.getElementById('create-event-btn');
const createModal = document.getElementById('create-modal');
const closeModalBtn = document.getElementById('close-modal');
const createForm = document.getElementById('create-form');

// Admin Elements
const adminPanelBtn = document.getElementById('admin-panel-btn');
const backToEventsBtn = document.getElementById('back-to-events-btn');
const mainEventsView = document.getElementById('main-events-view');
const mainAdminView = document.getElementById('main-admin-view');
const loadUsersBtn = document.getElementById('load-users-btn');
const adminResults = document.getElementById('admin-results');
const adminEventsGrid = document.getElementById('admin-events-grid');
const searchInput = document.getElementById('search-input');
const profileModal = document.getElementById('profile-modal');
const closeProfileModal = document.getElementById('close-profile-modal');
const profileForm = document.getElementById('profile-form');
const editNameInput = document.getElementById('edit-name');
const profileError = document.getElementById('profile-error');

// Search / Filtering Logic
searchInput.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const cards = document.querySelectorAll('.event-card');

    cards.forEach(card => {
        const title = card.querySelector('.event-title').textContent.toLowerCase();
        const desc = card.querySelector('.event-desc').textContent.toLowerCase();

        if (title.includes(searchTerm) || desc.includes(searchTerm)) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
});

const navAllEventsBtn = document.getElementById('nav-all-events-btn');
const navMyEventsBtn = document.getElementById('nav-my-events-btn');
const attendeesModal = document.getElementById('attendees-modal');
const closeAttendeesModal = document.getElementById('close-attendees-modal');
const attendeesListContainer = document.getElementById('attendees-list-container');
const attendeesModalTitle = document.getElementById('attendees-modal-title');

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
    // Check if logged in
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        showDashboard();
    }
});

// Auth Logic
showLoginBtn.addEventListener('click', () => {
    showLoginBtn.classList.add('active');
    showSignupBtn.classList.remove('active');
    loginForm.classList.remove('d-none');
    signupForm.classList.add('d-none');
    authSubtitle.textContent = 'Log in to register for college events.';
});

showSignupBtn.addEventListener('click', () => {
    showSignupBtn.classList.add('active');
    showLoginBtn.classList.remove('active');
    signupForm.classList.remove('d-none');
    loginForm.classList.add('d-none');
    authSubtitle.textContent = 'Create a new student account to join events.';
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    authError.textContent = '';

    try {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await res.json();

        if (!res.ok) throw new Error(data.message || 'Login failed');

        localStorage.setItem('user', JSON.stringify(data));
        currentUser = data;
        showDashboard();

    } catch (err) {
        authError.textContent = err.message;
    }
});

signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;

    signupError.textContent = '';

    try {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });

        const data = await res.json();

        if (!res.ok) throw new Error(data.message || 'Registration failed');

        localStorage.setItem('user', JSON.stringify(data));
        currentUser = data;
        showDashboard();

    } catch (err) {
        signupError.textContent = err.message;
    }
});

logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('user');
    currentUser = null;
    if (socket) {
        socket.disconnect();
        socket = null;
    }
    showAuth();
});

// Header Navigation Logic
navAllEventsBtn.addEventListener('click', () => {
    currentStudentView = 'all';
    navAllEventsBtn.classList.add('btn-primary');
    navAllEventsBtn.classList.remove('btn-ghost');
    navMyEventsBtn.classList.add('btn-ghost');
    navMyEventsBtn.classList.remove('btn-primary');
    fetchEvents(false, false);
});

navMyEventsBtn.addEventListener('click', () => {
    currentStudentView = 'my';
    navMyEventsBtn.classList.add('btn-primary');
    navMyEventsBtn.classList.remove('btn-ghost');
    navAllEventsBtn.classList.add('btn-ghost');
    navAllEventsBtn.classList.remove('btn-primary');
    fetchEvents(false, true);
});

// View Management
function showAuth() {
    dashboardView.classList.remove('active');
    authView.classList.add('active');
    document.getElementById('password').value = '';
}

function showDashboard() {
    authView.classList.remove('active');
    dashboardView.classList.add('active');

    userDisplay.textContent = `${currentUser.name} (${currentUser.role})`;

    if (currentUser.role === 'admin') {
        adminPanelBtn.classList.remove('d-none');
        navAllEventsBtn.classList.add('d-none');
        navMyEventsBtn.classList.add('d-none');
    } else {
        adminPanelBtn.classList.add('d-none');
        navAllEventsBtn.classList.remove('d-none');
        navMyEventsBtn.classList.remove('d-none');
    }

    initRealTimeEngine();
    fetchEvents();
}

// REAL-TIME ENGINE (Socket.io)
function initRealTimeEngine() {
    if (socket) return;

    // Connect to Node.js server
    socket = io('http://localhost:3000');

    // 1. Listen for Seat Count Decreases (When someone else registers)
    socket.on('seatUpdate', (data) => {
        updateDOMSeatCount(data.event_id, data.available_seats);
    });

    // 2. Listen for entirely new events broadcasted by Admins
    socket.on('eventCreated', (newEvent) => {
        // Only append if it doesn't already exist to avoid race conditions
        if (!document.getElementById(`event-${newEvent.id}`)) {
            const cardHtml = generateEventCard(newEvent, false);
            eventsGrid.insertAdjacentHTML('afterbegin', cardHtml);

            if (currentUser && currentUser.role === 'admin' && adminEventsGrid) {
                const adminCardHtml = generateEventCard(newEvent, true);
                adminEventsGrid.insertAdjacentHTML('afterbegin', adminCardHtml);
            }

            // Highlight the new card
            const newCard = document.getElementById(`event-${newEvent.id}`);
            if (newCard) {
                newCard.classList.add('seat-updated');
                setTimeout(() => newCard.classList.remove('seat-updated'), 1000);
            }
        }
    });
}

function updateDOMSeatCount(eventId, newCount) {
    const seatCounter = document.getElementById(`seats-${eventId}`);
    const registerBtn = document.getElementById(`btn-${eventId}`);

    if (seatCounter) {
        seatCounter.textContent = newCount;

        // Visual animation
        seatCounter.parentElement.classList.add('seat-updated');
        setTimeout(() => seatCounter.parentElement.classList.remove('seat-updated'), 800);

        if (newCount <= 0) {
            seatCounter.classList.add('low');
            seatCounter.textContent = '0 (Sold Out)';
            if (registerBtn) {
                registerBtn.disabled = true;
                registerBtn.textContent = 'Sold Out';
                registerBtn.classList.remove('btn-primary');
            }
        } else if (newCount <= 5) {
            seatCounter.classList.add('low');
        }
    }
}

// Data Fetching
let currentStudentView = 'all';

async function fetchEvents(isAdminView = false, isMyEvents = false) {
    const grid = isAdminView ? adminEventsGrid : eventsGrid;
    if (!grid) return;

    grid.innerHTML = '<p class="text-muted">Loading live events...</p>';
    try {
        const res = await fetch(`${API_URL}/events`, {
            headers: {
                'Authorization': `Bearer ${currentUser?.token || ''}`
            }
        });
        let events = await res.json();

        if (isMyEvents) {
            events = events.filter(ev => ev.is_registered === true);
        }

        grid.innerHTML = '';
        if (events.length === 0) {
            if (isMyEvents) {
                grid.innerHTML = '<p class="text-muted">You are not registered for any events yet.</p>';
            } else {
                grid.innerHTML = '<p class="text-muted">No events currently scheduled.</p>';
            }
            return;
        }

        events.forEach(ev => {
            grid.insertAdjacentHTML('beforeend', generateEventCard(ev, isAdminView));
        });
    } catch (err) {
        console.error(err);
        grid.innerHTML = '<p class="error-msg">Failed to load events. Ensure server is running.</p>';
    }
}

function generateEventCard(ev, isAdminView = false) {
    const isSoldOut = ev.available_seats <= 0;
    const isRegistered = ev.is_registered === true;

    // Determine button state
    let btnClass = 'btn-primary';
    let btnText = 'Register Now';
    let disabledAttr = '';
    let clickHandler = `registerForEvent(${ev.id})`;
    let unregisterStyle = '';

    if (isRegistered) {
        btnClass = 'btn-ghost';
        btnText = 'Unregister';
        clickHandler = `unregisterForEvent(${ev.id})`;
        unregisterStyle = 'color: var(--danger); border: 1px solid var(--danger);';
    } else if (isSoldOut) {
        btnClass = '';
        btnText = 'Sold Out';
        disabledAttr = 'disabled';
        clickHandler = '';
    }

    const lowClass = ev.available_seats <= 5 && !isSoldOut ? 'low' : '';

    const percentFilled = ev.total_seats > 0 ? ((ev.total_seats - ev.available_seats) / ev.total_seats) * 100 : 0;
    const progressClass = percentFilled > 80 ? 'danger' : '';

    let adminActions = '';
    if (currentUser && currentUser.role === 'admin' && isAdminView) {
        adminActions = `
            <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--border); display: flex; gap: 0.5rem;">
                <button class="btn btn-ghost" style="flex: 1; padding: 0.5rem; font-size: 0.8rem;" onclick="viewEventAttendees(${ev.id}, '${ev.title}')">Attendees</button>
                <button class="btn btn-ghost" style="flex: 1; padding: 0.5rem; font-size: 0.8rem;" onclick="openEditModal(${ev.id}, '${ev.title}', '${ev.description}', ${ev.total_seats})">Edit</button>
            </div>
        `;
    }

    return `
        <div class="event-card glass-panel" id="event-${ev.id}">
            <h3 class="event-title">${ev.title}</h3>
            <p class="event-desc">${ev.description}</p>
            
            <div class="seat-status">
                <div style="width: 100%">
                    <div style="display: flex; justify-content: space-between; align-items: baseline;">
                        <div class="seat-count ${lowClass}" id="seats-${ev.id}">${ev.available_seats}</div>
                        <div class="seat-label">Seats Remaining</div>
                    </div>
                    <div class="progress-container">
                        <div class="progress-fill ${progressClass}" id="progress-${ev.id}" style="width: ${percentFilled}%"></div>
                    </div>
                </div>
            </div>
            
            <button class="btn btn-block ${btnClass}" 
                    id="btn-${ev.id}"
                    ${disabledAttr} 
                    ${clickHandler ? `onclick="${clickHandler}"` : ''}
                    style="${unregisterStyle}">
                ${btnText}
            </button>
            ${adminActions}
        </div>
    `;
}

// Admin: View Attendees
window.viewEventAttendees = async function (eventId, eventTitle) {
    try {
        const res = await fetch(`${API_URL}/admin/events/${eventId}/attendees`, {
            headers: { 'Authorization': `Bearer ${currentUser.token}` }
        });
        const attendees = await res.json();

        if (!res.ok) throw new Error('Failed to load attendees');

        attendeesModalTitle.textContent = `Attendees for ${eventTitle}`;
        attendeesModal.style.display = 'block';

        if (attendees.length === 0) {
            attendeesListContainer.innerHTML = `<p class="text-muted">No one has registered yet.</p>`;
            return;
        }

        attendeesListContainer.innerHTML = `
            <table class="admin-table">
                <tr><th>ID</th><th>Student Name</th><th>Email</th><th>Action</th></tr>
                ${attendees.map(a => `
                    <tr id="attendee-row-${a.id}">
                        <td>${a.id}</td>
                        <td>${a.name}</td>
                        <td>${a.email}</td>
                        <td>
                            <button class="btn btn-ghost" style="color: var(--danger); border-color: var(--danger); padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="removeAttendee(${eventId}, ${a.id})">Remove</button>
                        </td>
                    </tr>
                `).join('')}
            </table>
        `;
    } catch (err) {
        alert(err.message);
    }
}

// Admin: Remove Attendee
window.removeAttendee = async function (eventId, userId) {
    if (!confirm('Are you sure you want to remove this student from the event?')) return;

    try {
        const res = await fetch(`${API_URL}/admin/events/${eventId}/attendees/${userId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${currentUser.token}` }
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to remove attendee');

        // Remove row from UI
        const row = document.getElementById(`attendee-row-${userId}`);
        if (row) row.remove();

    } catch (err) {
        alert(err.message);
    }
}

// Close Modal
closeAttendeesModal.addEventListener('click', () => attendeesModal.style.display = 'none');

// Actions
window.registerForEvent = async function (eventId) {
    if (!currentUser) return;

    const btn = document.getElementById(`btn-${eventId}`);
    const originalText = btn.textContent;
    btn.textContent = 'Registering...';
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentUser.token}`
            },
            body: JSON.stringify({ event_id: eventId })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Registration failed');

        // Show success briefly
        btn.textContent = 'Registered! ✓';
        btn.style.background = 'var(--success)';

        // We do NOT manually update the seat count here. 
        // We rely purely on the Socket.io 'seatUpdate' event that the server just blasted out 
        // to update our DOM, proving the Real-Time engine works.

    } catch (err) {
        alert(err.message);
        btn.textContent = originalText;
        btn.disabled = false;
    }
}
window.unregisterForEvent = async function (eventId) {
    if (!currentUser) return;

    if (!confirm('Are you sure you want to unregister from this event?')) return;

    const btn = document.getElementById(`btn-${eventId}`);
    const originalText = btn.textContent;
    btn.textContent = 'Unregistering...';
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/events/${eventId}/register`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${currentUser.token}` }
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to unregister');

        btn.textContent = 'Unregistered!';

        // Re-fetch events to update the view (especially if we are in "My Events" view, it should disappear)
        setTimeout(() => {
            fetchEvents(false, currentStudentView === 'my');
        }, 1000);

    } catch (err) {
        alert(err.message);
        if (btn) {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    }
}

// Admin Modal Logic
let editingEventId = null;

createEventBtn.addEventListener('click', () => {
    editingEventId = null;
    document.getElementById('modal-title').textContent = 'Broadcast New Event';
    document.getElementById('modal-submit-btn').textContent = 'Create Event';
    createForm.reset();
    createModal.style.display = 'block';
});

closeModalBtn.addEventListener('click', () => createModal.style.display = 'none');
window.onclick = function (event) { if (event.target == createModal) createModal.style.display = "none"; }

window.openEditModal = function (id, title, desc, seats) {
    editingEventId = id;
    document.getElementById('modal-title').textContent = 'Edit Event';
    document.getElementById('modal-submit-btn').textContent = 'Update Event';

    document.getElementById('new-title').value = title;
    document.getElementById('new-desc').value = desc;
    document.getElementById('new-seats').value = seats;

    createModal.style.display = 'block';
}

createForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (currentUser.role !== 'admin') return;

    const title = document.getElementById('new-title').value;
    const description = document.getElementById('new-desc').value;
    const total_seats = document.getElementById('new-seats').value;

    try {
        const url = editingEventId ? `${API_URL}/events/${editingEventId}` : `${API_URL}/events`;
        const method = editingEventId ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentUser.token}`
            },
            body: JSON.stringify({ title, description, total_seats })
        });

        if (!res.ok) {
            const errorData = await res.json();
            throw new Error(errorData.message || 'Failed to save event');
        }

        // Success - Close modal and clear form
        createModal.style.display = 'none';
        createForm.reset();

        // Refresh events view if we updated
        if (editingEventId) fetchEvents(true);

    } catch (err) {
        alert(err.message);
    }
});

// Admin Panel Navigation
adminPanelBtn.addEventListener('click', () => {
    mainEventsView.classList.add('d-none');
    mainAdminView.classList.remove('d-none');
    adminResults.innerHTML = '';
    adminResults.classList.add('d-none');
    fetchEvents(true); // Re-fetch events but for admin view (to inject into the admin container if desired, or we just rely on the modal)
});

backToEventsBtn.addEventListener('click', () => {
    mainAdminView.classList.add('d-none');
    mainEventsView.classList.remove('d-none');
    fetchEvents(false); // Normal view
});

loadUsersBtn.addEventListener('click', async () => {
    try {
        const res = await fetch(`${API_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${currentUser.token}` }
        });
        const users = await res.json();

        if (!res.ok) throw new Error('Failed to load users');

        adminResults.classList.remove('d-none');
        adminResults.innerHTML = `<h3>All Registered Users</h3><table class="admin-table">
            <tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th></tr>
            ${users.map(u => `<tr><td>${u.id}</td><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td></tr>`).join('')}
        </table>`;
    } catch (err) {
        alert(err.message);
    }
});

// Edit Profile Logic
userDisplay.style.cursor = 'pointer';
userDisplay.title = 'Edit Profile';

userDisplay.addEventListener('click', () => {
    editNameInput.value = currentUser.name;
    profileError.textContent = '';
    profileModal.style.display = 'block';
});

closeProfileModal.addEventListener('click', () => profileModal.style.display = 'none');

profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newName = editNameInput.value;
    const btn = document.getElementById('profile-submit-btn');
    const originalText = btn.textContent;
    btn.textContent = 'Saving...';
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/auth/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentUser.token}`
            },
            body: JSON.stringify({ name: newName })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to update profile');

        // Update local user object
        currentUser.name = data.name;
        localStorage.setItem('user', JSON.stringify(currentUser));

        // Update UI
        userDisplay.textContent = `${currentUser.name} (${currentUser.role})`;

        profileModal.style.display = 'none';

        // If they changed name, we should refresh events so admin Attendees table gets updated name (edge case)
        if (currentUser.role === 'admin' && !mainAdminView.classList.contains('d-none')) {
            adminResults.innerHTML = '';
        }
    } catch (err) {
        profileError.textContent = err.message;
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
});
