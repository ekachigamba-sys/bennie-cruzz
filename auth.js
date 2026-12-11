/* Sign in and sign up. */

(function () {
  "use strict";

  var BC = window.BC;

  function safeNext() {
    var next = BC.queryParam("next");
    if (next && /^[a-z0-9._-]+\.html$/i.test(next)) return next;
    return null;
  }

  function redirectFor(user) {
    var next = safeNext();
    if (next) { window.location.href = next; return; }
    window.location.href = user && user.role === "owner" ? "admin.html" : "account.html";
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = label || "Please wait…";
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
    }
  }

  async function init() {
    try {
      var status = await BC.api("/api/auth/status");
      if (status.user) { redirectFor(status.user); return; }
    } catch (err) { /* form still works if status check fails */ }

    var loginForm = document.getElementById("loginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        BC.setFormError("authError", "");
        var button = document.getElementById("loginSubmit");
        var identifier = document.getElementById("identifier").value.trim();
        var password = document.getElementById("password").value;
        if (!identifier || !password) {
          BC.setFormError("authError", "Enter your email or phone number and your password.");
          return;
        }
        setBusy(button, true, "Signing in…");
        try {
          var result = await BC.api("/api/auth/login", {
            method: "POST",
            body: { identifier: identifier, password: password }
          });
          redirectFor(result.user);
        } catch (err) {
          BC.setFormError("authError", err.message);
          setBusy(button, false);
        }
      });
    }

    var signupForm = document.getElementById("signupForm");
    if (signupForm) {
      signupForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        BC.setFormError("authError", "");
        var button = document.getElementById("signupSubmit");
        var payload = {
          name: document.getElementById("name").value.trim(),
          phone: document.getElementById("phone").value.trim(),
          email: document.getElementById("email").value.trim(),
          address: document.getElementById("address").value.trim(),
          password: document.getElementById("password").value
        };
        if (payload.name.length < 2) { BC.setFormError("authError", "Please enter your full name."); return; }
        if (!payload.email && !payload.phone) { BC.setFormError("authError", "Add an email address or a phone number."); return; }
        if (payload.password.length < 8) { BC.setFormError("authError", "Use at least 8 characters for your password."); return; }
        setBusy(button, true, "Creating account…");
        try {
          var result = await BC.api("/api/auth/register", { method: "POST", body: payload });
          redirectFor(result.user);
        } catch (err) {
          BC.setFormError("authError", err.message);
          setBusy(button, false);
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
