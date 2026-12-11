/* Bennie Cruzz — owner dashboard application. */

(function () {
  "use strict";

  var BC = window.BC;
  var esc = BC.escapeHtml;
  var money = BC.money;

  var VIEWS = {
    dashboard: { title: "Dashboard", subtitle: "Live view of today’s bookings, payments and messages." },
    bookings: { title: "Bookings", subtitle: "Accept, reschedule, decline and move jobs through to completed." },
    payments: { title: "Payments & finance", subtitle: "Mobile Money visibility, pending fees and exportable reports." },
    services: { title: "Services & rates", subtitle: "The service menu customers see, with fixed rates or on-site quotes." },
    portfolio: { title: "Previous work", subtitle: "Upload and manage photos of completed jobs shown on the website." },
    reviews: { title: "Client reviews", subtitle: "Verified reviews from completed jobs, with public replies." },
    messages: { title: "Message outbox", subtitle: "Every customer and owner message, queued or delivered." },
    activity: { title: "Activity log", subtitle: "A plain record of what changed and who changed it." }
  };

  var STATUS_ACTIONS = {
    pending: [
      { action: "accepted", label: "Accept booking", cls: "btn-primary" },
      { action: "declined", label: "Decline", cls: "btn-danger" },
      { action: "cancelled", label: "Cancel", cls: "btn-outline" }
    ],
    accepted: [
      { action: "in_progress", label: "Start job", cls: "btn-dark" },
      { action: "completed", label: "Mark completed", cls: "btn-primary" },
      { action: "cancelled", label: "Cancel", cls: "btn-outline" }
    ],
    in_progress: [
      { action: "completed", label: "Mark completed", cls: "btn-primary" }
    ],
    completed: [],
    declined: [],
    cancelled: []
  };

  var ACTION_STATUS = {
    accepted: "accepted",
    declined: "declined",
    cancelled: "cancelled",
    in_progress: "in_progress",
    completed: "completed"
  };

  var state = {
    user: null,
    view: "dashboard",
    overview: null,
    bookings: [],
    services: [],
    portfolio: [],
    portfolioPhoto: null,
    reviews: [],
    notifications: [],
    finance: null,
    filters: { status: "all", q: "", from: "", to: "" },
    modalRef: null,
    map: null,
    polling: false,
    busy: false
  };

  /* ---------------------------------------------------------------------
     Small helpers
  --------------------------------------------------------------------- */
  function api(path, options) {
    return BC.api(path, options);
  }

  function icon(name, size) {
    return BC.icon(name, size || 18);
  }

  function hydrateIcons() {
    document.querySelectorAll("[data-icon]").forEach(function (el) {
      if (el.querySelector("svg")) return;
      el.innerHTML = icon(el.getAttribute("data-icon"), el.classList.contains("side-link") ? 16 : 18) + el.innerHTML;
    });
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function intlPhone(value) {
    var digits = String(value || "").replace(/[^0-9]/g, "");
    if (!digits) return "";
    if (digits.charAt(0) === "0") return "27" + digits.slice(1);
    if (digits.length === 9) return "27" + digits;
    return digits;
  }

  function telLink(phone) {
    var digits = String(phone || "").replace(/[^0-9]/g, "");
    return "tel:+" + intlPhone(digits);
  }

  function waLink(phone, text) {
    return "https://wa.me/" + intlPhone(phone) + "?text=" + encodeURIComponent(text || "Hello Bennie Cruzz.");
  }

  function paymentBadgeClass(status) {
    if (status === "pending") return "badge-pending-payment";
    return "badge-" + status;
  }

  function notificationBadge(status) {
    if (status === "sent") return "badge-completed";
    if (status === "failed") return "badge-failed";
    return "badge-pending";
  }

  function channelIcon(channel) {
    if (channel === "whatsapp") return "whatsapp";
    if (channel === "email") return "mail";
    return "phone";
  }

  function errorBlock(message) {
    return '<div class="data-error">' + esc(message) + "</div>";
  }

  function emptyBlock(iconName, title, text, action) {
    return '<div class="empty-panel">' + icon(iconName, 40) +
      "<strong>" + esc(title) + "</strong>" +
      "<span>" + esc(text) + "</span>" +
      (action || "") + "</div>";
  }

  function touchUpdated() {
    var el = document.getElementById("lastUpdated");
    if (el) el.textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var context = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(context, args); }, wait);
    };
  }

  /* ---------------------------------------------------------------------
     Authentication
  --------------------------------------------------------------------- */
  function showAuth(mode, user) {
    document.getElementById("authScreen").classList.remove("hidden");
    document.getElementById("portal").classList.add("hidden");
    var box = document.getElementById("authBox");

    if (mode === "setup") {
      box.innerHTML = '' +
        '<span class="setup-flag">' + icon("shield", 13) + " First-time setup</span>" +
        '<span class="eyebrow">Owner access</span>' +
        "<h2>Create the owner account.</h2>" +
        '<p class="lead">This is the only account that can open the dashboard. Use a strong password you do not use anywhere else.</p>' +
        '<div class="form-error" id="authError" role="alert"></div>' +
        '<form id="setupForm" novalidate>' +
          '<div class="field"><label for="setupName">Owner’s full name</label>' +
            '<input class="input" id="setupName" autocomplete="name" value="Benson Kasawa" required></div>' +
          '<div class="field"><label for="setupEmail">Email address</label>' +
            '<input class="input" id="setupEmail" type="email" autocomplete="email" placeholder="benniekruz@gmail.com" required></div>' +
          '<div class="field"><label for="setupPassword">Password</label>' +
            '<input class="input" id="setupPassword" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" required></div>' +
          '<div class="field"><label for="setupConfirm">Confirm password</label>' +
            '<input class="input" id="setupConfirm" type="password" autocomplete="new-password" minlength="8" required></div>' +
          '<button class="btn btn-primary btn-block btn-lg" type="submit" id="setupSubmit">Create owner account</button>' +
        "</form>" +
        '<div class="auth-note">' + icon("shield", 16) +
          "<span>This setup screen disappears once the owner account exists. Bookings and demo data are already in place.</span></div>" +
        '<p class="auth-alt"><a href="index.html">← Back to the customer website</a></p>';
      document.getElementById("setupForm").addEventListener("submit", submitSetup);
      return;
    }

    if (mode === "customer" && user) {
      box.innerHTML = '' +
        '<span class="eyebrow">Owner portal</span>' +
        "<h2>This area is for the owner.</h2>" +
        '<p class="lead">You are signed in as <strong>' + esc(user.name) + "</strong> (customer account). The dashboard needs the owner sign-in.</p>" +
        '<div class="auth-note">' + icon("alert", 16) +
          "<span>Use the customer website to manage your bookings, or sign out and sign in with the owner account.</span></div>" +
        '<div class="stack" style="margin-top: 22px;">' +
          '<a class="btn btn-primary btn-block" href="account.html">Go to my account</a>' +
          '<button class="btn btn-outline btn-block" type="button" id="authSignOut">Sign out</button>' +
        "</div>";
      document.getElementById("authSignOut").addEventListener("click", async function () {
        try { await api("/api/auth/logout", { method: "POST" }); } catch (err) { /* ignore */ }
        boot();
      });
      return;
    }

    box.innerHTML = '' +
      '<span class="eyebrow">Owner portal</span>' +
      "<h2>Welcome back.</h2>" +
      '<p class="lead">Sign in with the owner account to manage bookings, payments and reviews.</p>' +
      '<div class="form-error" id="authError" role="alert"></div>' +
      '<form id="loginForm" novalidate>' +
        '<div class="field"><label for="loginIdentifier">Email or phone number</label>' +
          '<div class="input-group">' +
            icon("user", 18) +
            '<input class="input" id="loginIdentifier" autocomplete="username" placeholder="Owner email or phone" required>' +
          "</div></div>" +
        '<div class="field"><label for="loginPassword">Password</label>' +
          '<input class="input" id="loginPassword" type="password" autocomplete="current-password" required></div>' +
        '<button class="btn btn-primary btn-block btn-lg" type="submit" id="loginSubmit">Sign in</button>' +
      "</form>" +
      '<div class="auth-note">' + icon("shield", 16) +
        "<span>Customer accounts cannot open the dashboard. If you booked as a customer, use <a href=\"account.html\">My account</a> instead.</span></div>" +
      '<p class="auth-alt"><a href="index.html">← Back to the customer website</a></p>';
    document.getElementById("loginForm").addEventListener("submit", submitLogin);
  }

  async function submitSetup(event) {
    event.preventDefault();
    BC.setFormError("authError", "");
    var button = document.getElementById("setupSubmit");
    var name = document.getElementById("setupName").value.trim();
    var email = document.getElementById("setupEmail").value.trim();
    var password = document.getElementById("setupPassword").value;
    var confirm = document.getElementById("setupConfirm").value;
    if (name.length < 2) { BC.setFormError("authError", "Enter the owner’s full name."); return; }
    if (!email) { BC.setFormError("authError", "Enter the owner email address."); return; }
    if (password.length < 8) { BC.setFormError("authError", "Use at least 8 characters for the password."); return; }
    if (password !== confirm) { BC.setFormError("authError", "The two passwords do not match."); return; }
    button.disabled = true;
    button.textContent = "Creating account…";
    try {
      var result = await api("/api/auth/owner", { method: "POST", body: { name: name, email: email, password: password } });
      enterPortal(result.user);
    } catch (err) {
      BC.setFormError("authError", err.message);
      button.disabled = false;
      button.textContent = "Create owner account";
    }
  }

  async function submitLogin(event) {
    event.preventDefault();
    BC.setFormError("authError", "");
    var button = document.getElementById("loginSubmit");
    var identifier = document.getElementById("loginIdentifier").value.trim();
    var password = document.getElementById("loginPassword").value;
    if (!identifier || !password) { BC.setFormError("authError", "Enter your owner email and password."); return; }
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      var result = await api("/api/auth/login", { method: "POST", body: { identifier: identifier, password: password } });
      if (!result.user || result.user.role !== "owner") {
        try { await api("/api/auth/logout", { method: "POST" }); } catch (err) { /* ignore */ }
        showAuth("login");
        BC.setFormError("authError", "That account is not the business owner. Use the customer website for customer bookings.");
        return;
      }
      enterPortal(result.user);
    } catch (err) {
      BC.setFormError("authError", err.message);
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }

  function enterPortal(user) {
    state.user = user;
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("portal").classList.remove("hidden");
    document.getElementById("ownerChip").innerHTML =
      '<span class="avatar">' + esc(BC.initials(user.name)) + "</span>" +
      "<div><strong>" + esc(user.name) + "</strong><span>Business owner</span></div>";
    setView("dashboard");
    if (!state.polling) {
      state.polling = true;
      setInterval(function () {
        if (document.hidden) return;
        refreshCurrent(true);
      }, 20000);
    }
  }

  async function boot() {
    hydrateIcons();
    try {
      var status = await api("/api/auth/status");
      if (status.user && status.user.role === "owner") {
        enterPortal(status.user);
      } else if (status.user) {
        showAuth("customer", status.user);
      } else if (status.hasOwner) {
        showAuth("login");
      } else {
        showAuth("setup");
      }
    } catch (err) {
      var box = document.getElementById("authBox");
      box.innerHTML = '' +
        "<h2>Dashboard unavailable.</h2>" +
        '<p class="lead">' + esc(err.message) + "</p>" +
        '<button class="btn btn-primary btn-block" type="button" id="retryBoot">Try again</button>' +
        '<p class="auth-alt"><a href="index.html">Back to the website</a></p>';
      var retry = document.getElementById("retryBoot");
      if (retry) retry.addEventListener("click", boot);
    }
  }

  /* ---------------------------------------------------------------------
     Navigation and refresh
  --------------------------------------------------------------------- */
  function setView(view) {
    if (!VIEWS[view]) view = "dashboard";
    state.view = view;
    document.querySelectorAll("#adminNav button").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-view") === view);
    });
    document.querySelectorAll(".admin-view").forEach(function (section) {
      section.classList.toggle("hidden", section.id !== "view-" + view);
    });
    document.getElementById("viewTitle").textContent = VIEWS[view].title;
    document.getElementById("viewSubtitle").textContent = VIEWS[view].subtitle;
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadView(view, false);
  }

  async function loadView(view, silent) {
    if (state.busy && silent) return;
    state.busy = true;
    try {
      if (view === "dashboard") await loadDashboard();
      else if (view === "bookings") await loadBookings(silent);
      else if (view === "payments") await loadFinance();
      else if (view === "services") await loadServices();
      else if (view === "portfolio") await loadPortfolio();
      else if (view === "reviews") await loadReviews();
      else if (view === "messages") await loadMessages();
      else if (view === "activity") await loadActivity();
      touchUpdated();
    } finally {
      state.busy = false;
    }
  }

  async function refreshCurrent(silent) {
    await loadView(state.view, !!silent);
    if (state.view !== "dashboard") refreshBadges();
  }

  async function refreshBadges() {
    try {
      var data = await api("/api/admin/overview");
      state.overview = data.overview;
      applyBadges(data.overview);
    } catch (err) { /* silent */ }
  }

  function applyBadges(overview) {
    var pending = document.getElementById("navPendingCount");
    var queued = document.getElementById("navMsgCount");
    var pendingCount = (overview && overview.counts && overview.counts.pending) || 0;
    var queuedCount = (overview && overview.queuedNotifications) || 0;
    pending.textContent = pendingCount;
    pending.classList.toggle("hidden", !pendingCount);
    queued.textContent = queuedCount;
    queued.classList.toggle("hidden", !queuedCount);
  }

  async function afterBookingChange() {
    await refreshBadges();
    if (state.view === "dashboard") loadDashboard();
    else if (state.view === "bookings") loadBookings(true);
    else if (state.view === "payments") loadFinance();
  }

  /* ---------------------------------------------------------------------
     Dashboard
  --------------------------------------------------------------------- */
  async function loadDashboard() {
    var content = document.getElementById("dashboardContent");
    try {
      var results = await Promise.all([
        api("/api/admin/overview"),
        api("/api/admin/activity").catch(function () { return { activity: [] }; })
      ]);
      state.overview = results[0].overview;
      applyBadges(state.overview);
      renderDashboard(state.overview, (results[1].activity || []).slice(0, 7));
    } catch (err) {
      content.innerHTML = errorBlock(err.message);
    }
  }

  function renderDashboard(overview, activity) {
    var content = document.getElementById("dashboardContent");
    var counts = overview.counts || {};
    var today = todayKey();
    var todayBookings = overview.todayBookings || [];
    var upcoming = (overview.upcoming || []).filter(function (booking) { return booking.date !== today; }).slice(0, 6);
    var rating = overview.rating || { count: 0, average: 0 };
    var paidThisWeek = overview.paidWeek || 0;

    var stats = '' +
      '<div class="stats-grid">' +
        '<div class="stat-card"><span class="stat-icon">' + icon("calendar", 21) + "</span>" +
          "<div><div class=\"stat-label\">Today's visits</div><div class=\"stat-value\">" + todayBookings.length + "</div>" +
          '<div class="stat-note">Scheduled for today</div></div></div>' +
        '<div class="stat-card"><span class="stat-icon accent">' + icon("clock", 21) + "</span>" +
          "<div><div class=\"stat-label\">Pending requests</div><div class=\"stat-value\">" + (counts.pending || 0) + "</div>" +
          '<div class="stat-note">Waiting for your response</div></div></div>' +
        '<div class="stat-card"><span class="stat-icon success">' + icon("money", 21) + "</span>" +
          "<div><div class=\"stat-label\">Paid this week</div><div class=\"stat-value\" style=\"font-size:1.45rem;\">" + money(paidThisWeek) + "</div>" +
          '<div class="stat-note">Successful Mobile Money</div></div></div>' +
        '<div class="stat-card"><span class="stat-icon info">' + icon("star", 21) + "</span>" +
          "<div><div class=\"stat-label\">Average rating</div><div class=\"stat-value\">" + (rating.count ? Number(rating.average).toFixed(1) : "--") + "</div>" +
          '<div class="stat-note">' + (rating.count || 0) + " verified review" + (rating.count === 1 ? "" : "s") + "</div></div></div>" +
      "</div>";

    var todayHtml = todayBookings.length ? todayBookings.map(function (booking) {
      return '' +
        '<div class="schedule-item" data-open-ref="' + esc(booking.ref) + '" role="button" tabindex="0">' +
          '<span class="time">' + esc(BC.prettyTime(booking.time)) + "</span>" +
          '<span class="who"><strong>' + esc(booking.serviceName) + "</strong>" +
            "<span>" + esc(booking.customerName) + " · " + esc(booking.phone) + "</span></span>" +
          '<span class="right">' + BC.statusBadge(booking.status) +
            '<span class="badge ' + paymentBadgeClass(booking.paymentStatus) + '">' + esc(BC.paymentLabel(booking.paymentStatus)) + "</span></span>" +
        "</div>";
    }).join("") : emptyBlock("calendar", "No visits today", "A clear day — or a good moment to follow up on pending requests.",
      '<button type="button" class="btn btn-outline btn-sm" data-go="bookings" style="margin-top:10px;">Open bookings</button>');

    var upcomingHtml = upcoming.length ? upcoming.map(function (booking) {
      return '' +
        '<div class="mini-row" data-open-ref="' + esc(booking.ref) + '" role="button" tabindex="0">' +
          "<div><strong>" + esc(booking.serviceName) + "</strong>" +
            '<div class="muted">' + esc(booking.customerName) + "</div></div>" +
          '<div style="text-align:right;"><strong>' + BC.prettyDateShort(booking.date) + " · " + esc(BC.prettyTime(booking.time)) + "</strong>" +
            '<div class="muted">' + esc(BC.statusLabel(booking.status)) + "</div></div>" +
        "</div>";
    }).join("") : emptyBlock("route", "Nothing else this week", "New requests will appear here as they arrive.");

    var activityHtml = activity.length ? activity.map(function (entry) {
      return '' +
        '<div class="activity-row">' +
          '<span class="activity-dot"></span>' +
          "<span>" + esc(entry.text) + ' <span class="muted">· ' + esc(entry.user) + "</span></span>" +
          '<span class="when">' + esc(BC.prettyStamp(entry.createdAt)) + "</span>" +
        "</div>";
    }).join("") : emptyBlock("list", "No activity yet", "Actions you take in the dashboard are recorded here.");

    content.innerHTML = stats +
      '<div class="dash-grid">' +
        '<div class="card-panel dash-today">' +
          '<div class="card-panel-head"><h2>Today\'s schedule</h2>' +
            '<button type="button" class="link-arrow" data-go="bookings">All bookings ' + icon("arrow", 15) + "</button></div>" +
          '<div class="schedule-list">' + todayHtml + "</div>" +
        "</div>" +
        '<div class="card-panel dash-reviews">' +
          '<div class="card-panel-head"><h2>Reviews</h2>' +
            '<button type="button" class="link-arrow" data-go="reviews">Manage ' + icon("arrow", 15) + "</button></div>" +
          '<div class="rating-summary">' +
            '<span class="big">' + (rating.count ? Number(rating.average).toFixed(1) : "--") + "</span>" +
            '<div><div class="review-stars">' + BC.stars(Math.round(rating.average || 0), 16) + "</div>" +
            '<div class="meta">' + (rating.count || 0) + " verified review" + (rating.count === 1 ? "" : "s") + "</div></div>" +
          "</div>" +
          '<div class="quick-links">' +
            '<button type="button" class="quick-link" data-go="services">' + icon("tools", 17) +
              "Edit services &amp; rates<span class=\"arrow\">" + icon("arrow", 15) + "</span></button>" +
          "</div>" +
        "</div>" +
        '<div class="card-panel dash-upcoming">' +
          '<div class="card-panel-head"><h2>Next seven days</h2>' +
            '<span class="small muted">' + upcoming.length + " upcoming</span></div>" +
          '<div class="mini-list">' + upcomingHtml + "</div>" +
        "</div>" +
        '<div class="card-panel dash-money">' +
          '<div class="card-panel-head"><h2>Money snapshot</h2>' +
            '<button type="button" class="link-arrow" data-go="payments">Finance ' + icon("arrow", 15) + "</button></div>" +
          '<div class="rating-summary">' +
            '<span class="big">' + money(overview.pendingAmount || 0) + "</span>" +
            '<span class="meta">ZAR<br>still to collect</span>' +
          "</div>" +
          '<div class="mini-list">' +
            '<div class="mini-row"><span>Pending requests</span><strong>' + (counts.pending || 0) + "</strong></div>" +
            '<div class="mini-row"><span>Queued messages</span><strong>' + (overview.queuedNotifications || 0) + "</strong></div>" +
          "</div>" +
          '<div class="quick-links">' +
            '<button type="button" class="quick-link" data-go="bookings">' + icon("calendar", 17) +
              "Bookings<span class=\"arrow\">" + icon("arrow", 15) + "</span></button>" +
            '<button type="button" class="quick-link" data-go="messages">' + icon("bell", 17) +
              "Messages<span class=\"arrow\">" + icon("arrow", 15) + "</span></button>" +
          "</div>" +
        "</div>" +
        '<div class="card-panel dash-activity">' +
          '<div class="card-panel-head"><h2>Recent activity</h2><span class="small muted">Latest actions</span></div>' +
          '<div class="activity-list">' + activityHtml + "</div>" +
        "</div>" +
      "</div>";
  }

  /* ---------------------------------------------------------------------
     Bookings list
  --------------------------------------------------------------------- */
  async function loadBookings(silent) {
    var list = document.getElementById("bookingsList");
    if (!silent) {
      list.innerHTML = '<div class="skeleton" style="height: 120px; margin-bottom: 10px;"></div><div class="skeleton" style="height: 120px;"></div>';
    }
    try {
      var params = new URLSearchParams();
      if (state.filters.status !== "all") params.set("status", state.filters.status);
      if (state.filters.q) params.set("q", state.filters.q);
      if (state.filters.from) params.set("from", state.filters.from);
      if (state.filters.to) params.set("to", state.filters.to);
      var query = params.toString();
      var data = await api("/api/admin/bookings" + (query ? "?" + query : ""));
      state.bookings = data.bookings || [];
      renderBookings();
    } catch (err) {
      list.innerHTML = errorBlock(err.message);
    }
  }

  function renderBookings() {
    var list = document.getElementById("bookingsList");
    var bookings = state.bookings;
    if (!bookings.length) {
      list.innerHTML = emptyBlock("search", "No bookings match", "Try clearing the filters or searching a different reference.");
      return;
    }
    list.innerHTML = bookings.map(function (booking) {
      var actions = "" +
        '<button type="button" class="btn btn-outline btn-sm" data-open-ref="' + esc(booking.ref) + '">Details</button>';
      if (booking.status === "pending") {
        actions += '<button type="button" class="btn btn-primary btn-sm" data-action="accepted" data-ref="' + esc(booking.ref) + '">Accept</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-action="declined" data-ref="' + esc(booking.ref) + '">Decline</button>';
      } else if (booking.status === "accepted") {
        actions += '<button type="button" class="btn btn-dark btn-sm" data-action="in_progress" data-ref="' + esc(booking.ref) + '">Start</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="completed" data-ref="' + esc(booking.ref) + '">Complete</button>';
      } else if (booking.status === "in_progress") {
        actions += '<button type="button" class="btn btn-primary btn-sm" data-action="completed" data-ref="' + esc(booking.ref) + '">Complete</button>';
      }
      return '' +
        '<article class="bk-card status-' + esc(booking.status) + '">' +
          '<div class="bk-main">' +
            '<div class="bk-topline"><span class="booking-ref">' + esc(booking.ref) + "</span>" +
              BC.statusBadge(booking.status) + "</div>" +
            "<h3>" + esc(booking.serviceName) + "</h3>" +
            '<div class="bk-customer">' + esc(booking.customerName) + " · " + esc(booking.phone) + "</div>" +
            (booking.address ? '<div class="bk-address">' + icon("pin", 12) + " " + esc(booking.address) + "</div>" : "") +
          "</div>" +
          '<div class="bk-mid">' +
            "<div><span>When</span><br><strong>" + BC.prettyDate(booking.date) + " · " + esc(BC.prettyTime(booking.time)) + "</strong></div>" +
            '<div class="bk-pay"><span class="badge ' + paymentBadgeClass(booking.paymentStatus) + '">' + esc(BC.paymentLabel(booking.paymentStatus)) + "</span>" +
              "<strong>" + (booking.paymentStatus === "quote" ? "On-site quote" : money(booking.amount)) + "</strong></div>" +
          "</div>" +
          '<div class="bk-actions">' + actions + "</div>" +
        "</article>";
    }).join("");
  }

  async function patchBooking(ref, payload, button) {
    var oldLabel = button ? button.textContent : "";
    if (button) { button.disabled = true; button.textContent = "Saving…"; }
    try {
      await api("/api/admin/bookings/" + encodeURIComponent(ref), { method: "PATCH", body: payload });
      BC.toast("Booking " + ref + " updated.", "success");
      await afterBookingChange();
      if (state.modalRef === ref) openBooking(ref);
    } catch (err) {
      BC.toast(err.message, "error");
      if (button) { button.disabled = false; button.textContent = oldLabel; }
    }
  }

  async function runBookingAction(ref, action, button) {
    var status = ACTION_STATUS[action];
    if (!status) return;
    if ((action === "declined" || action === "cancelled") && !window.confirm(
      action === "declined"
        ? "Decline booking " + ref + "? The customer will be told to call and rebook."
        : "Cancel booking " + ref + "?"
    )) return;
    await patchBooking(ref, { status: status }, button);
  }

  /* ---------------------------------------------------------------------
     Booking detail modal
  --------------------------------------------------------------------- */
  function openBooking(ref) {
    state.modalRef = ref;
    var modal = document.getElementById("bookingModal");
    modal.classList.remove("hidden");
    document.getElementById("bookingModalTitle").textContent = "Booking " + ref;
    document.getElementById("bookingModalSub").textContent = "Loading details…";
    document.getElementById("bookingModalBody").innerHTML = '<div class="skeleton" style="height: 320px;"></div>';
    api("/api/admin/bookings/" + encodeURIComponent(ref)).then(function (data) {
      if (state.modalRef !== ref) return;
      renderBookingDetail(data.booking);
    }).catch(function (err) {
      if (state.modalRef !== ref) return;
      document.getElementById("bookingModalBody").innerHTML = errorBlock(err.message);
    });
  }

  function closeBookingModal() {
    document.getElementById("bookingModal").classList.add("hidden");
    state.modalRef = null;
    if (state.map) { state.map.remove(); state.map = null; }
  }

  function renderBookingDetail(booking) {
    var body = document.getElementById("bookingModalBody");
    document.getElementById("bookingModalSub").textContent =
      booking.ref + " · created " + BC.prettyStamp(booking.createdAt);
    var open = ["pending", "accepted", "in_progress"].indexOf(booking.status) !== -1;
    var payment = booking.payment;
    var photos = (booking.photos || []).map(function (file) {
      var name = file.split("/").pop();
      return '<a href="/api/uploads/bookings/' + encodeURIComponent(name) + '" target="_blank" rel="noopener" title="Open photo">' +
        '<img src="/api/uploads/bookings/' + encodeURIComponent(name) + '" alt="Customer photo" loading="lazy"></a>';
    }).join("");

    var paymentHtml = "";
    if (booking.paymentStatus === "quote") {
      paymentHtml = '<div class="pay-detail"><span><strong>On-site quote</strong><br><span class="muted tiny">No payment is taken until the price is agreed.</span></span><span class="amount">—</span></div>';
    } else if (payment) {
      paymentHtml = '<div class="pay-detail">' +
        "<span><strong>" + money(payment.amount) + "</strong> · " + esc(BC.paymentLabel(payment.status === "successful" ? "paid" : payment.status)) + "<br>" +
        '<span class="muted tiny">' + esc(payment.method === "mtn" ? "MTN MoMo" : payment.method === "airtel" ? "Airtel Money" : "Mobile Money") +
        (payment.providerRef ? " · " + esc(payment.providerRef) : "") + " · " + esc(BC.prettyStamp(payment.updatedAt)) + "</span></span>" +
        '<span class="amount">' + (payment.status === "successful" ? "Paid" : "Pending") + "</span></div>";
    } else {
      paymentHtml = '<div class="pay-detail"><span><strong>' + money(booking.amount) + "</strong><br><span class=\"muted tiny\">" +
        esc(BC.paymentLabel(booking.paymentStatus)) + "</span></span><span class=\"amount\">" +
        (booking.paymentStatus === "paid" ? "Paid" : "—") + "</span></div>";
    }

    var contact = '<div class="contact-row">' +
      '<a class="btn btn-dark btn-sm" href="' + telLink(booking.phone) + '">' + icon("phone", 15) + " Call</a>" +
      '<a class="btn btn-outline btn-sm" href="' + waLink(booking.phone, "Hello " + booking.customerName + ", this is Benson from Bennie Cruzz about booking " + booking.ref + ".") + '" target="_blank" rel="noopener">' + icon("whatsapp", 15) + " WhatsApp</a>" +
      (booking.email ? '<a class="btn btn-outline btn-sm" href="mailto:' + esc(booking.email) + '?subject=' + encodeURIComponent("Booking " + booking.ref) + '">' + icon("mail", 15) + " Email</a>" : "") +
      "</div>";

    var map = booking.lat != null && booking.lng != null
      ? '<div class="detail-section"><h4>Location pin</h4><div id="adminMap"></div></div>'
      : '<div class="detail-section"><h4>Location</h4><div class="map-missing">No GPS pin was shared for this booking. Use the address above.</div></div>';

    var reviewHtml = "";
    if (booking.review) {
      reviewHtml = '<div class="detail-section"><h4>Customer review</h4>' +
        '<div class="spread" style="margin-bottom:6px;">' + BC.stars(booking.review.rating, 17) +
        '<span class="small muted">' + esc(BC.prettyDate(booking.review.createdAt)) + "</span></div>" +
        (booking.review.comment ? "<p class=\"small\" style=\"margin:0;\">“" + esc(booking.review.comment) + "”</p>" : "") +
        (booking.review.reply ? '<div class="review-existing-reply"><strong>Your public reply</strong>' + esc(booking.review.reply) + "</div>" : "") +
        "</div>";
    } else if (booking.status === "completed") {
      reviewHtml = '<div class="detail-section"><h4>Customer review</h4>' +
        '<div class="review-link-box"><span>Review link ready.</span>' +
        '<a href="review.html?token=' + encodeURIComponent(booking.reviewToken) + '" target="_blank" rel="noopener">Open review page</a>' +
        '<button type="button" class="btn btn-outline btn-sm" id="copyReviewLink" data-link="' + esc(location.origin + "/review.html?token=" + encodeURIComponent(booking.reviewToken)) + '">' + icon("copy", 14) + " Copy</button>" +
        "</div></div>";
    }

    var actionButtons = (STATUS_ACTIONS[booking.status] || []).map(function (item) {
      return '<button type="button" class="btn ' + item.cls + ' btn-sm" data-status-action="' + item.action + '">' + esc(item.label) + "</button>";
    }).join("");

    var editor = '<div class="detail-section">' +
      '<h4>' + (open ? "Reschedule & owner note" : "Owner note") + "</h4>" +
      '<form id="bookingUpdateForm" novalidate>' +
        (open ? '<div class="reschedule-grid" style="margin-bottom:10px;">' +
          '<div class="field" style="margin:0;"><label for="bookingDateInput">Visit date</label>' +
          '<input class="input" type="date" id="bookingDateInput" min="' + todayKey() + '" value="' + esc(booking.date) + '"></div>' +
          '<div class="field" style="margin:0;"><label for="bookingTimeInput">Time</label>' +
          '<select class="select" id="bookingTimeInput">' + BC.timeSlots().map(function (slot) {
            return '<option value="' + slot.value + '"' + (slot.value === booking.time ? " selected" : "") + ">" + slot.label + "</option>";
          }).join("") + "</select></div>" +
        "</div>" : "") +
        '<div class="owner-note-form"><div class="field" style="margin:0;">' +
          '<label for="ownerNoteInput">Internal note <span class="hint">(not shown to the customer)</span></label>' +
          '<textarea class="textarea" id="ownerNoteInput" maxlength="1000" placeholder="Gate colour, materials to buy, access notes…">' + esc(booking.ownerNote || "") + "</textarea></div>" +
          '<div class="reply-actions"><button type="submit" class="btn btn-dark btn-sm">Save changes</button></div>' +
        "</div>" +
      "</form></div>";

    body.innerHTML = '' +
      '<div class="detail-head-row">' +
        "<div><div class=\"ref\">" + esc(booking.ref) + "</div>" +
          "<h3>" + esc(booking.serviceName) + "</h3>" +
          '<div class="small muted">' + esc(booking.customerName) + "</div></div>" +
        '<div class="badges">' + BC.statusBadge(booking.status) +
          '<span class="badge ' + paymentBadgeClass(booking.paymentStatus) + '">' + esc(BC.paymentLabel(booking.paymentStatus)) + "</span></div>" +
      "</div>" +
      '<div class="detail-grid">' +
        '<div class="detail-cell"><span>Visit</span><strong>' + BC.prettyDate(booking.date) + " · " + esc(BC.prettyTime(booking.time)) + "</strong></div>" +
        '<div class="detail-cell"><span>Amount</span><strong>' + (booking.paymentStatus === "quote" ? "On-site quote" : money(booking.amount)) + "</strong></div>" +
        '<div class="detail-cell"><span>Phone</span><strong>' + esc(booking.phone) + "</strong></div>" +
        '<div class="detail-cell"><span>Email</span><strong>' + (booking.email ? esc(booking.email) : "—") + "</strong></div>" +
        '<div class="detail-cell" style="grid-column:1 / -1;"><span>Address</span><strong>' + esc(booking.address || "Pin shared only") + "</strong></div>" +
      "</div>" +
      '<div class="detail-section"><h4>Payment</h4>' + paymentHtml + "</div>" +
      (booking.notes ? '<div class="detail-section"><h4>Customer description</h4><p class="small" style="margin:0;">' + esc(booking.notes) + "</p></div>" : "") +
      (photos ? '<div class="detail-section"><h4>Issue photos</h4><div class="detail-photos">' + photos + "</div></div>" : "") +
      '<div class="detail-section"><h4>Contact customer</h4>' + contact + "</div>" +
      map +
      reviewHtml +
      (actionButtons ? '<div class="detail-section"><h4>Update status</h4><div class="status-actions">' + actionButtons + "</div></div>" : "") +
      editor;

    body.querySelectorAll("[data-status-action]").forEach(function (button) {
      button.addEventListener("click", function () {
        runBookingAction(booking.ref, button.getAttribute("data-status-action"), button);
      });
    });

    var form = document.getElementById("bookingUpdateForm");
    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var payload = { ownerNote: document.getElementById("ownerNoteInput").value };
        if (open) {
          var date = document.getElementById("bookingDateInput").value;
          var time = document.getElementById("bookingTimeInput").value;
          if (!date || !time) { BC.toast("Choose a visit date and time.", "error"); return; }
          payload.date = date;
          payload.time = time;
        }
        var save = form.querySelector('button[type="submit"]');
        if (save) { save.disabled = true; save.textContent = "Saving…"; }
        try {
          await api("/api/admin/bookings/" + encodeURIComponent(booking.ref), { method: "PATCH", body: payload });
          BC.toast("Booking updated.", "success");
          await afterBookingChange();
          openBooking(booking.ref);
        } catch (err) {
          BC.toast(err.message, "error");
          if (save) { save.disabled = false; save.textContent = "Save changes"; }
        }
      });
    }

    var copy = document.getElementById("copyReviewLink");
    if (copy) {
      copy.addEventListener("click", async function () {
        var link = copy.getAttribute("data-link");
        try {
          await navigator.clipboard.writeText(link);
          BC.toast("Review link copied.", "success");
        } catch (err) {
          window.prompt("Copy this review link:", link);
        }
      });
    }

    if (booking.lat != null && booking.lng != null) initAdminMap(Number(booking.lat), Number(booking.lng));
  }

  function initAdminMap(lat, lng) {
    var el = document.getElementById("adminMap");
    if (!el) return;
    if (!window.L) {
      el.outerHTML = '<div class="map-missing">The map library could not load. ' +
        '<a href="https://www.google.com/maps?q=' + lat + "," + lng + '" target="_blank" rel="noopener">Open in Google Maps</a></div>';
      return;
    }
    if (state.map) { state.map.remove(); state.map = null; }
    state.map = window.L.map(el, { scrollWheelZoom: false }).setView([lat, lng], 15);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(state.map);
    window.L.marker([lat, lng]).addTo(state.map);
  }

  /* ---------------------------------------------------------------------
     Finance
  --------------------------------------------------------------------- */
  async function loadFinance() {
    var content = document.getElementById("financeContent");
    try {
      var data = await api("/api/admin/finance");
      state.finance = data.finance;
      renderFinance(data.finance);
    } catch (err) {
      content.innerHTML = errorBlock(err.message);
    }
  }

  function renderFinance(finance) {
    var content = document.getElementById("financeContent");
    var daily = finance.daily || [];
    var max = 1;
    daily.forEach(function (day) { if (day.total > max) max = day.total; });

    var chart = daily.map(function (day) {
      var height = day.total ? Math.max(6, Math.round((day.total / max) * 100)) : 3;
      var parsed = BC.parseDate(day.date);
      var label = parsed ? parsed.toLocaleDateString("en-GB", { weekday: "short" }) : day.date;
      return '<div class="bar-col">' +
        '<span class="bar-value">' + (day.total ? Math.round(day.total / 1000) + "k" : "") + "</span>" +
        '<span class="bar' + (day.total ? "" : " zero") + '" style="height:' + height + '%"></span>' +
        '<span class="bar-label">' + label + "</span></div>";
    }).join("");

    var pending = (finance.pending || []).length ? finance.pending.map(function (item) {
      return '<div class="pending-item">' +
        "<div><strong>" + esc(item.customerName) + " · " + esc(item.serviceName) + "</strong>" +
        "<span>" + esc(item.ref) + " · " + BC.prettyDate(item.date) + " · " + esc(BC.paymentLabel(item.paymentStatus)) + "</span></div>" +
        '<div style="display:flex;align-items:center;gap:10px;"><span class="pending-amount">' + money(item.amount) + "</span>" +
        '<button type="button" class="btn btn-outline btn-sm" data-open-ref="' + esc(item.ref) + '">Open</button></div></div>';
    }).join("") : emptyBlock("check", "Nothing outstanding", "Every active fixed-rate booking is paid up.");

    var payments = (finance.payments || []).length ? finance.payments.map(function (payment) {
      return "<tr>" +
        "<td>" + esc(BC.prettyStamp(payment.createdAt)) + "</td>" +
        '<td class="ref">' + esc(payment.bookingRef || "—") + "</td>" +
        "<td>" + esc(payment.customerName || "—") + "</td>" +
        "<td>" + esc(payment.method === "mtn" ? "MTN MoMo" : payment.method === "airtel" ? "Airtel Money" : payment.method) + "</td>" +
        '<td class="num">' + money(payment.amount) + "</td>" +
        '<td><span class="badge badge-' + (payment.status === "successful" ? "completed" : payment.status) + '">' + esc(payment.status === "successful" ? "Paid" : BC.paymentLabel(payment.status)) + "</span></td>" +
        "<td>" + esc(payment.provider || "") + "</td>" +
        "</tr>";
    }).join("") : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px;">No payments recorded yet.</td></tr>';

    content.innerHTML = '' +
      '<div class="finance-grid">' +
        '<div class="finance-card"><span>Today</span><strong>' + money(finance.paidToday) + "</strong><small>Successful payments</small></div>" +
        '<div class="finance-card"><span>Last 7 days</span><strong>' + money(finance.paidWeek) + "</strong><small>This week</small></div>" +
        '<div class="finance-card"><span>This month</span><strong>' + money(finance.paidMonth) + "</strong><small>Calendar month</small></div>" +
        '<div class="finance-card"><span>All time</span><strong>' + money(finance.paidAll) + "</strong><small>Average ticket " + money(finance.averageTicket) + "</small></div>" +
      "</div>" +
      '<div class="dash-grid">' +
        '<div style="display:grid;gap:20px;">' +
          '<div class="card-panel">' +
            '<div class="card-panel-head"><h2>Last seven days</h2><span class="small muted">Paid amounts</span></div>' +
            '<div class="chart-bars">' + chart + "</div>" +
          "</div>" +
          '<div class="card-panel">' +
            '<div class="card-panel-head"><h2>Recent payments</h2><span class="small muted">Live — refreshes automatically</span></div>' +
            '<div class="table-wrap"><table class="data-table"><thead><tr>' +
              "<th>Date</th><th>Booking</th><th>Customer</th><th>Method</th><th class=\"num\">Amount</th><th>Status</th><th>Provider</th>" +
            "</tr></thead><tbody>" + payments + "</tbody></table></div>" +
          "</div>" +
        "</div>" +
        '<div style="display:grid;gap:20px;">' +
          '<div class="card-panel">' +
            '<div class="card-panel-head"><h2>Still to collect</h2><span class="pending-amount">' + money(finance.pendingAmount) + "</span></div>" +
            '<div class="pending-list">' + pending + "</div>" +
          "</div>" +
          '<div class="card-panel">' +
            '<div class="card-panel-head"><h2>Reports</h2></div>' +
            '<p class="small muted">Download a spreadsheet for your records or a full JSON backup of the business.</p>' +
            '<div class="export-row">' +
              '<a class="btn btn-outline btn-sm" href="/api/admin/export/bookings.csv" download>' + icon("download", 14) + " Bookings CSV</a>" +
              '<a class="btn btn-outline btn-sm" href="/api/admin/export/payments.csv" download>' + icon("download", 14) + " Payments CSV</a>" +
              '<a class="btn btn-dark btn-sm" href="/api/admin/export/backup.json" download>' + icon("download", 14) + " JSON backup</a>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
  }

  /* ---------------------------------------------------------------------
     Services
  --------------------------------------------------------------------- */
  async function loadServices() {
    var list = document.getElementById("servicesList");
    try {
      var data = await api("/api/admin/services");
      state.services = data.services || [];
      renderServices();
    } catch (err) {
      list.innerHTML = errorBlock(err.message);
    }
  }

  function renderServices() {
    var list = document.getElementById("servicesList");
    if (!state.services.length) {
      list.innerHTML = emptyBlock("tools", "No services yet", "Add the first service so customers can book.");
      return;
    }
    list.innerHTML = state.services.map(function (service) {
      return '' +
        '<article class="service-admin-card' + (service.active ? "" : " inactive") + '">' +
          '<div class="svc-head">' +
            '<span class="svc-icon">' + icon(service.icon, 21) + "</span>" +
            "<div><h3>" + esc(service.name) + "</h3>" +
              '<span class="badge ' + (service.active ? "badge-completed" : "badge-declined") + '">' + (service.active ? "Visible" : "Hidden") + "</span></div>" +
          "</div>" +
          '<p class="svc-desc">' + esc(service.description) + "</p>" +
          '<div class="svc-meta"><span class="svc-rate">' +
            (service.requiresQuote ? "On-site quote" : money(service.baseRate)) +
            "<small>" + (service.requiresQuote ? "No upfront payment" : "Base call-out fee") + "</small></span></div>" +
          '<div class="svc-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-svc-action="edit" data-id="' + esc(service.id) + '">' + icon("edit", 13) + " Edit</button>" +
            '<button type="button" class="btn btn-outline btn-sm" data-svc-action="toggle" data-id="' + esc(service.id) + '">' + (service.active ? "Hide" : "Show") + "</button>" +
            '<button type="button" class="btn btn-danger btn-sm" data-svc-action="delete" data-id="' + esc(service.id) + '">' + icon("trash", 13) + "</button>" +
          "</div>" +
        "</article>";
    }).join("");
  }

  function openServiceModal(service) {
    var modal = document.getElementById("serviceModal");
    modal.classList.remove("hidden");
    BC.setFormError("serviceError", "");
    document.getElementById("serviceEditId").value = service ? service.id : "";
    document.getElementById("serviceModalTitle").textContent = service ? "Edit service" : "Add service";
    document.getElementById("serviceNameInput").value = service ? service.name : "";
    document.getElementById("serviceDescInput").value = service ? service.description : "";
    document.getElementById("serviceRateInput").value = service && service.baseRate ? service.baseRate : "";
    document.getElementById("serviceIconInput").value = service ? service.icon : "tools";
    document.getElementById("serviceQuoteInput").checked = service ? !!service.requiresQuote : false;
    document.getElementById("serviceActiveInput").checked = service ? !!service.active : true;
    document.getElementById("serviceActiveField").style.display = service ? "block" : "none";
    setTimeout(function () { document.getElementById("serviceNameInput").focus(); }, 50);
  }

  function closeServiceModal() {
    document.getElementById("serviceModal").classList.add("hidden");
  }

  async function submitService(event) {
    event.preventDefault();
    BC.setFormError("serviceError", "");
    var id = document.getElementById("serviceEditId").value;
    var requiresQuote = document.getElementById("serviceQuoteInput").checked;
    var payload = {
      name: document.getElementById("serviceNameInput").value.trim(),
      description: document.getElementById("serviceDescInput").value.trim(),
      baseRate: requiresQuote ? 0 : Number(document.getElementById("serviceRateInput").value || 0),
      icon: document.getElementById("serviceIconInput").value,
      requiresQuote: requiresQuote
    };
    if (payload.name.length < 2) { BC.setFormError("serviceError", "Give the service a name."); return; }
    if (payload.description.length < 5) { BC.setFormError("serviceError", "Add a short description."); return; }
    if (!requiresQuote && payload.baseRate <= 0) { BC.setFormError("serviceError", "Enter a base call-out fee, or mark the service as quoted on site."); return; }
    if (id) payload.active = document.getElementById("serviceActiveInput").checked;
    var button = document.getElementById("serviceSave");
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      if (id) {
        await api("/api/admin/services/" + encodeURIComponent(id), { method: "PATCH", body: payload });
        BC.toast("Service updated.", "success");
      } else {
        await api("/api/admin/services", { method: "POST", body: payload });
        BC.toast("Service added.", "success");
      }
      closeServiceModal();
      loadServices();
    } catch (err) {
      BC.setFormError("serviceError", err.message);
    }
    button.disabled = false;
    button.textContent = "Save service";
  }

  async function toggleService(service, button) {
    button.disabled = true;
    try {
      await api("/api/admin/services/" + encodeURIComponent(service.id), {
        method: "PATCH",
        body: { active: !service.active }
      });
      BC.toast(service.active ? "Service hidden from customers." : "Service is visible again.", "success");
      await loadServices();
    } catch (err) {
      BC.toast(err.message, "error");
      button.disabled = false;
    }
  }

  async function deleteService(service) {
    if (!window.confirm("Remove “" + service.name + "”? Bookings that already used it are kept.")) return;
    try {
      await api("/api/admin/services/" + encodeURIComponent(service.id), { method: "DELETE" });
      BC.toast("Service removed.", "success");
      loadServices();
    } catch (err) {
      BC.toast(err.message, "error");
    }
  }

  /* ---------------------------------------------------------------------
     Previous work gallery
  --------------------------------------------------------------------- */
  async function loadPortfolio() {
    var list = document.getElementById("portfolioList");
    try {
      var data = await api("/api/admin/portfolio");
      state.portfolio = data.portfolio || [];
      renderPortfolio();
    } catch (err) {
      list.innerHTML = errorBlock(err.message);
    }
  }

  function portfolioSrc(item) {
    return "/api/uploads/portfolio/" + encodeURIComponent(String(item.filename || "").split("/").pop());
  }

  function renderPortfolio() {
    var list = document.getElementById("portfolioList");
    if (!state.portfolio.length) {
      list.innerHTML = emptyBlock("camera", "No photos yet", "Add your first photo of finished work. It will show under Services on the website.");
      return;
    }
    list.innerHTML = state.portfolio.map(function (item) {
      return '' +
        '<article class="portfolio-admin-card' + (item.active ? "" : " inactive") + '">' +
          '<a class="portfolio-thumb" href="' + portfolioSrc(item) + '" target="_blank" rel="noopener" title="Open full photo">' +
            '<img src="' + portfolioSrc(item) + '" alt="' + esc(item.caption || "Previous work") + '" loading="lazy">' +
            (item.active ? "" : '<span class="portfolio-hidden-tag">Hidden</span>') +
          "</a>" +
          '<div class="portfolio-body">' +
            '<input class="input portfolio-caption" data-pf-caption="' + item.id + '" value="' + esc(item.caption) + '" maxlength="140" placeholder="Add a caption" aria-label="Caption for this photo">' +
            '<div class="portfolio-actions">' +
              '<button type="button" class="btn btn-outline btn-sm" data-pf-action="save" data-id="' + item.id + '">Save caption</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-pf-action="toggle" data-id="' + item.id + '">' + (item.active ? "Hide" : "Show") + "</button>" +
              '<button type="button" class="btn btn-danger btn-sm" data-pf-action="delete" data-id="' + item.id + '">Delete</button>' +
            "</div>" +
          "</div>" +
        "</article>";
    }).join("");
  }

  async function portfolioAction(action, id, button) {
    var item = state.portfolio.filter(function (entry) { return entry.id === id; })[0];
    if (!item) return;
    try {
      if (action === "delete") {
        if (!window.confirm("Remove this photo from the previous-work gallery?")) return;
        await api("/api/admin/portfolio/" + id, { method: "DELETE" });
        BC.toast("Photo removed.", "success");
      } else if (action === "toggle") {
        await api("/api/admin/portfolio/" + id, { method: "PATCH", body: { active: !item.active } });
        BC.toast(item.active ? "Photo hidden from the website." : "Photo is visible again.", "success");
      } else {
        var input = document.querySelector('[data-pf-caption="' + id + '"]');
        await api("/api/admin/portfolio/" + id, { method: "PATCH", body: { caption: input ? input.value.trim() : "" } });
        BC.toast("Caption saved.", "success");
      }
      await loadPortfolio();
    } catch (err) {
      BC.toast(err.message, "error");
      if (button) button.disabled = false;
    }
  }

  function setPortfolioPreview(dataUrl) {
    state.portfolioPhoto = dataUrl || null;
    var preview = document.getElementById("portfolioPreview");
    preview.innerHTML = dataUrl
      ? '<div class="file-preview"><img src="' + dataUrl + '" alt="Selected photo preview"><button type="button" id="portfolioClear" aria-label="Remove selected photo">' + icon("x", 14) + "</button></div>"
      : "";
    var clear = document.getElementById("portfolioClear");
    if (clear) clear.addEventListener("click", function () { setPortfolioPreview(null); document.getElementById("portfolioFile").value = ""; });
  }

  async function pickPortfolioFile(file) {
    if (!file) return;
    BC.setFormError("portfolioError", "");
    try {
      var dataUrl = await BC.compressImage(file, 1500, 0.82);
      setPortfolioPreview(dataUrl);
    } catch (err) {
      BC.setFormError("portfolioError", err.message);
    }
  }

  async function submitPortfolio(event) {
    event.preventDefault();
    BC.setFormError("portfolioError", "");
    if (!state.portfolioPhoto) { BC.setFormError("portfolioError", "Choose a photo first."); return; }
    var button = document.getElementById("portfolioUploadBtn");
    button.disabled = true;
    button.textContent = "Uploading…";
    try {
      await api("/api/admin/portfolio", {
        method: "POST",
        body: { photo: state.portfolioPhoto, caption: document.getElementById("portfolioCaption").value.trim() }
      });
      setPortfolioPreview(null);
      document.getElementById("portfolioFile").value = "";
      document.getElementById("portfolioCaption").value = "";
      BC.toast("Photo added to the gallery.", "success");
      await loadPortfolio();
    } catch (err) {
      BC.setFormError("portfolioError", err.message);
    }
    button.disabled = false;
    button.innerHTML = icon("plus", 18) + "Add to gallery";
  }

  /* ---------------------------------------------------------------------
     Reviews
  --------------------------------------------------------------------- */
  async function loadReviews() {
    var content = document.getElementById("reviewsContent");
    try {
      var data = await api("/api/admin/reviews");
      state.reviews = data.reviews || [];
      renderReviews(data.reviews || [], data.stats || { count: 0, average: 0, distribution: [0, 0, 0, 0, 0] });
    } catch (err) {
      content.innerHTML = errorBlock(err.message);
    }
  }

  function renderReviews(reviews, stats) {
    var content = document.getElementById("reviewsContent");
    var summary = '<div class="card-panel"><div class="rating-summary">' +
      '<span class="big">' + (stats.count ? Number(stats.average).toFixed(1) : "—") + "</span>" +
      '<div><div>' + BC.stars(Math.round(stats.average || 0), 18) + "</div>" +
      '<div class="meta">' + stats.count + " verified review" + (stats.count === 1 ? "" : "s") + "</div></div>" +
      '<div style="margin-left:auto;min-width:200px;display:grid;gap:6px;">' +
      [5, 4, 3, 2, 1].map(function (star) {
        var percent = stats.count ? Math.round(((stats.distribution[star - 1] || 0) / stats.count) * 100) : 0;
        return '<div class="rating-bar"><span>' + star + " ★</span><span class=\"track\"><span class=\"fill\" style=\"width:" + percent + '%"></span></span><span>' + (stats.distribution[star - 1] || 0) + "</span></div>";
      }).join("") + "</div></div></div>";

    var list = reviews.length ? reviews.map(function (review) {
      var photos = (review.photos || []).map(function (file) {
        return '<a href="/api/uploads/reviews/' + encodeURIComponent(file.split("/").pop()) + '" target="_blank" rel="noopener">' +
          '<img src="/api/uploads/reviews/' + encodeURIComponent(file.split("/").pop()) + '" alt="Review photo" loading="lazy"></a>';
      }).join("");
      return '' +
        '<article class="review-admin-card">' +
          '<div class="review-admin-top">' +
            '<span class="avatar">' + esc(BC.initials(review.author)) + "</span>" +
            '<span class="who"><strong>' + esc(review.author) + "</strong>" +
              "<span>" + esc(review.bookingRef || "") + " · " + esc(review.serviceName || "") +
              (review.bookingDate ? " · " + BC.prettyDate(review.bookingDate) : "") + "</span></span>" +
            '<span class="review-stars">' + BC.stars(review.rating, 16) + "</span>" +
          "</div>" +
          (review.comment ? '<p class="comment">“' + esc(review.comment) + '”</p>' : '<p class="comment muted">No comment left.</p>') +
          (photos ? '<div class="detail-photos" style="margin-bottom:10px;">' + photos + "</div>" : "") +
          (review.reply ? '<div class="review-existing-reply"><strong>Your reply</strong>' + esc(review.reply) + "</div>" : "") +
          '<div class="review-reply-editor">' +
            '<textarea class="textarea" id="reply-' + review.id + '" maxlength="1000" placeholder="Write a public reply to this review…">' + esc(review.reply || "") + "</textarea>" +
            '<div class="reply-actions"><button type="button" class="btn btn-dark btn-sm" data-review-reply="' + review.id + '">' +
              (review.reply ? "Update reply" : "Post reply") + "</button></div>" +
          "</div>" +
        "</article>";
    }).join("") : emptyBlock("star", "No reviews yet", "Verified reviews appear here once completed bookings are reviewed.");

    content.innerHTML = summary + '<div class="review-admin-list">' + list + "</div>";
  }

  async function saveReviewReply(id, button) {
    var textarea = document.getElementById("reply-" + id);
    if (!textarea) return;
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      await api("/api/admin/reviews/" + id, { method: "PATCH", body: { reply: textarea.value } });
      BC.toast("Reply saved. It is now public.", "success");
      await loadReviews();
    } catch (err) {
      BC.toast(err.message, "error");
      button.disabled = false;
      button.textContent = "Post reply";
    }
  }

  /* ---------------------------------------------------------------------
     Messages and activity
  --------------------------------------------------------------------- */
  async function loadMessages() {
    var list = document.getElementById("messagesList");
    try {
      var data = await api("/api/admin/notifications");
      state.notifications = data.notifications || [];
      renderMessages();
    } catch (err) {
      list.innerHTML = errorBlock(err.message);
    }
  }

  function renderMessages() {
    var list = document.getElementById("messagesList");
    if (!state.notifications.length) {
      list.innerHTML = emptyBlock("bell", "No messages yet", "Booking confirmations and receipts will be logged here.");
      return;
    }
    list.innerHTML = state.notifications.map(function (item) {
      return '' +
        '<article class="message-card">' +
          '<span class="message-channel ' + esc(item.channel) + '">' + icon(channelIcon(item.channel), 18) + "</span>" +
          '<div class="message-main">' +
            '<div class="meta"><strong>' + esc(item.channel.toUpperCase()) + "</strong>" +
              "<span>" + esc(item.recipient) + "</span>" +
              (item.reference ? "<span>" + esc(item.reference) + "</span>" : "") +
              "<span>" + esc(BC.prettyStamp(item.createdAt)) + "</span></div>" +
            (item.subject ? '<div class="small" style="font-weight:700;margin-bottom:2px;">' + esc(item.subject) + "</div>" : "") +
            '<p class="body">' + esc(item.body) + "</p>" +
          "</div>" +
          '<div class="message-side">' +
            '<span class="badge ' + notificationBadge(item.status) + '">' + esc(item.status) + "</span>" +
            (item.status === "queued" ? '<button type="button" class="btn btn-outline btn-sm" data-msg-sent="' + item.id + '">Mark sent</button>' : "") +
          "</div>" +
        "</article>";
    }).join("");
  }

  async function markMessageSent(id, button) {
    button.disabled = true;
    try {
      await api("/api/admin/notifications/" + id, { method: "PATCH", body: { status: "sent" } });
      BC.toast("Message marked as sent.", "success");
      await loadMessages();
      refreshBadges();
    } catch (err) {
      BC.toast(err.message, "error");
      button.disabled = false;
    }
  }

  async function loadActivity() {
    var list = document.getElementById("activityList");
    try {
      var data = await api("/api/admin/activity");
      var activity = data.activity || [];
      list.innerHTML = activity.length ? activity.map(function (entry) {
        return '<div class="activity-row"><span class="activity-dot"></span>' +
          "<span>" + esc(entry.text) + ' <span class="muted">· ' + esc(entry.user) + "</span></span>" +
          '<span class="when">' + esc(BC.prettyStamp(entry.createdAt)) + "</span></div>";
      }).join("") : emptyBlock("list", "Nothing recorded yet", "Activity appears as bookings and payments are handled.");
    } catch (err) {
      list.innerHTML = errorBlock(err.message);
    }
  }

  /* ---------------------------------------------------------------------
     Wiring
  --------------------------------------------------------------------- */
  function wireStatic() {
    document.getElementById("adminNav").addEventListener("click", function (event) {
      var button = event.target.closest("button[data-view]");
      if (button) setView(button.getAttribute("data-view"));
    });

    document.getElementById("refreshBtn").addEventListener("click", async function () {
      var button = this;
      button.classList.add("spin");
      await refreshCurrent(false);
      refreshBadges();
      button.classList.remove("spin");
    });

    document.getElementById("logoutBtn").addEventListener("click", async function () {
      try { await api("/api/auth/logout", { method: "POST" }); } catch (err) { /* ignore */ }
      window.location.reload();
    });

    /* Dashboard click-through */
    document.getElementById("dashboardContent").addEventListener("click", function (event) {
      var open = event.target.closest("[data-open-ref]");
      if (open) { openBooking(open.getAttribute("data-open-ref")); return; }
      var go = event.target.closest("[data-go]");
      if (go) setView(go.getAttribute("data-go"));
    });
    document.getElementById("dashboardContent").addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      var open = event.target.closest("[data-open-ref]");
      if (open) { event.preventDefault(); openBooking(open.getAttribute("data-open-ref")); }
    });

    /* Booking filters */
    document.getElementById("statusTabs").addEventListener("click", function (event) {
      var button = event.target.closest("button[data-status]");
      if (!button) return;
      document.querySelectorAll("#statusTabs button").forEach(function (tab) { tab.classList.remove("active"); });
      button.classList.add("active");
      state.filters.status = button.getAttribute("data-status");
      loadBookings(false);
    });
    document.getElementById("bookingSearch").addEventListener("input", debounce(function () {
      state.filters.q = this.value.trim();
      loadBookings(true);
    }, 320));
    document.getElementById("bookingFrom").addEventListener("change", function () {
      state.filters.from = this.value;
      loadBookings(true);
    });
    document.getElementById("bookingTo").addEventListener("change", function () {
      state.filters.to = this.value;
      loadBookings(true);
    });
    document.getElementById("clearFilters").addEventListener("click", function () {
      state.filters = { status: "all", q: "", from: "", to: "" };
      document.getElementById("bookingSearch").value = "";
      document.getElementById("bookingFrom").value = "";
      document.getElementById("bookingTo").value = "";
      document.querySelectorAll("#statusTabs button").forEach(function (tab) {
        tab.classList.toggle("active", tab.getAttribute("data-status") === "all");
      });
      loadBookings(false);
    });

    document.getElementById("bookingsList").addEventListener("click", function (event) {
      var action = event.target.closest("[data-action]");
      if (action) {
        runBookingAction(action.getAttribute("data-ref"), action.getAttribute("data-action"), action);
        return;
      }
      var open = event.target.closest("[data-open-ref]");
      if (open) openBooking(open.getAttribute("data-open-ref"));
    });

    /* Finance click-through */
    document.getElementById("financeContent").addEventListener("click", function (event) {
      var open = event.target.closest("[data-open-ref]");
      if (open) openBooking(open.getAttribute("data-open-ref"));
    });

    /* Booking modal */
    document.getElementById("bookingModalClose").addEventListener("click", closeBookingModal);
    document.getElementById("bookingModal").addEventListener("click", function (event) {
      if (event.target === this) closeBookingModal();
    });

    /* Services */
    document.getElementById("addServiceBtn").addEventListener("click", function () { openServiceModal(null); });
    document.getElementById("serviceModalClose").addEventListener("click", closeServiceModal);
    document.getElementById("serviceCancel").addEventListener("click", closeServiceModal);
    document.getElementById("serviceModal").addEventListener("click", function (event) {
      if (event.target === this) closeServiceModal();
    });
    document.getElementById("serviceForm").addEventListener("submit", submitService);
    document.getElementById("servicesList").addEventListener("click", function (event) {
      var button = event.target.closest("[data-svc-action]");
      if (!button) return;
      var service = state.services.filter(function (item) { return item.id === button.getAttribute("data-id"); })[0];
      if (!service) return;
      var action = button.getAttribute("data-svc-action");
      if (action === "edit") openServiceModal(service);
      else if (action === "toggle") toggleService(service, button);
      else if (action === "delete") deleteService(service);
    });

    /* Previous work gallery */
    var portfolioDrop = document.getElementById("portfolioDrop");
    var portfolioFile = document.getElementById("portfolioFile");
    document.getElementById("portfolioDropIcon").innerHTML = icon("camera", 28);
    portfolioDrop.addEventListener("click", function () { portfolioFile.click(); });
    portfolioDrop.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); portfolioFile.click(); }
    });
    portfolioFile.addEventListener("change", function () { pickPortfolioFile(portfolioFile.files[0]); });
    ["dragenter", "dragover"].forEach(function (name) {
      portfolioDrop.addEventListener(name, function (event) {
        event.preventDefault();
        portfolioDrop.classList.add("dragover");
      });
    });
    ["dragleave", "dragend"].forEach(function (name) {
      portfolioDrop.addEventListener(name, function () { portfolioDrop.classList.remove("dragover"); });
    });
    portfolioDrop.addEventListener("drop", function (event) {
      event.preventDefault();
      portfolioDrop.classList.remove("dragover");
      if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]) pickPortfolioFile(event.dataTransfer.files[0]);
    });
    document.getElementById("portfolioForm").addEventListener("submit", submitPortfolio);
    document.getElementById("portfolioList").addEventListener("click", function (event) {
      var button = event.target.closest("[data-pf-action]");
      if (button) portfolioAction(button.getAttribute("data-pf-action"), Number(button.getAttribute("data-id")), button);
    });

    /* Reviews */
    document.getElementById("reviewsContent").addEventListener("click", function (event) {
      var button = event.target.closest("[data-review-reply]");
      if (button) saveReviewReply(button.getAttribute("data-review-reply"), button);
    });

    /* Messages */
    document.getElementById("messagesRefresh").addEventListener("click", function () { loadMessages(); });
    document.getElementById("messagesList").addEventListener("click", function (event) {
      var button = event.target.closest("[data-msg-sent]");
      if (button) markMessageSent(button.getAttribute("data-msg-sent"), button);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!document.getElementById("serviceModal").classList.contains("hidden")) closeServiceModal();
      if (!document.getElementById("bookingModal").classList.contains("hidden")) closeBookingModal();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    wireStatic();
    boot();
  });
})();
