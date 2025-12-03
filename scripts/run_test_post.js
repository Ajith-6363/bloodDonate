(async function(){
  const base = 'http://localhost:3000/api';
  console.log('Testing POST /api/donors ->', base + '/donors');
  try {
    const donorRes = await fetch(base + '/donors', {
      method: 'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify({ name: 'CLI Test Donor', phone: '9998887777', email: 'cli-test@example.com', blood_group: 'A+', city: 'CLI City', units: 1 })
    });
    console.log('Donor POST status:', donorRes.status);
    const body = await donorRes.text();
    console.log('Donor POST body:', body);
  } catch (e) {
    console.error('Donor POST error:', e);
  }

  try {
    const invRes = await fetch(base + '/inventory');
    console.log('\nInventory GET status:', invRes.status);
    const inv = await invRes.json();
    console.log('Inventory:', inv);
  } catch (e) {
    console.error('Inventory GET error:', e);
  }

  process.exit(0);
})();
