const API = (location.protocol === 'file:' ? 'http://localhost:3000' : location.origin) + '/api';

/**
 * Utility function to display a message with a specific class, then fade it out.
 */
function showMessage(elementId, message, type = 'success', timeout = 5000) {
    const msgEl = document.getElementById(elementId);
    if (!msgEl) return;

    // Reset classes and set message/type
    msgEl.className = 'message'; // Clear existing classes
    msgEl.textContent = message;

    // Use setTimeout to ensure the browser registers the class change for the transition to work
    setTimeout(() => {
        msgEl.classList.add(type); // Triggers the fade-in (opacity: 1)
    }, 50);

    // Auto-hide the message after a timeout
    setTimeout(() => {
        msgEl.classList.remove(type); // Triggers the fade-out (opacity: 0)
        setTimeout(() => {
            msgEl.textContent = ''; // Clear content after transition
        }, 500); // Should match the transition duration in CSS
    }, timeout);
}

/**
 * Determines inventory status for UI display.
 */
function getInventoryStatus(units) {
    if (units <= 2) return { status: 'Critical', class: 'red' };
    if (units <= 7) return { status: 'Low', class: 'orange' };
    return { status: 'Sufficient', class: 'green' };
}

async function fetchInventory() {
    try {
        const res = await fetch(API + '/inventory');
        const data = await res.json();
        const tbody = document.querySelector('#inventory-table tbody');

        if (tbody) {
            tbody.innerHTML = '';
            data.forEach(r => {
                const { status, class: statusClass } = getInventoryStatus(r.units);
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${r.blood_group}</td>
                    <td>${r.units} units</td>
                    <td class="${statusClass}">${status}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    } catch (error) {
        console.error("Error fetching inventory:", error);
        // showMessage('inventory-section', 'Could not load inventory data.', 'error'); // If you add a message div to the index page
    }
}

async function fetchRequests() {
    try {
        const res = await fetch(API + '/requests?status=pending');
        const data = await res.json();
        const ul = document.getElementById('requests-list');

        if (ul) {
            ul.innerHTML = '';
            if (data.length === 0) {
                ul.innerHTML = '<li>No urgent pending requests at this time.</li>';
                return;
            }

            data.forEach(r => {
                const li = document.createElement('li');
                const timeStr = new Date(r.created_at).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });
                li.innerHTML = `
                    <strong>${r.name}</strong> needs <strong>${r.units_needed} ${r.blood_group}</strong> 
                    <br>Location: ${r.city || 'N/A'} (Requested: ${timeStr})
                `;
                ul.appendChild(li);
            });
        }
    } catch (error) {
        console.error("Error fetching requests:", error);
    }
}

async function handleDonorSubmit(e) {
    e.preventDefault();
    const f = e.target;
    const fd = Object.fromEntries(new FormData(f));
    fd.units = Number(fd.units) || 1;

    try {
        const res = await fetch(API + '/donors', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fd)
        });

        const json = await res.json();

        if (res.ok) {
            showMessage('donor-msg', json.message || 'Thank you! Your donation and registration have been successfully recorded.', 'success');
            f.reset();
        } else {
            showMessage('donor-msg', json.error || 'Failed to process donation. Please check your inputs.', 'error');
        }

    } catch (error) {
        console.error("Donor submission error:", error);
        // Save donor locally for retry when server comes back up
        savePendingDonor(fd);
        showMessage('donor-msg', 'Could not reach server — donation saved locally and will be synced when online.', 'error');
    }
    fetchInventory();
}

/* --- Offline queue helpers --- */
function getPendingDonors() {
    try {
        return JSON.parse(localStorage.getItem('pendingDonors') || '[]');
    } catch (e) { return []; }
}

function savePendingDonor(donor) {
    const list = getPendingDonors();
    list.push({ donor, saved_at: new Date().toISOString() });
    localStorage.setItem('pendingDonors', JSON.stringify(list));
    updatePendingIndicator();
}

function clearPendingDonors() {
    localStorage.removeItem('pendingDonors');
    updatePendingIndicator();
}

function updatePendingIndicator() {
    const el = document.getElementById('pending-count');
    const btn = document.getElementById('sync-pending');
    const list = getPendingDonors();
    if (!el) return;
    el.textContent = list.length;
    if (btn) btn.disabled = list.length === 0;
}

