const fs = require('node:fs/promises');
const path = require('node:path');

function validRequest(request, pid, now = Date.now()) {
  return (
    request?.schema === 1 &&
    request.product === 'NetworkToolbox' &&
    request.pid === pid &&
    ['inspect', 'exit'].includes(request.action) &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(request.nonce ?? '') &&
    Math.abs(now - Date.parse(request.updatedAt)) <= 30000
  );
}
function startMaintenance({ directory, product, observe, setPending, exit }) {
  const statusFile = path.join(directory, 'maintenance.json');
  let stopped = false,
    reading = false;
  let attemptedNonce;
  const tick = async () => {
    if (stopped || reading) return;
    reading = true;
    try {
      const request = JSON.parse(
        await fs.readFile(path.join(directory, 'maintenance-request.json'), 'utf8'),
      );
      if (!validRequest(request, process.pid)) {
        setPending(false);
        return;
      }
      let state = await observe();
      let ready = state.healthy && !state.busy && !state.unsaved;
      setPending(request.action === 'exit' && ready);
      if (request.action === 'exit' && ready) {
        state = await observe();
        ready = state.healthy && !state.busy && !state.unsaved;
        if (!ready) setPending(false);
      }
      if (stopped) return;
      const result = {
        schema: 1,
        product: product.productName,
        version: product.version,
        pid: process.pid,
        executable: process.execPath,
        updatedAt: new Date().toISOString(),
        requestNonce: request.nonce,
        ...state,
      };
      const temporary = `${statusFile}.${process.pid}.tmp`;
      await fs.writeFile(temporary, JSON.stringify(result));
      await fs.rename(temporary, statusFile);
      if (request.action === 'exit' && ready && attemptedNonce !== request.nonce) {
        attemptedNonce = request.nonce;
        await exit();
      }
    } catch {
      setPending(false);
    } finally {
      reading = false;
    }
  };
  const timer = setInterval(() => void tick(), 1000);
  return async () => {
    stopped = true;
    clearInterval(timer);
    try {
      const record = JSON.parse(await fs.readFile(statusFile, 'utf8'));
      if (record.pid === process.pid) await fs.unlink(statusFile);
    } catch {
      /* Missing reports already represent a closed channel. */
    }
  };
}
module.exports = { startMaintenance, validRequest };
