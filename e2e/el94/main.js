// Janela de "TV" para o simulador: Electron 15 = Chromium 94 com H.264/AAC, como o navegador do Tizen 7
const { app, BrowserWindow } = require('electron');
app.commandLine.appendSwitch('autoplay-policy', process.env.TTF_AUTOPLAY || 'no-user-gesture-required');
app.commandLine.appendSwitch('remote-debugging-port', process.env.TTF_PORT || '9333');
app.commandLine.appendSwitch('lang', 'pt-BR');
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, x: 0, y: 0, frame: false,
    webPreferences: { partition: 'ttf-' + Date.now(), backgroundThrottling: false } });
  win.setMenu(null);
  win.loadURL('about:blank');
});
app.on('window-all-closed', () => app.quit());