async function syncPendingDonors() {
    const list = getPendingDonors();
    if (list.length === 0) return;

    // try to send each -- stop on first failure to avoid retry storms
    const toKeep = [];
    for (const item of list) {
        try {
            const res = await fetch(API + '/donors', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.donor)
            });
            if (!res.ok) {
                // keep for retry and continue
                toKeep.push(item);
            }
        } catch (err) {
            // on network error push item back and abort further tries
            toKeep.push(item);
            break;
        }
    }

    if (toKeep.length === 0) {
        clearPendingDonors();
        showMessage('donor-msg', 'Pending donations synced successfully.', 'success');
        fetchInventory();
    } else {
        localStorage.setItem('pendingDonors', JSON.stringify(toKeep));
        updatePendingIndicator();
        console.warn('Some pending donors remain queued', toKeep.length);
    }
}

// Try to sync periodically and when the browser comes online
setInterval(() => {
    // lightweight probe to the API to avoid syncing while definitely offline
    fetch(API + '/inventory', { method: 'GET' }).then(r => { if (r.ok) syncPendingDonors(); }).catch(() => { });
}, 25000);

window.addEventListener('online', () => { syncPendingDonors(); });
window.addEventListener('load', updatePendingIndicator);

/* --- Pending requests offline queue --- */
function getPendingRequests() {
    try { return JSON.parse(localStorage.getItem('pendingRequests') || '[]'); } catch (e) { return []; }
}

function savePendingRequest(r) {
    const list = getPendingRequests();
    list.push({ request: r, saved_at: new Date().toISOString() });
    localStorage.setItem('pendingRequests', JSON.stringify(list));
    updatePendingRequestsIndicator();
}

function clearPendingRequests() {
    localStorage.removeItem('pendingRequests');
    updatePendingRequestsIndicator();
}

function updatePendingRequestsIndicator() {
    const el = document.getElementById('pending-requests-count');
    const btn = document.getElementById('sync-requests');
    const list = getPendingRequests();
    if (!el) return;
    el.textContent = list.length;
    if (btn) btn.disabled = list.length === 0;
}

async function syncPendingRequests() {
    const list = getPendingRequests();
    if (list.length === 0) return;

    const toKeep = [];
    for (const item of list) {
        try {
            const res = await fetch(API + '/requests', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.request)
            });
            if (!res.ok) toKeep.push(item);
        } catch (err) {
            toKeep.push(item);
            break;
        }
    }

    if (toKeep.length === 0) {
        clearPendingRequests();
        showMessage('request-msg', 'Pending requests synced successfully.', 'success');
        fetchRequests();
        fetchInventory();
    } else {
        localStorage.setItem('pendingRequests', JSON.stringify(toKeep));
        updatePendingRequestsIndicator();
        console.warn('Some pending requests remain queued', toKeep.length);
    }
}

// Try to sync pending requests periodically and when online
setInterval(() => {
    fetch(API + '/requests?status=pending', { method: 'GET' }).then(r => { if (r.ok) syncPendingRequests(); }).catch(() => { });
}, 30000);

window.addEventListener('online', () => { syncPendingRequests(); });
window.addEventListener('load', updatePendingRequestsIndicator);

async function handleSignupSubmit(e) {
    e.preventDefault();
    const f = e.target;
    const fd = Object.fromEntries(new FormData(f));

    try {
        const res = await fetch(API + '/admin/signup', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fd)
        });
        const json = await res.json();
        if (res.ok) {
            showMessage('auth-msg', json.message || 'Account created. You may now log in.', 'success');
            f.reset();
        } else {
            showMessage('auth-msg', json.error || 'Signup failed. Please check your inputs.', 'error');
        }
    } catch (error) {
        console.error('Signup error', error);
        showMessage('auth-msg', 'Could not contact server.', 'error');
    }
}

async function handleLoginSubmit(e) {
    e.preventDefault();
    const f = e.target;
    const fd = Object.fromEntries(new FormData(f));

    try {
        const res = await fetch(API + '/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fd)
        });
        const json = await res.json();
        if (res.ok) {
            // store token demo
            if (json.token) localStorage.setItem('demo_token', json.token);
            showMessage('auth-msg', json.message || 'Login successful', 'success');
            f.reset();
            // if admin -> goto admin dashboard
            const role = (json.user && json.user.role) || '';
            setTimeout(() => {
                if (role === 'admin') location.href = 'admin.html'; else location.href = 'index.html';
            }, 600);
        } else {
            showMessage('auth-msg', json.error || 'Login failed, check credentials.', 'error');
        }
    } catch (error) {
        console.error('Login error', error);
        showMessage('auth-msg', 'Could not contact server.', 'error');
    }
}

function getAuthHeaders() {
    const token = localStorage.getItem('demo_token');
    if (!token) return {};
    return { 'Authorization': 'Bearer ' + token };
}

