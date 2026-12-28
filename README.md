# Room Measure

Measure rooms on site: houses → rooms, room shapes (square, rectangle, L-shape, 3 walls, custom, editable on the plan),
walls lettered A, B, C…, doors (opening direction, hinge, frame only), windows, sliding doors, power outlets,
light switches, water/drain/gas points, vents, columns and other obstacles, relocations, photos, undo/redo,
and PDF / CSV reports you can share.

This is the same Measurements app as in Personal Tracker, as its own project with its own sign-in and database.

```
public/         the app (index.html + app.js), sign-in page, offline/install files, icons
server/         Node.js + Express server: sign-in, saving rooms and photos (MongoDB), iPhone photo conversion
scripts/        reset a password · copy your rooms and photos from Personal Tracker
render.yaml     one-click deploy on Render
```

## Run it on your computer

Needs Node.js 20.12 or newer and a MongoDB database (a free MongoDB Atlas cluster works, or MongoDB installed locally).

```bash
npm install
cp .env.example .env          # then fill in MONGODB_URI and JWT_SECRET
npm run dev                   # http://localhost:4000
```

Open it and create your account. **Only the first account can be created**; after that sign-up is closed
unless you set `ALLOW_SIGNUP=true`.

## Put it online on its own domain

### 1. GitHub
Create a new empty repository on GitHub (for example `room-measure`), then in this folder:

```bash
git remote add origin https://github.com/<your-username>/room-measure.git
git push -u origin main
```

### 2. Database (MongoDB Atlas)
You can use the same Atlas cluster as the tracker, just a **different database name**.
In Atlas → Database → Connect → Drivers, copy the connection string and put `room-measure` as the database name:

```
mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/room-measure?retryWrites=true&w=majority
```

In Atlas → Network Access, allow access from anywhere (`0.0.0.0/0`), as Render's address changes.

### 3. Render
Render → **New + → Blueprint** → pick the repository. Render reads `render.yaml`:
- set `MONGODB_URI` to the connection string above;
- `JWT_SECRET` is generated for you.

When the deploy finishes, open the `https://room-measure-xxxx.onrender.com` address and create your account.

On Render's free plan the app sleeps after 15 minutes without visits; the first visit after that takes about a minute to wake.
Rooms you edit meanwhile are kept on your phone and upload when it's back.

### 4. Your own domain
Render → your service → **Settings → Custom Domains → Add**, enter your domain (e.g. `measure.yourdomain.com`),
then add the DNS record Render shows at your domain provider:
- a sub-domain like `measure.yourdomain.com` → **CNAME** to `room-measure-xxxx.onrender.com`;
- a bare domain like `yourdomain.com` → the **A** record Render gives you.

Render issues the HTTPS certificate automatically once the record is found (usually minutes, sometimes up to a few hours).

### 5. Install on your phone
Open your domain in Safari (iPhone) or Chrome (Android) → Share / menu → **Add to Home Screen**.
It then opens like an app and works without signal; changes sync when you're back online.

## Bring your rooms over from Personal Tracker

Copies one person's houses, rooms and photos from the tracker's database (nothing in the tracker is changed).
If the account doesn't exist here yet it is created with **the same email and password as the tracker**.
Safe to run again: rooms are updated, not duplicated.

```bash
# MONGODB_URI in .env = Room Measure's database; TRACKER_MONGODB_URI = the tracker's
TRACKER_MONGODB_URI="mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/personal-tracker" npm run copy-from-tracker -- you@example.com
```

(Windows PowerShell: `$env:TRACKER_MONGODB_URI="..."; npm run copy-from-tracker -- you@example.com`)

Rooms that only ever lived on a phone and never synced to the tracker can't be copied this way.

## Forgot your password

There is no email reset. On your computer, with `MONGODB_URI` pointing at the live database:

```bash
npm run reset-password -- you@example.com "your new password"
```

This also signs out every device.

## Updating the app

The app is `public/index.html` + `public/app.js`. After changing `app.js`, bump the `?v=` number on
`<script src="app.js?v=...">` in `index.html`. Push to GitHub and Render redeploys.
Phones pick up the new version the next time the app is opened online.
