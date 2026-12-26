import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import QRCode from 'qrcode';
import { settings, fields, readSettings, saveSettings } from './ui-settings.js';

const web = fileURLToPath(new URL('../web/', import.meta.url));
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']]
]);

export async function startWebUi({ env = process.env, envFile = path.resolve('.env'), version = '', onRestart = () => {} } = {}) {
  const state = { started: Date.now(), whatsapp: 'starting', bridge: 'starting', error: '', qr: null,
    received: 0, forwarded: 0 };
  let qrGeneration = 0;
  let restarting = false;
  const token = randomBytes(32).toString('hex');
  const port = Number(env.WEB_UI_PORT || 8765);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid WEB_UI_PORT');
  const origin = 'http://127.0.0.1:' + port;
  const auth = header => {
    const supplied = Buffer.from(header || '');
    const expected = Buffer.from('Bearer ' + token);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  };
  function json(res, code, body) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (req.headers.host !== '127.0.0.1:' + port || (req.headers.origin && req.headers.origin !== origin))
      return json(res, 403, { error: 'Local access only' });
    const asset = assets.get(req.url);
    if (req.method === 'GET' && asset) {
      try {
        const bytes = await fs.readFile(path.join(web, asset[0]));
        res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' });
        return res.end(bytes);
      } catch { return json(res, 500, { error: 'Interface asset unavailable' }); }
    }
    if (!auth(req.headers.authorization)) return json(res, 401, { error: 'Open the interface using the bridge startup link' });
    try {
      if (req.method === 'GET' && req.url === '/api/status')
        return json(res, 200, { ...state, version });
      if (req.method === 'GET' && req.url === '/api/settings') {
        const saved = await readSettings(envFile);
        const groups = settings.map(group => ({ title: group.title, fields: group.fields.map(item => {
          const value = saved[item.key] ?? env[item.key] ?? item.value;
          return item.type === 'secret' ? { ...item, value: '', configured: Boolean(value) } : { ...item, value };
        }) }));
        return json(res, 200, { groups });
      }
      if (req.method === 'POST' && ['/api/settings', '/api/save-restart'].includes(req.url)) {
        if (restarting) return json(res, 409, { error: 'Restart already requested' });
        if (req.headers['content-type']?.split(';')[0] !== 'application/json')
          return json(res, 415, { error: 'JSON required' });
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 65536) return json(res, 413, { error: 'Request too large' });
        }
        const changes = JSON.parse(body);
        await saveSettings(envFile, changes);
        if (req.url === '/api/save-restart') {
          restarting = true;
          json(res, 200, { saved: true, restarting: true });
          setTimeout(onRestart, 350);
          return;
        }
        return json(res, 200, { saved: true });
      }
      return json(res, 404, { error: 'Not found' });
    } catch (error) {
      return json(res, 400, { error: error.message || 'Request failed' });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  server.on('error', error => console.error('Web interface error:', error.message));
  const link = origin + '/#' + token;
  console.log('Local web interface:', origin);
  if (env.WEB_UI_OPEN !== 'false' && process.platform === 'darwin') {
    execFile('/usr/bin/open', [link], error => {
      if (error) console.warn('Could not open web interface. Open this private link:', link);
    });
  } else console.log('Open this private interface link:', link);
  return {
    state,
    async qr(value) {
      const generation = ++qrGeneration;
      if (!value) { state.qr = null; return; }
      const image = await QRCode.toDataURL(value, { width: 360, margin: 3 });
      if (generation === qrGeneration) state.qr = image;
    },
    close() { server.close(); }
  };
}
