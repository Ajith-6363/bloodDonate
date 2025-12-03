# Blood Bank Demo — Local Setup & Offline behavior

This demo contains both the frontend pages and a minimal Express + SQLite backend so forms work locally.

Important: If you see a "Could not reach server / connection error" in the browser, it means the backend server is not running. The repository contains an offline fallback that saves donor submissions to localStorage and will automatically retry when the server becomes available.

Quick steps to run the backend (Windows):

1. Install Node.js (LTS) and npm if you don't have them: https://nodejs.org/ (Windows installer)
2. Open a command prompt in the project folder (c:\Users\user\ajithu)

   ```cmd
   npm install
   npm start
   ```

3. The server listens on port 3000 by default. Visit http://localhost:3000 in your browser.

Notes about offline fallback:
- If the browser can't reach http://localhost:3000, donor submissions are saved locally to localStorage and the page shows a helpful message.
- The donor page includes a "Pending offline submissions" counter and a "Sync now" button — use this to push queued donations once the server is back online.
- The app will also attempt to auto-sync periodically and when the browser becomes online.
 - If the browser can't reach http://localhost:3000, donor and request submissions are saved locally to localStorage and the page shows a helpful message.
 - The donor page includes a "Pending offline submissions" counter and a "Sync now" button — use this to push queued donations once the server is back online.
 - The request page also includes a "Pending offline requests" counter and a "Sync requests" button so requests queued while offline can be synced later.
 - The app will also attempt to auto-sync periodically and when the browser becomes online.

If you want help starting the server on your machine, tell me whether you can install Node. If not, I can:
- add a pure client-side demo-only mode (no local server required), or
- show step-by-step Node installation instructions for Windows.

Admin account for quick testing:
- Email: admin@example.com
- Password: admin123

The web signup page creates administrator accounts directly (no admin creation code required).

Visit the admin dashboard after logging in with the admin account: http://localhost:3000/admin.html

New admin features:
- Admin dashboard includes separate tabs for Pending / Approved / Rejected requests and a Donors list with detailed donor records.
- Approving a request reduces the corresponding inventory and moves the request to 'approved'. Rejected requests move to 'rejected'.