async function approveRequest(id) {
    try {
        const res = await fetch(API + '/admin/requests/' + id + '/approve', { method: 'POST', headers: getAuthHeaders() });
        const j = await res.json().catch(() => ({}));
        if (res.ok) {
            // show message in admin panel if available
            if (document.getElementById('admin-msg')) showMessage('admin-msg', j.message || 'Approved', 'success'); else showMessage('donor-msg', j.message || 'Approved', 'success');
            fetchAdminRequestsFor('pending');
            fetchInventory();
        } else {
            if (document.getElementById('admin-msg')) showMessage('admin-msg', j.error || 'Approve failed', 'error'); else showMessage('donor-msg', j.error || 'Approve failed', 'error');
        }
    } catch (err) {
        console.error('approveRequest error', err);
    }
}

async function rejectRequest(id) {
    try {
        const res = await fetch(API + '/admin/requests/' + id + '/reject', { method: 'POST', headers: getAuthHeaders() });
        const j = await res.json().catch(() => ({}));
        if (res.ok) {
            if (document.getElementById('admin-msg')) showMessage('admin-msg', j.message || 'Rejected', 'success'); else showMessage('donor-msg', j.message || 'Rejected', 'success');
            fetchAdminRequestsFor('pending');
        } else {
            if (document.getElementById('admin-msg')) showMessage('admin-msg', j.error || 'Reject failed', 'error'); else showMessage('donor-msg', j.error || 'Reject failed', 'error');
        }
    } catch (err) {
        console.error('rejectRequest error', err);
    }
}

async function handleRequestSubmit(e) {
    e.preventDefault();
    const f = e.target;
    const fd = Object.fromEntries(new FormData(f));
    fd.units_needed = Number(fd.units_needed) || 1;

    try {
        const res = await fetch(API + '/requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fd)
        });

        const json = await res.json();

        if (res.ok) {
            showMessage('request-msg', json.message || 'Blood request submitted successfully. We will contact you shortly.', 'success');
            f.reset();
        } else {
            showMessage('request-msg', json.error || 'Failed to submit request. Please check your inputs or try again.', 'error');
        }

    } catch (error) {
        console.error("Request submission error:", error);
        // Save request locally for retry when server comes back up
        savePendingRequest(fd);
        showMessage('request-msg', 'Could not reach server — request saved locally and will be synced when online.', 'error');
    }

    fetchRequests();
    fetchInventory();
}

