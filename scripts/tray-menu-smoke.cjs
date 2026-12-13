// Isolated desktop harness. It never starts the network worker or reads user data.
const { app, BrowserWindow, Tray, nativeImage } = require('electron');
const path = require('node:path');
const { TrayMenu } = require('../desktop/tray-menu.cjs');
const directory = process.argv.find((value) => value.startsWith('--qa-directory='))?.slice(15);
if (!directory || !path.isAbsolute(directory))
  throw new Error('An isolated QA directory is required.');
app.setPath('userData', directory);
app.whenReady().then(async () => {
  globalThis.commands = [];
  globalThis.owner = new BrowserWindow({ show: false, width: 500, height: 300 });
  await globalThis.owner.loadURL('about:blank');
  globalThis.icon = new Tray(
    nativeImage.createFromPath(path.join(__dirname, '../assets/tray.png')),
  );
  globalThis.icon.setToolTip('NetworkToolbox · 托盘菜单验证');
  globalThis.menu = new TrayMenu({
    items: [
      {
        id: 'open',
        icon: 'app-window',
        label: '打开 NetworkToolbox',
        click: () => globalThis.commands.push('open'),
      },
      {
        id: 'tasks',
        icon: 'activity',
        label: '后台检测任务',
        click: () => globalThis.commands.push('tasks'),
      },
      {},
      {
        id: 'exit',
        icon: 'power',
        label: '退出应用',
        click: () => globalThis.commands.push('exit'),
      },
    ],
    restoreFocus: () => globalThis.icon.focus(),
    reportError: (error) => {
      console.error(error);
      app.exit(1);
    },
  });
  await globalThis.menu.ready;
  globalThis.icon.on('right-click', (_event, bounds) => globalThis.menu.popup(bounds));
  globalThis.ready = true;
});
app.on('before-quit', () => {
  globalThis.menu?.dispose();
  globalThis.icon?.destroy();
});
