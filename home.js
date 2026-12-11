/* Home page — services, ratings and reviews. */

(function () {
  "use strict";

  var BC = window.BC;

  /* Snapshot used only when the catalog API cannot be reached
     (for example when the static files are opened through Apache without the Node server).
     Live services from the database replace this list whenever the API responds. */
  var FALLBACK_SERVICES = [
    {
      id: "leak-repairs", name: "Fixing leaks", icon: "droplet",
      description: "Dripping taps, burst pipes, toilet and tank leaks — found and fixed properly, with the right parts.",
      baseRate: 450, requiresQuote: false
    },
    {
      id: "painting", name: "Painting", icon: "brush",
      description: "Interior and exterior painting, touch-ups and neat wall finishing. Quoted after a quick look at the space.",
      baseRate: 0, requiresQuote: true
    },
    {
      id: "carpentry", name: "Carpentry", icon: "hammer",
      description: "Doors, hinges, shelves, wardrobe fixes and custom woodwork built to last.",
      baseRate: 400, requiresQuote: false
    },
    {
      id: "landscaping", name: "Landscaping", icon: "leaf",
      description: "Lawn care, planting, paving edges, hedge trimming and outdoor clean-ups.",
      baseRate: 0, requiresQuote: true
    },
    {
      id: "electrical", name: "Installations — electrical", icon: "bolt",
      description: "All electrical installations: sockets, lighting, switches and safe connections handled by a trusted technician.",
      baseRate: 0, requiresQuote: true
    },
    {
      id: "general-maintenance", name: "General maintenance", icon: "tools",
      description: "The odd-jobs list: mounting, assembling, sealing, small repairs and general upkeep.",
      baseRate: 350, requiresQuote: false
    }
  ];

  function renderRatingSummary(stats, count) {
    var average = Number(stats.average) || 0;
    document.getElementById("ratingAverage").textContent = average.toFixed(1);
    document.getElementById("ratingStars").innerHTML = BC.stars(Math.round(average), 20);
    document.getElementById("ratingCount").textContent =
      count === 0 ? "No verified reviews yet" : count + " verified client review" + (count === 1 ? "" : "s");
    document.getElementById("heroRating").textContent = count ? average.toFixed(1) : "New";
    document.getElementById("heroReviewCount").textContent = count ? "from " + count + " verified client" + (count === 1 ? "" : "s") : "be the first to review";
    document.getElementById("heroStars").innerHTML = BC.stars(Math.round(average), 15);

    var bars = document.getElementById("ratingBars");
    bars.innerHTML = "";
    for (var star = 5; star >= 1; star -= 1) {
      var value = stats.distribution[star - 1] || 0;
      var percent = count ? Math.round((value / count) * 100) : 0;
      var row = document.createElement("div");
      row.className = "rating-bar";
      row.innerHTML = "<span>" + star + " ★</span><span class=\"track\"><span class=\"fill\" style=\"width:" + percent + "%\"></span></span><span>" + value + "</span>";
      bars.appendChild(row);
    }
  }

  function renderServices(services) {
    var grid = document.getElementById("serviceGrid");
    if (!services.length) {
      grid.innerHTML = '<div class="data-error">Services are being updated. Please WhatsApp Benson for a quote.</div>';
      return;
    }
    grid.innerHTML = services.map(function (service) {
      var price = service.requiresQuote ? "On-site quote" : BC.money(service.baseRate);
      var priceLabel = service.requiresQuote ? "Quoted after a quick look" : "Base call-out fee";
      return '' +
        '<article class="service-card">' +
          (service.requiresQuote ? '<span class="quote-chip">Requires quote</span>' : "") +
          '<span class="service-icon">' + BC.icon(service.icon, 24) + "</span>" +
          "<h3>" + BC.escapeHtml(service.name) + "</h3>" +
          "<p>" + BC.escapeHtml(service.description) + "</p>" +
          '<div class="service-meta">' +
            '<span class="service-price">' + BC.escapeHtml(price) + "<small>" + priceLabel + "</small></span>" +
            '<a class="service-link" href="book.html?service=' + encodeURIComponent(service.id) + '">Book this <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg></a>' +
          "</div>" +
        "</article>";
    }).join("");
  }

  function renderReviews(reviews) {
    var list = document.getElementById("reviewList");
    if (!reviews.length) {
      list.innerHTML = '' +
        '<div class="empty-state">' +
          BC.icon("chat", 44) +
          "<h3>No reviews yet</h3>" +
          "<p>Reviews appear here as soon as a customer’s job is marked completed.</p>" +
        "</div>";
      return;
    }
    list.innerHTML = reviews.map(function (review) {
      var photos = (review.photos || []).map(function (file) {
        return '<img src="/api/uploads/reviews/' + encodeURIComponent(file.split("/").pop()) + '" alt="Customer photo" loading="lazy">';
      }).join("");
      return '' +
        '<article class="review-card">' +
          '<div class="review-top">' +
            '<span class="review-avatar">' + BC.escapeHtml(BC.initials(review.author)) + "</span>" +
            '<span class="review-who"><strong>' + BC.escapeHtml(review.author) + "</strong><span>" + BC.prettyDate(review.createdAt) + " · verified job</span></span>" +
            BC.stars(review.rating, 15) +
          "</div>" +
          (review.comment ? "<p>“" + BC.escapeHtml(review.comment) + "”</p>" : "") +
          (photos ? '<div class="review-photos">' + photos + "</div>" : "") +
          (review.reply ? '<div class="review-reply"><strong>Reply from Bennie Cruzz</strong>' + BC.escapeHtml(review.reply) + "</div>" : "") +
        "</article>";
    }).join("");
  }

  function renderServiceTable(services) {
    var body = document.getElementById("serviceTableBody");
    if (!body) return;
    if (!services || !services.length) {
      body.innerHTML = '<tr><td colspan="4"><span class="muted">Services are being updated. Please WhatsApp Benson for a quote.</span></td></tr>';
      return;
    }
    body.innerHTML = services.map(function (service) {
      var rate = service.requiresQuote
        ? '<span class="table-quote">On-site quote</span>'
        : '<strong class="table-rate">' + BC.money(service.baseRate) + '</strong><span class="table-rate-note">Base call-out fee</span>';
      return '' +
        "<tr>" +
          '<td><div class="service-name-cell"><span class="service-icon-sm">' + BC.icon(service.icon, 18) + "</span><span>" + BC.escapeHtml(service.name) + "</span></div></td>" +
          '<td class="service-desc-cell">' + BC.escapeHtml(service.description) + "</td>" +
          '<td class="service-rate-cell">' + rate + "</td>" +
          '<td class="service-book-cell"><a class="btn btn-outline btn-sm" href="book.html?service=' + encodeURIComponent(service.id) + '">Book</a></td>' +
        "</tr>";
    }).join("");
  }

  function renderPortfolio(items) {
    var grid = document.getElementById("workGrid");
    if (!grid) return;
    if (!items || !items.length) {
      grid.innerHTML = '' +
        '<div class="work-empty">' +
          BC.icon("camera", 40) +
          "<strong>Previous work photos are on the way</strong>" +
          "<p>Benson is adding pictures of recent jobs. Ask on WhatsApp if you would like to see examples of a specific type of work.</p>" +
        "</div>";
      return;
    }
    grid.innerHTML = items.map(function (item, index) {
      var file = String(item.filename || "").split("/").pop();
      var src = "/api/uploads/portfolio/" + encodeURIComponent(file);
      var caption = item.caption || "Recent work by Bennie Cruzz";
      return '' +
        '<button type="button" class="work-card" data-work-src="' + src + '" data-work-caption="' + BC.escapeHtml(caption) + '" aria-label="View larger: ' + BC.escapeHtml(caption) + '">' +
          '<img src="' + src + '" alt="' + BC.escapeHtml(caption) + '" loading="' + (index < 3 ? "eager" : "lazy") + '">' +
          (item.caption ? '<span class="work-caption">' + BC.escapeHtml(item.caption) + "</span>" : "") +
        "</button>";
    }).join("");
  }

  function initLightbox() {
    var box = document.getElementById("workLightbox");
    var image = document.getElementById("workLightboxImg");
    var caption = document.getElementById("workLightboxCaption");
    if (!box || !image) return;
    var close = function () {
      box.classList.add("hidden");
      document.body.classList.remove("lightbox-open");
      image.removeAttribute("src");
    };
    document.getElementById("workGrid").addEventListener("click", function (event) {
      var card = event.target.closest("[data-work-src]");
      if (!card) return;
      image.src = card.getAttribute("data-work-src");
      caption.textContent = card.getAttribute("data-work-caption") || "";
      box.classList.remove("hidden");
      document.body.classList.add("lightbox-open");
    });
    document.getElementById("workLightboxClose").addEventListener("click", close);
    box.addEventListener("click", function (event) { if (event.target === box) close(); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !box.classList.contains("hidden")) close();
    });
  }

  async function init() {
    initLightbox();
    try {
      var data = await BC.api("/api/catalog");
      renderServiceTable(data.services);
      renderServices(data.services);
      renderPortfolio(data.portfolio);
      renderRatingSummary(data.stats, data.stats.count);
      renderReviews(data.reviews);
    } catch (err) {
      renderServiceTable(FALLBACK_SERVICES);
      renderServices(FALLBACK_SERVICES);
      document.getElementById("workGrid").innerHTML =
        '<div class="data-error">Previous work photos could not be loaded. Please refresh and try again.</div>';
      document.getElementById("reviewList").innerHTML =
        '<div class="data-error">Reviews could not be loaded. Please refresh and try again.</div>';
      document.getElementById("ratingCount").textContent = "Reviews unavailable";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
