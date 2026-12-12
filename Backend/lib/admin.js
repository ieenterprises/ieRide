const path = require("path");
const { saveFile, deleteFile, ensureUploadDir } = require("./storage");
const { getBackendMode } = require("./backend-config");

function getAdminEmails() {
  const combined = [
    process.env.ADMIN_EMAIL || "",
    process.env.ADMIN_EMAILS || "",
  ]
    .join(",")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (combined.length === 0) {
    return ["ieenterprises.ai@gmail.com"];
  }
  return Array.from(new Set(combined));
}

function isAdminAccount(account) {
  if (!account) return false;
  if (String(account.role || "").toLowerCase() === "admin") return true;
  const email = String(account.email || "").trim().toLowerCase();
  return Boolean(email && getAdminEmails().includes(email));
}

async function ensureAdminAccount() {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.startsWith("<")) return;

  try {
    const userModel = require("../models/user.model");
    const existing = await userModel.findOne({ email: adminEmail }).select("+password");
    if (!existing) {
      const hashedPassword = await userModel.hashPassword(adminPassword);
      await userModel.create({
        fullname: { firstname: "ieRide", lastname: "Admin" },
        email: adminEmail,
        password: hashedPassword,
        phone: "0000000000",
        emailVerified: true,
        role: "admin",
      });
      console.log(`Seeded admin account: ${adminEmail}`);
    } else {
      const updates = {};
      if (existing.role !== "admin") updates.role = "admin";
      if (!existing.emailVerified) updates.emailVerified = true;
      const matches = existing.password ? await existing.comparePassword(adminPassword) : false;
      if (!matches) {
        updates.password = await userModel.hashPassword(adminPassword);
      }
      if (Object.keys(updates).length > 0) {
        await userModel.findOneAndUpdate({ _id: existing._id }, updates);
        console.log(`Synced admin account: ${adminEmail}`);
      }
    }
  } catch (err) {
    console.warn("Admin seed skipped:", err.message);
  }
}

async function saveBase64Upload(fileObj) {
  if (!fileObj || !fileObj.dataUrl || !fileObj.name) return null;
  const match = String(fileObj.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const contentType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  const saved = await saveFile(fileObj.name, buffer, contentType);
  const url = saved.filename ? `/uploads/${encodeURIComponent(saved.filename)}` : saved.path;
  return {
    name: fileObj.name,
    url,
    contentType,
    uploadedAt: new Date().toISOString(),
  };
}

async function deleteUploadedUrl(url) {
  if (!url || typeof url !== "string") return;
  try {
    if (url.startsWith("/uploads/")) {
      const rawName = decodeURIComponent(url.replace(/^\/uploads\//, ""));
      const safeName = path.basename(rawName);
      if (!safeName) return;
      if (getBackendMode() === "firebase") {
        await deleteFile(`uploads/${safeName}`);
      } else {
        const dir = ensureUploadDir();
        await deleteFile(path.join(dir, safeName));
      }
    } else if (url.startsWith("uploads/")) {
      await deleteFile(url);
    }
  } catch {
    // Non-fatal cleanup
  }
}

module.exports = {
  isAdminAccount,
  ensureAdminAccount,
  saveBase64Upload,
  deleteUploadedUrl,
};
