// Using native fetch
// Using native fetch for Node 18+ compatibility or just assuming standard fetch availability if running in modern node environment.
// If not, I'll use http module. Let's stick to simple http or fetch if available.
// Since I can't easily install new packages without user permission, I'll use a simple script using 'http' or just 'fetch' if I assume node 18.
// Let's assume Node 18+ which has global fetch.

const BASE_URL = 'http://localhost:3000';
let adminToken = '';

async function runTest() {
    try {
        console.log('1. Logging in as admin...');
        const loginRes = await fetch(`${BASE_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'admin@example.com', password: 'admin123' })
        });

        if (!loginRes.ok) throw new Error('Admin login failed');
        const loginData = await loginRes.json();
        adminToken = loginData.token;
        console.log('   Admin logged in. Token obtained.');

        console.log('2. Registering a new donor...');
        const donorData = {
            name: 'Test Donor ' + Date.now(),
            phone: '1234567890',
            email: `donor${Date.now()}@test.com`,
            blood_group: 'O+',
            city: 'Test City',
            units: 1
        };

        const regRes = await fetch(`${BASE_URL}/api/donors`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(donorData)
        });

        if (!regRes.ok) {
            const err = await regRes.text();
            throw new Error('Donor registration failed: ' + err);
        }
        console.log('   Donor registered successfully.');

        console.log('3. Fetching admin donor list...');
        const listRes = await fetch(`${BASE_URL}/api/admin/donors`, {
            headers: { 'Authorization': `Bearer ${adminToken}` }
        });

        if (!listRes.ok) throw new Error('Fetch admin donors failed');
        const list = await listRes.json();

        console.log(`   Fetched ${list.length} donors.`);

        const found = list.find(d => d.email === donorData.email);
        if (found) {
            console.log('SUCCESS: Newly registered donor found in admin list!');
            console.log(found);
        } else {
            console.error('FAILURE: Newly registered donor NOT found in admin list.');
        }

    } catch (err) {
        console.error('TEST FAILED:', err.message);
    }
}

runTest();
