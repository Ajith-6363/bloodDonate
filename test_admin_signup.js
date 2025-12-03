// test admin signup endpoint
(async () => {
  const base = 'http://localhost:3000/api';
  const body = { name: 'NewAdmin', email: 'newadmin@example.com', password: 'adminpass' };
  try {
    const r = await fetch(base + '/admin/signup', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(body) });
    const j = await r.json();
    console.log('status', r.status, j);
  } catch (err) { console.error(err); }
})();
