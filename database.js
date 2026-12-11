/* Bennie Cruzz — database layer (SQLite via Node's built-in node:sqlite).
   No external dependencies. The database file lives in data/bennie.db. */

"use strict";

const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = process.env.BENNIE_DB || path.join(DATA_DIR, "bennie.db");
const SCHEMA_PATH = path.join(ROOT, "db", "schema.sql");

const BOOKING_STATUSES = ["pending", "accepted", "in_progress", "completed", "declined", "cancelled"];
const PAYMENT_STATUSES = ["unpaid", "pending", "paid", "failed", "quote", "refunded"];
const TRANSITIONS = {
  pending: ["accepted", "declined", "cancelled"],
  accepted: ["in_progress", "completed", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  declined: [],
  cancelled: []
};

const BRAND = {
  name: "Bennie Cruzz Handyman Services",
  shortName: "Bennie Cruzz",
  owner: "Benson Kasawa",
  slogan: "No job is too small. Fast response, fair rates, and quality workmanship you can trust.",
  phone: "+27 78 088 0507",
  phone2: "+27 78 009 5437",
  phoneRaw: "27780880507",
  phone2Raw: "27780095437",
  email: "benniekruz@gmail.com",
  area: "Knysna, Western Cape and surrounding areas",
  hours: "Monday – Saturday, 7:00am – 7:00pm",
  whatsappText: "Hello Bennie Cruzz, I need a handyman service."
};

const DEFAULT_SETTINGS = {
  ownerPhone: "+27780880507",
  ownerPhone2: "+27780095437",
  ownerEmail: "benniekruz@gmail.com",
  reviewDays: "30"
};

const DI = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function nowISO() {
  return new Date().toISOString();
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/* Local calendar key (the business runs on South Africa Standard Time). */
function dateKey(date) {
  const d = date || new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function shiftDays(days, from) {
  const d = from ? new Date(from) : new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function readJSON(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed == null ? fallback : parsed;
  } catch (err) {
    return fallback;
  }
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function emailValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

function digitsOnly(value) {
  return String(value || "").replace(/[^0-9]/g, "");
}

/* Last nine digits — enough to match 078..., +2778... and 2778... */
function phoneKey(value) {
  const digits = digitsOnly(value);
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

function cleanPhone(value) {
  return digitsOnly(value).slice(0, 15);
}

function openDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(fs.readFileSync(SCHEMA_PATH, "utf8"));
  seedSettings(db);
  seedServices(db);
  seedDemo(db);
  return db;
}

function seedSettings(db) {
  const insert = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  Object.keys(DEFAULT_SETTINGS).forEach((key) => insert.run(key, String(DEFAULT_SETTINGS[key])));
}

function getSettings(db) {
  const map = {};
  db.prepare("SELECT key, value FROM settings").all().forEach((row) => { map[row.key] = row.value; });
  return Object.assign({}, DEFAULT_SETTINGS, map);
}

function saveSetting(db, key, value) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, String(value));
}

/* --------------------------------------------------------------------------
   Services
-------------------------------------------------------------------------- */
function serviceFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    description: row.description,
    baseRate: row.base_rate,
    requiresQuote: !!row.requires_quote,
    active: !!row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function listServices(db, options) {
  const includeInactive = options && options.includeInactive;
  const rows = includeInactive
    ? db.prepare("SELECT * FROM services ORDER BY sort_order ASC, name ASC").all()
    : db.prepare("SELECT * FROM services WHERE active = 1 ORDER BY sort_order ASC, name ASC").all();
  return rows.map(serviceFromRow);
}

function getService(db, id) {
  return serviceFromRow(db.prepare("SELECT * FROM services WHERE id = ?").get(String(id || "")));
}

function slugify(value) {
  const base = String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "service";
}

function createService(db, payload) {
  const name = String(payload.name || "").trim();
  const description = String(payload.description || "").trim();
  if (name.length < 2) throw badRequest("Give the service a name.");
  if (description.length < 5) throw badRequest("Add a short description for the service.");
  let id = slugify(payload.id || name);
  if (getService(db, id)) id = id + "-" + crypto.randomBytes(2).toString("hex");
  const baseRate = Math.max(0, Math.round(Number(payload.baseRate) || 0));
  const requiresQuote = payload.requiresQuote ? 1 : 0;
  const stamp = nowISO();
  const max = db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS value FROM services").get().value;
  db.prepare(`
    INSERT INTO services (id, name, icon, description, base_rate, requires_quote, active, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(id, name, String(payload.icon || "tools"), description, baseRate, requiresQuote, max + 1, stamp, stamp);
  return getService(db, id);
}

function updateService(db, id, payload) {
  const service = getService(db, id);
  if (!service) return null;
  const name = payload.name == null ? service.name : String(payload.name).trim();
  const description = payload.description == null ? service.description : String(payload.description).trim();
  if (name.length < 2) throw badRequest("Give the service a name.");
  if (description.length < 5) throw badRequest("Add a short description for the service.");
  const baseRate = payload.baseRate == null ? service.baseRate : Math.max(0, Math.round(Number(payload.baseRate) || 0));
  const requiresQuote = payload.requiresQuote == null ? (service.requiresQuote ? 1 : 0) : (payload.requiresQuote ? 1 : 0);
  const active = payload.active == null ? (service.active ? 1 : 0) : (payload.active ? 1 : 0);
  const icon = payload.icon == null ? service.icon : String(payload.icon);
  const sortOrder = payload.sortOrder == null ? service.sortOrder : Math.round(Number(payload.sortOrder) || 0);
  db.prepare(`
    UPDATE services SET name = ?, description = ?, base_rate = ?, requires_quote = ?, active = ?, icon = ?, sort_order = ?, updated_at = ?
    WHERE id = ?
  `).run(name, description, baseRate, requiresQuote, active, icon, sortOrder, nowISO(), id);
  return getService(db, id);
}

function deleteService(db, id) {
  const service = getService(db, id);
  if (!service) return null;
  const used = db.prepare("SELECT COUNT(*) AS count FROM bookings WHERE service_id = ?").get(id).count;
  if (used) {
    db.prepare("UPDATE services SET active = 0, updated_at = ? WHERE id = ?").run(nowISO(), id);
  } else {
    db.prepare("DELETE FROM services WHERE id = ?").run(id);
  }
  return service;
}

function seedServices(db) {
  if (db.prepare("SELECT COUNT(*) AS count FROM services").get().count) return;
  const stamp = nowISO();
  const rows = [
    ["leak-repairs", "Fixing leaks", "droplet", "Dripping taps, burst pipes, toilet and tank leaks — found and fixed properly, with the right parts.", 450, 0],
    ["painting", "Painting", "brush", "Interior and exterior painting, touch-ups and neat wall finishing. Quoted after a quick look at the space.", 0, 1],
    ["carpentry", "Carpentry", "hammer", "Doors, hinges, shelves, wardrobe fixes and custom woodwork built to last.", 400, 0],
    ["landscaping", "Landscaping", "leaf", "Lawn care, planting, paving edges, hedge trimming and outdoor clean-ups.", 0, 1],
    ["electrical", "Installations — electrical", "bolt", "All electrical installations: sockets, lighting, switches and safe connections handled by a trusted technician.", 0, 1],
    ["general-maintenance", "General maintenance", "tools", "The odd-jobs list: mounting, assembling, sealing, small repairs and general upkeep.", 350, 0]
  ];
  const insert = db.prepare(`
    INSERT INTO services (id, name, icon, description, base_rate, requires_quote, active, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  rows.forEach((row, index) => insert.run(row[0], row[1], row[2], row[3], row[4], row[5], index, stamp, stamp));
}

/* --------------------------------------------------------------------------
   Previous work gallery
-------------------------------------------------------------------------- */
function portfolioFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    filename: row.filename,
    caption: row.caption || "",
    active: !!row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at
  };
}

function listPortfolio(db, options) {
  const includeInactive = options && options.includeInactive;
  const rows = includeInactive
    ? db.prepare("SELECT * FROM portfolio ORDER BY sort_order ASC, created_at DESC").all()
    : db.prepare("SELECT * FROM portfolio WHERE active = 1 ORDER BY sort_order ASC, created_at DESC").all();
  return rows.map(portfolioFromRow);
}

function getPortfolioItem(db, id) {
  return portfolioFromRow(db.prepare("SELECT * FROM portfolio WHERE id = ?").get(Number(id)));
}

function createPortfolioItem(db, payload) {
  const filename = String(payload.filename || "").trim();
  if (!filename) throw badRequest("The photo upload did not complete.");
  const caption = String(payload.caption || "").trim().slice(0, 140);
  const stamp = nowISO();
  const max = db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS value FROM portfolio").get().value;
  const result = db.prepare(`
    INSERT INTO portfolio (filename, caption, active, sort_order, created_at)
    VALUES (?, ?, 1, ?, ?)
  `).run(filename, caption || null, max + 1, stamp);
  return getPortfolioItem(db, Number(result.lastInsertRowid));
}

function updatePortfolioItem(db, id, payload) {
  const item = getPortfolioItem(db, id);
  if (!item) return null;
  const caption = payload.caption == null ? item.caption : String(payload.caption).trim().slice(0, 140);
  const active = payload.active == null ? (item.active ? 1 : 0) : (payload.active ? 1 : 0);
  const sortOrder = payload.sortOrder == null ? item.sortOrder : Math.round(Number(payload.sortOrder) || 0);
  db.prepare("UPDATE portfolio SET caption = ?, active = ?, sort_order = ? WHERE id = ?")
    .run(caption || null, active, sortOrder, id);
  return getPortfolioItem(db, id);
}

function deletePortfolioItem(db, id) {
  const item = getPortfolioItem(db, id);
  if (!item) return null;
  db.prepare("DELETE FROM portfolio WHERE id = ?").run(id);
  return item;
}

/* --------------------------------------------------------------------------
   Users
-------------------------------------------------------------------------- */
function userFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function publicUser(row) {
  if (!row) return null;
  const user = row.created_at !== undefined ? userFromRow(row) : row;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    createdAt: user.createdAt || user.created_at || null
  };
}

function countOwners(db) {
  return db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'owner'").get().count;
}

function getUserByEmail(db, email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return null;
  return userFromRow(db.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(clean));
}

function getUserByPhone(db, phone) {
  const key = phoneKey(phone);
  if (!key) return null;
  return userFromRow(db.prepare("SELECT * FROM users WHERE phone_key = ?").get(key));
}

function getUserByIdentifier(db, identifier) {
  const text = String(identifier || "").trim();
  if (!text) return null;
  if (text.indexOf("@") !== -1) return getUserByEmail(db, text);
  return getUserByPhone(db, text);
}

function createUser(db, payload) {
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "").trim().toLowerCase() || null;
  const phone = cleanPhone(payload.phone);
  const address = String(payload.address || "").trim() || null;
  if (name.length < 2) throw badRequest("Please enter your full name.");
  if (!email && !phone) throw badRequest("Add an email address or a phone number.");
  if (email && !emailValid(email)) throw badRequest("Please enter a valid email address.");
  if (phone && phone.length < 9) throw badRequest("Please enter a valid phone number.");
  if (email && getUserByEmail(db, email)) {
    const err = new Error("An account with that email already exists. Please sign in instead.");
    err.status = 409;
    throw err;
  }
  if (phone && getUserByPhone(db, phone)) {
    const err = new Error("An account with that phone number already exists. Please sign in instead.");
    err.status = 409;
    throw err;
  }
  const id = "usr_" + crypto.randomBytes(9).toString("hex");
  const stamp = nowISO();
  db.prepare(`
    INSERT INTO users (id, name, email, phone, phone_key, password_hash, role, address, lat, lng, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, name, email, phone || null, phone ? phoneKey(phone) : null,
    String(payload.passwordHash || ""), payload.role === "owner" ? "owner" : "customer",
    address, payload.lat == null ? null : Number(payload.lat), payload.lng == null ? null : Number(payload.lng),
    stamp, stamp
  );
  return userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

function updateUserProfile(db, id, payload) {
  const current = userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
  if (!current) return null;
  const name = payload.name == null ? current.name : String(payload.name).trim();
  const email = payload.email == null ? current.email : (String(payload.email).trim().toLowerCase() || null);
  const phone = payload.phone == null ? current.phone : (cleanPhone(payload.phone) || null);
  const address = payload.address == null ? current.address : (String(payload.address).trim() || null);
  if (name.length < 2) throw badRequest("Please enter your full name.");
  if (email && !emailValid(email)) throw badRequest("Please enter a valid email address.");
  if (phone && phone.length < 9) throw badRequest("Please enter a valid phone number.");
  if (!email && !phone) throw badRequest("Keep at least an email address or phone number on your account.");
  const emailClash = email && db.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id <> ?").get(email, id);
  if (emailClash) {
    const err = new Error("Another account already uses that email address.");
    err.status = 409;
    throw err;
  }
  const key = phone ? phoneKey(phone) : null;
  const phoneClash = key && db.prepare("SELECT id FROM users WHERE phone_key = ? AND id <> ?").get(key, id);
  if (phoneClash) {
    const err = new Error("Another account already uses that phone number.");
    err.status = 409;
    throw err;
  }
  const lat = payload.lat === undefined ? current.lat : (payload.lat == null ? null : Number(payload.lat));
  const lng = payload.lng === undefined ? current.lng : (payload.lng == null ? null : Number(payload.lng));
  db.prepare(`
    UPDATE users SET name = ?, email = ?, phone = ?, phone_key = ?, address = ?, lat = ?, lng = ?, updated_at = ?
    WHERE id = ?
  `).run(name, email, phone, key, address, lat, lng, nowISO(), id);
  return userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

function updatePassword(db, id, passwordHash) {
  db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(passwordHash, nowISO(), id);
}

/* --------------------------------------------------------------------------
   Bookings
-------------------------------------------------------------------------- */
function bookingFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    ref: row.ref,
    userId: row.user_id,
    serviceId: row.service_id,
    serviceName: row.service_name,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    notes: row.notes,
    date: row.scheduled_date,
    time: row.scheduled_time,
    status: row.status,
    paymentStatus: row.payment_status,
    amount: row.amount,
    paymentMethod: row.payment_method,
    reviewToken: row.review_token,
    ownerNote: row.owner_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at
  };
}

function photosForBooking(db, bookingId) {
  return db.prepare("SELECT filename FROM booking_photos WHERE booking_id = ? ORDER BY id ASC").all(bookingId)
    .map((row) => row.filename);
}

function reviewForBooking(db, bookingId) {
  const row = db.prepare("SELECT * FROM reviews WHERE booking_id = ?").get(bookingId);
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id,
    rating: row.rating,
    comment: row.comment,
    photos: readJSON(row.photos, []),
    reply: row.reply,
    repliedAt: row.replied_at,
    createdAt: row.created_at,
    author: row.author_name
  };
}

function getBookingByRef(db, ref) {
  const row = db.prepare("SELECT * FROM bookings WHERE ref = ?").get(String(ref || "").toUpperCase());
  if (!row) return null;
  const booking = bookingFromRow(row);
  booking.photos = photosForBooking(db, row.id);
  booking.review = reviewForBooking(db, row.id);
  booking.payment = getLatestPayment(db, row.id);
  return booking;
}

function getBookingById(db, id) {
  const row = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
  if (!row) return null;
  const booking = bookingFromRow(row);
  booking.photos = photosForBooking(db, row.id);
  booking.review = reviewForBooking(db, row.id);
  booking.payment = getLatestPayment(db, row.id);
  return booking;
}

function listBookings(db, options) {
  const opts = options || {};
  const clauses = [];
  const params = [];
  if (opts.status && opts.status !== "all") {
    clauses.push("status = ?");
    params.push(opts.status);
  }
  if (opts.from) {
    clauses.push("scheduled_date >= ?");
    params.push(opts.from);
  }
  if (opts.to) {
    clauses.push("scheduled_date <= ?");
    params.push(opts.to);
  }
  if (opts.q) {
    const q = "%" + String(opts.q).trim() + "%";
    clauses.push("(customer_name LIKE ? OR phone LIKE ? OR ref LIKE ? OR service_name LIKE ? OR address LIKE ?)");
    params.push(q, q, q, q, q);
  }
  if (opts.userId) {
    clauses.push("user_id = ?");
    params.push(opts.userId);
  }
  const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
  const limit = Math.min(500, Math.max(1, Number(opts.limit) || 200));
  const rows = db.prepare("SELECT * FROM bookings " + where + " ORDER BY scheduled_date DESC, scheduled_time DESC LIMIT ?")
    .all(...params, limit);
  return rows.map(bookingFromRow);
}

function listUserBookings(db, userId) {
  const rows = db.prepare("SELECT * FROM bookings WHERE user_id = ? ORDER BY scheduled_date DESC, scheduled_time DESC").all(userId);
  return rows.map((row) => {
    const booking = bookingFromRow(row);
    booking.review = reviewForBooking(db, row.id);
    return booking;
  });
}

function newBookingRef(db) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    let suffix = "";
    for (let i = 0; i < 6; i += 1) suffix += alphabet[crypto.randomInt(alphabet.length)];
    const ref = "BC-" + suffix;
    if (!db.prepare("SELECT 1 FROM bookings WHERE ref = ?").get(ref)) return ref;
  }
  return "BC-" + Date.now().toString(36).toUpperCase();
}

function validCoordinates(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function slotTaken(db, date, time, excludeId) {
  const row = excludeId
    ? db.prepare("SELECT 1 FROM bookings WHERE scheduled_date = ? AND scheduled_time = ? AND id <> ? AND status IN ('pending','accepted','in_progress')").get(date, time, excludeId)
    : db.prepare("SELECT 1 FROM bookings WHERE scheduled_date = ? AND scheduled_time = ? AND status IN ('pending','accepted','in_progress')").get(date, time);
  return !!row;
}

function createBooking(db, payload) {
  const service = getService(db, payload.serviceId);
  if (!service || !service.active) throw badRequest("Please choose an available service.");

  const name = String(payload.name || "").trim();
  const phone = cleanPhone(payload.phone);
  const email = String(payload.email || "").trim().toLowerCase() || null;
  const address = String(payload.address || "").trim();
  const notes = String(payload.notes || "").trim();
  const date = String(payload.date || "").trim();
  const time = String(payload.time || "").trim();
  const lat = payload.lat == null || payload.lat === "" ? null : Number(payload.lat);
  const lng = payload.lng == null || payload.lng === "" ? null : Number(payload.lng);
  const hasPin = validCoordinates(lat, lng);

  if (name.length < 2) throw badRequest("Please enter your full name.");
  if (phone.length < 9) throw badRequest("Please enter a valid phone number.");
  if (email && !emailValid(email)) throw badRequest("Please enter a valid email address.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest("Choose a preferred date.");
  if (date < dateKey()) throw badRequest("Please choose today or a future date.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw badRequest("Choose a preferred time.");
  if (time < "07:00" || time > "19:00") throw badRequest("Bookings run between 7:00am and 7:00pm.");
  if (!hasPin && address.length < 4) throw badRequest("Share your location or type your address so Benson can find you.");
  if (address.length > 300) throw badRequest("Please keep the address under 300 characters.");
  if (notes.length > 1000) throw badRequest("Please keep the description under 1,000 characters.");
  if (slotTaken(db, date, time)) {
    const err = new Error("That time is already booked. Please pick another slot.");
    err.status = 409;
    throw err;
  }

  const ref = newBookingRef(db);
  const stamp = nowISO();
  const requiresQuote = service.requiresQuote;
  const amount = requiresQuote ? 0 : service.baseRate;
  const paymentStatus = requiresQuote ? "quote" : "unpaid";
  const reviewToken = crypto.randomBytes(20).toString("hex");
  let bookingId;

  db.exec("BEGIN IMMEDIATE");
  try {
    const result = db.prepare(`
      INSERT INTO bookings (
        ref, user_id, service_id, service_name, customer_name, phone, phone_key, email,
        address, lat, lng, notes, scheduled_date, scheduled_time, status, payment_status,
        amount, payment_method, review_token, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)
    `).run(
      ref, payload.userId || null, service.id, service.name, name, phone, phoneKey(phone), email,
      address || null, hasPin ? lat : null, hasPin ? lng : null, notes || null, date, time,
      paymentStatus, amount, requiresQuote ? "quote" : (payload.paymentMethod || null),
      reviewToken, stamp, stamp
    );
    bookingId = Number(result.lastInsertRowid);
    const photos = Array.isArray(payload.photos) ? payload.photos : [];
    const insertPhoto = db.prepare("INSERT INTO booking_photos (booking_id, filename, created_at) VALUES (?, ?, ?)");
    photos.forEach((filename) => insertPhoto.run(bookingId, filename, stamp));
    logActivity(db, "Storefront", "Booking " + ref + " requested by " + name);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return getBookingById(db, bookingId);
}

function updateBooking(db, ref, changes) {
  const current = getBookingByRef(db, ref);
  if (!current) return null;
  const next = {
    status: current.status,
    date: current.date,
    time: current.time,
    ownerNote: current.ownerNote
  };

  if (changes.status != null && changes.status !== current.status) {
    const allowed = TRANSITIONS[current.status] || [];
    if (allowed.indexOf(changes.status) === -1) {
      throw badRequest("A booking that is " + current.status.replace("_", " ") + " cannot move to " + String(changes.status).replace("_", " ") + ".");
    }
    next.status = changes.status;
  }
  if (changes.date != null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(changes.date))) throw badRequest("Choose a valid date.");
    if (String(changes.date) < dateKey()) throw badRequest("The new date cannot be in the past.");
    next.date = String(changes.date);
  }
  if (changes.time != null) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(changes.time))) throw badRequest("Choose a valid time.");
    if (String(changes.time) < "07:00" || String(changes.time) > "19:00") throw badRequest("Bookings run between 7:00am and 7:00pm.");
    next.time = String(changes.time);
  }
  if (changes.ownerNote != null) next.ownerNote = String(changes.ownerNote).trim().slice(0, 1000);
  if (["completed", "declined", "cancelled"].indexOf(next.status) !== -1 && next.status !== current.status) {
    next.status = next.status;
  }
  const completedAt = next.status === "completed" && current.status !== "completed" ? nowISO() : current.completedAt;

  if ((next.date !== current.date || next.time !== current.time) && ["pending", "accepted"].indexOf(current.status) !== -1) {
    if (slotTaken(db, next.date, next.time, current.id)) {
      const err = new Error("Another booking already holds that date and time.");
      err.status = 409;
      throw err;
    }
  }

  db.prepare(`
    UPDATE bookings SET status = ?, scheduled_date = ?, scheduled_time = ?, owner_note = ?, completed_at = ?, updated_at = ?
    WHERE id = ?
  `).run(next.status, next.date, next.time, next.ownerNote, completedAt, nowISO(), current.id);
  return getBookingByRef(db, ref);
}

/* --------------------------------------------------------------------------
   Payments
-------------------------------------------------------------------------- */
function paymentFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id,
    provider: row.provider,
    method: row.method,
    phone: row.phone,
    amount: row.amount,
    status: row.status,
    providerRef: row.provider_ref,
    checkoutUrl: row.checkout_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function createPaymentRow(db, bookingId, data) {
  const id = data.id || "pay_" + crypto.randomBytes(9).toString("hex");
  const stamp = nowISO();
  db.prepare(`
    INSERT INTO payments (id, booking_id, provider, method, phone, amount, status, provider_ref, checkout_url, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
  `).run(id, bookingId, data.provider, data.method, data.phone || null, data.amount, data.providerRef || null, data.checkoutUrl || null, stamp, stamp);
  return getPayment(db, id);
}

function getPayment(db, id) {
  return paymentFromRow(db.prepare("SELECT * FROM payments WHERE id = ?").get(String(id || "")));
}

function getLatestPayment(db, bookingId) {
  return paymentFromRow(db.prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(bookingId));
}

function markPaymentOpened(db, bookingId, method) {
  db.prepare(`
    UPDATE bookings SET payment_status = 'pending', payment_method = ?, updated_at = ?
    WHERE id = ? AND payment_status IN ('unpaid', 'failed')
  `).run(method || "mtn", nowISO(), bookingId);
}

function listPayments(db, limit) {
  return db.prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT ?").all(limit || 200).map(paymentFromRow);
}

function settlePayment(db, paymentId, outcome) {
  const payment = getPayment(db, paymentId);
  if (!payment) return null;
  if (payment.status === "successful") return { payment, booking: getBookingById(db, payment.bookingId) };
  const status = outcome === "failed" ? "failed" : "successful";
  const stamp = nowISO();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE payments SET status = ?, updated_at = ? WHERE id = ?").run(status, stamp, payment.id);
    const bookingRow = db.prepare("SELECT * FROM bookings WHERE id = ?").get(payment.bookingId);
    if (bookingRow) {
      if (status === "successful") {
        db.prepare("UPDATE bookings SET payment_status = 'paid', updated_at = ? WHERE id = ?").run(stamp, payment.bookingId);
      } else if (bookingRow.payment_status === "pending") {
        db.prepare("UPDATE bookings SET payment_status = 'failed', updated_at = ? WHERE id = ?").run(stamp, payment.bookingId);
      }
      logActivity(db, "Payment gateway", "Payment " + status + " for " + bookingRow.ref + " (" + payment.method + ", ZAR " + payment.amount + ")");
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { payment: getPayment(db, paymentId), booking: getBookingById(db, payment.bookingId) };
}

/* --------------------------------------------------------------------------
   Reviews
-------------------------------------------------------------------------- */
function displayName(name) {
  const parts = String(name || "Customer").trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return parts[0] + " " + parts[parts.length - 1].charAt(0).toUpperCase() + ".";
}

function reviewFromRow(row, includePrivate) {
  if (!row) return null;
  const review = {
    id: row.id,
    bookingId: row.booking_id,
    rating: row.rating,
    comment: row.comment,
    photos: readJSON(row.photos, []),
    reply: row.reply,
    repliedAt: row.replied_at,
    createdAt: row.created_at,
    author: includePrivate ? row.author_name : displayName(row.author_name)
  };
  if (includePrivate) {
    review.bookingRef = row.booking_ref || null;
    review.serviceName = row.service_name || null;
    review.bookingDate = row.scheduled_date || null;
  }
  return review;
}

function listPublicReviews(db, limit) {
  const rows = db.prepare(`
    SELECT r.* FROM reviews r ORDER BY r.created_at DESC LIMIT ?
  `).all(limit || 30);
  return rows.map((row) => reviewFromRow(row, false));
}

function listAdminReviews(db) {
  const rows = db.prepare(`
    SELECT r.*, b.ref AS booking_ref, b.service_name AS service_name, b.scheduled_date AS scheduled_date
    FROM reviews r JOIN bookings b ON b.id = r.booking_id
    ORDER BY r.created_at DESC
  `).all();
  return rows.map((row) => reviewFromRow(row, true));
}

function reviewStats(db) {
  const row = db.prepare("SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average FROM reviews").get();
  const distribution = [0, 0, 0, 0, 0];
  db.prepare("SELECT rating, COUNT(*) AS count FROM reviews GROUP BY rating").all()
    .forEach((entry) => { distribution[entry.rating - 1] = entry.count; });
  return {
    count: row.count,
    average: Math.round(Number(row.average) * 10) / 10,
    distribution: distribution
  };
}

function createReview(db, payload) {
  const rating = Math.floor(Number(payload.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) throw badRequest("Choose a star rating from 1 to 5.");
  const comment = String(payload.comment || "").trim();
  if (comment.length > 500) throw badRequest("Comments are limited to 500 characters.");
  const photos = Array.isArray(payload.photos) ? payload.photos.slice(0, 2) : [];

  let booking;
  if (payload.token) {
    const row = db.prepare("SELECT id FROM bookings WHERE review_token = ?").get(String(payload.token || ""));
    if (!row) throw badRequest("This review link is not valid.");
    booking = getBookingById(db, row.id);
  } else if (payload.ref) {
    booking = getBookingByRef(db, payload.ref);
  } else {
    throw badRequest("This review link is missing a booking reference.");
  }
  if (!booking) throw badRequest("We could not find that booking.");
  if (booking.status !== "completed") throw badRequest("Reviews open once the job is marked completed.");
  if (booking.review) throw badRequest("A review has already been submitted for this booking.");
  if (payload.userId && booking.userId && payload.userId !== booking.userId && payload.byAdmin !== true) {
    throw badRequest("This booking belongs to a different account.");
  }
  if (!payload.token && !payload.userId && payload.byAdmin !== true) {
    throw badRequest("Open the review link from your message to leave a review.");
  }

  const result = db.prepare(`
    INSERT INTO reviews (booking_id, user_id, author_name, rating, comment, photos, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(booking.id, payload.userId || booking.userId, booking.customerName, rating, comment || null, JSON.stringify(photos), nowISO());
  logActivity(db, displayName(booking.customerName), "Left a " + rating + "-star review for " + booking.ref);
  return reviewFromRow(db.prepare("SELECT * FROM reviews WHERE id = ?").get(Number(result.lastInsertRowid)), false);
}

function reviewByToken(db, token) {
  const row = db.prepare("SELECT * FROM bookings WHERE review_token = ?").get(String(token || ""));
  if (!row) return null;
  const booking = getBookingById(db, row.id);
  return {
    ref: booking.ref,
    serviceName: booking.serviceName,
    date: booking.date,
    time: booking.time,
    status: booking.status,
    customerName: displayName(booking.customerName),
    review: booking.review
  };
}

function replyToReview(db, id, reply) {
  const text = String(reply || "").trim();
  if (text.length > 1000) throw badRequest("Keep replies under 1,000 characters.");
  const row = db.prepare("SELECT * FROM reviews WHERE id = ?").get(id);
  if (!row) return null;
  db.prepare("UPDATE reviews SET reply = ?, replied_at = ? WHERE id = ?").run(text || null, text ? nowISO() : null, id);
  return reviewFromRow(db.prepare("SELECT * FROM reviews WHERE id = ?").get(id), true);
}

/* --------------------------------------------------------------------------
   Notifications, activity, finance
-------------------------------------------------------------------------- */
function addNotification(db, payload) {
  const result = db.prepare(`
    INSERT INTO notifications (created_at, channel, recipient, subject, body, status, reference, link)
    VALUES (?, ?, ?, ?, ?, 'queued', ?, ?)
  `).run(nowISO(), payload.channel, payload.recipient, payload.subject || null, payload.body, payload.reference || null, payload.link || null);
  return Number(result.lastInsertRowid);
}

function listNotifications(db, limit) {
  return db.prepare("SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?").all(limit || 80).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    channel: row.channel,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    status: row.status,
    reference: row.reference,
    link: row.link
  }));
}

