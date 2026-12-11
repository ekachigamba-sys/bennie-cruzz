/* Bennie Cruzz — photo storage for bookings and reviews.
   Data URLs are decoded and written to data/uploads; filenames are random. */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DATA_DIR = path.join(__dirname, "..", "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const KINDS = { bookings: "bookings", reviews: "reviews", portfolio: "portfolio" };
const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp"
};

function ensureDirs() {
  Object.keys(KINDS).forEach((kind) => fs.mkdirSync(path.join(UPLOAD_DIR, kind), { recursive: true }));
}

function badImage(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/* Accepts "data:image/jpeg;base64,...." and returns "bookings/<name>.jpg" */
function savePhoto(dataUrl, kind) {
  const folder = KINDS[kind] ? kind : null;
  if (!folder) throw badImage("Unknown photo type.");
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ""));
  if (!match) throw badImage("Photos must be JPEG, PNG or WebP images.");
  const ext = match[1] === "jpg" ? "jpeg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) throw badImage("One of the photos could not be read.");
  if (buffer.length > MAX_BYTES) throw badImage("Please keep each photo under 3MB.");
  ensureDirs();
  const filename = crypto.randomBytes(12).toString("hex") + "." + (ext === "jpeg" ? "jpg" : ext);
  fs.writeFileSync(path.join(UPLOAD_DIR, folder, filename), buffer);
  return folder + "/" + filename;
}

function savePhotos(list, kind, max) {
  if (!Array.isArray(list) || !list.length) return [];
  if (list.length > max) {
    const err = new Error("Please upload no more than " + max + " photos.");
    err.status = 400;
    throw err;
  }
  return list.map((entry) => savePhoto(entry, kind));
}

function readPhoto(kind, filename) {
  if (!KINDS[kind] || !/^[a-f0-9]{24}\.(jpg|png|webp)$/.test(String(filename || ""))) return null;
  const filePath = path.join(UPLOAD_DIR, kind, filename);
  const relative = path.relative(UPLOAD_DIR, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  if (!fs.existsSync(filePath)) return null;
  const ext = path.extname(filename).slice(1);
  return { path: filePath, type: ALLOWED[ext] || "application/octet-stream" };
}

/* Removes a stored file when its gallery row is deleted. */
function deletePhoto(kind, storedName) {
  if (!KINDS[kind]) return false;
  const filename = String(storedName || "").split("/").pop();
  if (!/^[a-f0-9]{24}\.(jpg|png|webp)$/.test(filename)) return false;
  const filePath = path.join(UPLOAD_DIR, kind, filename);
  const relative = path.relative(UPLOAD_DIR, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return false;
  try {
    fs.unlinkSync(filePath);
    return true;
  } catch (err) {
    return false;
  }
}

module.exports = { UPLOAD_DIR, savePhoto, savePhotos, readPhoto, deletePhoto };
