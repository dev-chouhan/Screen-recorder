import { app, BrowserWindow, ipcMain, desktopCapturer } from 'electron';
import path from 'node:path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { shell } from 'electron';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // and load the index.html of the app.
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  // Open the DevTools in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }
};

app.whenReady().then(() => {
  // Set up IPC handlers
  setupIpcHandlers();
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
function setupIpcHandlers() {
  ipcMain.handle('get-sources', async () => {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 300, height: 200 }
    });

    return sources.map(source => ({
      id: source.id,
      name: source.name,
      thumbnail: source.thumbnail.toDataURL(),
    }));
  });

  ipcMain.handle('start-recording', async (_, sessionId: string) => {
    const videosDir = path.join(app.getPath('userData'), 'videos');
    const sessionDir = path.join(videosDir, sessionId);
    
    try {
      await fs.mkdir(sessionDir, { recursive: true });
      return { success: true, path: sessionDir };
    } catch (error) {
      console.error('Error creating session directory:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('stop-recording', async () => {
    return { success: true };
  });

  ipcMain.handle('save-recording', async (_, sessionId: string, type: 'screen' | 'webcam', buffer: ArrayBuffer) => {
    const videosDir = path.join(app.getPath('userData'), 'videos');
    const sessionDir = path.join(videosDir, sessionId);
    const filename = type === 'screen' ? 'screen.webm' : 'webcam.webm';
    const filepath = path.join(sessionDir, filename);

    try {
      await fs.writeFile(filepath, Buffer.from(buffer));
      return { success: true, path: filepath };
    } catch (error) {
      console.error('Error saving recording:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('open-folder', async (_, sessionId: string) => {
    const videosDir = path.join(app.getPath('userData'), 'videos');
    const sessionDir = path.join(videosDir, sessionId);
    
    try {
      await shell.openPath(sessionDir);
      return { success: true };
    } catch (error) {
      console.error('Error opening folder:', error);
      return { success: false, error: (error as Error).message };
    }
  });
}