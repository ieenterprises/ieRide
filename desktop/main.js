const { app, BrowserWindow, session, shell } = require("electron");
const path = require("path");

const APP_URL = process.env.IERIDE_APP_URL || "https://ieride.apps.iecloudbase.com/";

function createWindow() {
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

  // Allow geolocation requests inside the desktop app
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "geolocation" || permission === "notifications") {
      return callback(true);
    }
    return callback(false);
  });

  // Open external links (tel:, mailto:, external URLs) in system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(APP_URL)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
