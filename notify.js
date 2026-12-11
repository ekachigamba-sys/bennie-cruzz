/* Bennie Cruzz — customer notifications.
   Every message is written to the outbox so nothing is silently lost. When
   Twilio (SMS), WhatsApp Cloud API or Resend (email) credentials are present the
   message is also delivered immediately; otherwise it stays queued in the admin
   portal for manual follow-up. */

"use strict";

const dbModule = require("./database");

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID || "";
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
const TWILIO_FROM = process.env.TWILIO_FROM || "";
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || "";
const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_ID || "";
const RESEND_KEY = process.env.RESEND_API_KEY || "";
const MAIL_FROM = process.env.NOTIFY_FROM_EMAIL || "Bennie Cruzz <onboarding@resend.dev>";

function money(value) {
  const amount = Math.round(Number(value) || 0);
  const sign = amount < 0 ? "-" : "";
  const grouped = String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + "R" + grouped;
}

function prettyDate(date) {
  const parsed = new Date(String(date) + "T12:00:00");
  if (isNaN(parsed.getTime())) return String(date || "");
  return parsed.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function firstName(name) {
  return String(name || "there").trim().split(/\s+/)[0];
}

function international(value) {
  let digits = String(value || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.charAt(0) === "0") digits = "27" + digits.slice(1);
  else if (digits.length === 9) digits = "27" + digits;
  return digits;
}

function statusLabel(status) {
  return {
    pending: "Pending",
    accepted: "Accepted",
    in_progress: "In progress",
    completed: "Completed",
    declined: "Declined",
    cancelled: "Cancelled"
  }[status] || status;
}

async function deliverWithDb(row, db) {
  try {
    let sent = false;
    if (row.channel === "whatsapp" && WHATSAPP_TOKEN && WHATSAPP_PHONE_ID) {
      const response = await fetch("https://graph.facebook.com/v20.0/" + WHATSAPP_PHONE_ID + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + WHATSAPP_TOKEN },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: international(row.recipient),
          type: "text",
          text: { body: row.body }
        })
      });
      sent = response.ok;
    } else if (row.channel === "sms" && TWILIO_SID && TWILIO_TOKEN && TWILIO_FROM) {
      const body = new URLSearchParams({ To: "+" + international(row.recipient), From: TWILIO_FROM, Body: row.body });
      const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + TWILIO_SID + "/Messages.json", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(TWILIO_SID + ":" + TWILIO_TOKEN).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: body.toString()
      });
      sent = response.ok;
    } else if (row.channel === "email" && RESEND_KEY) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + RESEND_KEY },
        body: JSON.stringify({ from: MAIL_FROM, to: [row.recipient], subject: row.subject || "Bennie Cruzz Handyman Services", text: row.body })
      });
      sent = response.ok;
    }
    return sent ? "sent" : null;
  } catch (err) {
    return "failed";
  }
}

function send(db, payload) {
  const id = dbModule.addNotification(db, payload);
  queueMicrotask(() => {
    deliverWithDb(payload, db)
      .then((status) => { if (status) dbModule.markNotification(db, id, status); })
      .catch(() => { dbModule.markNotification(db, id, "failed"); });
  });
  return id;
}

function trackLink(baseUrl, ref) {
  return (baseUrl || "") + "/track.html?ref=" + encodeURIComponent(ref);
}

function receiptText(booking, payment) {
  return [
    "BENNIE CRUZZ HANDYMAN SERVICES — RECEIPT",
    "Receipt for booking " + booking.ref,
    "Service: " + booking.serviceName,
    "Date: " + prettyDate(booking.date) + " at " + booking.time,
    "Amount paid: " + money(payment ? payment.amount : booking.amount),
    "Method: " + (payment && payment.method === "mtn" ? "MTN MoMo" : payment && payment.method === "airtel" ? "Airtel Money" : "Mobile Money"),
    "Status: PAID",
    "Paid on: " + new Date(payment ? payment.updatedAt : Date.now()).toLocaleString("en-GB"),
    "",
    "Owner: Benson Kasawa · " + "+27 78 088 0507 / +27 78 009 5437",
    "Email: benniekruz@gmail.com"
  ].join("\n");
}

function bookingReceived(db, booking, baseUrl) {
  const link = trackLink(baseUrl, booking.ref);
  const text = [
    "Hi " + firstName(booking.customerName) + ", your booking " + booking.ref + " for " + booking.serviceName +
      " on " + prettyDate(booking.date) + " at " + booking.time + " has been received.",
    booking.paymentStatus === "quote"
      ? "This service needs an on-site quote. Benson will confirm the price before any work starts."
      : "Payment status: " + (booking.paymentStatus === "paid" ? "paid" : "awaiting Mobile Money approval") + ".",
    "Track your booking: " + link,
    "— Bennie Cruzz Handyman Services"
  ].join("\n");
  if (booking.phone) {
    send(db, { channel: "whatsapp", recipient: booking.phone, body: text, reference: booking.ref, link: link });
  }
  if (booking.email) {
    send(db, {
      channel: "email", recipient: booking.email,
      subject: "Booking received — " + booking.ref,
      body: text, reference: booking.ref, link: link
    });
  }
}

