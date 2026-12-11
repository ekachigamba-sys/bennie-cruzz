/* Bennie Cruzz — shared helpers for every page (no framework, no build step). */

(function () {
  "use strict";

  var BRAND = {
    name: "Bennie Cruzz Handyman Services",
    short: "Bennie Cruzz",
    owner: "Benson Kasawa",
    phone: "+27 78 088 0507",
    phone2: "+27 78 009 5437",
    phoneRaw: "27780880507",
    phone2Raw: "27780095437",
    email: "benniekruz@gmail.com",
    whatsappText: "Hello Bennie Cruzz, I need a handyman service."
  };

  var ICONS = {
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.2 2.2-2.5-.6-.6-2.5 2.3-2.1Z"/>',
    droplet: '<path d="M12 3.2S5.8 9.7 5.8 14a6.2 6.2 0 0 0 12.4 0C18.2 9.7 12 3.2 12 3.2Z"/><path d="M9.3 14.2a3 3 0 0 0 2.4 2.9"/>',
    brush: '<path d="M4 20c2.8.2 4.5-1 5.2-3.4l1.3-4.6 3.5 3.5-4.6 1.3C7 17.5 6 19.2 4 20Z"/><path d="M12.4 10.6l7.4-7.4 1 1-7.4 7.4"/><path d="M18.6 5.4l0 0"/>',
    hammer: '<path d="M3 21l8.5-8.5"/><path d="M13.4 4.6l6 6-2.1 2.1-6-6z"/><path d="M10.4 7.6l2.2-2.2 1.8 1.8"/><path d="M13.6 6.4l2 2"/>',
    leaf: '<path d="M20 4C9 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-5 11-16Z"/><path d="M4 20c2-5 6-9 12-12"/>',
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
    tools: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="8" cy="6" r="1.6"/><circle cx="16" cy="12" r="1.6"/><circle cx="8" cy="18" r="1.6"/>',
    phone: '<path d="M6.5 3h3l1.5 4-2 1.4a12 12 0 0 0 6.6 6.6l1.4-2 4 1.5v3A2.5 2.5 0 0 1 18.5 21 15.5 15.5 0 0 1 3 5.5 2.5 2.5 0 0 1 5.5 3"/>',
    whatsapp: '<path fill="currentColor" stroke="none" d="M19.05 4.91A9.82 9.82 0 0 0 12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A9.9 9.9 0 0 0 12 22a9.9 9.9 0 0 0 9.9-9.9 9.8 9.8 0 0 0-2.85-7.19Zm-7.04 15.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.1.82.83-3-.2-.31A8.2 8.2 0 1 1 12 20.1Zm4.5-6.14c-.25-.13-1.47-.72-1.7-.8-.22-.09-.39-.13-.55.13-.16.25-.63.8-.77.96-.14.16-.28.18-.53.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.44.25-.4.72-1.35.08-.16.04-.3-.02-.42-.06-.13-.55-1.34-.76-1.84-.2-.48-.4-.42-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.25-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.5.58.19 1.1.16 1.52.1.46-.07 1.47-.6 1.68-1.18.2-.58.2-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    camera: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.5" r="3.4"/>',
    check: '<path d="M4.5 12.5l4.7 4.7L19.5 6.8"/>',
    star: '<path fill="currentColor" stroke="none" d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.2-.9L12 2.8Z"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/>',
    shield: '<path d="M12 2.8 20 6v6c0 5-3.4 8.2-8 9.2C7.4 20.2 4 17 4 12V6l8-3.2Z"/><path d="M8.6 12l2.3 2.3 4.6-4.6"/>',
    chat: '<path d="M21 11.5A8.5 8.5 0 0 1 12.5 20a9 9 0 0 1-4-1L4 20l1-4.5a8.5 8.5 0 1 1 16-4Z"/><path d="M8.5 11.5h7M8.5 14.5h4"/>',
    x: '<path d="M5 5l14 14M19 5 5 19"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 3h4l1 4H9l1-4ZM6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.4 16.4 21 21"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l-4 4 4 4M5 12h11"/>',
    receipt: '<path d="M5 3h14v18l-2.3-1.6L14.4 21l-2.4-1.6L9.6 21l-2.3-1.6L5 21V3Z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    dashboard: '<rect x="3" y="3" width="7" height="8" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="15" width="7" height="6" rx="2"/>',
    money: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><circle cx="12" cy="12" r="2.7"/><path d="M6 9v6M18 9v6"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6Z"/><path d="M10 18a2 2 0 0 0 4 0"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.2" fill="currentColor"/><circle cx="4" cy="12" r="1.2" fill="currentColor"/><circle cx="4" cy="18" r="1.2" fill="currentColor"/>',
    map: '<path d="M9 4 3 6v15l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v15M15 6v15"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
    send: '<path d="m21 3-9.5 9.5M21 3l-6.5 18-4-9-9-4L21 3Z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 8.96 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    spark: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H14a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h5.5"/>'
  };

  function icon(name, size) {
    var path = ICONS[name] || ICONS.tools;
    var px = size || 20;
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + "</svg>";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  async function api(path, options) {
    var opts = options || {};
    var init = { method: opts.method || "GET", headers: {}, credentials: "same-origin" };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    var response;
    try {
      response = await fetch(path, init);
    } catch (err) {
      var offline = new Error("Could not reach the server. Check your connection and try again.");
      offline.status = 0;
      throw offline;
    }
    var data = null;
    try { data = await response.json(); } catch (err) { data = null; }
    if (!response.ok) {
      var failure = new Error((data && data.error) || "Something went wrong. Please try again.");
      failure.status = response.status;
      throw failure;
    }
    return data;
  }

  function money(value) {
    var amount = Math.round(Number(value) || 0);
    var sign = amount < 0 ? "-" : "";
    var grouped = String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return sign + "R" + grouped;
  }

  function parseDate(value) {
    if (!value) return null;
    var date = new Date(String(value).length === 10 ? value + "T12:00:00" : value);
    return isNaN(date.getTime()) ? null : date;
  }

  function prettyDate(value) {
    var date = parseDate(value);
    if (!date) return String(value || "");
    return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  function prettyDateShort(value) {
    var date = parseDate(value);
    if (!date) return String(value || "");
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }

  function prettyTime(value) {
    if (!value) return "";
    var parts = String(value).split(":");
    var hours = Number(parts[0]);
    var minutes = parts[1] || "00";
    var suffix = hours >= 12 ? "pm" : "am";
    var display = hours % 12 || 12;
    return display + ":" + minutes + " " + suffix;
  }

  function prettyStamp(value) {
    var date = parseDate(value);
    if (!date) return "";
    return date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function statusLabel(status) {
    return {
      pending: "Pending", accepted: "Accepted", in_progress: "In progress",
      completed: "Completed", declined: "Declined", cancelled: "Cancelled"
    }[status] || String(status || "");
  }

  function statusBadge(status) {
    return '<span class="badge badge-' + escapeHtml(status) + '">' + escapeHtml(statusLabel(status)) + "</span>";
  }

  function paymentLabel(status) {
    return {
      unpaid: "Unpaid", pending: "Awaiting approval", paid: "Paid", failed: "Payment failed",
      quote: "On-site quote", refunded: "Refunded"
    }[status] || String(status || "");
  }

  function paymentBadge(status) {
    var cls = status === "pending" ? "pending-payment" : status;
    return '<span class="badge badge-' + escapeHtml(cls) + '">' + escapeHtml(paymentLabel(status)) + "</span>";
  }

  function stars(rating, size) {
    var value = Math.round(Number(rating) || 0);
    var html = '<span class="rating-stars" aria-label="' + value + ' out of 5 stars">';
    for (var i = 1; i <= 5; i += 1) {
      html += '<span class="' + (i <= value ? "filled" : "empty") + '"><svg class="star-icon" width="' + (size || 17) + '" height="' + (size || 17) + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + ICONS.star + "</svg></span>";
    }
    return html + "</span>";
  }

  function initials(name) {
    var parts = String(name || "?").trim().split(/\s+/);
    return ((parts[0] || "?").charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
  }

  function firstName(name) {
    return String(name || "there").trim().split(/\s+/)[0];
  }

  function toast(message, type) {
    var wrap = document.querySelector(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      wrap.setAttribute("role", "status");
      wrap.setAttribute("aria-live", "polite");
      document.body.appendChild(wrap);
    }
    var el = document.createElement("div");
    el.className = "toast " + (type || "");
    var iconName = type === "error" ? "alert" : type === "success" ? "check" : "spark";
    el.innerHTML = icon(iconName, 18) + "<span>" + escapeHtml(message) + "</span>";
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      el.style.transition = "opacity 180ms ease, transform 180ms ease";
      setTimeout(function () { el.remove(); }, 200);
    }, type === "error" ? 5200 : 3600);
  }

  function setFormError(id, message) {
    var el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) return;
    if (!message) { el.classList.remove("show"); el.innerHTML = ""; return; }
    el.innerHTML = icon("alert", 16) + "<span>" + escapeHtml(message) + "</span>";
    el.classList.add("show");
  }

  function queryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function telHref(raw) {
    return "tel:+" + raw;
  }

  function waHref(text) {
    return "https://wa.me/" + BRAND.phoneRaw + "?text=" + encodeURIComponent(text || BRAND.whatsappText);
  }

  function timeSlots() {
    var slots = [];
    for (var minutes = 7 * 60; minutes <= 18 * 60 + 30; minutes += 30) {
      var h = Math.floor(minutes / 60);
      var m = minutes % 60;
      var value = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
      slots.push({ value: value, label: prettyTime(value) });
    }
    return slots;
  }

  function compressImage(file, maxDimension, quality) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error("Please choose an image file.")); return; }
      if (file.size > 12 * 1024 * 1024) { reject(new Error("That photo is larger than 12MB.")); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("That photo could not be read.")); };
      reader.onload = function () {
        var image = new Image();
        image.onerror = function () { reject(new Error("That photo format is not supported.")); };
        image.onload = function () {
          var limit = maxDimension || 1400;
          var scale = Math.min(1, limit / Math.max(image.width, image.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", quality || 0.82));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function setupImagePicker(options) {
    var input = document.getElementById(options.inputId);
    var drop = document.getElementById(options.dropId);
    var preview = document.getElementById(options.previewId);
    var max = options.max || 3;
    var state = { files: [] };
    if (!input || !drop || !preview) return state;

    function render() {
      preview.innerHTML = "";
      state.files.forEach(function (item, index) {
        var wrap = document.createElement("div");
        wrap.className = "file-preview";
        wrap.innerHTML = '<img src="' + item.preview + '" alt="Photo ' + (index + 1) + '">' +
          '<button type="button" aria-label="Remove photo">×</button>';
        wrap.querySelector("button").addEventListener("click", function () {
          state.files.splice(index, 1);
          render();
        });
        preview.appendChild(wrap);
      });
    }

    async function addFiles(fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      for (var i = 0; i < files.length; i += 1) {
        if (state.files.length >= max) { toast("You can add up to " + max + " photos.", "error"); break; }
        try {
          var dataUrl = await compressImage(files[i], options.maxDimension || 1400, 0.8);
          state.files.push({ dataUrl: dataUrl, preview: dataUrl });
        } catch (err) { toast(err.message, "error"); }
      }
      render();
    }

    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    drop.addEventListener("click", function (event) {
      if (event.target.closest("button")) return;
      input.click();
    });
    ["dragenter", "dragover"].forEach(function (eventName) {
      drop.addEventListener(eventName, function (event) { event.preventDefault(); drop.classList.add("dragover"); });
    });
    ["dragleave", "drop"].forEach(function (eventName) {
      drop.addEventListener(eventName, function (event) { event.preventDefault(); drop.classList.remove("dragover"); });
    });
    drop.addEventListener("drop", function (event) { addFiles(event.dataTransfer.files); });
    return state;
  }

  function headerInit() {
    var header = document.getElementById("siteHeader");
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("nav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      nav.addEventListener("click", function (event) {
        if (event.target.closest("a")) {
          nav.classList.remove("open");
          toggle.setAttribute("aria-expanded", "false");
        }
      });
    }
    if (header) {
      var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 8); };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    var here = window.location.pathname.split("/").pop() || "index.html";
    var navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav a[href]:not(.btn)"));

    function pageOf(href) {
      return (href || "").split("#")[0] || "index.html";
    }

    function samePage(href) {
      var page = pageOf(href);
      return page === here || (here === "index.html" && page === "index.html");
    }

    function setActiveNav() {
      var hash = window.location.hash || "";
      var current = null;
      navLinks.forEach(function (link) { link.classList.remove("active"); });

      if (hash) {
        current = navLinks.find(function (link) {
          var href = link.getAttribute("href") || "";
          var linkHash = href.indexOf("#") > -1 ? href.slice(href.indexOf("#")) : "";
          return linkHash === hash && samePage(href);
        }) || null;
      }
      if (!current) {
        current = navLinks.find(function (link) {
          return (link.getAttribute("href") || "").indexOf("#") === -1 && samePage(link.getAttribute("href"));
        }) || null;
      }
      if (current) current.classList.add("active");
    }

    setActiveNav();
    window.addEventListener("hashchange", setActiveNav);
    navLinks.forEach(function (link) {
      link.addEventListener("click", function () {
        navLinks.forEach(function (other) { other.classList.remove("active"); });
        link.classList.add("active");
      });
    });
    document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
    document.querySelectorAll("[data-phone]").forEach(function (el) { el.textContent = BRAND.phone; });
    document.querySelectorAll("[data-phone2]").forEach(function (el) { el.textContent = BRAND.phone2; });
    document.querySelectorAll("[data-email]").forEach(function (el) { el.textContent = BRAND.email; });
    document.querySelectorAll("[data-wa]").forEach(function (el) {
      el.setAttribute("href", waHref(el.getAttribute("data-wa") || BRAND.whatsappText));
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener");
    });
    document.querySelectorAll("[data-tel]").forEach(function (el) {
      el.setAttribute("href", telHref(el.getAttribute("data-tel") || BRAND.phoneRaw));
    });
  }

  document.addEventListener("DOMContentLoaded", headerInit);

  window.BC = {
    BRAND: BRAND,
    icon: icon,
    escapeHtml: escapeHtml,
    api: api,
    money: money,
    parseDate: parseDate,
    prettyDate: prettyDate,
    prettyDateShort: prettyDateShort,
    prettyTime: prettyTime,
    prettyStamp: prettyStamp,
    statusLabel: statusLabel,
    statusBadge: statusBadge,
    paymentLabel: paymentLabel,
    paymentBadge: paymentBadge,
    stars: stars,
    initials: initials,
    firstName: firstName,
    toast: toast,
    setFormError: setFormError,
    queryParam: queryParam,
    telHref: telHref,
    waHref: waHref,
    timeSlots: timeSlots,
    compressImage: compressImage,
    setupImagePicker: setupImagePicker
  };
})();