function markNotification(db, id, status) {
  if (["queued", "sent", "failed"].indexOf(status) === -1) return null;
  const result = db.prepare("UPDATE notifications SET status = ? WHERE id = ?").run(status, id);
  if (!result.changes) return null;
  return listNotifications(db, 500).filter((item) => item.id === Number(id))[0] || null;
}

function logActivity(db, userName, text) {
  db.prepare("INSERT INTO activity (created_at, user_name, text) VALUES (?, ?, ?)").run(nowISO(), userName || "System", text);
}

function listActivity(db, limit) {
  return db.prepare("SELECT * FROM activity ORDER BY created_at DESC, id DESC LIMIT ?").all(limit || 40).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    user: row.user_name || "System",
    text: row.text
  }));
}

function financeReport(db) {
  const bookings = db.prepare("SELECT * FROM bookings").all().map(bookingFromRow);
  const payments = db.prepare("SELECT * FROM payments WHERE status = 'successful' ORDER BY created_at DESC").all().map(paymentFromRow);
  const byBooking = {};
  bookings.forEach((booking) => { byBooking[booking.id] = booking; });

  const today = dateKey();
  const weekStart = dateKey(shiftDays(-6));
  const monthStart = dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  let paidToday = 0;
  let paidWeek = 0;
  let paidMonth = 0;
  let paidAll = 0;
  const daily = {};
  for (let i = 6; i >= 0; i -= 1) daily[dateKey(shiftDays(-i))] = 0;

  payments.forEach((payment) => {
    const booking = byBooking[payment.bookingId];
    const key = dateKey(new Date(payment.createdAt));
    paidAll += payment.amount;
    if (daily[key] != null) daily[key] += payment.amount;
    if (key === today) paidToday += payment.amount;
    if (key >= weekStart) paidWeek += payment.amount;
    if (key >= monthStart) paidMonth += payment.amount;
    if (booking) payment.bookingRef = booking.ref;
    if (booking) payment.customerName = booking.customerName;
    if (booking) payment.serviceName = booking.serviceName;
  });

  const pending = bookings.filter((booking) => (
    booking.paymentStatus !== "paid" && booking.paymentStatus !== "quote" && booking.paymentStatus !== "refunded" &&
    ["pending", "accepted", "in_progress"].indexOf(booking.status) !== -1 && booking.amount > 0
  ));
  const quotes = bookings.filter((booking) => booking.paymentStatus === "quote" && ["pending", "accepted", "in_progress"].indexOf(booking.status) !== -1);

  const paidBookings = bookings.filter((booking) => booking.paymentStatus === "paid");
  return {
    paidToday,
    paidWeek,
    paidMonth,
    paidAll,
    averageTicket: paidBookings.length ? Math.round(paidBookings.reduce((sum, booking) => sum + booking.amount, 0) / paidBookings.length) : 0,
    pendingAmount: pending.reduce((sum, booking) => sum + booking.amount, 0),
    pending: pending.map((booking) => ({
      ref: booking.ref, customerName: booking.customerName, serviceName: booking.serviceName,
      date: booking.date, amount: booking.amount, paymentStatus: booking.paymentStatus, status: booking.status
    })),
    quotes,
    daily: Object.keys(daily).map((key) => ({ date: key, total: daily[key] })),
    payments: payments.slice(0, 25)
  };
}

