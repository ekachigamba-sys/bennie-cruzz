/* Bennie Cruzz — Mobile Money payment adapter.
   Demo provider is the default: it simulates an STK push and only confirms the
   booking when the approval callback arrives. Flutterwave can be enabled with env
   keys; the checkout page redirects to their hosted Mobile Money flow and the
   webhook is verified with FLW_SECRET_HASH. */

"use strict";

const crypto = require("node:crypto");
const dbModule = require("./database");

const MODE = (process.env.PAYMENTS_PROVIDER || "mock").toLowerCase() === "flutterwave" ? "flutterwave" : "mock";
const FLW_KEY = process.env.FLW_SECRET_KEY || "";
const FLW_HASH = process.env.FLW_SECRET_HASH || "";
const FLW_CURRENCY = process.env.FLW_CURRENCY || "ZAR";
const FLW_PAYMENT_OPTIONS = process.env.FLW_PAYMENT_OPTIONS || "mobilemoneyuganda";

function newPaymentId() {
  return "pay_" + crypto.randomBytes(9).toString("hex");
}

function methodLabel(method) {
  if (method === "mtn") return "MTN MoMo";
  if (method === "airtel") return "Airtel Money";
  return "Mobile Money";
}

async function createPayment(db, booking, method, phone, baseUrl) {
  if (!booking || booking.amount <= 0 || booking.paymentStatus === "quote") return null;
  if (["mtn", "airtel"].indexOf(method) === -1) {
    const err = new Error("Choose MTN MoMo or Airtel Money.");
    err.status = 400;
    throw err;
  }
  if (!/^[0-9]{9,12}$/.test(String(phone || ""))) {
    const err = new Error("Enter the Mobile Money number that will approve the payment.");
    err.status = 400;
    throw err;
  }

  if (MODE === "mock" || !FLW_KEY) {
    const payment = dbModule.createPaymentRow(db, booking.id, {
      provider: "mock",
      method: method,
      phone: phone,
      amount: booking.amount
    });
    dbModule.logActivity(db, "Payment gateway", "STK request queued for " + booking.ref + " (" + methodLabel(method) + ")");
    return payment;
  }

  const id = newPaymentId();
  const response = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + FLW_KEY
    },
    body: JSON.stringify({
      tx_ref: id,
      amount: booking.amount,
      currency: FLW_CURRENCY,
      redirect_url: (baseUrl || "") + "/track.html?ref=" + booking.ref,
      payment_options: FLW_PAYMENT_OPTIONS,
      customer: {
        email: booking.email || "customer@example.com",
        phonenumber: phone,
        name: booking.customerName
      },
      customizations: {
        title: "Bennie Cruzz Handyman Services",
        description: booking.serviceName + " — " + booking.ref
      }
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload || !payload.data || !payload.data.link) {
    const err = new Error("Mobile Money could not be started. Please try again or call Benson.");
    err.status = 502;
    throw err;
  }
  return dbModule.createPaymentRow(db, booking.id, {
    id: id,
    provider: "flutterwave",
    method: method,
    phone: phone,
    amount: booking.amount,
    checkoutUrl: payload.data.link
  });
}

function mockApprove(db, paymentId) {
  if (MODE !== "mock") {
    const err = new Error("Demo approval is only available in demo payment mode.");
    err.status = 403;
    throw err;
  }
  const payment = dbModule.getPayment(db, paymentId);
  if (!payment) {
    const err = new Error("Payment not found.");
    err.status = 404;
    throw err;
  }
  if (payment.status !== "pending") {
    const err = new Error("That payment is no longer pending.");
    err.status = 409;
    throw err;
  }
  return dbModule.settlePayment(db, paymentId, "successful");
}

function verifyWebhook(req, rawBody) {
  if (FLW_HASH) {
    const signature = req.headers["verif-hash"] || req.headers["x-paystack-signature"] || "";
    if (signature !== FLW_HASH) return false;
  }
  return true;
}

/* Flutterwave sends { event, data: { id, tx_ref, status, amount, currency } } */
function handleWebhook(db, payload) {
  const data = payload && (payload.data || payload);
  if (!data) return null;
  const paymentId = data.tx_ref || data.reference || "";
  if (!paymentId) return null;
  const payment = dbModule.getPayment(db, paymentId);
  if (!payment) return null;
  const status = String(data.status || "").toLowerCase();
  const successful = ["successful", "success", "completed", "paid"].indexOf(status) !== -1;
  return dbModule.settlePayment(db, paymentId, successful ? "successful" : "failed");
}

module.exports = {
  MODE,
  methodLabel,
  createPayment,
  mockApprove,
  verifyWebhook,
  handleWebhook,
  isMock: MODE === "mock" || !FLW_KEY
};
