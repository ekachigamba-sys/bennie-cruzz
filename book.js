/* Booking flow — service, schedule, map location, photos and Mobile Money. */

(function () {
  "use strict";

  var BC = window.BC;
  var state = {
    services: [],
    selected: null,
    map: null,
    marker: null,
    coords: null,
    picker: null,
    activePayment: null,
    currentBooking: null,
    poll: null,
    submitting: false,
    user: null
  };
  var PAYMENT_MODE = "mock";

  function localDateKey(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function serviceById(id) {
    return state.services.filter(function (service) { return service.id === id; })[0] || null;
  }

  function renderServices() {
    var picker = document.getElementById("servicePicker");
    if (!state.services.length) {
      picker.innerHTML = '<div class="data-error" style="grid-column: 1 / -1;">Services could not be loaded. Please refresh or WhatsApp Benson on +27 78 088 0507.</div>';
      return;
    }
    picker.innerHTML = state.services.map(function (service) {
      return '' +
        '<div class="service-option">' +
          '<input type="radio" name="serviceChoice" id="svc-' + BC.escapeHtml(service.id) + '" value="' + BC.escapeHtml(service.id) + '">' +
          '<label for="svc-' + BC.escapeHtml(service.id) + '">' +
            '<span class="so-icon">' + BC.icon(service.icon, 18) + "</span>" +
            "<span><strong>" + BC.escapeHtml(service.name) + "</strong>" +
            "<span>" + (service.requiresQuote ? "On-site quote" : "From " + BC.money(service.baseRate)) + "</span></span>" +
          "</label>" +
        "</div>";
    }).join("");
    picker.querySelectorAll("input[name=serviceChoice]").forEach(function (input) {
      input.addEventListener("change", function () { selectService(input.value); });
    });
    var wanted = BC.queryParam("service");
    var initial = serviceById(wanted) || state.services[0];
    var radio = document.getElementById("svc-" + initial.id);
    if (radio) radio.checked = true;
    selectService(initial.id);
  }

  function selectService(id) {
    var service = serviceById(id);
    if (!service) return;
    state.selected = service;
    document.getElementById("serviceId").value = service.id;

    var quote = !!service.requiresQuote;
    document.getElementById("quotePanel").style.display = quote ? "block" : "none";
    document.getElementById("paymentPanel").style.display = quote ? "none" : "block";
    document.getElementById("sumService").textContent = service.name;
    document.getElementById("sumTotal").textContent = quote ? "To be quoted" : BC.money(service.baseRate);
    document.getElementById("sumTotalLabel").textContent = quote ? "On-site quote" : "Base call-out fee";
    document.getElementById("sumPayment").textContent = quote ? "No payment now" : paymentMethodLabel();
    document.getElementById("paymentIntro").textContent = quote
      ? "This service is quoted on site. No payment is needed to request the visit."
      : "Secure your slot with Mobile Money. The base fee is deducted from the final bill.";
    document.getElementById("sumNote").innerHTML = BC.icon("shield", 16) +
      "<span>" + (quote
        ? "Benson will inspect the job, agree the price with you, then confirm the visit. Nothing is charged now."
        : "The call-out fee secures your slot. Any extra materials or work are agreed with you first.") + "</span>";
    updateSummary();
  }

  function paymentMethodLabel() {
    var checked = document.querySelector('input[name="paymentMethod"]:checked');
    if (!checked) return "Mobile Money";
    return checked.value === "airtel" ? "Airtel Money" : "MTN MoMo";
  }

  function updateSummary() {
    var date = document.getElementById("date").value;
    var time = document.getElementById("time").value;
    document.getElementById("sumDate").textContent = date ? BC.prettyDate(date) : "—";
    document.getElementById("sumTime").textContent = time ? BC.prettyTime(time) : "—";
    var address = document.getElementById("address").value.trim();
    if (address) {
      document.getElementById("sumAddress").textContent = address.length > 42 ? address.slice(0, 40) + "…" : address;
    } else if (state.coords) {
      document.getElementById("sumAddress").textContent = "Pin shared · " + state.coords.lat.toFixed(4) + ", " + state.coords.lng.toFixed(4);
    } else {
      document.getElementById("sumAddress").textContent = "Not shared yet";
    }
    if (state.selected && !state.selected.requiresQuote) {
      document.getElementById("sumPayment").textContent = paymentMethodLabel();
    }
  }

  function showCoords() {
    var badge = document.getElementById("coordBadge");
    var link = document.getElementById("openMaps");
    if (!state.coords) {
      badge.style.display = "none";
      link.style.display = "none";
      return;
    }
    badge.textContent = state.coords.lat.toFixed(5) + ", " + state.coords.lng.toFixed(5);
    badge.style.display = "inline-block";
    link.style.display = "inline-flex";
    link.href = "https://www.google.com/maps?q=" + state.coords.lat + "," + state.coords.lng;
  }

  function setPin(lat, lng, options) {
    var opts = options || {};
    state.coords = { lat: Number(lat), lng: Number(lng) };
    if (state.map) {
      if (!state.marker) {
        state.marker = window.L.marker([lat, lng], { draggable: true }).addTo(state.map);
        state.marker.on("dragend", function () {
          var position = state.marker.getLatLng();
          setPin(position.lat, position.lng, { recenter: false, reverse: true });
        });
      } else {
        state.marker.setLatLng([lat, lng]);
      }
      if (opts.recenter) state.map.setView([lat, lng], Math.max(state.map.getZoom(), 15));
    }
    showCoords();
    updateSummary();
    if (opts.reverse) reverseGeocode(lat, lng);
  }

  async function reverseGeocode(lat, lng) {
    if (document.getElementById("address").value.trim()) return;
    try {
      var response = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" + lat + "&lon=" + lng + "&accept-language=en", {
        headers: { Accept: "application/json" }
      });
      if (!response.ok) return;
      var data = await response.json();
      if (data && data.display_name && !document.getElementById("address").value.trim()) {
        document.getElementById("address").value = data.display_name.split(",").slice(0, 4).join(", ");
        updateSummary();
      }
    } catch (err) { /* offline or rate-limited: the address field remains available */ }
  }

  function initMap() {
    var shell = document.getElementById("bookingMap");
    if (!window.L) {
      document.getElementById("bookingMap").style.display = "none";
      document.getElementById("mapFallback").style.display = "flex";
      document.getElementById("mapHint").textContent = "Map unavailable — type your address below.";
      return;
    }
    state.map = window.L.map(shell, { scrollWheelZoom: false, zoomControl: true }).setView([-34.0351, 23.0465], 12);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(state.map);
    state.map.on("click", function (event) {
      setPin(event.latlng.lat, event.latlng.lng, { recenter: false, reverse: true });
    });
  }

  function shareLocation() {
    var button = document.getElementById("shareLocation");
    if (!navigator.geolocation) {
      BC.toast("This browser cannot share a location. Please type your address or drop a pin.", "error");
      return;
    }
    button.disabled = true;
    var original = button.innerHTML;
    button.textContent = "Locating…";
    navigator.geolocation.getCurrentPosition(function (position) {
      setPin(position.coords.latitude, position.coords.longitude, { recenter: true, reverse: true });
      BC.toast("Location shared. Adjust the pin if the gate is slightly off.", "success");
      button.disabled = false;
      button.innerHTML = original;
    }, function (error) {
      button.disabled = false;
      button.innerHTML = original;
      var message = error && error.code === 1
        ? "Location permission was denied. Type your address or drop a pin on the map instead."
        : "We could not get your location. Please type your address or drop a pin.";
      BC.toast(message, "error");
      document.getElementById("address").focus();
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  function showAccountBanner(user) {
    var banner = document.getElementById("accountBanner");
    var fields = document.getElementById("accountFields");
    if (user) {
      banner.style.display = "flex";
      banner.innerHTML = BC.icon("check", 18) +
        "<span><strong>Signed in as " + BC.escapeHtml(user.name) + ".</strong> This booking will appear in your <a href=\"account.html\">account</a>, along with its receipt.</span>";
      banner.style.background = "var(--success-soft)";
      banner.style.color = "var(--success)";
      fields.style.display = "none";
      document.getElementById("name").value = user.name || "";
      document.getElementById("phone").value = user.phone || "";
      document.getElementById("email").value = user.email || "";
      if (user.address) document.getElementById("address").value = user.address;
      if (user.phone) document.getElementById("paymentPhone").value = user.phone;
      if (user.lat != null && user.lng != null) setPin(user.lat, user.lng, { recenter: true });
      updateSummary();
    } else {
      banner.style.display = "flex";
      banner.innerHTML = BC.icon("user", 18) +
        "<span><strong>Booking as a guest.</strong> Already have an account? <a href=\"login.html?next=book.html\">Sign in</a> to save this booking to your profile.</span>";
      fields.style.display = "block";
    }
  }

  function openGate(payment, booking) {
    state.activePayment = payment;
    state.currentBooking = booking;
    document.getElementById("gateRef").textContent = booking.ref;
    document.getElementById("gateTitle").textContent = "Approve on your phone";
    document.getElementById("gateText").innerHTML = "A " + (payment.method === "airtel" ? "Airtel Money" : "MTN MoMo") +
      " request for <strong>" + BC.money(payment.amount) + "</strong> has been sent to your phone. Enter your PIN to secure the booking.";
    document.getElementById("gateDemo").style.display = PAYMENT_MODE === "mock" ? "block" : "none";
    document.getElementById("paymentGate").style.display = "grid";
    document.getElementById("approveDemo").disabled = false;
    startPolling(payment.id, booking);
  }

  function closeGate() {
    document.getElementById("paymentGate").style.display = "none";
    if (state.poll) { clearInterval(state.poll); state.poll = null; }
  }

  function startPolling(paymentId, booking) {
    if (state.poll) clearInterval(state.poll);
    state.poll = setInterval(async function () {
      try {
        var result = await BC.api("/api/payments/" + encodeURIComponent(paymentId) + "/status");
        if (result.payment.status === "successful") {
          closeGate();
          booking.paymentStatus = "paid";
          showConfirm(booking);
          BC.toast("Payment approved. Your booking is confirmed.", "success");
        } else if (result.payment.status === "failed") {
          document.getElementById("gateTitle").textContent = "Payment not approved";
          document.getElementById("gateText").textContent = "The prompt was declined or timed out. Try again from the booking page, or call Benson on +27 78 088 0507.";
          document.getElementById("approveDemo").disabled = true;
        }
      } catch (err) { /* keep polling silently */ }
    }, 4000);
  }

  async function approveDemo() {
    if (!state.activePayment) return;
    var button = document.getElementById("approveDemo");
    button.disabled = true;
    button.textContent = "Approving…";
    try {
      var result = await BC.api("/api/payments/mock/" + encodeURIComponent(state.activePayment.id) + "/approve", { method: "POST" });
      if (state.currentBooking) state.currentBooking.paymentStatus = "paid";
      closeGate();
      showConfirm(result.booking || state.currentBooking);
      BC.toast("Payment approved. Booking confirmed.", "success");
    } catch (err) {
      button.disabled = false;
      button.textContent = "Simulate Mobile Money approval";
      BC.toast(err.message, "error");
    }
  }

  async function retryPayment(booking) {
    var method = (booking.paymentMethod === "airtel") ? "airtel" : "mtn";
    var phone = document.getElementById("paymentPhone").value.replace(/[^0-9]/g, "") || (booking.phone || "");
    try {
      var result = await BC.api("/api/bookings/" + encodeURIComponent(booking.ref) + "/pay", {
        method: "POST",
        body: { paymentMethod: method, paymentPhone: phone }
      });
      if (result.paymentMode === "mock") {
        openGate(result.payment, booking);
      } else if (result.payment && result.payment.checkoutUrl) {
        window.location.href = result.payment.checkoutUrl;
      }
    } catch (err) {
      BC.toast(err.message, "error");
    }
  }

  function showConfirm(booking) {
    if (!booking) return;
    state.currentBooking = booking;
    document.getElementById("bookingLayout").style.display = "none";
    var section = document.getElementById("confirmSection");
    section.style.display = "block";
    var paid = booking.paymentStatus === "paid";
    var quote = booking.paymentStatus === "quote";
    var pending = booking.paymentStatus === "pending" || booking.paymentStatus === "unpaid" || booking.paymentStatus === "failed";
    var heading = paid ? "You’re booked and paid." : quote ? "Quote visit requested." : "Booking received.";
    var iconName = paid ? "check" : "clock";
    var intro = paid
      ? "Benson has your request and payment. You’ll get a confirmation on WhatsApp, and the receipt is available under Track booking."
      : quote
        ? "Benson will review the details, visit to quote the job, and confirm the price with you before any work starts."
        : "Your slot is reserved while the Mobile Money approval is pending. Open Track booking any time to check the status.";

    var paymentLine = quote ? "On-site quote" : paid ? BC.money(booking.amount) + " · Paid" : BC.money(booking.amount) + " · Awaiting approval";
    document.getElementById("confirmCard").innerHTML = '' +
      '<div class="confirm-icon">' + BC.icon(iconName, 32) + "</div>" +
      "<h1>" + heading + "</h1>" +
      '<p class="muted" style="max-width: 520px; margin: 0 auto 6px;">' + intro + "</p>" +
      '<div class="confirm-ref" id="confirmRef">' + BC.escapeHtml(booking.ref) + "</div>" +
      '<div class="confirm-grid">' +
        '<div class="confirm-item"><span>Service</span><strong>' + BC.escapeHtml(booking.serviceName) + "</strong></div>" +
        '<div class="confirm-item"><span>When</span><strong>' + BC.prettyDate(booking.date) + " · " + BC.prettyTime(booking.time) + "</strong></div>" +
        '<div class="confirm-item"><span>Payment</span><strong>' + BC.escapeHtml(paymentLine) + "</strong></div>" +
        '<div class="confirm-item"><span>Where</span><strong>' + BC.escapeHtml(booking.address || "Pin shared") + "</strong></div>" +
      "</div>" +
      (pending ? '<div class="notice warn" style="text-align:left;">' + BC.icon("clock", 17) +
        "<span>The booking is not financially confirmed until the Mobile Money prompt is approved. " +
        '<button type="button" class="btn btn-dark btn-sm" id="confirmPay" style="margin-top:8px;">Complete payment</button></span></div>' : "") +
      '<div class="confirm-actions">' +
        '<a class="btn btn-primary" href="track.html?ref=' + encodeURIComponent(booking.ref) + '">Track booking &amp; receipt</a>' +
        '<a class="btn btn-outline" href="account.html">My bookings</a>' +
        '<a class="btn btn-outline" data-wa="Hello Bennie Cruzz, I have a question about booking ' + encodeURIComponent(booking.ref) + '." href="#" target="_blank" rel="noopener">WhatsApp Benson</a>' +
      "</div>" +
      '<p class="tiny muted" style="margin-top: 20px;">Keep your reference safe: <strong>' + BC.escapeHtml(booking.ref) + "</strong> · A confirmation has been queued to " + BC.escapeHtml(booking.phone) + (booking.email ? " and " + BC.escapeHtml(booking.email) : "") + ".</p>";

    var payButton = document.getElementById("confirmPay");
    if (payButton) payButton.addEventListener("click", function () { retryPayment(booking); });
    var wa = document.querySelector('#confirmCard [data-wa]');
    if (wa) wa.setAttribute("href", BC.waHref("Hello Bennie Cruzz, I have a question about booking " + booking.ref + "."));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function collect() {
    BC.setFormError("bookingError", "");
    var service = state.selected;
    if (!service) throw new Error("Choose a service to book.");
    var date = document.getElementById("date").value;
    var time = document.getElementById("time").value;
    if (!date) throw new Error("Choose a preferred date.");
    if (date < localDateKey()) throw new Error("Please choose today or a future date.");
    if (!time) throw new Error("Choose a preferred time.");
    var name = document.getElementById("name").value.trim();
    var phone = document.getElementById("phone").value.replace(/[^0-9]/g, "");
    if (name.length < 2) throw new Error("Please enter your full name.");
    if (phone.length < 9) throw new Error("Enter a valid phone number so Benson can reach you.");
    var address = document.getElementById("address").value.trim();
    if (!state.coords && address.length < 4) throw new Error("Share your location or type your address so Benson can find you.");

    var method = null;
    var paymentPhone = null;
    if (!service.requiresQuote) {
      var checked = document.querySelector('input[name="paymentMethod"]:checked');
      method = checked ? checked.value : "mtn";
      paymentPhone = document.getElementById("paymentPhone").value.replace(/[^0-9]/g, "");
      if (paymentPhone.length < 9) throw new Error("Enter the Mobile Money number that will approve the payment.");
    }

    var payload = {
      serviceId: service.id,
      date: date,
      time: time,
      name: name,
      phone: phone,
      email: document.getElementById("email").value.trim(),
      address: address,
      notes: document.getElementById("notes").value.trim(),
      paymentMethod: method,
      paymentPhone: paymentPhone,
      photos: state.picker ? state.picker.files.map(function (file) { return file.dataUrl; }) : []
    };
    if (state.coords) { payload.lat = state.coords.lat; payload.lng = state.coords.lng; }
    var password = document.getElementById("newPassword").value;
    if (!state.user && password.length >= 8) payload.password = password;
    return payload;
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (state.submitting) return;
    var button = document.getElementById("submitBooking");
    var payload;
    try {
      payload = collect();
    } catch (err) {
      BC.setFormError("bookingError", err.message);
      document.getElementById("bookingError").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    state.submitting = true;
    button.disabled = true;
    var label = button.textContent;
    button.textContent = "Creating your booking…";
    try {
      var result = await BC.api("/api/bookings", { method: "POST", body: payload });
      state.currentBooking = result.booking;
      state.activePayment = result.payment;
      if (result.accountCreated) BC.toast("Account created — this booking is saved to your profile.", "success");

      if (result.paymentError) {
        BC.toast(result.paymentError, "error");
        showConfirm(result.booking);
      } else if (result.payment && result.payment.checkoutUrl) {
        if (result.booking.email) window.localStorage.setItem("bennie_pending_ref", result.booking.ref);
        window.location.href = result.payment.checkoutUrl;
      } else if (result.payment && result.paymentMode === "mock" && result.payment.status === "pending") {
        openGate(result.payment, result.booking);
        document.getElementById("gateDemo").style.display = "block";
      } else {
        showConfirm(result.booking);
      }
    } catch (err) {
      BC.setFormError("bookingError", err.message);
      document.getElementById("bookingError").scrollIntoView({ behavior: "smooth", block: "center" });
      button.disabled = false;
      button.textContent = label;
      state.submitting = false;
      return;
    }
    state.submitting = false;
  }

  function setupDateTime() {
    var date = document.getElementById("date");
    var tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    date.min = localDateKey();
    date.value = localDateKey(tomorrow);
    date.addEventListener("change", updateSummary);
    var select = document.getElementById("time");
    select.innerHTML = BC.timeSlots().map(function (slot) {
      return '<option value="' + slot.value + '"' + (slot.value === "09:00" ? " selected" : "") + ">" + slot.label + "</option>";
    }).join("");
    select.addEventListener("change", updateSummary);
    updateSummary();
  }

  async function init() {
    setupDateTime();
    initMap();
    state.picker = BC.setupImagePicker({ inputId: "photoInput", dropId: "photoDrop", previewId: "photoPreview", max: 3 });

    document.getElementById("shareLocation").addEventListener("click", shareLocation);
    document.getElementById("address").addEventListener("input", updateSummary);
    document.querySelectorAll('input[name="paymentMethod"]').forEach(function (radio) {
      radio.addEventListener("change", updateSummary);
    });
    document.getElementById("phone").addEventListener("blur", function () {
      var momo = document.getElementById("paymentPhone");
      if (!momo.value.trim()) momo.value = this.value.trim();
    });
    document.getElementById("notes").addEventListener("input", function () {
      document.getElementById("notesCount").textContent = this.value.length;
    });
    document.getElementById("bookingForm").addEventListener("submit", submitBooking);
    document.getElementById("approveDemo").addEventListener("click", approveDemo);
    document.getElementById("gateLater").addEventListener("click", function () {
      closeGate();
      if (state.currentBooking) showConfirm(state.currentBooking);
    });

    try {
      var results = await Promise.all([
        BC.api("/api/catalog"),
        BC.api("/api/auth/status").catch(function () { return { user: null }; })
      ]);
      var catalog = results[0];
      state.user = results[1].user;
      PAYMENT_MODE = catalog.paymentsMode || "mock";
      state.services = catalog.services || [];
      showAccountBanner(state.user);
      renderServices();
      updateSummary();
    } catch (err) {
      document.getElementById("servicePicker").innerHTML =
        '<div class="data-error" style="grid-column: 1 / -1;">Could not load services. Please refresh the page or WhatsApp Benson on +27 78 088 0507.</div>';
      document.getElementById("submitBooking").disabled = true;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
