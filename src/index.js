import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Store } from './store.js';
import { DrivingSignals, drivingEvents, parseControl, validatePrefix } from './driving.js';
import { BlueBubbles, normalizeHandle } from './imessage.js';
import { MessagesDb } from './messages-db.js';
import { cleanName, formatMessage, formatMedia } from './core.js';
import { languageCode } from './language.js';
import { parseMediaTypes } from './media.js';
import { transcriptionConfig, transcribeVoice } from './transcription.js';
import { visionConfig, describeImage } from './vision.js';
import { visionServerSettings, startVisionServer } from './vision-server.js';
import { describeLinks } from './links.js';
import { composeList, drivingConfirmation, historyContacts, noContacts, notice, parseComposeCommand, parseComposedMessage, selectContacts } from './compose.js';
import { CHOICE_EXPIRY_MS, planReply, question, failureMessage, selectChoice } from './replies.js';
import { startWhatsApp } from './whatsapp.js';

if (fs.existsSync('.env')) {
  const { error } = dotenv.config({ path: '.env', quiet: true });
  if (error) throw error;
}
const env = process.env;
function positive(key, fallback) {
  const value = Number(env[key] || fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(key + ' must be a positive integer');
  return value;
}

const language = languageCode(env.MESSAGE_LANGUAGE || 'en');
const mediaNotifications = env.MEDIA_NOTIFICATIONS !== 'false';
const forwardOriginalUrls = env.FORWARD_ORIGINAL_URLS === 'true';
const drivingConfirmationEnabled = env.DRIVING_CONFIRMATION !== 'false';
const confirmationJoke = env.DRIVING_CONFIRMATION_JOKE === 'true';
const composeEnabled = env.WHATSAPP_COMPOSE_ENABLED !== 'false';
const composePrefix = (env.WHATSAPP_COMMAND_PREFIX || 'Hey Whatsapp').trim();
if (!composePrefix || composePrefix.length > 64) throw new Error('WHATSAPP_COMMAND_PREFIX must contain 1–64 characters');
const forwardMedia = parseMediaTypes(env.MEDIA_FORWARD_TYPES || '');
const transcription = transcriptionConfig(env);
const vision = visionConfig(env);
const visionServer = visionServerSettings(env);
let processingMedia = false;
const maxMediaMb = positive('MEDIA_MAX_MB', 10);
if (maxMediaMb > 100) throw new Error('MEDIA_MAX_MB must not exceed 100');
let activeDownloads = 0;
const address = normalizeHandle(env.IMESSAGE_ADDRESS);
const dir = path.resolve(env.DATA_DIR || './data');
const hours = positive('DRIVING_HOURS', 5);
const dailyLimit = positive('MAX_MESSAGES_PER_DAY', 100);
const minuteLimit = positive('MAX_MESSAGES_PER_MINUTE', 20);
const blueBubbles = new BlueBubbles({
  url: env.BLUEBUBBLES_URL || 'http://127.0.0.1:1234', password: env.BLUEBUBBLES_PASSWORD,
  address, chatGuid: env.IMESSAGE_CHAT_GUID
});
const store = new Store(dir);
const signals = new DrivingSignals();
const prefix = validatePrefix(env.CONTROL_PREFIX || '!t');
let recentSends = [];
let socket;
let pendingReply = null;
let pendingCompose = null;
let resumeRecipient = null;
const incomingMessages = [];
let drainingMessages = false;
let queue = Promise.resolve();
function enqueue(fn) {
  const task = queue.then(fn);
  queue = task.catch(err => console.error('Operation failed:', err.message));
  return task;
}

function reserveMessage() {
  recentSends = recentSends.filter(at => Date.now() - at < 60000);
  if (recentSends.length >= minuteLimit || !store.reserve(dailyLimit)) {
    console.warn('iMessage skipped: volume limit');
    return false;
  }
  recentSends.push(Date.now());
  return true;
}

async function sendIMessage(text) {
  if (!reserveMessage()) return false;
  await blueBubbles.send(text);
  console.log('iMessage submitted');
  return true;
}

async function confirmDrivingStart(wasActive) {
  if (wasActive || !store.active() || !drivingConfirmationEnabled) return false;
  try { await sendIMessage(drivingConfirmation(language, confirmationJoke)); }
  catch { console.warn('Driving confirmation could not be sent'); }
  return true;
}

function clearPendingReply() {
  pendingReply = null;
  pendingCompose = null;
  const resume = resumeRecipient;
  resumeRecipient = null;
  resume?.();
}

function selectingRecipient() { return Boolean(pendingReply || pendingCompose); }

// Keep the command queue free while waiting for the driver's selection.
async function whenRecipientReady(fn) {
  while (true) {
    while (selectingRecipient()) await new Promise(resolve => { resumeRecipient = resolve; });
    const result = await enqueue(async () => selectingRecipient() ? { blocked: true } : { value: await fn() });
    if (!result.blocked) return result.value;
  }
}

function receiveWhatsApp(message) {
  if (composeEnabled) store.trackContact(message.chat, message.sender, message.group);
  if (!store.active()) return;
  incomingMessages.push({ message, session: store.data.until });
  if (!drainingMessages) void drainMessages();
}

async function drainMessages() {
  drainingMessages = true;
  try {
    while (incomingMessages.length) {
      const { message, session } = incomingMessages.shift();
      try { await forwardWhatsApp(message, session); }
      catch (err) { console.error('WhatsApp forwarding failed:', err.message); }
    }
  } finally { drainingMessages = false; }
}

async function forwardWhatsApp({ chat, sender, group, text: originalText, detail, media, download }, session) {
  const currentSession = () => store.active() && store.data.until === session;
  if (!currentSession()) return;
  await whenRecipientReady(() => {});
  if (!currentSession()) return;
  const { text, urls } = describeLinks(originalText, language);
  let file = null;
  let attemptedDownload = false;
  let description = null;
  const describeVoice = media === 'voice' && transcription.enabled;
  const describePhoto = media === 'image' && vision.enabled;
  if ((describeVoice || describePhoto) && download && !processingMedia && activeDownloads < 2) {
    processingMedia = true;
    activeDownloads++;
    attemptedDownload = true;
    try {
      file = await download(maxMediaMb * 1024 * 1024);
      if (describePhoto && stopVisionServer.ready && !await stopVisionServer.ready) throw new Error('Vision server unavailable');
      if (currentSession()) description = describeVoice
        ? await transcribeVoice(file.bytes, transcription)
        : await describeImage(file.bytes, vision, language);
    } catch {
      console.warn('Media description failed; using the media notice');
    } finally { processingMedia = false; activeDownloads--; }
  }
  let sentText = false;
  const proceed = await whenRecipientReady(async () => {
    if (!currentSession()) return false;
    const output = description ? formatMedia(sender, group, media, description, language) +
      (describePhoto && text ? '\n' + text : '') :
      describeVoice || describePhoto ? formatMedia(sender, group, media, text, language) :
      media && mediaNotifications ? formatMedia(sender, group, media, detail || text, language) :
      text ? formatMessage(sender, group, text, language) : null;
    if (output) {
      if (!await sendIMessage(output)) return false;
      sentText = true;
      store.remember(chat, cleanName(sender), cleanName(group));
      if (forwardOriginalUrls && urls.length) {
        try { await sendIMessage(urls.join('\n')); }
        catch { console.warn('Original links could not be forwarded'); }
      }
    }
    return true;
  });
  if (!proceed || !forwardMedia.has(media) || !download || !currentSession()) return;
  if (attemptedDownload && !file) return;
  if (!file && activeDownloads >= 2) { console.warn('Attachment skipped: download limit'); return; }
  if (!file) activeDownloads++;
  const ownsDownloadSlot = !file;
  try {
    if (!file) file = await download(maxMediaMb * 1024 * 1024);
    // Network transfers run outside the command queue so OFF remains responsive.
    const submission = await whenRecipientReady(() => {
      if (!currentSession() || !reserveMessage()) return null;
      return { promise: blueBubbles.sendAttachment(file) };
    });
    if (!submission) return;
    await submission.promise;
    console.log('iMessage attachment submitted');
    if (!sentText) await enqueue(async () => {
      if (currentSession()) store.remember(chat, cleanName(sender), cleanName(group));
    });
  } catch {
    console.warn('Attachment forwarding failed; text notice or caption remains available if enabled');
  } finally { if (ownsDownloadSlot) activeDownloads--; }
}

async function receiveMessage(message) {
  if (normalizeHandle(message.from) !== address || store.has(message.id)) return;
  const control = parseControl(message.text, prefix);
  const composeCommand = parseComposeCommand(message.text, composePrefix);
  if (control?.invalid && !composeCommand) {
    console.warn('Invalid prefixed control ignored');
    store.mark(message.id);
    return;
  }
  const command = control?.command;
  if (drivingEvents.has(command)) {
    const wasActive = store.active();
    const ready = signals.update(command);
    if (ready && !store.active()) store.activate(hours);
    if (!ready) { store.stop(); incomingMessages.length = 0; clearPendingReply(); }
    store.mark(message.id);
    console.log('Driving event:', command, 'Bluetooth:', signals.bluetooth,
      'Away:', signals.away, 'Mode:', store.active() ? 'ON' : 'OFF');
    const confirmed = await confirmDrivingStart(wasActive);
    if (!confirmed && env.CONTROL_ACK === 'true') await sendIMessage('Driving mode ' + (store.active() ? 'ON' : 'OFF'));
    return;
  }
  if (command === 'ON' || command === 'OFF' || command === 'STATUS') {
    const wasActive = store.active();
    if (command === 'ON') store.activate(hours);
    if (command === 'OFF') { store.stop(); incomingMessages.length = 0; clearPendingReply(); }
    store.mark(message.id);
    console.log('Driving mode:', store.active() ? 'ON' : 'OFF');
    const confirmed = command === 'ON' && await confirmDrivingStart(wasActive);
    if (!confirmed && (command === 'STATUS' || env.CONTROL_ACK === 'true'))
      await sendIMessage('Driving mode ' + (store.active() ? 'ON' : 'OFF'));
    return;
  }
  if (!store.active()) { store.mark(message.id); return; }
  store.mark(message.id);
  if (composeCommand) {
    if (!composeEnabled) return;
    if (selectingRecipient()) {
      clearPendingReply();
      await sendIMessage(notice(3, language));
      return;
    }
    if (composeCommand.type !== 'message') return;
    const contacts = store.recentContacts().map(item => item.group ? item :
      { ...item, sender: socket.contactName(item.chat, item.sender) });
    const choices = selectContacts(contacts, composeCommand.query);
    if (!choices.length) { await sendIMessage(noContacts(language, Boolean(composeCommand.query))); return; }
    if (await sendIMessage(composeList(choices, language))) pendingCompose = { choices, at: Date.now() };
    return;
  }
  if (pendingCompose) {
    const pending = pendingCompose;
    try {
      const selected = Date.now() - pending.at <= CHOICE_EXPIRY_MS
        ? parseComposedMessage(message.text, pending.choices) : null;
      if (!selected) { await sendIMessage(failureMessage(language)); return; }
      try {
        await socket.sendMessage(selected.chat, { text: selected.body });
        console.log('WhatsApp message submitted');
      } catch {
        await sendIMessage(notice(4, language));
      }
    } finally { clearPendingReply(); }
    return;
  }
  if (pendingReply) {
    const pending = pendingReply;
    try {
      const choice = Date.now() - pending.at <= CHOICE_EXPIRY_MS
        ? selectChoice(message.text, pending.choices) : null;
      if (!choice || !socket) {
        await sendIMessage(failureMessage(language));
        return;
      }
      await socket.sendMessage(choice.chat, { text: pending.body });
      console.log('WhatsApp reply submitted');
    } finally {
      clearPendingReply();
    }
    return;
  }
  const reply = planReply(message.text, store.recent(hours));
  if (reply.type === 'failed') {
    await sendIMessage(failureMessage(language));
    return;
  }
  if (reply.type === 'ask') {
    if (await sendIMessage(question(reply.choices, language))) {
      pendingReply = { choices: reply.choices, body: reply.body, at: Date.now() };
    }
    return;
  }
  if (reply.type !== 'send' || !socket) {
    console.warn('Reply skipped: no recent chat or WhatsApp unavailable');
    return;
  }
  await socket.sendMessage(reply.chat, { text: reply.body });
  console.log('WhatsApp reply submitted');
}

const stopVisionServer = await startVisionServer(visionServer);
process.once('exit', stopVisionServer);

socket = await startWhatsApp({
  dir, onMessage: receiveWhatsApp,
  useMacContacts: env.MAC_CONTACTS_ENABLED === 'true', countryCode: env.MAC_CONTACTS_COUNTRY_CODE || '',
  onActivity: ({ chat, sender, group }) => { if (composeEnabled) store.trackContact(chat, sender, group); },
  onHistory: (chats, contacts) => { if (composeEnabled) store.mergeContacts(historyContacts(chats, contacts)); }
});
console.log('Bridge started. Driving mode OFF.');
const db = new MessagesDb({ address, dbPath: env.IMESSAGE_DB_PATH || undefined });
const listener = await db.listen(message => enqueue(() => receiveMessage(message)), positive('IMESSAGE_POLL_MS', 1000));
process.on('SIGTERM', () => { listener?.close(); process.exit(0); });
process.on('SIGINT', () => { listener?.close(); process.exit(0); });
