// LexIA Anonimizador para Windows: janela local, sem rede externa.
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

function criarJanela() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: 'LexIA Anonimizador',
    webPreferences: { nodeIntegration: false, contextIsolation: true }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(criarJanela);
app.on('window-all-closed', () => app.quit());
