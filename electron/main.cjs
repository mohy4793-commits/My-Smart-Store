const { app, BrowserWindow, session, shell, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let httpServer = null;

async function startBackend() {
  const userDataDir = path.join(app.getPath('userData'), 'data');
  process.env.WASITA_DATA_DIR = userDataDir;

  const serverEntry = pathToFileURL(path.join(__dirname, '..', 'server', 'index.mjs')).href;
  const { startServer } = await import(serverEntry);

  try {
    return await startServer(3456, '0.0.0.0');
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      return await startServer(0, '127.0.0.1');
    }
    throw err;
  }
}

async function createWindow() {
  // Allow camera permissions for barcode sorting scanner
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (['media', 'clipboard-read', 'clipboard-sanitized-write'].includes(permission)) {
      return callback(true);
    }
    callback(false);
  });

  let actualPort = 3456;
  try {
    const started = await startBackend();
    httpServer = started.server;
    actualPort = started.port;
  } catch (err) {
    dialog.showErrorBox('خطأ في تشغيل متجري الذكي', String(err && err.message ? err.message : err));
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'متجري الذكي',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${actualPort}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (httpServer) {
    try { httpServer.close(); } catch {}
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
