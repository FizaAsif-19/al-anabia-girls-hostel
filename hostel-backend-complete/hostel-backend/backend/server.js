const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'hostel_secret_key_2024_change_in_production';

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve frontend
app.use(express.static(path.join(__dirname, '../frontend/public')));

// Photo uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage, limits: { fileSize: 3 * 1024 * 1024 } });

// ─── Database Setup ───────────────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'hostel.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT DEFAULT 'Administrator',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    floor TEXT NOT NULL,
    type TEXT DEFAULT '2-Seater',
    capacity INTEGER DEFAULT 2,
    occupied INTEGER DEFAULT 0,
    price INTEGER DEFAULT 10000
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    dept TEXT,
    sem TEXT,
    room TEXT,
    phone TEXT,
    cnic TEXT,
    join_date TEXT,
    check_in TEXT,
    check_out TEXT,
    password TEXT NOT NULL,
    photo TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room) REFERENCES rooms(id)
  );

  CREATE TABLE IF NOT EXISTS fees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL,
    student_name TEXT,
    amount INTEGER NOT NULL,
    month TEXT NOT NULL,
    status TEXT DEFAULT 'Unpaid',
    due_date TEXT,
    fine INTEGER DEFAULT 0,
    method TEXT,
    ref TEXT,
    paid_date TEXT,
    reminder_sent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT,
    student_name TEXT,
    dept TEXT,
    floor TEXT,
    type TEXT,
    priority TEXT DEFAULT 'Medium',
    detail TEXT NOT NULL,
    status TEXT DEFAULT 'Pending',
    admin_reply TEXT DEFAULT '',
    date TEXT,
    time TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS visitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    student TEXT,
    cnic TEXT,
    entry_time TEXT,
    exit_time TEXT,
    date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS fine_settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    per_day INTEGER DEFAULT 50,
    grace_days INTEGER DEFAULT 7,
    cap INTEGER DEFAULT 2000
  );
