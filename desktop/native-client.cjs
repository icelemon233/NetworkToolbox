const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

const METHODS = new Set([
  'meta',
  'overview',
  'routes',
  'wifi.scan',
  'wifi.monitor',
  'ping.start',
  'trace.start',
  'dns.query',
  'dns.flush',
  'web.test',
  'ports.test',
  'speed.start',
  'lan.server',
  'lan.server.stop',
  'lan.speed.start',
  'lan.discover',
  'connections',
  'traffic.start',
  'capture.start',
  'capture.stop',
  'capture.list',
  'capture.inspect',
  'config.plan',
  'config.apply',
  'config.snapshots',
  'config.restore',
  'router.info',
  'router.connect',
  'router.disconnect',
  'router.read',
  'router.plan',
  'router.apply',
  'tools.wol',
  'tools.vendor',
  'tools.subnet',
  'tools.publicIp',
  'jobs.list',
  'jobs.cancel',
  'history.list',
  'history.read',
  'history.delete',
  'history.snapshot',
  'export',
]);
const exclusiveActions = new Map([
  ['config.apply', 'configuration'],
  ['config.restore', 'configuration'],
  ['router.apply', 'router'],
  ['router.connect', 'router'],
  ['router.disconnect', 'router'],
  ['capture.start', 'capture'],
  ['capture.stop', 'capture'],
  ['dns.flush', 'dns'],
]);

class NativeClient extends EventEmitter {
  constructor({ root, dataDirectory, packaged = false, allowLegacyName = false }) {
    super();
    this.pending = new Map();
    let exe = path.join(
      root,
      packaged ? '' : 'native/publish',
      'NetworkToolbox - 网络诊断与配置.exe',
    );
    if (packaged && allowLegacyName && !fs.existsSync(exe)) {
      const previous = path.join(root, 'NetworkToolbox 网络管理.exe');
      exe = fs.existsSync(previous) ? previous : path.join(root, 'NetworkToolbox.Native.exe');
    }
    let command = exe,
      args = [];
    if (!fs.existsSync(exe)) {
      if (packaged) throw new Error('网络管理组件缺失，请重新安装 NetworkToolbox。');
      const sdk = path.resolve(root, '../tools/dotnet/dotnet.exe');
      if (!fs.existsSync(sdk)) throw new Error('本机服务尚未构建，请先构建 native 项目。');
      command = sdk;
      args = [
        path.join(
          root,
          'native/bin/Debug/net10.0-windows/win-x64/NetworkToolbox - 网络诊断与配置.dll',
        ),
      ];
    }
    this.child = spawn(command, [...args, '--data-dir', dataDirectory], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const lines = createInterface({ input: this.child.stdout });
    lines.on('line', (line) => {
      try {
        const message = JSON.parse(line.replace(/^\uFEFF/, ''));
        if (message.event) {
          this.emit('event', { name: message.event, data: message.data });
          return;
        }
        const task = this.pending.get(message.id);
        if (!task) return;
        clearTimeout(task.timer);
        this.pending.delete(message.id);
        if (message.error) task.reject(new Error(message.error));
        else task.resolve(message.result);
      } catch {
        /* Non-protocol startup lines never become data. */
      }
    });
    this.child.stderr.on('data', () => {});
    const fail = () => {
      if (this.offlineError) return;
      this.offlineError = new Error('本机服务已关闭，请重新打开应用。');
      for (const task of this.pending.values()) {
        clearTimeout(task.timer);
        task.reject(this.offlineError);
      }
      this.pending.clear();
      this.emit('offline');
    };
    this.fail = fail;
    this.child.stdin.on('error', fail);
    this.child.on('exit', fail);
    this.child.on('error', fail);
  }
  call(method, params = {}) {
    if (this.closing) return Promise.reject(new Error('应用正在退出，请等待当前操作完成'));
    if (!METHODS.has(method)) return Promise.reject(new Error('不受支持的操作'));
    if (!params || typeof params !== 'object' || Array.isArray(params))
      return Promise.reject(new Error('参数格式不正确'));
    const target = exclusiveActions.get(method);
    if (
      target &&
      [...this.pending.values()].some((task) => exclusiveActions.get(task.method) === target)
    )
      return Promise.reject(new Error('该操作仍在处理中，请等待结果。'));
    if (!this.child.stdin.writable) this.fail();
    if (this.offlineError) return Promise.reject(this.offlineError);
    const id = randomUUID();
    const json = JSON.stringify({ id, method, params });
    if (json.length > 1_000_000) return Promise.reject(new Error('请求过大'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          this.pending.delete(id);
          reject(new Error('操作超时。涉及配置修改时，请先回读确认实际状态。'));
        },
        method.startsWith('config.') || method === 'capture.stop' ? 150_000 : 75_000,
      );
      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.child.stdin.write(json + '\n', (error) => {
          if (error) this.fail();
        });
      } catch {
        this.fail();
      }
    });
  }
  isStopped() {
    return (
      this.child.exitCode !== null ||
      this.child.signalCode !== null ||
      (Boolean(this.offlineError) && this.child.pid === undefined)
    );
  }
  close() {
    if (this.closing) return this.closing;
    const closing = new Promise((resolve, reject) => {
      if (this.isStopped()) return resolve();
      const cleanup = () => {
        clearTimeout(timer);
        this.off('offline', onOffline);
        this.child.off('exit', onExit);
        this.child.off('error', onError);
      };
      const onOffline = () => {
        if (this.isStopped()) return;
        cleanup();
        reject(this.offlineError);
      };
      const onExit = (code) => {
        cleanup();
        if (code === 0) resolve();
        else reject(new Error('本机服务退出异常，请重新打开应用检查任务与捕获状态。'));
      };
      const onError = (error) => {
        cleanup();
        reject(error);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('本机服务尚未完成退出，请等待任务结束后重试。'));
      }, 15_000);
      this.on('offline', onOffline);
      this.child.once('exit', onExit);
      this.child.prependOnceListener('error', onError);
      try {
        this.child.stdin.end();
      } catch (error) {
        cleanup();
        this.fail();
        reject(error);
      }
    });
    this.closing = closing.catch((error) => {
      this.closing = null;
      throw error;
    });
    return this.closing;
  }
}
module.exports = { NativeClient, METHODS };
