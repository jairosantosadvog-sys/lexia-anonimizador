// LexIA Anonimizador para Windows: janela local, sem rede externa.
const { app, BrowserWindow, shell, protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// Protocolo local próprio: permite carregar os arquivos do OCR local
// sem o bloqueio que o navegador aplica a Worker aberto via file://.
protocol.registerSchemesAsPrivileged([
  { scheme: 'lexia', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);

function criarJanela() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: 'LexIA Anonimizador',
    webPreferences: { nodeIntegration: false, contextIsolation: true }
  });
  win.removeMenu();
  win.loadURL('lexia://app/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  protocol.handle('lexia', request => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = path.normalize(path.join(__dirname, rel));
    if (!filePath.startsWith(__dirname)) return new Response('Não encontrado', { status: 404 });
    return net.fetch(pathToFileURL(filePath).toString());
  });
  criarJanela();
});
app.on('window-all-closed', () => app.quit());
