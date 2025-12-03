// Small endpoint smoke-test script for the local server
// Requires Node 18+ (global fetch available)

(async function(){
  const base = 'http://localhost:3000/api';
  function log(title, data) { console.log('\n=== ' + title + ' ==='); console.log(data); }

  try {
    const inv = await (await fetch(base + '/inventory')).json();
    log('inventory', inv);
  } catch(e) { console.error('inventory error', e); }

  // Signup test (random email)
  const email = 'test+' + Date.now() + '@example.com';
  try {
    const signup = await (await fetch(base + '/signup', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ name: 'TestUser', email, password: 'secret123' }) })).json();
    log('signup', signup);
  } catch(e) { console.error('signup error', e); }

  // Login test
  try {
    const loginRes = await (await fetch(base + '/login', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ email, password: 'secret123' }) })).json();
    log('login', loginRes);
  } catch(e) { console.error('login error', e); }

  // Donor create
  try {
    const donor = await (await fetch(base + '/donors', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ name: 'AutoDonor', phone: '0001112222', email: email, blood_group: 'O+', city: 'TestCity', units: 1 }) })).json();
    log('donor create', donor);
  } catch(e) { console.error('donor error', e); }

  // Request submit
  try {
    const req = await (await fetch(base + '/requests', { method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ name: 'AutoRequest', phone: '0001113333', blood_group: 'A+', units_needed: 1, city: 'TestCity' }) })).json();
    log('request create', req);
  } catch(e) { console.error('request error', e); }

  console.log('\nSmoke tests complete.');
  process.exit(0);
})();