function overview(db) {
  const today = dateKey();
  const weekEnd = dateKey(shiftDays(7));
  const counts = { pending: 0, accepted: 0, in_progress: 0, completed: 0, declined: 0, cancelled: 0 };
  db.prepare("SELECT status, COUNT(*) AS count FROM bookings GROUP BY status").all()
    .forEach((row) => { counts[row.status] = row.count; });
  const todayBookings = listBookings(db, { from: today, to: today, limit: 100 })
    .sort((a, b) => a.time.localeCompare(b.time));
  const upcoming = listBookings(db, { from: today, to: weekEnd, limit: 100 })
    .filter((booking) => ["pending", "accepted", "in_progress"].indexOf(booking.status) !== -1)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const stats = reviewStats(db);
  const finance = financeReport(db);
  const queued = db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE status = 'queued'").get().count;
  return {
    counts,
    todayBookings,
    upcoming,
    rating: stats,
    paidWeek: finance.paidWeek,
    pendingAmount: finance.pendingAmount,
    queuedNotifications: queued,
    customerCount: db.prepare("SELECT COUNT(*) AS count FROM bookings GROUP BY phone_key").all().length
  };
}

/* --------------------------------------------------------------------------
   Demo content (clearly labelled in the README; removed when real data is added)
-------------------------------------------------------------------------- */
function seedDemo(db) {
  if (db.prepare("SELECT value FROM settings WHERE key = 'demoSeeded'").get()) return;
  const existing = db.prepare("SELECT COUNT(*) AS count FROM bookings").get().count;
  if (existing) { saveSetting(db, "demoSeeded", "1"); return; }

  const demo = [
    {
      ref: "BC-DEMO1", name: "Sarah Namusoke", phone: "0772345678", service: "leak-repairs", serviceName: "Fixing leaks",
      amount: 450, days: -16, time: "09:00", rating: 5, photo: false, method: "mtn",
      comment: "Benson arrived exactly when he said he would and fixed a stubborn kitchen leak in under an hour. Clean, polite and very fair on price.",
      reply: "Thank you Sarah — glad the kitchen is dry again. Call any time."
    },
    {
      ref: "BC-DEMO2", name: "Moses Kato", phone: "0751234567", service: "carpentry", serviceName: "Carpentry",
      amount: 400, days: -9, time: "14:00", rating: 5, photo: false, method: "airtel",
      comment: "Two doors that had been sticking for months were sorted in one visit. He brought all the right tools and left the place tidy.",
      reply: "Appreciate the kind words, Moses. Enjoy the smooth doors!"
    },
    {
      ref: "BC-DEMO3", name: "Grace Auma", phone: "0709876543", service: "general-maintenance", serviceName: "General maintenance",
      amount: 350, days: -4, time: "11:00", rating: 4, photo: false, method: "airtel",
      comment: "Handled a long list of small jobs around the house — shelves, a loose tap and a broken lock. Good value for the call-out fee.",
      reply: null
    }
  ];
  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      ref, service_id, service_name, customer_name, phone, phone_key, email, address, lat, lng, notes,
      scheduled_date, scheduled_time, status, payment_status, amount, payment_method, review_token,
      created_at, updated_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', 'paid', ?, ?, ?, ?, ?, ?)
  `);
  const insertPayment = db.prepare(`
    INSERT INTO payments (id, booking_id, provider, method, phone, amount, status, provider_ref, created_at, updated_at)
    VALUES (?, ?, 'demo', ?, ?, ?, 'successful', ?, ?, ?)
  `);
  const insertReview = db.prepare(`
    INSERT INTO reviews (booking_id, author_name, rating, comment, photos, reply, replied_at, created_at)
    VALUES (?, ?, ?, ?, '[]', ?, ?, ?)
  `);

  demo.forEach((item) => {
    const scheduled = shiftDays(item.days);
    const stamp = scheduled.toISOString();
    const reviewToken = crypto.randomBytes(20).toString("hex");
    const result = insertBooking.run(
      item.ref, item.service, item.serviceName, item.name, item.phone, phoneKey(item.phone),
      item.name.toLowerCase().replace(/[^a-z]/g, ".") + "@example.com", "Knysna", -34.0351, 23.0465, "Demo booking",
      dateKey(scheduled), item.time, item.amount, item.method, reviewToken,
      stamp, stamp, stamp
    );
    const bookingId = Number(result.lastInsertRowid);
    insertPayment.run(
      "pay_demo_" + item.ref.toLowerCase(), bookingId,
      item.method, item.phone, item.amount,
      "demo-" + item.ref, stamp, stamp
    );
    insertReview.run(
      bookingId, item.name, item.rating, item.comment,
      item.reply, item.reply ? stamp : null, shiftDays(1, scheduled).toISOString()
    );
  });

  const tomorrow = shiftDays(1);
  const stamp = nowISO();
  const pending = insertBooking;
  pending.run(
    "BC-DEMO4", "leak-repairs", "Fixing leaks", "Peter Okello", "0782111222", phoneKey("0782111222"),
    "peter@example.com", "Knysna Heights, Knysna", -34.0480, 23.0580, "Bathroom sink is leaking under the cabinet.",
    dateKey(tomorrow), "10:00", 450, "mtn", crypto.randomBytes(20).toString("hex"),
    stamp, stamp, null
  );
  const pendingId = Number(db.prepare("SELECT id FROM bookings WHERE ref = 'BC-DEMO4'").get().id);
  db.prepare("UPDATE bookings SET status = 'pending', payment_status = 'paid', completed_at = NULL WHERE id = ?").run(pendingId);
  insertPayment.run(
    "pay_demo_bc-demo4", pendingId, "mtn", "0782111222", 450, "demo-BC-DEMO4", stamp, stamp
  );

  logActivity(db, "System", "Demo bookings and reviews loaded");
  saveSetting(db, "demoSeeded", "1");
}

module.exports = {
  ROOT,
  DATA_DIR,
  DB_PATH,
  BRAND,
  BOOKING_STATUSES,
  PAYMENT_STATUSES,
  TRANSITIONS,
  openDatabase,
  nowISO,
  dateKey,
  phoneKey,
  openSettings: getSettings,
  getSettings,
  saveSetting,
  listServices,
  getService,
  createService,
  updateService,
  deleteService,
  listPortfolio,
  getPortfolioItem,
  createPortfolioItem,
  updatePortfolioItem,
  deletePortfolioItem,
  countOwners,
  getUserByEmail,
  getUserByPhone,
  getUserByIdentifier,
  getUserById: (db, id) => userFromRow(db.prepare("SELECT * FROM users WHERE id = ?").get(id)),
  createUser,
  updateUserProfile,
  updatePassword,
  publicUser,
  createBooking,
  getBookingByRef,
  getBookingById,
  listBookings,
  listUserBookings,
  updateBooking,
  createPaymentRow,
  getPayment,
  getLatestPayment,
  markPaymentOpened,
  listPayments,
  settlePayment,
  listPublicReviews,
  listAdminReviews,
  reviewStats,
  createReview,
  reviewByToken,
  replyToReview,
  addNotification,
  listNotifications,
  markNotification,
  logActivity,
  listActivity,
  financeReport,
  overview
};