// fetch requests with status filter and render in specific table
async function fetchAdminRequestsFor(status = 'pending') {
    try {
        const res = await fetch(API + '/admin/requests' + (status ? ('?status=' + status) : ''), { headers: getAuthHeaders() });
        if (!res.ok) return;
        const list = await res.json();
        if (status === 'approved') {
            const tbody = document.querySelector('#admin-approved-table tbody');
            if (!tbody) return;
            tbody.innerHTML = '';
            list.forEach(r => {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${r.id}</td><td>${r.name}</td><td>${r.phone}</td><td>${r.blood_group}</td><td>${r.units_needed}</td><td>${r.approved_at || ''}</td><td>${r.approved_by || ''}</td>`;
                tbody.appendChild(tr);
            });
        } else if (status === 'rejected') {
            const tbody = document.querySelector('#admin-rejected-table tbody');
            if (!tbody) return;
            tbody.innerHTML = '';
            list.forEach(r => {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${r.id}</td><td>${r.name}</td><td>${r.phone}</td><td>${r.blood_group}</td><td>${r.units_needed}</td><td>${r.rejected_at || ''}</td><td>${r.rejected_by || ''}</td>`;
                tbody.appendChild(tr);
            });
        } else {
            // default pending table
            const tbody = document.querySelector('#admin-requests-table tbody');
            if (!tbody) return;
            tbody.innerHTML = '';
            list.forEach(r => {
                const tr = document.createElement('tr');
                const created = new Date(r.created_at).toLocaleString();
                tr.innerHTML = `
                    <td>${r.id}</td>
                    <td>${r.name}</td>
                    <td>${r.phone}</td>
                    <td>${r.blood_group}</td>
                    <td>${r.units_needed}</td>
                    <td>${r.city || ''}</td>
                    <td>${created}</td>
                    <td>
                      <button data-id="${r.id}" class="approve">Approve</button>
                      <button data-id="${r.id}" class="reject">Reject</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

            tbody.querySelectorAll('button.approve').forEach(b => b.addEventListener('click', async () => {
                const id = b.getAttribute('data-id');
                await approveRequest(id);
            }));
            tbody.querySelectorAll('button.reject').forEach(b => b.addEventListener('click', async () => {
                const id = b.getAttribute('data-id');
                await rejectRequest(id);
            }));
        }
    } catch (err) {
        console.error('fetchAdminRequestsFor error', err);
    }
}

async function fetchAdminDonors() {
    try {
        const res = await fetch(API + '/admin/donors', { headers: getAuthHeaders() });
        if (!res.ok) {
            if (res.status === 401) {
                showMessage('admin-msg', 'Session expired. Please login again.', 'error');
                setTimeout(() => location.href = 'login.html', 2000);
            } else {
                showMessage('admin-msg', 'Failed to fetch donors.', 'error');
            }
            return;
        }
        const list = await res.json();
        const tbody = document.querySelector('#admin-donors-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">No donors registered yet.</td></tr>';
            return;
        }
        list.forEach(d => {
            const tr = document.createElement('tr');
            const created = new Date(d.created_at).toLocaleString();
            tr.innerHTML = `<td>${d.id}</td><td>${d.name}</td><td>${d.phone}</td><td>${d.email || ''}</td><td>${d.blood_group}</td><td>${d.units}</td><td>${d.city || ''}</td><td>${created}</td>`;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error('fetchAdminDonors error', err);
        showMessage('admin-msg', 'Error loading data.', 'error');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    fetchInventory();
    fetchRequests();

    const donorForm = document.getElementById('donor-form');
    if (donorForm) donorForm.addEventListener('submit', handleDonorSubmit);

    const reqForm = document.getElementById('request-form');
    if (reqForm) reqForm.addEventListener('submit', handleRequestSubmit);

    const signupForm = document.getElementById('signup-form');
    if (signupForm) signupForm.addEventListener('submit', handleSignupSubmit);

    const loginForm = document.getElementById('login-form');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);
    const syncBtn = document.getElementById('sync-pending');
    if (syncBtn) syncBtn.addEventListener('click', () => {
        syncBtn.disabled = true;
        syncPendingDonors().finally(() => setTimeout(updatePendingIndicator, 300));
    });
    const syncReqBtn = document.getElementById('sync-requests');
    if (syncReqBtn) syncReqBtn.addEventListener('click', () => {
        syncReqBtn.disabled = true;
        syncPendingRequests().finally(() => setTimeout(updatePendingRequestsIndicator, 300));
    });

    // admin dashboard initializers
    const adminTable = document.getElementById('admin-requests-table');
    if (adminTable) {
        // if on admin page, try to fetch requests (requires token)
        fetchAdminRequestsFor('pending');
        // also populate inventory table on admin page
        const invTableBody = document.querySelector('#admin-inv-table tbody');
        if (invTableBody) {
            // fetch the inventory data and render
            fetchInventory().then?.(() => {
                // fetchInventory already renders main inventory; reuse by calling API directly
                fetch(API + '/inventory').then(r => r.json()).then(list => {
                    invTableBody.innerHTML = '';
                    list.forEach(i => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `<td>${i.blood_group}</td><td>${i.units}</td>`;
                        invTableBody.appendChild(tr);
                    });
                }).catch(() => { });
            }).catch(() => { });
        }

        // admin tabs: wire UI and fetching
        const tabPending = document.getElementById('tab-pending');
        const tabApproved = document.getElementById('tab-approved');
        const tabRejected = document.getElementById('tab-rejected');
        const tabDonors = document.getElementById('tab-donors');

        function setActiveTab(tabId) {
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.admin-section').forEach(s => s.style.display = 'none');
            const activeTab = document.getElementById(tabId);
            if (activeTab) activeTab.classList.add('active');
            if (tabId === 'tab-pending') document.getElementById('section-pending').style.display = '';
            if (tabId === 'tab-approved') document.getElementById('section-approved').style.display = '';
            if (tabId === 'tab-rejected') document.getElementById('section-rejected').style.display = '';
            if (tabId === 'tab-donors') document.getElementById('section-donors').style.display = '';
        }

        if (tabPending) tabPending.addEventListener('click', () => { setActiveTab('tab-pending'); fetchAdminRequestsFor('pending'); });
        if (tabApproved) tabApproved.addEventListener('click', () => { setActiveTab('tab-approved'); fetchAdminRequestsFor('approved'); });
        if (tabRejected) tabRejected.addEventListener('click', () => { setActiveTab('tab-rejected'); fetchAdminRequestsFor('rejected'); });
        if (tabDonors) tabDonors.addEventListener('click', () => { setActiveTab('tab-donors'); fetchAdminDonors(); });

        const refreshDonorsBtn = document.getElementById('refresh-donors');
        if (refreshDonorsBtn) refreshDonorsBtn.addEventListener('click', fetchAdminDonors);

        // default view
        setActiveTab('tab-pending');
        fetchAdminRequestsFor('pending');

        // logout link
        const adminLogout = document.getElementById('admin-logout');
        if (adminLogout) {
            adminLogout.addEventListener('click', () => { localStorage.removeItem('demo_token'); });
        }
    }
});


