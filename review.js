/* Leave a verified review for a completed booking. */

(function () {
  "use strict";

  var BC = window.BC;
  var token = BC.queryParam("token") || "";
  var info = null;
  var rating = 0;
  var picker = null;
  var CAPTIONS = ["", "Poor — something went wrong", "Fair — needs improvement", "Good — did the job", "Very good — happy with it", "Excellent — couldn’t ask for more"];

  function starButton(value) {
    return '<button type="button" data-star="' + value + '" aria-label="' + value + ' star' + (value === 1 ? "" : "s") + '">' +
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + BC.icon("star", 1).replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>$/, "") + "</svg>" +
      "</button>";
  }

  function paintStars() {
    document.querySelectorAll(".star-input button").forEach(function (button) {
      var value = Number(button.getAttribute("data-star"));
      button.classList.toggle("lit", value <= rating);
      button.setAttribute("aria-pressed", value === rating ? "true" : "false");
    });
    document.getElementById("starCaption").textContent = rating ? CAPTIONS[rating] : "Tap a star to rate the job";
  }

  function formCard() {
    return '' +
      '<div class="review-card-form">' +
        '<div class="booking-context">' +
          '<span class="so-icon">' + BC.icon("tools", 20) + "</span>" +
          "<div><strong>" + BC.escapeHtml(info.serviceName) + "</strong>" +
          "<span>" + BC.escapeHtml(info.ref) + " · " + BC.prettyDate(info.date) + " · " + BC.prettyTime(info.time) + "</span></div>" +
        "</div>" +
        "<h2 style=\"font-family: var(--font-display); font-size: clamp(1.6rem, 4vw, 2.2rem);\">Rate the workmanship.</h2>" +
        '<p class="muted small">Your review will appear publicly with your first name and last initial.</p>' +
        '<div class="star-input" role="group" aria-label="Star rating">' + [1, 2, 3, 4, 5].map(starButton).join("") + "</div>" +
        '<div class="star-caption" id="starCaption">Tap a star to rate the job</div>' +
        '<div class="field" style="margin-top: 22px;">' +
          '<label for="comment">Your comment <span class="hint">(optional)</span></label>' +
          '<textarea class="textarea" id="comment" maxlength="500" placeholder="What went well? Was Benson on time, tidy and fair on price?"></textarea>' +
          '<div class="char-count"><span id="commentCount">0</span>/500</div>' +
        "</div>" +
        '<div class="field">' +
          '<span class="label">Add a photo <span class="hint">(optional)</span></span>' +
          '<div class="file-drop" id="reviewPhotoDrop" role="button" tabindex="0" aria-label="Add a photo">' +
            BC.icon("camera", 28) +
            "<strong>Tap to add a photo</strong>" +
            "<span>Show off the finished job — one photo, up to 12MB.</span>" +
          "</div>" +
          '<input type="file" id="reviewPhotoInput" accept="image/*" hidden>' +
          '<div class="file-previews" id="reviewPhotoPreview"></div>' +
        "</div>" +
        '<button class="btn btn-primary btn-lg btn-block" type="button" id="submitReview">Submit review</button>' +
        '<p class="tiny muted center" style="margin: 12px 0 0;">Reviews can’t be edited after posting, so check the stars before you submit.</p>' +
      "</div>";
  }

  function alreadyCard(review) {
    return '' +
      '<div class="review-card-form review-done">' +
        '<div class="confirm-icon" style="background: var(--success-soft); color: var(--success);">' + BC.icon("check", 30) + "</div>" +
        "<h1 style=\"font-family: var(--font-display); font-size: clamp(1.8rem, 4vw, 2.4rem);\">Review already submitted.</h1>" +
        "<p class=\"muted\">Thank you for taking the time to review booking " + BC.escapeHtml(info.ref) + ".</p>" +
        '<div style="margin: 16px 0;">' + BC.stars(review.rating, 22) + "</div>" +
        (review.comment ? '<p style="max-width: 460px; margin: 0 auto 14px;">“' + BC.escapeHtml(review.comment) + '”</p>' : "") +
        (review.reply ? '<div class="review-reply" style="text-align:left;"><strong>Reply from Bennie Cruzz</strong>' + BC.escapeHtml(review.reply) + "</div>" : "") +
        '<div class="confirm-actions" style="margin-top: 24px;">' +
          '<a class="btn btn-primary" href="index.html">Back to the website</a>' +
          '<a class="btn btn-outline" href="book.html">Book another service</a>' +
        "</div>" +
      "</div>";
  }

  function doneCard(data) {
    return '' +
      '<div class="review-card-form review-done">' +
        '<div class="confirm-icon">' + BC.icon("star", 30) + "</div>" +
        "<h1 style=\"font-family: var(--font-display); font-size: clamp(1.8rem, 4vw, 2.4rem);\">Thank you.</h1>" +
        "<p class=\"muted\">Your review for " + BC.escapeHtml(info.ref) + " is now live. It helps other customers choose with confidence — and it means a lot to Benson.</p>" +
        '<div style="margin: 18px 0;">' + BC.stars(data.review ? data.review.rating : rating, 22) + "</div>" +
        '<div class="confirm-actions">' +
          '<a class="btn btn-primary" href="index.html#reviews">See it on the site</a>' +
          '<a class="btn btn-outline" href="book.html">Book another service</a>' +
        "</div>" +
      "</div>";
  }

  function wireForm() {
    document.querySelectorAll(".star-input button").forEach(function (button) {
      button.addEventListener("click", function () {
        rating = Number(button.getAttribute("data-star"));
        paintStars();
      });
      button.addEventListener("mouseenter", function () {
        var value = Number(button.getAttribute("data-star"));
        document.querySelectorAll(".star-input button").forEach(function (item) {
          item.classList.toggle("lit", Number(item.getAttribute("data-star")) <= value);
        });
        document.getElementById("starCaption").textContent = CAPTIONS[value];
      });
    });
    var starInput = document.querySelector(".star-input");
    starInput.addEventListener("mouseleave", paintStars);

    document.getElementById("comment").addEventListener("input", function () {
      document.getElementById("commentCount").textContent = this.value.length;
    });

    picker = BC.setupImagePicker({
      inputId: "reviewPhotoInput",
      dropId: "reviewPhotoDrop",
      previewId: "reviewPhotoPreview",
      max: 1,
      maxDimension: 1200
    });

    document.getElementById("submitReview").addEventListener("click", submit);
  }

  async function submit() {
    BC.setFormError("reviewError", "");
    if (!rating) {
      BC.setFormError("reviewError", "Choose a star rating before submitting.");
      document.querySelector(".star-input").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    var button = document.getElementById("submitReview");
    button.disabled = true;
    button.textContent = "Posting your review…";
    try {
      var data = await BC.api("/api/reviews", {
        method: "POST",
        body: {
          token: token,
          rating: rating,
          comment: document.getElementById("comment").value.trim(),
          photos: picker ? picker.files.map(function (file) { return file.dataUrl; }) : []
        }
      });
      document.getElementById("reviewBody").innerHTML = doneCard(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      BC.setFormError("reviewError", err.message);
      button.disabled = false;
      button.textContent = "Submit review";
    }
  }

  async function init() {
    if (!token) {
      document.getElementById("reviewBody").innerHTML =
        '<div class="data-error">This review link is incomplete. Open the link from your completion message, or view your bookings in <a href="account.html">your account</a>.</div>';
      return;
    }
    try {
      info = await BC.api("/api/review/" + encodeURIComponent(token));
    } catch (err) {
      document.getElementById("reviewBody").innerHTML =
        '<div class="data-error">' + BC.escapeHtml(err.message) + ' <a href="track.html">Track a booking</a> instead.</div>';
      return;
    }
    if (info.review) {
      document.getElementById("reviewBody").innerHTML = alreadyCard(info.review);
      return;
    }
    if (info.status !== "completed") {
      document.getElementById("reviewBody").innerHTML =
        '<div class="review-card-form review-done">' +
          '<div class="empty-state" style="padding: 10px;">' + BC.icon("clock", 44) +
          "<h3>Reviews open when the job is completed</h3>" +
          "<p>This booking is currently <strong>" + BC.escapeHtml(BC.statusLabel(info.status)) + "</strong>. You’ll get a review link once Benson marks it completed.</p>" +
          '<a class="btn btn-outline" href="track.html?ref=' + encodeURIComponent(info.ref) + '">Track this booking</a>' +
          "</div>" +
        "</div>";
      return;
    }
    document.getElementById("reviewBody").innerHTML = formCard();
    wireForm();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
