/* Track a booking and show its receipt. */

(function () {
  "use strict";

  var BC = window.BC;
  var STEPS = [
    { key: "pending", title: "Request received", text: "Benson has your request and will confirm the visit." },
    { key: "accepted", title: "Visit confirmed", text: "Your date and time are confirmed. You’ll get a reminder message." },
    { key: "in_progress", title: "Work in progress", text: "Benson is on site working on the job." },
    { key: "completed", title: "Job completed", text: "All done. Your receipt is available below." }
  ];

  function methodLabel(method) {
    if (method === "mtn") return "MTN MoMo";
    if (method === "airtel") return "Airtel Money";
    return "Mobile Money";
  }

  function timeline(status) {
    var index = STEPS.map(function (step) { return step.key; }).indexOf(status);
    if (status === "declined" || status === "cancelled") {
      return '' +
        '<div class="notice danger" style="margin-bottom: 22px;">' +
          BC.icon("alert", 18) +
          "<span><strong>This booking is " + BC.escapeHtml(status) + ".</strong> " +
          (status === "declined"
            ? "Benson could not take this slot. Nothing further will be charged — call +27 78 088 0507 to rebook."
            : "This booking was cancelled. If this was a mistake, please call +27 78 088 0507.") +
          "</span>" +
        "</div>";
    }
    return '<div class="timeline">' + STEPS.map(function (step, i) {
      var cls = i < index ? "done" : i === index ? (status === "completed" ? "done" : "active") : "";
      return '' +
        '<div class="tl-step ' + cls + '">' +
          '<span class="tl-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l4.7 4.7L19.5 6.8"/></svg></span>' +
          "<h4>" + step.title + "</h4>" +
          "<p>" + step.text + "</p>" +
        "</div>";
    }).join("") + "</div>";
  }

  function receipt(booking) {
    var payment = booking.payment;
    var paid = booking.paymentStatus === "paid";
    if (booking.paymentStatus === "quote") {
      return '' +
        '<div class="notice warn">' + BC.icon("receipt", 18) +
          "<span><strong>On-site quote.</strong> No payment has been taken. Benson will inspect the job, agree the price with you, then confirm the visit.</span>" +
        "</div>";
    }
    if (!paid) {
      return '' +
        '<div class="notice warn">' + BC.icon("clock", 18) +
          "<span><strong>Payment pending.</strong> The booking is financially confirmed once the Mobile Money prompt is approved. If it expired, call Benson on +27 78 088 0507.</span>" +
        "</div>";
    }
    var paidAt = payment && payment.paidAt ? BC.prettyStamp(payment.paidAt) : BC.prettyStamp(booking.createdAt);
    return '' +
      '<div class="receipt-box" id="receiptBox">' +
        '<div class="receipt-head">' +
          "<div><strong>Digital receipt</strong><div class=\"small muted\">Bennie Cruzz Handyman Services</div></div>" +
          "<div class=\"small muted\" style=\"text-align:right;\">" + BC.escapeHtml(booking.ref) + "<br>" + BC.escapeHtml(paidAt) + "</div>" +
        "</div>" +
        '<div class="receipt-line"><span>Customer</span><span>' + BC.escapeHtml(booking.customerName) + "</span></div>" +
        '<div class="receipt-line"><span>Service</span><span>' + BC.escapeHtml(booking.serviceName) + "</span></div>" +
        '<div class="receipt-line"><span>Visit date</span><span>' + BC.prettyDate(booking.date) + " · " + BC.prettyTime(booking.time) + "</span></div>" +
        '<div class="receipt-line"><span>Payment method</span><span>' + BC.escapeHtml(methodLabel(payment ? payment.method : booking.paymentMethod)) + "</span></div>" +
        (payment && payment.reference ? '<div class="receipt-line"><span>Provider reference</span><span>' + BC.escapeHtml(payment.reference) + "</span></div>" : "") +
        '<div class="receipt-total"><span>Total paid</span><span>' + BC.money(booking.amount) + "</span></div>" +
        '<p class="tiny muted" style="margin: 14px 0 0;">Paid in full. The call-out fee is deducted from any larger agreed job. Thank you for choosing Bennie Cruzz.</p>' +
      "</div>";
  }

  function reviewBlock(booking) {
    if (booking.review) {
      return '' +
        '<div class="panel" style="margin-top: 22px; padding: 18px;">' +
          "<div class=\"spread\"><strong>Your review</strong>" + BC.stars(booking.review.rating, 15) + "</div>" +
          (booking.review.comment ? "<p class=\"small\" style=\"margin: 10px 0 0;\">“" + BC.escapeHtml(booking.review.comment) + "”</p>" : "") +
          (booking.review.reply ? '<div class="review-reply"><strong>Reply from Bennie Cruzz</strong>' + BC.escapeHtml(booking.review.reply) + "</div>" : "") +
        "</div>";
    }
    if (booking.status === "completed" && booking.reviewToken) {
      return '' +
        '<div class="notice" style="margin-top: 22px; background: var(--accent-soft); color: #7a540e;">' +
          BC.icon("star", 18) +
          "<span><strong>How did it go?</strong> Your feedback helps other customers and helps Benson keep improving. " +
          '<a href="review.html?token=' + encodeURIComponent(booking.reviewToken) + '" style="font-weight:700; text-decoration:underline;">Leave a review</a>.</span>' +
        "</div>";
    }
    return "";
  }

  function render(booking) {
    var result = document.getElementById("trackResult");
    var waText = "Hello Bennie Cruzz, I have a question about booking " + booking.ref + ".";
    result.innerHTML = '' +
      '<article class="track-card">' +
        '<div class="track-head">' +
          "<div><span class=\"booking-ref\">" + BC.escapeHtml(booking.ref) + "</span>" +
          "<h2>" + BC.escapeHtml(booking.serviceName) + "</h2>" +
          "<div class=\"muted small\">" + BC.prettyDate(booking.date) + " · " + BC.prettyTime(booking.time) + "</div></div>" +
          "<div style=\"text-align:right;\">" + BC.statusBadge(booking.status) + "<div style=\"margin-top:8px;\">" + BC.paymentBadge(booking.paymentStatus) + "</div></div>" +
        "</div>" +
        timeline(booking.status) +
        '<div class="track-details">' +
          '<div class="detail-box"><span>Customer</span><strong>' + BC.escapeHtml(booking.customerName) + "</strong></div>" +
          '<div class="detail-box"><span>Location</span><strong>' + BC.escapeHtml(booking.address || "Pin shared") + "</strong></div>" +
          '<div class="detail-box"><span>Amount</span><strong>' + (booking.paymentStatus === "quote" ? "To be quoted" : BC.money(booking.amount)) + "</strong></div>" +
          '<div class="detail-box"><span>Booked on</span><strong>' + BC.prettyStamp(booking.createdAt) + "</strong></div>" +
        "</div>" +
        (booking.notes ? '<p class="small muted" style="margin: 0 0 18px;"><strong style="color: var(--ink-soft);">Your description:</strong> ' + BC.escapeHtml(booking.notes) + "</p>" : "") +
        receipt(booking) +
        reviewBlock(booking) +
        '<div class="confirm-actions" style="justify-content: flex-start; margin-top: 24px;">' +
          (booking.paymentStatus === "paid" ? '<button type="button" class="btn btn-dark" id="printReceipt">Print receipt</button>' : "") +
          '<a class="btn btn-outline" data-wa="' + BC.escapeHtml(waText) + '" href="' + BC.waHref(waText) + '" target="_blank" rel="noopener">WhatsApp Benson</a>' +
          '<a class="btn btn-outline" data-tel href="#">Call +27 78 088 0507</a>' +
        "</div>" +
      "</article>";

    var print = document.getElementById("printReceipt");
    if (print) print.addEventListener("click", function () { window.print(); });
  }

  async function lookup(ref) {
    var value = String(ref || "").trim().toUpperCase();
    BC.setFormError("trackError", "");
    var result = document.getElementById("trackResult");
    if (!value) {
      BC.setFormError("trackError", "Enter the booking reference from your confirmation.");
      return;
    }
    result.innerHTML = '<div class="skeleton" style="height: 220px; margin-top: 24px;"></div>';
    try {
      var data = await BC.api("/api/bookings/" + encodeURIComponent(value));
      render(data.booking);
      var url = new URL(window.location.href);
      url.searchParams.set("ref", data.booking.ref);
      window.history.replaceState({}, "", url.pathname + url.search);
    } catch (err) {
      result.innerHTML = "";
      if (err.status === 404) {
        BC.setFormError("trackError", "No booking matches that reference. Check the letters and digits, or call +27 78 088 0507.");
      } else {
        BC.setFormError("trackError", err.message);
      }
    }
  }

  function init() {
    document.getElementById("trackForm").addEventListener("submit", function (event) {
      event.preventDefault();
      lookup(document.getElementById("ref").value);
    });
    var fromQuery = BC.queryParam("ref");
    if (fromQuery) {
      document.getElementById("ref").value = fromQuery.toUpperCase();
      lookup(fromQuery);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
