# 🏨 AL-ANABIA GIRLS HOSTEL — Management System (Real Backend)

## ✅ What Changed
| Before | Now |
|--------|-----|
| localStorage (device-only) | SQLite database (server-stored) |
| Data lost on clear browser | Data persists permanently |
| Only works on 1 device | Works on ALL devices & laptops |
| No real security | JWT authentication + bcrypt passwords |
| Static HTML only | Node.js + Express REST API |

---

## 📁 Project Structure
```
hostel-backend/
├── backend/
│   ├── server.js          ← Express API server
│   ├── package.json       ← Dependencies
│   ├── hostel.db          ← SQLite database (auto-created on first run)
│   └── uploads/           ← Student photos (auto-created)
└── frontend/
    └── public/
        └── index.html     ← The full app (same UI, now calls real API)
```

---

## 🚀 Quick Start (Local)

### Step 1 — Install Node.js
Download from https://nodejs.org (LTS version recommended)

### Step 2 — Install dependencies
```bash
cd hostel-backend/backend
npm install
```

### Step 3 — Start the server
```bash
npm start
```

### Step 4 — Open in browser
```
http://localhost:3000
```

**Default admin login:**
- Email: `admin@hostel.edu`
- Password: `admin123`

---

## 🌐 Deploy Online (Free)

### Option A — Railway (Recommended, Free)
1. Go to https://railway.app → New Project → Deploy from GitHub
2. Upload this project to GitHub first
3. Set **Root Directory** to `backend`
4. Railway auto-detects Node.js and deploys
5. Your app gets a live URL like `https://hostel.up.railway.app`

### Option B — Render (Free)
1. Go to https://render.com → New Web Service
2. Connect your GitHub repo
3. **Root Directory:** `backend`
4. **Start Command:** `node server.js`
5. Free tier spins down after inactivity (first request is slow)

### Option C — VPS / cPanel Hosting
If you have shared hosting with Node.js support:
```bash
# SSH into your server
cd /var/www/
git clone <your-repo>
cd hostel-backend/backend
npm install
# Use PM2 to keep it running
npm install -g pm2
pm2 start server.js --name hostel
pm2 save
```

---

## 🔒 Environment Variables (for production)
Create a `.env` file in the `backend/` folder:
```
PORT=3000
JWT_SECRET=your_very_long_random_secret_key_here_change_this
```

Or set them in Railway/Render dashboard under "Environment Variables".

---

## 📊 Database
- Uses **SQLite** (no separate database server needed)
- File: `backend/hostel.db` (auto-created on first run)
- For larger scale: the code can be migrated to MySQL/PostgreSQL

---

## 🛠️ API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/login/admin | Admin login |
| POST | /api/login/student | Student login |
| GET | /api/students | List all students |
| POST | /api/students | Register student |
| DELETE | /api/students/:id | Remove student |
| GET | /api/rooms | List all rooms |
| GET | /api/fees | List all fees |
| POST | /api/fees/generate | Generate monthly fees |
| PUT | /api/fees/:id/pay | Record payment |
| GET | /api/complaints | List complaints |
| POST | /api/complaints | Submit complaint |
| GET | /api/visitors | List visitors |
| GET | /api/dashboard | Dashboard stats |
