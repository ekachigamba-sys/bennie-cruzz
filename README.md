# Bennie Cruzz Handyman Services

Website, booking flow and owner dashboard for **Bennie Cruzz Handyman Services** — Knysna, Western Cape and surrounding areas.

- Public site: services and rates, previous-work gallery, verified reviews, online booking with photos and GPS location, booking tracking, digital receipts, customer accounts.
- Owner portal: daily/weekly schedule, booking statuses (Pending → Accepted → In Progress → Completed), services and pricing, previous-work gallery, payments and finance report, review replies, notification outbox.
- No framework, no build step and **no npm dependencies**. Everything runs on Node's built-in HTTP server and built-in SQLite.

## Requirements

- **Node.js 23.4 or newer** (tested on Node 26). The app uses the built-in `node:sqlite` module.
- Nothing else. There is no `npm install` step.

## Run it

```powershell
cd C:\xampp\htdocs\bennie-cruzz
node server.js
```

Open **http://127.0.0.1:4180**.

To test from a phone on the same Wi-Fi:

```powershell
$env:HOST = "0.0.0.0"
node server.js
```

Then browse to `http://<this-computer-ip>:4180`.

> **XAMPP / Apache:** the project lives under `htdocs`, but Apache can only serve the static files. The API, database, booking, payments and owner portal all need Node. Always use the Node URL above for the real app.

### First run

1. Open `/admin.html`.
2. Create the owner account (name, email, password). There is no default owner password and it is never seeded.
3. Add or edit services, rates and previous-work photos from the owner portal.

The first launch also seeds demo services, four demo bookings (`BC-DEMO1`–`BC-DEMO4`) and demo reviews so the dashboard and reports have content. To start completely fresh later, stop the server, delete `data/bennie.db*`, and start it again.

## Payments

Payments are **demo/mock by default**:

- Fixed-rate services charge the base call-out fee; quote services collect nothing upfront.
- The booking page shows an **Approve payment** button that simulates the Mobile Money prompt.
- A booking is only marked paid when the approval (or webhook) arrives. The server never trusts the browser.

Live Flutterwave mode:

```powershell
$env:PAYMENTS_PROVIDER = "flutterwave"
$env:FLW_SECRET_KEY = "..."
$env:FLW_SECRET_HASH = "..."
node server.js
```

Point the Flutterwave webhook at `/api/payments/webhook`. The `verif-hash` header is checked against `FLW_SECRET_HASH`, and only the webhook settles a payment.

Currency is **ZAR** (`FLW_CURRENCY` to override). `FLW_PAYMENT_OPTIONS` defaults to `mobilemoneyuganda`; set it to a channel supported by your Flutterwave account and South African currency before going live.

## Notifications

Every notification is written to the owner portal's **Messages** outbox even without external providers. Optional delivery:

| Provider | Variables |
| --- | --- |
| Twilio SMS | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| WhatsApp Cloud API | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` |
| Resend email | `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL` |

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4180` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address (`0.0.0.0` for LAN) |
| `PUBLIC_URL` | request host | Public base URL used in links and webhooks |
| `BENNIE_DB` | `data/bennie.db` | SQLite database path |
| `PAYMENTS_PROVIDER` | `mock` | `mock` or `flutterwave` |
| `FLW_SECRET_KEY` | — | Flutterwave secret key |
| `FLW_SECRET_HASH` | — | Flutterwave webhook hash |
| `FLW_CURRENCY` | `ZAR` | Checkout currency |
| `FLW_PAYMENT_OPTIONS` | `mobilemoneyuganda` | Flutterwave channel |
| `TWILIO_*`, `WHATSAPP_*`, `RESEND_API_KEY` | — | Optional notification delivery |

## Data and backups

Everything lives in `data/`:

- `data/bennie.db` (+ `-wal` and `-shm` while running) — customers, bookings, payments, reviews, services, settings.
- `data/uploads/bookings`, `data/uploads/reviews`, `data/uploads/portfolio` — uploaded photos.

Back up the whole `data` folder with the server stopped. The database and uploads contain personal information — keep them private and never commit them to source control (see `.gitignore`).

## Contact details in the app

- Phone: 078 088 0507 / 078 009 5437
- WhatsApp: https://wa.me/27780880507
- Email: benniekruz@gmail.com
- Service area: Knysna, Western Cape and surrounding areas

Brand and contact values are centralised in `assets/js/common.js` (`BRAND`), with matching settings in the database.

## Project layout

```
server.js              HTTP server, routing, API, static files
server/database.js     schema, seeds, queries, reports
server/auth.js         password hashing, sessions, owner guard
server/storage.js      booking/review/portfolio photo storage
server/payments.js     mock + Flutterwave adapters
server/notify.js       outbox + optional SMS/WhatsApp/email
db/schema.sql          SQLite schema
assets/                CSS, JavaScript, images (logo, hero)
*.html                 public pages + owner dashboard
data/                  database and uploaded photos (not committed)
```