`);

// Seed default data
const adminExists = db.prepare('SELECT id FROM admins WHERE email = ?').get('admin@hostel.edu');
if (!adminExists) {
  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare('INSERT INTO admins (email, password, name) VALUES (?, ?, ?)').run('admin@hostel.edu', hash, 'Administrator');
}

const roomCount = db.prepare('SELECT COUNT(*) as c FROM rooms').get().c;
if (roomCount === 0) {
  const insertRoom = db.prepare('INSERT OR IGNORE INTO rooms (id, floor, type, capacity, occupied, price) VALUES (?, ?, ?, ?, ?, ?)');
  const rooms = [
    ['G-01','Ground Floor','2-Seater',2,0,10000], ['G-02','Ground Floor','2-Seater',2,0,10000],
    ['G-03','Ground Floor','2-Seater',2,0,10000], ['G-04','Ground Floor','2-Seater',2,0,10000],
    ['F-01','1st Floor','2-Seater',2,0,10000],    ['F-02','1st Floor','2-Seater',2,0,10000],
    ['F-03','1st Floor','2-Seater',2,0,10000],    ['F-04','1st Floor','2-Seater',2,0,10000],
    ['F-05','1st Floor','2-Seater',2,0,10000],    ['F-06','1st Floor','2-Seater',2,0,10000],
    ['F-07','1st Floor','2-Seater',2,0,10000],    ['F-08','1st Floor','2-Seater',2,0,10000],
    ['S-01','2nd Floor','2-Seater',2,0,10000],    ['S-02','2nd Floor','2-Seater',2,0,10000],
    ['S-03','2nd Floor','2-Seater',2,0,10000],    ['S-04','2nd Floor','2-Seater',2,0,10000],
    ['S-05','2nd Floor','2-Seater',2,0,10000],    ['S-06','2nd Floor','2-Seater',2,0,10000],
    ['S-07','2nd Floor','2-Seater',2,0,10000],    ['S-08','2nd Floor','2-Seater',2,0,10000],
    ['T-01','3rd Floor','2-Seater',2,0,10000],    ['T-02','3rd Floor','2-Seater',2,0,10000],
    ['T-03','3rd Floor','2-Seater',2,0,10000],    ['T-04','3rd Floor','2-Seater',2,0,10000],
    ['T-05','3rd Floor','2-Seater',2,0,10000],    ['T-06','3rd Floor','2-Seater',2,0,10000],
    ['T-07','3rd Floor','2-Seater',2,0,10000],    ['T-08','3rd Floor','2-Seater',2,0,10000],
  ];
  rooms.forEach(r => insertRoom.run(...r));
}

const fineExists = db.prepare('SELECT id FROM fine_settings WHERE id = 1').get();
if (!fineExists) db.prepare('INSERT INTO fine_settings (id) VALUES (1)').run();

// ─── Auth Middleware ──────────────────────────────────────────────────────────
function authAdmin(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    req.user = decoded;
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
}

function authAny(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
}

// ─── Auth Routes ─────────────────────────────────────────────────────────────
app.post('/api/login/admin', (req, res) => {
  const { email, password } = req.body;
  const admin = db.prepare('SELECT * FROM admins WHERE email = ?').get(email?.toLowerCase());
  if (!admin || !bcrypt.compareSync(password, admin.password))
    return res.status(401).json({ error: 'Incorrect email or password.' });
  const token = jwt.sign({ role: 'admin', id: admin.id, name: admin.name, email: admin.email }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, role: 'admin', name: admin.name });
});

app.post('/api/login/student', (req, res) => {
  const { student_id, password } = req.body;
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(student_id);
  if (!student || !bcrypt.compareSync(password, student.password))
    return res.status(401).json({ error: 'Incorrect Student ID or password.' });
  const token = jwt.sign({ role: 'student', id: student.id, name: student.name }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, role: 'student', name: student.name, studentId: student.id, photo: student.photo });
});

// ─── Admin Settings ───────────────────────────────────────────────────────────
app.put('/api/admin/credentials', authAdmin, (req, res) => {
  const { current_password, new_email, new_password } = req.body;
  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(current_password, admin.password))
    return res.status(400).json({ error: 'Current password is incorrect.' });
  const updateData = {};
  if (new_email) updateData.email = new_email.toLowerCase();
  if (new_password) updateData.password = bcrypt.hashSync(new_password, 10);
  if (Object.keys(updateData).length === 0)
    return res.status(400).json({ error: 'No changes provided.' });
  const sets = Object.keys(updateData).map(k => `${k} = ?`).join(', ');
  db.prepare(`UPDATE admins SET ${sets} WHERE id = ?`).run(...Object.values(updateData), req.user.id);
  res.json({ success: true });
});

// ─── Fine Settings ────────────────────────────────────────────────────────────
app.get('/api/fine-settings', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM fine_settings WHERE id = 1').get());
});

app.put('/api/fine-settings', authAdmin, (req, res) => {
  const { per_day, grace_days, cap } = req.body;
  db.prepare('UPDATE fine_settings SET per_day = ?, grace_days = ?, cap = ? WHERE id = 1').run(per_day, grace_days, cap);
  res.json({ success: true });
});

// ─── Students ─────────────────────────────────────────────────────────────────
app.get('/api/students', authAdmin, (req, res) => {
  const students = db.prepare('SELECT id, name, dept, sem, room, phone, cnic, join_date, check_in, check_out, photo, created_at FROM students ORDER BY created_at DESC').all();
  res.json(students);
});

app.post('/api/students', authAdmin, upload.single('photo'), (req, res) => {
  const { id, name, dept, sem, room, phone, cnic, join_date, check_in, check_out, password } = req.body;
  if (!id || !name || !room || !password)
    return res.status(400).json({ error: 'ID, name, room and password are required.' });
  const exists = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
  if (exists) return res.status(400).json({ error: 'Student ID already exists.' });
  const hash = bcrypt.hashSync(password, 10);
  const photo = req.file ? `/uploads/${req.file.filename}` : null;
  db.prepare(`INSERT INTO students (id, name, dept, sem, room, phone, cnic, join_date, check_in, check_out, password, photo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, name, dept, sem, room, phone, cnic, join_date || new Date().toISOString().split('T')[0], check_in || new Date().toISOString().split('T')[0], check_out || null, hash, photo);
  db.prepare('UPDATE rooms SET occupied = occupied + 1 WHERE id = ?').run(room);
  res.json({ success: true });
});

