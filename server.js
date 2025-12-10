const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Run queries in a promise-based wrapper
async function dbRun(sql, params = []) {
  const client = await pool.connect();
  try {
    const result = await client.query(sql, params);
    return result;
  } finally {
    client.release();
  }
}

async function dbGet(sql, params = []) {
  const client = await pool.connect();
  try {
    const result = await client.query(sql, params);
    return result.rows[0];
  } finally {
    client.release();
  }
}

async function dbAll(sql, params = []) {
  const client = await pool.connect();
  try {
    const result = await client.query(sql, params);
    return result.rows;
  } finally {
    client.release();
  }
}

// Initialize database schema
async function initDatabase() {
  try {
    await dbRun(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'user',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('✓ Users table created');

    await dbRun(`CREATE TABLE IF NOT EXISTS inventory (
      blood_group TEXT PRIMARY KEY,
      units INTEGER DEFAULT 0,
      last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('✓ Inventory table created');

    await dbRun(`CREATE TABLE IF NOT EXISTS donors (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      blood_group TEXT NOT NULL,
      city TEXT,
      units INTEGER DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('✓ Donors table created');

    await dbRun(`CREATE TABLE IF NOT EXISTS requests (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      blood_group TEXT NOT NULL,
      units_needed INTEGER DEFAULT 1,
      city TEXT,
      status TEXT DEFAULT 'pending',
      approved_by INTEGER,
      approved_at TIMESTAMP,
      rejected_by INTEGER,
      rejected_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('✓ Requests table created');

    // Check if inventory is empty and seed it
    const count = await dbGet('SELECT COUNT(*) as cnt FROM inventory');
    // Postgres count returns string usually, cast to number
    if (Number(count.cnt) === 0) {
      const bloodGroups = [
        { blood_group: 'A+', units: 10 },
        { blood_group: 'A-', units: 5 },
        { blood_group: 'B+', units: 8 },
        { blood_group: 'B-', units: 3 },
        { blood_group: 'AB+', units: 4 },
        { blood_group: 'AB-', units: 1 },
        { blood_group: 'O+', units: 12 },
        { blood_group: 'O-', units: 4 }
      ];

      for (const bg of bloodGroups) {
        await dbRun('INSERT INTO inventory (blood_group, units) VALUES ($1, $2)', [bg.blood_group, bg.units]);
      }
      console.log('✓ Seeded inventory data');
    }

    // Create default admin if none exists
    const adminCount = await dbGet('SELECT COUNT(*) as cnt FROM users WHERE role = $1', ['admin']);
    if (Number(adminCount.cnt) === 0) {
      const hash = bcrypt.hashSync('admin123', 10);
      await dbRun('INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
        ['Administrator', 'admin@example.com', hash, 'admin']);
      console.log('✓ Created default admin -> admin@example.com / admin123');
    }

  } catch (err) {
    console.error('✗ Database initialization error:', err.message);
  }
}

initDatabase();

async function authenticate(req, res, next) {
  const auth = req.get('authorization') || '';
  const m = (auth.match(/^Bearer (.+)$/) || [])[1];
  if (!m) return res.status(401).json({ error: 'Missing token' });
  try {
    const decoded = Buffer.from(m, 'base64').toString('utf8');
    const id = Number(decoded.split(':')[0]);
    const user = await dbGet('SELECT * FROM users WHERE id = $1', [id]);
    if (!user) return res.status(401).json({ error: 'Invalid token' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin role required' });
  next();
}
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());

// Serve static front-end files (so the demo is self contained)
app.use(express.static(path.join(__dirname)));

// Serve combined client-side JS from this single server file
// Serve client-side JS
app.get('/app.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.js'));
});

// --- Auth ---
app.post('/api/signup', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  try {
    const exists = await dbGet('SELECT * FROM users WHERE email = $1', [email]);
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const result = await dbRun('INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id',
      [name || null, email, hash, 'user']);
    // Postgres returns rows in result.rows
    return res.json({ message: 'Account created', userId: result.rows[0].id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Unable to create user' });
  }
});

// --- Admin Signup ---
app.post('/api/admin/signup', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  try {
    const exists = await dbGet('SELECT * FROM users WHERE email = $1', [email]);
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const result = await dbRun('INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id',
      [name || null, email, hash, 'admin']);
    return res.json({ message: 'Admin account created', userId: result.rows[0].id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Unable to create admin' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  try {
    const user = await dbGet('SELECT * FROM users WHERE email = $1', [email]);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = Buffer.from(`${user.id}:${Date.now()}`).toString('base64');
    return res.json({ message: 'login successful', token, user: { id: user.id, name: user.name, email, role: user.role } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// --- Inventory ---
app.get('/api/inventory', async (req, res) => {
  try {
    const rows = await dbAll('SELECT * FROM inventory ORDER BY blood_group ASC');
    console.log('Inventory fetched:', rows);
    return res.json(rows);
  } catch (err) {
    console.error('Error fetching inventory:', err);
    return res.status(500).json({ error: 'Failed to fetch inventory' });
  }
});

// --- Requests ---
app.get('/api/requests', async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const rows = await dbAll(
      'SELECT * FROM requests WHERE status = $1 ORDER BY created_at DESC LIMIT 15',
      [status]
    );
    return res.json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

// --- Admin endpoints ---
app.get('/api/admin/requests', authenticate, requireAdmin, async (req, res) => {
  try {
    const status = req.query.status;
    let query = 'SELECT * FROM requests ORDER BY created_at DESC';
    let params = [];
    if (status) {
      query = 'SELECT * FROM requests WHERE status = $1 ORDER BY created_at DESC';
      params = [status];
    }
    const rows = await dbAll(query, params);
    return res.json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

// Admin: list donors
app.get('/api/admin/donors', authenticate, requireAdmin, async (req, res) => {
  try {
    const rows = await dbAll('SELECT * FROM donors ORDER BY created_at DESC');
    return res.json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to fetch donors' });
  }
});

app.post('/api/admin/requests/:id/approve', authenticate, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reqObj = await dbGet('SELECT * FROM requests WHERE id = $1', [id]);
    if (!reqObj) return res.status(404).json({ error: 'Request not found' });
    if (reqObj.status !== 'pending') return res.status(400).json({ error: 'Only pending requests can be approved' });

    const inv = await dbGet('SELECT * FROM inventory WHERE blood_group = $1', [reqObj.blood_group]);
    const need = Number(reqObj.units_needed) || 1;
    if (!inv || (inv.units || 0) < need) return res.status(409).json({ error: 'Insufficient inventory to fulfill request' });

    await dbRun('UPDATE inventory SET units = units - $1 WHERE blood_group = $2', [need, reqObj.blood_group]);
    await dbRun('UPDATE requests SET status = $1, approved_by = $2, approved_at = $3 WHERE id = $4',
      ['approved', req.user.id, new Date().toISOString(), id]);

    return res.json({ message: 'Request approved', id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to approve request' });
  }
});

app.post('/api/admin/requests/:id/reject', authenticate, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reqObj = await dbGet('SELECT * FROM requests WHERE id = $1', [id]);
    if (!reqObj) return res.status(404).json({ error: 'Request not found' });
    if (reqObj.status !== 'pending') return res.status(400).json({ error: 'Only pending requests can be rejected' });

    await dbRun('UPDATE requests SET status = $1, rejected_by = $2, rejected_at = $3 WHERE id = $4',
      ['rejected', req.user.id, new Date().toISOString(), id]);

    return res.json({ message: 'Request rejected', id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to reject request' });
  }
});

app.post('/api/requests', async (req, res) => {
  try {
    const { name, phone, blood_group, units_needed, city } = req.body || {};
    if (!name || !phone || !blood_group) return res.status(400).json({ error: 'Missing required fields' });

    const result = await dbRun(
      'INSERT INTO requests (name, phone, blood_group, units_needed, city, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [name, phone, blood_group, Number(units_needed) || 1, city || null, 'pending']
    );
    return res.json({ message: 'Request created', id: result.rows[0].id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to create request' });
  }
});

// --- Donors ---
app.post('/api/donors', async (req, res) => {
  try {
    console.log('Donor registration request received:', req.body);
    const { name, phone, email, blood_group, city, units } = req.body || {};
    if (!name || !phone || !blood_group) {
      console.log('Missing fields:', { name, phone, blood_group });
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const u = Number(units) || 1;
    console.log('Inserting donor:', { name, phone, blood_group, units: u });

    const result = await dbRun(
      'INSERT INTO donors (name, phone, email, blood_group, city, units) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [name, phone, email || null, blood_group, city || null, u]
    );
    console.log('Donor inserted with ID:', result.rows[0].id);

    // Update inventory
    console.log('Fetching inventory for blood group:', blood_group);
    const inv = await dbGet('SELECT * FROM inventory WHERE blood_group = $1', [blood_group]);
    console.log('Current inventory:', inv);

    if (inv) {
      console.log('Updating inventory - adding', u, 'units to', blood_group);
      await dbRun('UPDATE inventory SET units = units + $1 WHERE blood_group = $2', [u, blood_group]);
    } else {
      console.log('Creating new inventory entry for', blood_group);
      await dbRun('INSERT INTO inventory (blood_group, units) VALUES ($1, $2)', [blood_group, u]);
    }

    // Verify the update
    const updatedInv = await dbGet('SELECT * FROM inventory WHERE blood_group = $1', [blood_group]);
    console.log('Updated inventory:', updatedInv);

    return res.json({ message: 'Thank you! Donation recorded', id: result.rows[0].id });
  } catch (err) {
    console.error('Error in donor registration:', err);
    return res.status(500).json({ error: 'Failed to record donation', details: err.message });
  }
});

// fallback
app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
