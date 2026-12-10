const { app, BrowserWindow, session, shell } = require("electron");
const fs = require("fs");
const path = require("path");

const DEFAULT_URL = "https://ieride.apps.iecloudbase.com/";
let mainWindow = null;
let pendingDeepLink = null;

if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient("ieride", process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient("ieride");
}

function getBundledUrl() {
  try {
    const cfgPath = path.join(__dirname, "app-config.json");
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (parsed?.appUrl) return parsed.appUrl;
    }
  } catch {
    // Fallback below
  }
  return process.env.IERIDE_APP_URL || DEFAULT_URL;
}

function getSavedConfigPath() {
  return path.join(app.getPath("userData"), "server-config.json");
}

function getActiveAppUrl() {
  try {
    const p = getSavedConfigPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      if (parsed?.appUrl) return parsed.appUrl;
    }
  } catch {
    // Ignore corrupt user config
  }
  return getBundledUrl();
}

function saveAppUrl(url) {
  const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  fs.writeFileSync(getSavedConfigPath(), JSON.stringify({ appUrl: normalized }, null, 2));
  return normalized;
}

function resolveDeepLink(rawDeepLink, baseUrl) {
  if (!rawDeepLink || !rawDeepLink.startsWith("ieride://")) return null;
  try {
    const parsed = new URL(rawDeepLink);
    if (parsed.hostname === "open") {
      const fullUrl = parsed.searchParams.get("url");
      if (fullUrl) return fullUrl;
      const relPath = parsed.searchParams.get("path");
      if (relPath) {
        const cleanBase = baseUrl.replace(/\/+$/, "");
        const cleanPath = relPath.startsWith("/") ? relPath : `/${relPath}`;
        return `${cleanBase}${cleanPath}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function findDeepLinkInArgv(argv) {
  return (argv || []).find((arg) => typeof arg === "string" && arg.startsWith("ieride://")) || null;
}

function openDeepLinkInWindow(rawDeepLink) {
  const target = resolveDeepLink(rawDeepLink, getActiveAppUrl());
  if (!target) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.loadURL(target);
  } else {
    pendingDeepLink = rawDeepLink;
  }
}

function buildFallbackHtml(currentUrl, reason) {
  const safeUrl = String(currentUrl || "").replace(/"/g, "&quot;");
  const safeReason = String(reason || "Server unreachable").replace(/</g, "&lt;");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Connect to ieRide Server</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f4f4f5; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .card { background: #fff; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.08); max-width: 420px; width: 100%; padding: 28px; text-align: center; }
    h1 { font-size: 20px; margin: 0 0 8px; color: #111827; }
    p { font-size: 13px; color: #6b7280; margin: 0 0 16px; line-height: 1.45; }
    .err { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 10px; padding: 8px 12px; font-size: 12px; margin-bottom: 16px; }
    input { width: 100%; box-sizing: border-box; padding: 11px 12px; border: 1px solid #d4d4d8; border-radius: 10px; font-size: 14px; margin-bottom: 12px; outline: none; }
    input:focus { border-color: #000; }
    .row { display: flex; gap: 8px; }
    button { flex: 1; padding: 11px; border-radius: 10px; border: none; font-weight: 600; font-size: 14px; cursor: pointer; }
    .primary { background: #000; color: #fff; }
    .secondary { background: #e4e4e7; color: #111827; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Connect to ieRide Server</h1>
    <p>Enter your live ieRide deployment URL (Render, Cloudbase, Vercel, or custom domain).</p>
    <div class="err">${safeReason}</div>
    <form onsubmit="event.preventDefault(); window.location.href='ieride-connect://save?url=' + encodeURIComponent(document.getElementById('url').value);">
      <input id="url" type="url" required value="${safeUrl}" placeholder="https://ieride.apps.iecloudbase.com/" />
      <div class="row">
        <button type="button" class="secondary" onclick="window.location.href='ieride-connect://retry'">Retry</button>
        <button type="submit" class="primary">Connect & Save</button>
      </div>
    </form>
  </div>
</body>
</html>`;
}

function createWindow() {
  let activeUrl = getActiveAppUrl();
  let showingFallback = false;

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 640,
    title: "ieRide",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow = win;

  const showFallback = (reason) => {
    if (showingFallback) return;
    showingFallback = true;
    win.loadURL(
      "data:text/html;charset=utf-8," + encodeURIComponent(buildFallbackHtml(activeUrl, reason))
    );
  };

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "geolocation" || permission === "notifications") {
      return callback(true);
    }
    return callback(false);
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("ieride-connect://")) {
      event.preventDefault();
      const parsed = new URL(url);
      if (parsed.hostname === "save") {
        const nextUrl = parsed.searchParams.get("url");
        if (nextUrl) {
          activeUrl = saveAppUrl(nextUrl);
        }
      }
      showingFallback = false;
      win.loadURL(activeUrl);
    }
  });

  win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame && !validatedURL.startsWith("data:") && errorCode !== -3) {
      showFallback(`Unable to load (${errorDescription || errorCode})`);
    }
  });

  session.defaultSession.webRequest.onCompleted({ urls: ["*://*/*"] }, (details) => {
    if (details.resourceType === "mainFrame" && details.statusCode >= 400) {
      showFallback(`Server returned HTTP ${details.statusCode}`);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    const origin = new URL(activeUrl).origin;
    if (!url.startsWith(origin)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  const initialDeepLink = pendingDeepLink || findDeepLinkInArgv(process.argv);
  pendingDeepLink = null;
  const startTarget = resolveDeepLink(initialDeepLink, activeUrl) || activeUrl;
  win.loadURL(startTarget);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    const deepLink = findDeepLinkInArgv(commandLine);
    if (deepLink) {
      openDeepLinkInWindow(deepLink);
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    openDeepLinkInWindow(url);
  });

  app.whenReady().then(() => {
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