app.delete('/api/students/:id', authAdmin, (req, res) => {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!student) return res.status(404).json({ error: 'Not found' });
  if (student.room) db.prepare('UPDATE rooms SET occupied = MAX(0, occupied - 1) WHERE id = ?').run(student.room);
  db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.post('/api/students/:id/reset-password', authAdmin, (req, res) => {
  const { new_password } = req.body;
  if (!new_password) return res.status(400).json({ error: 'Password required' });
  db.prepare('UPDATE students SET password = ? WHERE id = ?').run(bcrypt.hashSync(new_password, 10), req.params.id);
  res.json({ success: true });
});

// ─── Rooms ────────────────────────────────────────────────────────────────────
app.get('/api/rooms', authAny, (req, res) => {
  res.json(db.prepare('SELECT * FROM rooms ORDER BY id').all());
});

app.get('/api/rooms/available', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM rooms WHERE occupied < capacity ORDER BY id').all());
});

// ─── Fees ─────────────────────────────────────────────────────────────────────
app.get('/api/fees', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM fees ORDER BY created_at DESC').all());
});

app.post('/api/fees/generate', authAdmin, (req, res) => {
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const month = months[new Date().getMonth()];
  const dueDate = new Date(); dueDate.setDate(dueDate.getDate() + 7);
  const dueDateStr = dueDate.toISOString().split('T')[0];
  const students = db.prepare('SELECT s.id, s.name, r.price FROM students s LEFT JOIN rooms r ON r.id = s.room').all();
  let added = 0;
  const insertFee = db.prepare('INSERT INTO fees (student_id, student_name, amount, month, status, due_date, fine) VALUES (?, ?, ?, ?, ?, ?, ?)');
  students.forEach(s => {
    const exists = db.prepare('SELECT id FROM fees WHERE student_id = ? AND month = ?').get(s.id, month);
    if (!exists) { insertFee.run(s.id, s.name, s.price || 10000, month, 'Unpaid', dueDateStr, 0); added++; }
  });
  res.json({ success: true, added, month });
});

app.post('/api/fees/apply-fines', authAdmin, (req, res) => {
  const settings = db.prepare('SELECT * FROM fine_settings WHERE id = 1').get();
  const today = new Date();
  const unpaid = db.prepare("SELECT * FROM fees WHERE status != 'Paid' AND due_date IS NOT NULL").all();
  let count = 0;
  unpaid.forEach(f => {
    const daysLate = Math.floor((today - new Date(f.due_date)) / 86400000);
    if (daysLate > settings.grace_days) {
      let fine = (daysLate - settings.grace_days) * settings.per_day;
      if (settings.cap > 0) fine = Math.min(fine, settings.cap);
      db.prepare('UPDATE fees SET fine = ? WHERE id = ?').run(fine, f.id);
      count++;
    }
  });
  res.json({ success: true, count });
});

app.put('/api/fees/:id/pay', authAdmin, (req, res) => {
  const { method, ref, paid_date } = req.body;
  db.prepare("UPDATE fees SET status = 'Paid', method = ?, ref = ?, paid_date = ? WHERE id = ?").run(method, ref || null, paid_date, req.params.id);
  res.json({ success: true });
});

app.get('/api/fees/:id', authAdmin, (req, res) => {
  const fee = db.prepare('SELECT f.*, s.id as sid FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = ?').get(req.params.id);
  if (!fee) return res.status(404).json({ error: 'Not found' });
  res.json(fee);
});

// Student's own fees
app.get('/api/my/fees', authAny, (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Students only' });
  res.json(db.prepare('SELECT * FROM fees WHERE student_id = ? ORDER BY created_at DESC').all(req.user.id));
});

