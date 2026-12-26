import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import QRCode from 'qrcode';

const exec = promisify(execFile);

export function pairingQr(dir, { platform = process.platform, open = exec, openPreview = true } = {}) {
  const canonical = path.join(dir, 'pairing.png');
  let preview = null;
  let initialized = false;
  let sequence = Promise.resolve();
  function serial(fn) {
    const next = sequence.then(fn);
    sequence = next.catch(err => console.warn('Pairing QR update failed:', err.message));
    return sequence;
  }
  return {
    update(qr) {
      return serial(async () => {
        const file = path.join(dir, 'pairing-' + randomUUID() + '.png');
        try {
          await QRCode.toFile(file, qr, { type: 'png', width: 600, mode: 0o600 });
          await fs.chmod(file, 0o600);
          await fs.copyFile(file, canonical);
          await fs.chmod(canonical, 0o600);
          console.log('WhatsApp pairing QR updated:', canonical);
          if (openPreview && platform === 'darwin') {
            try { await open('/usr/bin/open', ['-a', 'Preview', file]); }
            catch { console.warn('Could not open Preview. Open the pairing PNG manually.'); }
          }
        } catch (error) {
          await fs.rm(file, { force: true });
          throw error;
        }
        if (preview) await fs.rm(preview, { force: true });
        preview = file;
      });
    },
    clear() {
      return serial(async () => {
        if (!initialized) {
          initialized = true;
          for (const name of await fs.readdir(dir)) {
            if (/^pairing-[0-9a-f-]{36}\.png$/.test(name))
              await fs.rm(path.join(dir, name), { force: true });
          }
        }
        await fs.rm(canonical, { force: true });
        if (preview) await fs.rm(preview, { force: true });
        preview = null;
      });
    }
  };
}
