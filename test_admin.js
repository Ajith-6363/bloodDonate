// Test admin login and approve a pending request
(async () => {
  const base = 'http://localhost:3000/api';
  function log(title, d) { console.log('\n--- ' + title + ' ---'); console.log(d); }

  try {
    const login = await (await fetch(base + '/login', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ email:'admin@example.com', password:'admin123' }) })).json();
    log('login', login);
    if (!login.token) return console.error('Login failed');
    const token = login.token;

    const reqs = await (await fetch(base + '/admin/requests', { headers: { 'Authorization': 'Bearer ' + token } })).json();
    log('admin requests', reqs);

    if (reqs.length === 0) return console.log('no pending requests to approve');
    const id = reqs[0].id;
    const approve = await (await fetch(base + '/admin/requests/' + id + '/approve', { method: 'POST', headers: { 'Authorization': 'Bearer ' + token } })).json();
    log('approve result', approve);

    const inv = await (await fetch(base + '/inventory')).json();
    log('inventory', inv);
  } catch (err) { console.error(err); }
})();
