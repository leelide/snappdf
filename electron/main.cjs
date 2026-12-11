const { app, BrowserWindow, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let mainWindow = null;
let staticServer = null;
let pendingLaunch = null;

function parseLaunchArgs(argv) {
  const autoCompress = argv.includes('--compress');
  const files = argv.filter(
    (arg) =>
      typeof arg === 'string' &&
      arg.toLowerCase().endsWith('.pdf') &&
      fs.existsSync(arg)
  );
  return { files, autoCompress };
}

function sendPdfFilesToRenderer(filePaths, autoCompress = false) {
  if (!mainWindow || mainWindow.isDestroyed() || filePaths.length === 0) return;
  const payload = [];
  for (const filePath of filePaths) {
    try {
      const buf = fs.readFileSync(filePath);
      payload.push({
        name: path.basename(filePath),
        path: filePath,
        autoCompress,
        buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      });
    } catch {
      // Skip unreadable file
    }
  }
  if (payload.length > 0) {
    mainWindow.webContents.send('open-pdf-files', payload);
  }
}

function startStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const relPath = decodeURIComponent(urlPath === '/' ? 'index.html' : urlPath)
        .replace(/^[/\\]+/, '');
      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`Failed to load ${safePath}: ${err.message}`);
          return;
        }
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Length': data.length,
        });
        res.end(data);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function createWindow() {
  const distDir = path.join(__dirname, '..', 'dist');
  const { server, port } = await startStaticServer(distDir);
  staticServer = server;

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: 'SnapPDF',
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  const initial = parseLaunchArgs(process.argv);
  if (initial.files.length > 0) {
    pendingLaunch = initial;
  }

  app.on('second-instance', (_event, argv) => {
    const parsed = parseLaunchArgs(argv);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      sendPdfFilesToRenderer(parsed.files, parsed.autoCompress);
    } else if (parsed.files.length > 0) {
      pendingLaunch = parsed;
    }
  });

  ipcMain.on('renderer-ready', () => {
    if (pendingLaunch && pendingLaunch.files.length > 0) {
      const batch = pendingLaunch;
      pendingLaunch = null;
      sendPdfFilesToRenderer(batch.files, batch.autoCompress);
    }
  });

  ipcMain.handle('save-compressed-next-to-source', (_event, { sourcePath, buffer }) => {
    if (!sourcePath || typeof sourcePath !== 'string') {
      throw new Error('無效的來源路徑');
    }
    const dir = path.dirname(sourcePath);
    const ext = path.extname(sourcePath);
    const base = path.basename(sourcePath, ext);
    let outPath = path.join(dir, `${base}_compressed.pdf`);
    let counter = 1;
    while (fs.existsSync(outPath)) {
      outPath = path.join(dir, `${base}_compressed_${counter}.pdf`);
      counter += 1;
    }
    fs.writeFileSync(outPath, Buffer.from(buffer));
    return outPath;
  });

  app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