function ownerNewBooking(db, booking, baseUrl) {
  const settings = dbModule.getSettings(db);
  const text = "New booking " + booking.ref + ": " + booking.serviceName + " for " + booking.customerName +
    " on " + prettyDate(booking.date) + " at " + booking.time + ". Location: " + (booking.address || "pin shared") +
    ". Phone: " + booking.phone + ". Payment: " + booking.paymentStatus + ". Open: " + (baseUrl || "") + "/admin.html";
  send(db, { channel: "sms", recipient: settings.ownerPhone, body: text, reference: booking.ref, link: baseUrl ? baseUrl + "/admin.html" : null });
}

function paymentReceived(db, booking, payment, baseUrl) {
  const settings = dbModule.getSettings(db);
  const link = trackLink(baseUrl, booking.ref);
  const receipt = receiptText(booking, payment);
  if (booking.phone) {
    send(db, {
      channel: "whatsapp", recipient: booking.phone,
      body: "Payment received for " + booking.ref + " — " + money(payment ? payment.amount : booking.amount) + ". Thank you! Your booking is financially secured. Track it: " + link,
      reference: booking.ref, link: link
    });
  }
  if (booking.email) {
    send(db, {
      channel: "email", recipient: booking.email,
      subject: "Receipt for " + booking.ref + " — Bennie Cruzz Handyman Services",
      body: receipt + "\n\nTrack your booking: " + link,
      reference: booking.ref, link: link
    });
  }
  if (settings.ownerEmail) {
    send(db, {
      channel: "email", recipient: settings.ownerEmail,
      subject: "Payment received — " + booking.ref,
      body: receipt, reference: booking.ref, link: link
    });
  }
  send(db, {
    channel: "sms", recipient: settings.ownerPhone,
    body: "Payment received: " + money(payment ? payment.amount : booking.amount) + " for " + booking.ref + " (" + booking.serviceName + ", " + prettyDate(booking.date) + ").",
    reference: booking.ref
  });
}

function statusChanged(db, booking, baseUrl) {
  const link = trackLink(baseUrl, booking.ref);
  const settings = dbModule.getSettings(db);
  const lines = [
    "Booking " + booking.ref + " is now " + statusLabel(booking.status).toLowerCase() + ".",
    booking.serviceName + " · " + prettyDate(booking.date) + " at " + booking.time
  ];
  if (booking.status === "completed") {
    lines.push("Thanks for choosing Bennie Cruzz. Leave a review: " + (baseUrl || "") + "/review.html?token=" + booking.reviewToken);
    lines.push("Digital receipt: " + link);
  }
  if (booking.status === "declined") {
    lines.push("Benson could not take this slot. Please call +27 78 088 0507 to rebook — no payment is taken for declined jobs.");
  }
  if (booking.status === "cancelled") {
    lines.push("If you did not request this, please call +27 78 088 0507.");
  }
  const text = lines.join("\n");
  if (booking.phone) {
    send(db, { channel: "whatsapp", recipient: booking.phone, body: text, reference: booking.ref, link: link });
  }
  if (booking.email) {
    send(db, {
      channel: "email", recipient: booking.email,
      subject: "Booking update — " + booking.ref,
      body: text, reference: booking.ref, link: link
    });
  }
  if (booking.status === "completed") {
    send(db, { channel: "sms", recipient: settings.ownerPhone, body: "Job " + booking.ref + " marked completed (" + booking.customerName + ").", reference: booking.ref });
  }
}

function bookingRescheduled(db, booking, previous, baseUrl) {
  const link = trackLink(baseUrl, booking.ref);
  const text = "Your booking " + booking.ref + " was rescheduled from " + prettyDate(previous.date) + " " + previous.time +
    " to " + prettyDate(booking.date) + " at " + booking.time + ". Track it: " + link + ". — Bennie Cruzz";
  if (booking.phone) send(db, { channel: "whatsapp", recipient: booking.phone, body: text, reference: booking.ref, link: link });
  if (booking.email) {
    send(db, { channel: "email", recipient: booking.email, subject: "Rescheduled — " + booking.ref, body: text, reference: booking.ref, link: link });
  }
}

module.exports = {
  money,
  prettyDate,
  reviewRequest: statusChanged,
  bookingReceived,
  ownerNewBooking,
  paymentReceived,
  statusChanged,
  bookingRescheduled,
  send
};
