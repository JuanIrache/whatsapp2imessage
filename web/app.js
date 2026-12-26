const token = location.hash.slice(1) || sessionStorage.getItem('bridgeToken') || '';
if (location.hash) {
  sessionStorage.setItem('bridgeToken', token);
  history.replaceState(null, '', location.pathname);
}
const byId = id => document.getElementById(id);
async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { Authorization: 'Bearer ' + token,
    ...(options.body ? { 'Content-Type': 'application/json' } : {}) } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed');
  return result;
}
const original = new Map();
const inputs = new Map();
function make(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function renderSettings(groups) {
  const root = byId('groups');
  root.replaceChildren();
  for (const [index, group] of groups.entries()) {
    const details = make('details');
    details.open = index === 0;
    details.append(make('summary', group.title));
    const grid = make('div', undefined, 'fields');
    for (const item of group.fields) {
      const box = make('div');
      const label = make('label', item.key.replaceAll('_', ' '));
      label.htmlFor = item.key;
      const help = make('p', item.help, 'help');
      let input;
      if (item.type === 'select') {
        input = make('select');
        for (const value of item.options) { const opt = make('option', value); opt.value = value; input.append(opt); }
      } else {
        input = make('input');
        input.type = item.type === 'boolean' ? 'checkbox' : item.type === 'number' ? 'number' : item.type === 'secret' ? 'password' : 'text';
      }
      input.id = item.key;
      input.title = item.help;
      if (item.type === 'number') { input.min = item.min; input.max = item.max; }
      if (item.type === 'boolean') input.checked = item.value === 'true';
      else input.value = item.value;
      if (item.type === 'secret') {
        input.autocomplete = 'new-password';
        input.placeholder = item.configured ? 'Saved • leave blank to keep' : 'Enter password';
      }
      original.set(item.key, item.value);
      inputs.set(item.key, { input, type: item.type });
      if (item.type === 'boolean') {
        const row = make('div', undefined, 'check'); row.append(input, label); box.append(row, help);
      } else box.append(label, help, input);
      grid.append(box);
    }
    details.append(grid); root.append(details);
  }
}
async function status() {
  try {
    const s = await api('/api/status');
    byId('connection').textContent = s.whatsapp;
    const stats = byId('status'); stats.replaceChildren();
    const minutes = Math.floor((Date.now() - s.started) / 60000);
    for (const [name, value] of [['Bridge', s.bridge], ['Driving mode', s.driving ? 'On' : 'Off'],
      ['Received', s.received], ['Forwarded', s.forwarded], ['Uptime', minutes + ' min'], ['Version', s.version]]) {
      const stat = make('div', undefined, 'stat'); stat.append(make('span', name), make('strong', String(value))); stats.append(stat);
    }
    byId('pairing').hidden = !s.qr;
    if (s.qr) byId('qr').src = s.qr;
    else byId('qr').removeAttribute('src');
    byId('error').textContent = s.error || '';
  } catch (error) { byId('error').textContent = error.message; }
}
byId('settings').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type=submit]');
  const changes = {};
  for (const [key, { input, type }] of inputs) {
    const value = type === 'boolean' ? String(input.checked) : input.value;
    if (type === 'secret' && !value) continue;
    if (value !== original.get(key)) changes[key] = value;
  }
  try {
    button.disabled = true;
    byId('result').textContent = 'Saving and restarting…';
    await api('/api/save-restart', { method: 'POST', body: JSON.stringify(changes) });
    byId('result').textContent = 'Restart requested. The new interface will open when the bridge starts.';
    for (const [key, value] of Object.entries(changes)) {
      const entry = inputs.get(key);
      if (entry.type === 'secret') { entry.input.value = ''; entry.input.placeholder = 'Saved • leave blank to keep'; }
      else original.set(key, value);
    }
  } catch (error) {
    byId('result').textContent = error.message;
    button.disabled = false;
  }
});
api('/api/settings').then(data => renderSettings(data.groups)).catch(error => { byId('error').textContent = error.message; });
void status();
setInterval(status, 3000);