// ─── Complaints ───────────────────────────────────────────────────────────────
app.get('/api/complaints', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM complaints ORDER BY CASE priority WHEN "Urgent" THEN 1 WHEN "High" THEN 2 WHEN "Medium" THEN 3 ELSE 4 END, created_at DESC').all());
});

app.post('/api/complaints', authAny, (req, res) => {
  const { dept, floor, type, priority, detail } = req.body;
  if (!detail) return res.status(400).json({ error: 'Detail required' });
  const today = new Date().toISOString().split('T')[0];
  const time = new Date().toLocaleTimeString();
  db.prepare('INSERT INTO complaints (student_id, student_name, dept, floor, type, priority, detail, status, admin_reply, date, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    req.user.id, req.user.name, dept, floor, type, priority || 'Medium', detail, 'Pending', '', today, time
  );
  res.json({ success: true });
});

app.put('/api/complaints/:id/status', authAdmin, (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE complaints SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.put('/api/complaints/:id/priority', authAdmin, (req, res) => {
  const { priority } = req.body;
  db.prepare('UPDATE complaints SET priority = ? WHERE id = ?').run(priority, req.params.id);
  res.json({ success: true });
});

app.put('/api/complaints/:id/reply', authAdmin, (req, res) => {
  const { reply } = req.body;
  db.prepare("UPDATE complaints SET admin_reply = ?, status = CASE WHEN status = 'Pending' THEN 'In Progress' ELSE status END WHERE id = ?").run(reply, req.params.id);
  res.json({ success: true });
});

app.delete('/api/complaints/:id', authAdmin, (req, res) => {
  db.prepare('DELETE FROM complaints WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Student own complaints
app.get('/api/my/complaints', authAny, (req, res) => {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Students only' });
  res.json(db.prepare('SELECT * FROM complaints WHERE student_id = ? ORDER BY created_at DESC').all(req.user.id));
});

// ─── Visitors ─────────────────────────────────────────────────────────────────
app.get('/api/visitors', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM visitors ORDER BY created_at DESC LIMIT 200').all());
});

app.post('/api/visitors', authAdmin, (req, res) => {
  const { name, student, cnic, entry_time, exit_time } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const today = new Date().toISOString().split('T')[0];
  db.prepare('INSERT INTO visitors (name, student, cnic, entry_time, exit_time, date) VALUES (?, ?, ?, ?, ?, ?)').run(name, student, cnic, entry_time, exit_time, today);
  res.json({ success: true });
});

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
app.get('/api/dashboard', authAdmin, (req, res) => {
  const totalStudents = db.prepare('SELECT COUNT(*) as c FROM students').get().c;
  const totalRooms = db.prepare('SELECT COUNT(*) as c FROM rooms').get().c;
  const occupiedRooms = db.prepare('SELECT COUNT(*) as c FROM rooms WHERE occupied >= capacity').get().c;
  const paidFees = db.prepare("SELECT COALESCE(SUM(amount + fine), 0) as total FROM fees WHERE status = 'Paid'").get().total;
  const pendingFees = db.prepare("SELECT COALESCE(SUM(amount + fine), 0) as total FROM fees WHERE status != 'Paid'").get().total;
  const openComplaints = db.prepare("SELECT COUNT(*) as c FROM complaints WHERE status = 'Pending'").get().c;
  const today = new Date().toISOString().split('T')[0];
  const todayVisitors = db.prepare('SELECT COUNT(*) as c FROM visitors WHERE date = ?').get(today).c;
  const overdue = db.prepare("SELECT COUNT(*) as c FROM fees WHERE status != 'Paid' AND due_date < date('now')").get().c;
  res.json({ totalStudents, totalRooms, occupiedRooms, paidFees, pendingFees, openComplaints, todayVisitors, overdue });
});

// ─── Catch-all ────────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/public/index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🏨 AL-ANABIA Hostel Backend running on http://localhost:${PORT}`);
  console.log(`📧 Admin login: admin@hostel.edu / admin123\n`);
});
