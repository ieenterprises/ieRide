const { saveFile } = require("./storage");

function getAdminEmails() {
  return (process.env.ADMIN_EMAILS || "ieenterprises.ai@gmail.com")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function isAdminAccount(account) {
  if (!account) return false;
  if (String(account.role || "").toLowerCase() === "admin") return true;
  const email = String(account.email || "").trim().toLowerCase();
  return Boolean(email && getAdminEmails().includes(email));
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

module.exports = {
  isAdminAccount,
  saveBase64Upload,
};
