/* Customer account — profile, bookings and reviews. */

(function () {
  "use strict";

  var BC = window.BC;
  var user = null;

  function bookingItem(booking) {
    var payment = booking.paymentStatus === "quote" ? "On-site quote" : BC.money(booking.amount) + " · " + BC.paymentLabel(booking.paymentStatus);
    var actions = '' +
      '<a class="btn btn-outline btn-sm" href="track.html?ref=' + encodeURIComponent(booking.ref) + '">Track &amp; receipt</a>';
    if (booking.status === "completed" && !booking.review) {
      actions += '<a class="btn btn-primary btn-sm" href="review.html?token=' + encodeURIComponent(booking.reviewToken) + '">Leave a review</a>';
    }
    return '' +
      '<article class="booking-item">' +
        '<div class="booking-item-top">' +
          "<div><span class=\"booking-ref\">" + BC.escapeHtml(booking.ref) + "</span><h3>" + BC.escapeHtml(booking.serviceName) + "</h3></div>" +
          BC.statusBadge(booking.status) +
        "</div>" +
        '<div class="booking-meta">' +
          "<span>" + BC.icon("calendar", 15) + BC.prettyDate(booking.date) + " · " + BC.prettyTime(booking.time) + "</span>" +
          "<span>" + BC.icon("money", 15) + payment + "</span>" +
          (booking.address ? "<span>" + BC.icon("pin", 15) + BC.escapeHtml(booking.address) + "</span>" : "") +
        "</div>" +
        (booking.review ? '<div class="review-mini">' + BC.stars(booking.review.rating, 14) +
          (booking.review.comment ? "<div>“" + BC.escapeHtml(booking.review.comment) + "”</div>" : "") + "</div>" : "") +
        '<div class="booking-item-actions">' + actions + "</div>" +
      "</article>";
  }

  async function loadBookings() {
    var list = document.getElementById("bookingList");
    try {
      var data = await BC.api("/api/my/bookings");
      if (!data.bookings.length) {
        list.innerHTML = '' +
          '<div class="empty-state">' +
            BC.icon("calendar", 46) +
            "<h3>No bookings yet</h3>" +
            "<p>When you book a service it will appear here with its status, receipt and review link.</p>" +
            '<a class="btn btn-primary" href="book.html">Book your first service</a>' +
          "</div>";
        return;
      }
      list.innerHTML = data.bookings.map(bookingItem).join("");
    } catch (err) {
      if (err.status === 401) { window.location.href = "login.html?next=account.html"; return; }
      list.innerHTML = '<div class="data-error">' + BC.escapeHtml(err.message) + "</div>";
    }
  }

  function fillProfile() {
    document.getElementById("accountAvatar").textContent = BC.initials(user.name);
    document.getElementById("accountName").textContent = user.name;
    document.getElementById("accountContact").textContent = user.email || user.phone || "";
    document.getElementById("profileName").value = user.name || "";
    document.getElementById("profilePhone").value = user.phone || "";
    document.getElementById("profileEmail").value = user.email || "";
    document.getElementById("profileAddress").value = user.address || "";
  }

  async function init() {
    try {
      var status = await BC.api("/api/auth/status");
      if (!status.user) { window.location.href = "login.html?next=account.html"; return; }
      user = status.user;
    } catch (err) {
      window.location.href = "login.html?next=account.html";
      return;
    }
    fillProfile();
    loadBookings();

    document.getElementById("profileForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      BC.setFormError("profileError", "");
      var button = document.getElementById("profileSave");
      button.disabled = true;
      try {
        var result = await BC.api("/api/auth/profile", {
          method: "PATCH",
          body: {
            name: document.getElementById("profileName").value.trim(),
            phone: document.getElementById("profilePhone").value.trim(),
            email: document.getElementById("profileEmail").value.trim(),
            address: document.getElementById("profileAddress").value.trim()
          }
        });
        user = result.user;
        fillProfile();
        BC.toast("Your details were saved.", "success");
      } catch (err) {
        BC.setFormError("profileError", err.message);
      }
      button.disabled = false;
    });

    document.getElementById("passwordForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      BC.setFormError("passwordError", "");
      var button = document.getElementById("passwordSave");
      var next = document.getElementById("nextPassword").value;
      if (next.length < 8) { BC.setFormError("passwordError", "Use at least 8 characters for the new password."); return; }
      button.disabled = true;
      try {
        await BC.api("/api/auth/password", {
          method: "POST",
          body: { current: document.getElementById("currentPassword").value, next: next }
        });
        document.getElementById("passwordForm").reset();
        BC.toast("Password updated.", "success");
      } catch (err) {
        BC.setFormError("passwordError", err.message);
      }
      button.disabled = false;
    });

    document.getElementById("signOut").addEventListener("click", async function () {
      try { await BC.api("/api/auth/logout", { method: "POST" }); } catch (err) { /* ignore */ }
      window.location.href = "index.html";
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
