/* Bennie Cruzz Handyman Services — application server
   - Serves the customer website and the owner's admin portal
   - JSON API backed by SQLite (data/bennie.db)
   - Zero external dependencies. Start with: node server.js */

"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const dbModule = require("./server/database");
const auth = require("./server/auth");
const storage = require("./server/storage");
const payments = require("./server/payments");
const notify = require("./server/notify");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4180;
const HOST = process.env.HOST || "127.0.0.1";
const DEFAULT_BODY = 1024 * 1024;
const PHOTO_BODY = 16 * 1024 * 1024;
const STARTED_AT = new Date();

const db = dbModule.openDatabase();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8"
};

const BLOCKED_TOP = new Set(["data", "server", "db", "node_modules", ".git", ".vscode"]);
const BLOCKED_FILES = new Set(["server.js", "package.json", "package-lock.json", "README.md", ".gitignore"]);

/* --------------------------------------------------------------------------
   Responses and request helpers
-------------------------------------------------------------------------- */
function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
}

function sendJSON(res, status, data, headers) {
  const body = JSON.stringify(data);
  securityHeaders(res);
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  }, headers || {}));
  res.end(body);
}

function sendError(res, status, message) {
  sendJSON(res, status, { error: message });
}

function sendText(res, status, text) {
  securityHeaders(res);
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(text);
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const max = limit || DEFAULT_BODY;
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(Object.assign(new Error("That upload is too large. Please use smaller photos."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) { resolve({}); return; }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(badRequest("Request body must be valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function requireUser(req, res) {
  const user = auth.userFromRequest(db, req);
  if (!user) {
    sendError(res, 401, "Please sign in to continue.");
    return null;
  }
  return user;
}

function requireOwner(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (user.role !== "owner") {
    sendError(res, 403, "That area is for the business owner only.");
    return null;
  }
  return user;
}

function publicBase(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, "");
  const proto = req.headers["x-forwarded-proto"] || "http";
  return proto + "://" + (req.headers.host || "127.0.0.1:" + PORT);
}

function emailValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

function cleanIcon(value) {
  const icon = String(value || "tools");
  return /^[a-z0-9-]{2,24}$/.test(icon) ? icon : "tools";
}

/* Basic in-memory throttling for public write routes. */
const buckets = new Map();
function throttled(req, bucket, limit, windowMs) {
  const ip = req.socket.remoteAddress || "local";
  const key = ip + "|" + bucket;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets) {
    if (entry.reset < now) buckets.delete(key);
  }
}, 60000).unref();

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function toCSV(rows) {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function download(res, type, filename, body) {
  securityHeaders(res);
  res.writeHead(200, {
    "Content-Type": type + "; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Content-Disposition": 'attachment; filename="' + filename + '"',
    "Cache-Control": "no-store"
  });
  res.end(body);
}

/* --------------------------------------------------------------------------
   Notifications raised by booking and payment events
-------------------------------------------------------------------------- */
function notifyPayment(db, booking, payment, baseUrl) {
  if (!booking || !payment || payment.status !== "successful") return;
  notify.paymentReceived(db, booking, payment, baseUrl);
}

/* --------------------------------------------------------------------------
   API
-------------------------------------------------------------------------- */
async function handleApi(req, res, parsed) {
  const method = req.method;
  const pathname = parsed.pathname;
  const baseUrl = publicBase(req);

  /* Health ---------------------------------------------------------------- */
  if (method === "GET" && pathname === "/api/health") {
    sendJSON(res, 200, {
      ok: true,
      service: "bennie-cruzz",
      payments: payments.MODE,
      uptimeSeconds: Math.round((Date.now() - STARTED_AT.getTime()) / 1000)
    });
    return;
  }

  /* Public catalogue ------------------------------------------------------ */
  if (method === "GET" && pathname === "/api/catalog") {
    const settings = dbModule.getSettings(db);
    sendJSON(res, 200, {
      brand: dbModule.BRAND,
      services: dbModule.listServices(db),
      portfolio: dbModule.listPortfolio(db),
      reviews: dbModule.listPublicReviews(db, 24),
      stats: dbModule.reviewStats(db),
      settings: {
        ownerPhone: settings.ownerPhone,
        ownerPhone2: settings.ownerPhone2,
        ownerEmail: settings.ownerEmail
      },
      paymentsMode: payments.isMock ? "mock" : "flutterwave",
      today: dbModule.dateKey()
    });
    return;
  }

  /* Auth status ----------------------------------------------------------- */
  if (method === "GET" && pathname === "/api/auth/status") {
    sendJSON(res, 200, {
      hasOwner: dbModule.countOwners(db) > 0,
      user: auth.userFromRequest(db, req)
    });
    return;
  }

  /* Customer registration ------------------------------------------------ */
  if (method === "POST" && pathname === "/api/auth/register") {
    if (throttled(req, "register", 12, 10 * 60 * 1000)) { sendError(res, 429, "Too many attempts. Try again later."); return; }
    const body = await readBody(req);
    const password = String(body.password || "");
    if (password.length < 8) { sendError(res, 400, "Use at least 8 characters for your password."); return; }
    const passwordHash = await auth.hashPassword(password);
    const user = dbModule.createUser(db, {
      name: body.name,
      email: body.email,
      phone: body.phone,
      address: body.address,
      lat: body.lat,
      lng: body.lng,
      passwordHash: passwordHash,
      role: "customer"
    });
    const token = auth.createSession(db, user.id);
    auth.setSessionCookie(res, token);
    dbModule.logActivity(db, user.name, "Customer account created");
    sendJSON(res, 201, { user: dbModule.publicUser(user) });
    return;
  }

  /* Owner first-run setup ------------------------------------------------- */
  if (method === "POST" && pathname === "/api/auth/owner") {
    if (throttled(req, "owner", 8, 10 * 60 * 1000)) { sendError(res, 429, "Too many attempts. Try again later."); return; }
    if (dbModule.countOwners(db) > 0) {
      sendError(res, 409, "An owner account already exists. Please sign in instead.");
      return;
    }
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (name.length < 2) { sendError(res, 400, "Please enter the owner's full name."); return; }
    if (!emailValid(email)) { sendError(res, 400, "Please enter a valid email address."); return; }
    if (password.length < 8) { sendError(res, 400, "Use at least 8 characters for your password."); return; }
    const passwordHash = await auth.hashPassword(password);
    const user = dbModule.createUser(db, { name, email, passwordHash, role: "owner" });
    const token = auth.createSession(db, user.id);
    auth.setSessionCookie(res, token);
    dbModule.logActivity(db, name, "Owner account created");
    sendJSON(res, 201, { user: dbModule.publicUser(user) });
    return;
  }

  /* Sign in --------------------------------------------------------------- */
  if (method === "POST" && pathname === "/api/auth/login") {
    if (throttled(req, "login", 20, 10 * 60 * 1000)) { sendError(res, 429, "Too many attempts. Try again later."); return; }
    const body = await readBody(req);
    const identifier = String(body.identifier || "").trim();
    const password = String(body.password || "");
    const user = dbModule.getUserByIdentifier(db, identifier);
    const row = user ? db.prepare("SELECT * FROM users WHERE id = ?").get(user.id) : null;
    const ok = row ? await auth.verifyPassword(password, row.password_hash) : false;
    if (!ok) { sendError(res, 401, "Those details do not match an account."); return; }
    const token = auth.createSession(db, row.id);
    auth.setSessionCookie(res, token);
    dbModule.logActivity(db, row.name, "Signed in");
    sendJSON(res, 200, { user: dbModule.publicUser(user) });
    return;
  }

  /* Sign out -------------------------------------------------------------- */
  if (method === "POST" && pathname === "/api/auth/logout") {
    const token = auth.sessionToken(req);
    const user = auth.userFromRequest(db, req);
    auth.destroySession(db, token);
    auth.clearSessionCookie(res);
    if (user) dbModule.logActivity(db, user.name, "Signed out");
    sendJSON(res, 200, { ok: true });
    return;
  }

  /* Profile --------------------------------------------------------------- */
  if (method === "PATCH" && pathname === "/api/auth/profile") {
    const user = requireUser(req, res);
    if (!user) return;
    const body = await readBody(req);
    const updated = dbModule.updateUserProfile(db, user.id, body);
    dbModule.logActivity(db, updated.name, "Updated profile details");
    sendJSON(res, 200, { user: dbModule.publicUser(updated) });
    return;
  }

  if (method === "POST" && pathname === "/api/auth/password") {
    const user = requireUser(req, res);
    if (!user) return;
    const body = await readBody(req);
    const next = String(body.next || "");
    if (next.length < 8) { sendError(res, 400, "Use at least 8 characters for the new password."); return; }
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    const ok = row ? await auth.verifyPassword(String(body.current || ""), row.password_hash) : false;
    if (!ok) { sendError(res, 400, "Your current password does not match."); return; }
    dbModule.updatePassword(db, user.id, await auth.hashPassword(next));
    dbModule.logActivity(db, user.name, "Changed password");
    sendJSON(res, 200, { ok: true });
    return;
  }

  /* Create booking -------------------------------------------------------- */
  if (method === "POST" && pathname === "/api/bookings") {
    if (throttled(req, "bookings", 20, 10 * 60 * 1000)) { sendError(res, 429, "Too many booking attempts. Try again later."); return; }
    const body = await readBody(req, PHOTO_BODY);
    let user = auth.userFromRequest(db, req);
    let accountCreated = false;

    /* Optional inline account creation for first-time customers. */
    if (!user && body.password && String(body.password).length >= 8) {
      try {
        const hash = await auth.hashPassword(String(body.password));
        const created = dbModule.createUser(db, {
          name: body.name,
          email: body.email,
          phone: body.phone,
          address: body.address,
          lat: body.lat,
          lng: body.lng,
          passwordHash: hash,
          role: "customer"
        });
        auth.setSessionCookie(res, auth.createSession(db, created.id));
        user = dbModule.publicUser(created);
        accountCreated = true;
        dbModule.logActivity(db, created.name, "Customer account created while booking");
      } catch (err) {
        /* Existing account or incomplete sign-up details: continue as guest. */
        if (err.status && err.status !== 409) throw err;
      }
    }

    const photos = storage.savePhotos(body.photos, "bookings", 3);
    const booking = dbModule.createBooking(db, Object.assign({}, body, {
      userId: user ? user.id : null,
      photos: photos
    }));

    let payment = null;
    let paymentError = null;
    if (booking.paymentStatus !== "quote" && booking.amount > 0) {
      try {
        payment = await payments.createPayment(db, booking, String(body.paymentMethod || ""), String(body.paymentPhone || "").replace(/[^0-9]/g, ""), baseUrl);
        if (payment) dbModule.markPaymentOpened(db, booking.id, payment.method);
      } catch (err) {
        paymentError = err.message;
        if (!err.status || err.status >= 500) console.error("[bennie] payment", err);
      }
    }

    const fresh = dbModule.getBookingByRef(db, booking.ref);
    notify.ownerNewBooking(db, fresh, baseUrl);
    notify.bookingReceived(db, fresh, baseUrl);
    if (payment && payment.status === "successful") notifyPayment(db, fresh, payment, baseUrl);

    sendJSON(res, 201, {
      booking: fresh,
      payment: payment,
      paymentMode: payments.isMock ? "mock" : "flutterwave",
      paymentError: paymentError,
      accountCreated: accountCreated,
      signedIn: !!user
    });
    return;
  }

  /* Retry payment --------------------------------------------------------- */
  const payMatch = pathname.match(/^\/api\/bookings\/([^/]+)\/pay$/);
  if (payMatch && method === "POST") {
    if (throttled(req, "pay", 30, 10 * 60 * 1000)) { sendError(res, 429, "Too many payment attempts. Try again later."); return; }
    const body = await readBody(req);
    const booking = dbModule.getBookingByRef(db, decodeURIComponent(payMatch[1]));
    if (!booking) { sendError(res, 404, "That booking could not be found."); return; }
    if (booking.paymentStatus === "paid") { sendError(res, 409, "This booking is already paid."); return; }
    if (booking.paymentStatus === "quote") { sendError(res, 409, "This service is quoted on site, so there is nothing to pay yet."); return; }
    if (["declined", "cancelled"].indexOf(booking.status) !== -1) { sendError(res, 409, "This booking is no longer active."); return; }
    const payment = await payments.createPayment(db, booking, String(body.paymentMethod || ""), String(body.paymentPhone || "").replace(/[^0-9]/g, ""), baseUrl);
    if (!payment) { sendError(res, 400, "Payment could not be started."); return; }
    dbModule.markPaymentOpened(db, booking.id, payment.method);
    sendJSON(res, 201, { payment: payment, paymentMode: payments.isMock ? "mock" : "flutterwave" });
    return;
  }

  /* Track a booking ------------------------------------------------------- */
  const bookingMatch = pathname.match(/^\/api\/bookings\/([^/]+)$/);
  if (bookingMatch && method === "GET") {
    const booking = dbModule.getBookingByRef(db, decodeURIComponent(bookingMatch[1]));
    if (!booking) { sendError(res, 404, "No booking matches that reference."); return; }
    sendJSON(res, 200, {
      booking: {
        ref: booking.ref,
        serviceName: booking.serviceName,
        customerName: booking.customerName,
        address: booking.address,
        lat: booking.lat,
        lng: booking.lng,
        date: booking.date,
        time: booking.time,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        amount: booking.amount,
        paymentMethod: booking.paymentMethod,
        notes: booking.notes,
        createdAt: booking.createdAt,
        completedAt: booking.completedAt,
        payment: booking.payment ? {
          id: booking.payment.id, method: booking.payment.method, status: booking.payment.status,
          amount: booking.payment.amount, reference: booking.payment.providerRef, paidAt: booking.payment.updatedAt
        } : null,
        canReview: booking.status === "completed" && !booking.review,
        hasReview: !!booking.review,
        reviewToken: booking.status === "completed" && !booking.review ? booking.reviewToken : null,
        review: booking.review ? {
          rating: booking.review.rating,
          comment: booking.review.comment,
          reply: booking.review.reply,
          createdAt: booking.review.createdAt
        } : null,
        photos: booking.photos.map((file) => file.split("/").pop())
      }
    });
    return;
  }

  /* Payment status polling ------------------------------------------------ */
  const statusMatch = pathname.match(/^\/api\/payments\/([^/]+)\/status$/);
  if (statusMatch && method === "GET") {
    const payment = dbModule.getPayment(db, decodeURIComponent(statusMatch[1]));
    if (!payment) { sendError(res, 404, "Payment not found."); return; }
    const booking = dbModule.getBookingById(db, payment.bookingId);
    sendJSON(res, 200, {
      payment: { id: payment.id, status: payment.status, method: payment.method, amount: payment.amount },
      booking: booking ? { ref: booking.ref, status: booking.status, paymentStatus: booking.paymentStatus } : null
    });
    return;
  }

  /* Demo approval (mock provider only) ----------------------------------- */
  const approveMatch = pathname.match(/^\/api\/payments\/mock\/([^/]+)\/approve$/);
  if (approveMatch && method === "POST") {
    const result = payments.mockApprove(db, decodeURIComponent(approveMatch[1]));
    const booking = result.booking;
    notifyPayment(db, booking, result.payment, baseUrl);
    sendJSON(res, 200, {
      payment: result.payment,
      booking: booking ? { ref: booking.ref, status: booking.status, paymentStatus: booking.paymentStatus } : null
    });
    return;
  }

  /* Payment provider webhook --------------------------------------------- */
  if (method === "POST" && pathname === "/api/payments/webhook") {
    const raw = await readBody(req, PHOTO_BODY);
    if (!payments.verifyWebhook(req, raw)) {
      sendError(res, 401, "Invalid webhook signature.");
      return;
    }
    const result = payments.handleWebhook(db, raw);
    if (!result) { sendJSON(res, 200, { ok: true, ignored: true }); return; }
    if (result.payment && result.payment.status === "successful") {
      notifyPayment(db, result.booking, result.payment, baseUrl);
    }
    sendJSON(res, 200, { ok: true });
    return;
  }

  /* Uploaded photos ------------------------------------------------------- */
  const uploadMatch = pathname.match(/^\/api\/uploads\/(bookings|reviews|portfolio)\/([^/]+)$/);
  if (uploadMatch && method === "GET") {
    const kind = uploadMatch[1];
    if (kind === "bookings") {
      const owner = requireOwner(req, res);
      if (!owner) return;
    }
    const photo = storage.readPhoto(kind, decodeURIComponent(uploadMatch[2]));
    if (!photo) { sendText(res, 404, "Not found."); return; }
    securityHeaders(res);
    res.writeHead(200, {
      "Content-Type": photo.type,
      "Cache-Control": kind === "bookings" ? "private, max-age=3600" : "public, max-age=86400"
    });
    fs.createReadStream(photo.path).pipe(res);
    return;
  }

  /* Review links ---------------------------------------------------------- */
  const reviewLinkMatch = pathname.match(/^\/api\/review\/([^/]+)$/);
  if (reviewLinkMatch && method === "GET") {
    const info = dbModule.reviewByToken(db, decodeURIComponent(reviewLinkMatch[1]));
    if (!info) { sendError(res, 404, "This review link is not valid."); return; }
    sendJSON(res, 200, info);
    return;
  }

  if (method === "POST" && pathname === "/api/reviews") {
    if (throttled(req, "reviews", 20, 10 * 60 * 1000)) { sendError(res, 429, "Too many reviews. Try again later."); return; }
    const body = await readBody(req, 8 * 1024 * 1024);
    const user = auth.userFromRequest(db, req);
    const photos = storage.savePhotos(body.photos, "reviews", 2);
    const review = dbModule.createReview(db, {
      token: body.token,
      ref: body.ref,
      rating: body.rating,
      comment: body.comment,
      photos: photos,
      userId: user ? user.id : null
    });
    sendJSON(res, 201, { review: review });
    return;
  }

  /* Customer account ------------------------------------------------------ */
  if (method === "GET" && pathname === "/api/my/bookings") {
    const user = requireUser(req, res);
    if (!user) return;
    const bookings = dbModule.listUserBookings(db, user.id);
    sendJSON(res, 200, { bookings: bookings });
    return;
  }

  /* ----------------------------------------------------------------------
     Owner-only endpoints
  ---------------------------------------------------------------------- */
  if (pathname.startsWith("/api/admin/")) {
    const owner = requireOwner(req, res);
    if (!owner) return;

    if (method === "GET" && pathname === "/api/admin/overview") {
      sendJSON(res, 200, { overview: dbModule.overview(db) });
      return;
    }

    if (method === "GET" && pathname === "/api/admin/bookings") {
      const bookings = dbModule.listBookings(db, {
        status: parsed.searchParams.get("status") || "all",
        from: parsed.searchParams.get("from") || null,
        to: parsed.searchParams.get("to") || null,
        q: parsed.searchParams.get("q") || null
      });
      sendJSON(res, 200, { bookings: bookings });
      return;
    }

    const adminBookingMatch = pathname.match(/^\/api\/admin\/bookings\/([^/]+)$/);
    if (adminBookingMatch && method === "GET") {
      const booking = dbModule.getBookingByRef(db, decodeURIComponent(adminBookingMatch[1]));
      if (!booking) { sendError(res, 404, "That booking could not be found."); return; }
      sendJSON(res, 200, { booking: booking });
      return;
    }
    if (adminBookingMatch && method === "PATCH") {
      const body = await readBody(req);
      const ref = decodeURIComponent(adminBookingMatch[1]);
      const before = dbModule.getBookingByRef(db, ref);
      if (!before) { sendError(res, 404, "That booking could not be found."); return; }
      const booking = dbModule.updateBooking(db, ref, {
        status: body.status,
        date: body.date,
        time: body.time,
        ownerNote: body.ownerNote
      });
      if (!booking) { sendError(res, 404, "That booking could not be found."); return; }

      const changes = [];
      if (booking.status !== before.status) {
        changes.push("moved " + ref + " to " + booking.status);
        notify.statusChanged(db, booking, baseUrl);
      }
      if (booking.date !== before.date || booking.time !== before.time) {
        changes.push("rescheduled " + ref);
        notify.bookingRescheduled(db, booking, before, baseUrl);
      }
      if (body.ownerNote != null && booking.ownerNote !== before.ownerNote) changes.push("updated the note on " + ref);
      if (changes.length) dbModule.logActivity(db, owner.name, changes.join(", "));
      sendJSON(res, 200, { booking: booking });
      return;
    }

    /* Services ----------------------------------------------------------- */
    if (method === "GET" && pathname === "/api/admin/services") {
      sendJSON(res, 200, { services: dbModule.listServices(db, { includeInactive: true }) });
      return;
    }
    if (method === "POST" && pathname === "/api/admin/services") {
      const body = await readBody(req);
      const service = dbModule.createService(db, {
        name: body.name, description: body.description, baseRate: body.baseRate,
        requiresQuote: body.requiresQuote, icon: cleanIcon(body.icon)
      });
      dbModule.logActivity(db, owner.name, "Added service " + service.name);
      sendJSON(res, 201, { service: service });
      return;
    }
    const serviceMatch = pathname.match(/^\/api\/admin\/services\/([^/]+)$/);
    if (serviceMatch && method === "PATCH") {
      const body = await readBody(req);
      const id = decodeURIComponent(serviceMatch[1]);
      const service = dbModule.updateService(db, id, {
        name: body.name, description: body.description, baseRate: body.baseRate,
        requiresQuote: body.requiresQuote, active: body.active, icon: body.icon == null ? undefined : cleanIcon(body.icon),
        sortOrder: body.sortOrder
      });
      if (!service) { sendError(res, 404, "That service could not be found."); return; }
      dbModule.logActivity(db, owner.name, "Updated service " + service.name);
      sendJSON(res, 200, { service: service });
      return;
    }
    if (serviceMatch && method === "DELETE") {
      const service = dbModule.deleteService(db, decodeURIComponent(serviceMatch[1]));
      if (!service) { sendError(res, 404, "That service could not be found."); return; }
      dbModule.logActivity(db, owner.name, "Removed service " + service.name);
      sendJSON(res, 200, { ok: true });
      return;
    }

    /* Previous work gallery --------------------------------------------- */
    if (method === "GET" && pathname === "/api/admin/portfolio") {
      sendJSON(res, 200, { portfolio: dbModule.listPortfolio(db, { includeInactive: true }) });
      return;
    }
    if (method === "POST" && pathname === "/api/admin/portfolio") {
      const body = await readBody(req, PHOTO_BODY);
      const items = dbModule.listPortfolio(db, { includeInactive: true });
      if (items.length >= 60) { sendError(res, 400, "The gallery is full. Remove a photo before adding another."); return; }
      const stored = storage.savePhoto(body.photo, "portfolio");
      const item = dbModule.createPortfolioItem(db, { filename: stored, caption: body.caption });
      dbModule.logActivity(db, owner.name, "Added a previous-work photo");
      sendJSON(res, 201, { item: item });
      return;
    }
    const portfolioMatch = pathname.match(/^\/api\/admin\/portfolio\/(\d+)$/);
    if (portfolioMatch && method === "PATCH") {
      const body = await readBody(req);
      const item = dbModule.updatePortfolioItem(db, Number(portfolioMatch[1]), {
        caption: body.caption, active: body.active, sortOrder: body.sortOrder
      });
      if (!item) { sendError(res, 404, "That gallery photo could not be found."); return; }
      dbModule.logActivity(db, owner.name, "Updated a previous-work photo");
      sendJSON(res, 200, { item: item });
      return;
    }
    if (portfolioMatch && method === "DELETE") {
      const item = dbModule.deletePortfolioItem(db, Number(portfolioMatch[1]));
      if (!item) { sendError(res, 404, "That gallery photo could not be found."); return; }
      storage.deletePhoto("portfolio", item.filename);
      dbModule.logActivity(db, owner.name, "Removed a previous-work photo");
      sendJSON(res, 200, { ok: true });
      return;
    }

    /* Reviews ------------------------------------------------------------ */
    if (method === "GET" && pathname === "/api/admin/reviews") {
      sendJSON(res, 200, { reviews: dbModule.listAdminReviews(db), stats: dbModule.reviewStats(db) });
      return;
    }
    const adminReviewMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
    if (adminReviewMatch && method === "PATCH") {
      const body = await readBody(req);
      const review = dbModule.replyToReview(db, Number(adminReviewMatch[1]), body.reply);
      if (!review) { sendError(res, 404, "That review could not be found."); return; }
      dbModule.logActivity(db, owner.name, review.reply ? "Replied to a review from " + review.author : "Cleared a review reply");
      sendJSON(res, 200, { review: review });
      return;
    }

    /* Finance, notifications, activity ---------------------------------- */
    if (method === "GET" && pathname === "/api/admin/finance") {
      sendJSON(res, 200, { finance: dbModule.financeReport(db) });
      return;
    }
    if (method === "GET" && pathname === "/api/admin/notifications") {
      sendJSON(res, 200, { notifications: dbModule.listNotifications(db, 120) });
      return;
    }
    const notificationMatch = pathname.match(/^\/api\/admin\/notifications\/(\d+)$/);
    if (notificationMatch && method === "PATCH") {
      const body = await readBody(req);
      const item = dbModule.markNotification(db, Number(notificationMatch[1]), String(body.status || ""));
      if (!item) { sendError(res, 404, "That notification could not be found."); return; }
      sendJSON(res, 200, { notification: item });
      return;
    }
    if (method === "GET" && pathname === "/api/admin/activity") {
      sendJSON(res, 200, { activity: dbModule.listActivity(db, 80) });
      return;
    }

    /* Exports ------------------------------------------------------------ */
    if (method === "GET" && pathname === "/api/admin/export/bookings.csv") {
      const bookings = dbModule.listBookings(db, { limit: 500 });
      const rows = [["Reference", "Created", "Date", "Time", "Status", "Payment", "Amount (ZAR)", "Service", "Customer", "Phone", "Email", "Address", "Latitude", "Longitude", "Notes", "Owner note"]];
      bookings.forEach((booking) => {
        rows.push([
          booking.ref, booking.createdAt, booking.date, booking.time, booking.status, booking.paymentStatus,
          booking.amount, booking.serviceName, booking.customerName, booking.phone, booking.email || "",
          booking.address || "", booking.lat == null ? "" : booking.lat, booking.lng == null ? "" : booking.lng,
          booking.notes || "", booking.ownerNote || ""
        ]);
      });
      download(res, "text/csv", "bennie-bookings-" + dbModule.dateKey() + ".csv", toCSV(rows));
      return;
    }
    if (method === "GET" && pathname === "/api/admin/export/payments.csv") {
      const rows = [["Payment ID", "Date", "Booking", "Customer", "Method", "Amount (ZAR)", "Status", "Provider", "Provider reference"]];
      dbModule.listPayments(db, 500).forEach((payment) => {
        const booking = dbModule.getBookingById(db, payment.bookingId);
        rows.push([
          payment.id, payment.createdAt, booking ? booking.ref : "", booking ? booking.customerName : "",
          payment.method, payment.amount, payment.status, payment.provider, payment.providerRef || ""
        ]);
      });
      download(res, "text/csv", "bennie-payments-" + dbModule.dateKey() + ".csv", toCSV(rows));
      return;
    }
    if (method === "GET" && pathname === "/api/admin/export/backup.json") {
      const backup = {
        exportedAt: dbModule.nowISO(),
        business: dbModule.BRAND,
        services: dbModule.listServices(db, { includeInactive: true }),
        bookings: dbModule.listBookings(db, { limit: 500 }),
        payments: dbModule.listPayments(db, 500),
        reviews: dbModule.listAdminReviews(db),
        notifications: dbModule.listNotifications(db, 200),
        activity: dbModule.listActivity(db, 200)
      };
      download(res, "application/json", "bennie-backup-" + dbModule.dateKey() + ".json", JSON.stringify(backup, null, 2));
      return;
    }

    sendError(res, 404, "Unknown admin endpoint.");
    return;
  }

  sendError(res, 404, "Unknown API endpoint.");
}

/* --------------------------------------------------------------------------
   Static files
-------------------------------------------------------------------------- */
function serveStatic(req, res, parsed) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Method not allowed.");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch (err) {
    sendText(res, 400, "Invalid path.");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  const segments = pathname.split("/").filter(Boolean).map((segment) => segment.toLowerCase());
  if (segments.some((segment) => segment.startsWith("."))) {
    sendText(res, 404, "Not found.");
    return;
  }
  if (segments.length && (BLOCKED_TOP.has(segments[0]) || BLOCKED_FILES.has(segments[0]))) {
    sendText(res, 404, "Not found.");
    return;
  }

  const filePath = path.join(ROOT, pathname);
  const relative = path.relative(ROOT, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    sendText(res, 403, "Forbidden.");
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendText(res, 404, "Not found.");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    const cache = ext === ".html" || ext === ".js" || ext === ".css" ? "no-cache" : "public, max-age=3600";
    securityHeaders(res);
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": stat.size,
      "Cache-Control": cache
    });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(filePath).on("error", () => res.destroy()).pipe(res);
  });
}

/* --------------------------------------------------------------------------
   Server
-------------------------------------------------------------------------- */
const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));
  try {
    if (parsed.pathname.startsWith("/api/")) {
      await handleApi(req, res, parsed);
      return;
    }
    serveStatic(req, res, parsed);
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    if (status >= 500) console.error("[bennie]", err);
    if (!res.headersSent) sendError(res, status, status >= 500 ? "Something went wrong on our side." : err.message);
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log("Bennie Cruzz Handyman Services running at http://" + HOST + ":" + PORT);
  console.log("Database: " + dbModule.DB_PATH);
  console.log("Payments: " + (payments.isMock ? "demo mode (simulated Mobile Money approval)" : "flutterwave"));
  if (HOST === "127.0.0.1") {
    console.log("Only this computer can reach it. Use HOST=0.0.0.0 to test from a phone on your network.");
  }
});

function shutdown() {
  try { db.close(); } catch (err) { /* already closed */ }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
