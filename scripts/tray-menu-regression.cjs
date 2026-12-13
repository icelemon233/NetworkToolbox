// Exercise the hidden renderer without DevTools or screenshot capture waking it.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { app, Tray, nativeImage } = require('electron');
const bundle = process.argv.find((value) => value.startsWith('--bundle='))?.slice(9);
if (bundle && (!path.isAbsolute(bundle) || path.basename(bundle) !== 'app.asar'))
  throw new Error('Packaged validation requires an absolute app.asar path.');
const { TrayMenu } = require(
  bundle ? path.join(bundle, 'desktop/tray-menu.cjs') : '../desktop/tray-menu.cjs',
);

const directory = process.argv.find((value) => value.startsWith('--qa-directory='))?.slice(15);
if (!directory || !path.isAbsolute(directory))
  throw new Error('An isolated QA directory is required.');
app.setPath('userData', directory);
const report = { passed: false, attempts: [], errors: [] };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let menu;
let icon;

async function waitForVisible() {
  for (let attempt = 0; attempt < 30; attempt++) {
    if (menu.window.isVisible()) return true;
    await pause(100);
  }
  return false;
}

app.whenReady().then(async () => {
  try {
    const image = bundle
      ? path.join(bundle, 'assets/tray.png')
      : path.join(__dirname, '../assets/tray.png');
    icon = new Tray(nativeImage.createFromPath(image));
    icon.setToolTip('NetworkToolbox · 隔离菜单验证');
    menu = new TrayMenu({
      items: [
        { id: 'open', label: '打开 NetworkToolbox', icon: 'app-window', click: () => {} },
        { id: 'tasks', label: '后台检测任务', icon: 'activity', click: () => {} },
        {},
        { id: 'exit', label: '退出应用', icon: 'power', click: () => {} },
      ],
      restoreFocus: () => {},
      reportError: (error) => report.errors.push(error.message),
    });
    icon.on('right-click', (_event, bounds) => void menu.popup(bounds));
    await menu.ready;
    for (const hiddenTime of [1200, 250, 1500]) {
      await pause(hiddenTime);
      // Dispatch the same public event handled by the application's real tray.
      icon.emit('right-click', {}, { x: 640, y: 680, width: 24, height: 24 });
      const visible = await waitForVisible();
      const bounds = menu.window.getBounds();
      report.attempts.push({ hiddenTime, visible, pending: menu.pending, bounds });
      assert.ok(visible, 'A hidden tray menu did not open');
      assert.ok(bounds.width > 100 && bounds.height > 100, 'The popup kept its initial 1px size');
      menu.hide(false);
      assert.equal(menu.window.isVisible(), false);
    }
    report.passed = true;
  } catch (error) {
    report.errors.push(error.message);
  } finally {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, 'tray-result.json'), JSON.stringify(report, null, 2));
    menu?.dispose();
    icon?.destroy();
    app.exit(report.passed ? 0 : 1);
  }
});
