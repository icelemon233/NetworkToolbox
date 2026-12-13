const readOnlyCommands = new Set([
  'meta',
  'overview',
  'routes',
  'wifi.scan',
  'jobs.list',
  'capture.list',
  'history.list',
  'history.read',
  'config.snapshots',
]);
const fixtureCommands = new Set([
  ...readOnlyCommands,
  'connections',
  'router.info',
  'capture.inspect',
]);

function assertReadOnlyQaCall(method, params = {}) {
  if (!readOnlyCommands.has(method))
    throw new Error('只读验收模式仅允许读取状态与本次隔离资料，当前操作已停用。');
  if (method === 'wifi.scan' && params.refresh !== false)
    throw new Error('只读验收模式读取 Wi-Fi 缓存，主动扫描已停用。');
}

async function loadUiQaFixtures(file) {
  const fs = require('node:fs/promises');
  const info = await fs.stat(file);
  if (!info.isFile() || info.size > 1_000_000) throw new Error('合成验收资料大小无效。');
  const responses = JSON.parse(await fs.readFile(file, 'utf8'));
  if (!responses || typeof responses !== 'object' || Array.isArray(responses))
    throw new Error('合成验收资料格式无效。');
  for (const method of Object.keys(responses))
    if (method !== '__samples' && !fixtureCommands.has(method))
      throw new Error(`合成验收资料包含未允许的方法：${method}`);
  const events = [];
  for (const [jobId, samples] of Object.entries(responses.__samples ?? {})) {
    if (!Array.isArray(samples)) throw new Error('合成采样格式无效。');
    const kind = responses['jobs.list']?.find((job) => job.id === jobId)?.kind ?? 'qa';
    for (const data of samples) events.push({ name: 'sample', data: { jobId, kind, data } });
  }
  if (events.length > 200) throw new Error('合成采样数量过多。');
  return {
    events,
    call(method, params = {}) {
      if (!fixtureCommands.has(method) || !Object.hasOwn(responses, method))
        throw new Error('合成验收模式仅提供具名只读资料，当前操作已停用。');
      let value = responses[method];
      if (method === 'history.read' || method === 'capture.inspect') {
        if (typeof params.id !== 'string' || !Object.hasOwn(value, params.id))
          throw new Error('此合成记录不存在。');
        value = value[params.id];
      }
      return structuredClone(value);
    },
  };
}

module.exports = { assertReadOnlyQaCall, loadUiQaFixtures };
