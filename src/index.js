import fs from 'node:fs';
import path from 'node:path';
import { requestBridgeRestart, isLaunchAgent } from './restart.js';
import dotenv from 'dotenv';
import { Store } from './store.js';
import { createDebug } from './debug.js';
import { bridgeVersion, formatVersion } from './version.js';
import { DrivingSignals, startupDrivingSettings, drivingEnded, drivingEvents, parseControl, validatePrefix } from './driving.js';
import { expiryAction, shutdownAnswer, shutdownWarning } from './driving-timeout.js';
import { BlueBubbles, normalizeHandle } from './imessage.js';
import { MessagesDb } from './messages-db.js';
import { cleanName, formatMessage, formatMedia, formatReaction } from './core.js';
import { languageCode } from './language.js';
import { parseMediaTypes } from './media.js';
import { transcriptionConfig, transcribeVoice } from './transcription.js';
import { videoConfig, describeVideo } from './video.js';
import { visionConfig, describeImage } from './vision.js';
import { stickerFrame } from './sticker.js';
import { ocrConfig, recognizeImage } from './ocr.js';
import { visionServerSettings, startVisionServer } from './vision-server.js';
import { describeLinks } from './links.js';
import { profanityFilter } from './filter.js';
import { composeList, drivingConfirmation, historyContacts, noContacts, notice, parseComposeCommand, parseComposedMessage, selectContacts } from './compose.js';
import { CHOICE_EXPIRY_MS, planReply, question, failureMessage, selectChoice } from './replies.js';
import { questionWindow, updateQuestionWindow, questionExpired } from './question-window.js';
import { startWhatsApp } from './whatsapp.js';
import { startWebUi } from './web-ui.js';

const originalEnv = { ...process.env };
let restarting = false;
let stopBridge = () => {};

if (fs.existsSync('.env')) {
  const { error } = dotenv.config({ path: '.env', quiet: true });
  if (error) throw error;
}
console.log('Bridge version:', formatVersion(bridgeVersion()));
const env = process.env;
const debug = createDebug(env.DEBUG_MODE === 'true');
function positive(key, fallback) {
  const value = Number(env[key] || fallback);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(key + ' must be a positive integer');
  return value;
}

let ui = null;
if (env.WEB_UI_ENABLED !== 'false') {
  try { ui = await startWebUi({ env, version: formatVersion(bridgeVersion()), onRestart: async () => {
    try {
      if (restarting) return;
      const managed = originalEnv.BRIDGE_SUPERVISED === '1' || isLaunchAgent();
      if (!managed) await requestBridgeRestart(originalEnv);
      restarting = true;
      console.log('Restarting bridge');
      process.kill(process.pid, 'SIGTERM');
    } catch (error) {
      console.error('Could not restart bridge:', error.message);
      ui.state.error = 'Could not restart bridge. Restart it manually.';
    }
  } }); }
  catch (error) { console.error('Could not start local web interface:', error.message); }
}

async function startBridge() {
const censor = profanityFilter(env.NSFW_REPLACEMENT || '');
const language = languageCode(env.MESSAGE_LANGUAGE || 'en');
const mediaNotifications = env.MEDIA_NOTIFICATIONS !== 'false';
const forwardOriginalUrls = env.FORWARD_ORIGINAL_URLS === 'true';
const drivingConfirmationEnabled = env.DRIVING_CONFIRMATION !== 'false';
const confirmationJoke = env.DRIVING_CONFIRMATION_JOKE === 'true';
const composeEnabled = env.WHATSAPP_COMPOSE_ENABLED !== 'false';
const composePrefix = (env.WHATSAPP_COMMAND_PREFIX || 'Hey WhatsApp').trim();
if (!composePrefix || composePrefix.length > 64) throw new Error('WHATSAPP_COMMAND_PREFIX must contain 1–64 characters');
const forwardMedia = parseMediaTypes(env.MEDIA_FORWARD_TYPES || '');
const transcription = transcriptionConfig(env);
const video = videoConfig(env);
const vision = visionConfig(env);
const ocr = ocrConfig(env, language);
const visionServer = visionServerSettings({ ...env,
  IMAGE_DESCRIPTIONS: vision.enabled || video.framesEnabled ? 'true' : 'false' });
debug('settings', { messageLanguage: language, imageDescriptions: vision.enabled,
  imageTranslation: Boolean(vision.translation?.enabled), imageOcr: ocr.enabled, voiceTranscription: transcription.enabled, managedVision: Boolean(visionServer),
  syncFullHistory: env.WHATSAPP_SYNC_FULL_HISTORY === 'true', composeEnabled, ignoreMuted: env.IGNORE_MUTED_CHATS !== 'false', macContacts: env.MAC_CONTACTS_ENABLED === 'true',
  drivingConfirmation: drivingConfirmationEnabled, forwardOriginalUrls,
  videoDescriptions: Boolean(video.framesEnabled), videoTranscription: Boolean(video.audioEnabled) });
let processingMedia = false;
const maxMediaMb = positive('MEDIA_MAX_MB', 10);
if (maxMediaMb > 100) throw new Error('MEDIA_MAX_MB must not exceed 100');
let activeDownloads = 0;
const address = normalizeHandle(env.IMESSAGE_ADDRESS);
const dir = path.resolve(env.DATA_DIR || './data');
const hours = positive('DRIVING_HOURS', 5);
const confirmationDelay = Number(env.DRIVING_CONFIRMATION_DELAY_SECONDS ?? 10);
if (!Number.isSafeInteger(confirmationDelay) || confirmationDelay < 0 || confirmationDelay > 600)
  throw new Error('DRIVING_CONFIRMATION_DELAY_SECONDS must be between 0 and 600');
const activityMinutes = positive('DRIVING_ACTIVITY_MINUTES', 30);
const extensionHours = positive('DRIVING_EXTENSION_HOURS', 1);
const responseSeconds = positive('DRIVING_WARNING_RESPONSE_SECONDS', 120);
const deliverySeconds = positive('QUESTION_DELIVERY_MAX_SECONDS', 900);
const dailyLimit = positive('MAX_MESSAGES_PER_DAY', 100);
const minuteLimit = positive('MAX_MESSAGES_PER_MINUTE', 20);
const blueBubbles = new BlueBubbles({
  url: env.BLUEBUBBLES_URL || 'http://127.0.0.1:1234', password: env.BLUEBUBBLES_PASSWORD,
  address, chatGuid: env.IMESSAGE_CHAT_GUID
});
const startup = startupDrivingSettings(env);
const store = new Store(dir);
if (ui) Object.defineProperty(ui.state, 'driving', { enumerable: true, get: () => store.active() });
const signals = new DrivingSignals({ bluetooth: startup.bluetooth, away: !startup.home });
const prefix = validatePrefix(env.CONTROL_PREFIX || '!t');
let recentSends = [];
let socket;
let pendingReply = null;
let pendingCompose = null;
let pendingShutdown = null;
let sessionId = 0;
let lastReplyAt = 0;
let confirmationTimer = null;
let warningRetryAt = 0;
let warningFailures = 0;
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

async function sendQuestion(text, responseMs) {
  let afterRow = null;
  try { afterRow = await db.outgoingBaseline(); }
  catch { console.warn('Cannot track question delivery; using send time'); }
  if (!await sendIMessage(text)) return null;
  return questionWindow({ afterRow, text, responseMs, deliveryMs: deliverySeconds * 1000 });
}

// Read the database outside the command queue so controls remain responsive.
async function refreshQuestionDelivery() {
  const pending = pendingShutdown || pendingCompose || pendingReply;
  if (!pending || pending.deadline !== null) return;
  let receipt = null;
  try { receipt = await db.questionDelivery(pending); }
  catch { /* Retry until the delivery wait limit. */ }
  await enqueue(() => {
    if (![pendingShutdown, pendingCompose, pendingReply].includes(pending)) return;
    updateQuestionWindow(pending, receipt);
    if (pending.outcome) console.log('Question delivery:', pending.outcome);
  });
}

function activateDriving() {
  if (!store.active()) {
    sessionId++;
    lastReplyAt = 0;
    warningRetryAt = 0;
    warningFailures = 0;
  }
  if (pendingShutdown) clearPendingReply();
  store.activate(hours);
}

function stopDriving() {
  store.stop();
  clearTimeout(confirmationTimer);
  incomingMessages.length = 0;
  clearPendingReply();
}

async function confirmDrivingEnd(reason) {
  try { await sendIMessage(drivingEnded(reason, language)); }
  catch { console.warn('Driving end confirmation could not be sent'); }
}

function confirmDrivingStart(wasActive) {
  if (wasActive || !store.active() || !drivingConfirmationEnabled) return false;
  const session = sessionId;
  clearTimeout(confirmationTimer);
  confirmationTimer = setTimeout(() => {
    void enqueue(async () => {
      if (!store.active() || sessionId !== session) return;
      try {
        if (await sendIMessage(drivingConfirmation(language, confirmationJoke, new Date(), composeEnabled ? composePrefix : null)))
          console.log('Driving confirmation submitted; compose hint:', composeEnabled ? 'enabled' : 'disabled');
      }
      catch { console.warn('Driving confirmation could not be sent'); }
    });
  }, confirmationDelay * 1000);
  return true;
}

function clearPendingReply() {
  pendingReply = null;
  pendingCompose = null;
  pendingShutdown = null;
  const resume = resumeRecipient;
  resumeRecipient = null;
  resume?.();
}

function selectingRecipient() { return Boolean(pendingReply || pendingCompose || pendingShutdown); }

// Keep the command queue free while waiting for the driver's selection.
async function whenRecipientReady(fn) {
  while (true) {
    while (selectingRecipient()) await new Promise(resolve => { resumeRecipient = resolve; });
    const result = await enqueue(async () => selectingRecipient() ? { blocked: true } : { value: await fn() });
    if (!result.blocked) return result.value;
  }
}

function receiveWhatsApp(message) {
  if (ui) ui.state.received++;
  if (composeEnabled) store.trackContact(message.chat, message.sender, message.group);
  if (!store.active()) return;
  incomingMessages.push({ message, session: sessionId });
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

async function forwardWhatsApp({ chat, sender, group, text: originalText, detail, media, download, reply, reaction }, session) {
  const currentSession = () => store.active() && sessionId === session;
  const muted = () => {
    if (!socket?.isChatMuted(chat)) return false;
    debug('mute.decision', { chat, outcome: 'skipped' });
    return true;
  };
  if (!currentSession() || muted()) return;
  await whenRecipientReady(() => {});
  if (!currentSession() || muted()) return;
  const { text, urls } = describeLinks(originalText, language);
  let file = null;
  let attemptedDownload = false;
  let description = null;
  const describeVoice = media === 'voice' && transcription.enabled;
  const describePhoto = (media === 'image' || media === 'sticker') && vision.enabled;
  const describeMovie = media === 'video' && video.enabled;
  if ((describeVoice || describePhoto || describeMovie) && download && !processingMedia && activeDownloads < 2) {
    processingMedia = true;
    activeDownloads++;
    attemptedDownload = true;
    try {
      file = await download(maxMediaMb * 1024 * 1024);
      if (currentSession()) {
        if (describeVoice) description = await transcribeVoice(file.bytes, transcription);
        else if (describeMovie) description = await describeVideo(file.bytes, video, language, { debug,
          active: currentSession, ready: async () => !stopVisionServer.ready || await stopVisionServer.ready });
        else {
          const image = media === 'sticker' ? await stickerFrame(file.bytes, env.FFMPEG_BIN || 'ffmpeg') : file.bytes;
          if (ocr.enabled) {
            try {
              description = await recognizeImage(image, ocr);
              debug('ocr.result', { foundText: Boolean(description), failed: false });
            } catch {
              debug('ocr.result', { foundText: false, failed: true });
              console.warn('Local OCR failed; using image description');
            }
          }
          if (!description && currentSession()) {
            if (stopVisionServer.ready && !await stopVisionServer.ready) throw new Error('Vision server unavailable');
            description = await describeImage(image, vision, language, undefined, debug);
          }
        }
      }
    } catch {
      console.warn('Media description failed; using the media notice');
    } finally { processingMedia = false; activeDownloads--; }
  }
  let sentText = false;
  const proceed = await whenRecipientReady(async () => {
    if (!currentSession() || muted()) return false;
    const output = reaction ? formatReaction(sender, group, reaction, language) : description ? formatMedia(sender, group, media, description, language, reply) +
      ((describePhoto || describeMovie) && text ? '\n' + text : '') :
      describeVoice || describePhoto || describeMovie ? formatMedia(sender, group, media, text, language, reply) :
      media && mediaNotifications ? formatMedia(sender, group, media, detail || text, language, reply) :
      text ? formatMessage(sender, group, text, language, reply) : null;
    if (output) {
      if (!await sendIMessage(censor(output))) return false;
      sentText = true;
      if (ui) ui.state.forwarded++;
      store.remember(chat, cleanName(sender), cleanName(group));
      if (forwardOriginalUrls && urls.length && !muted()) {
        try { await sendIMessage(censor(urls.join('\n'))); }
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
      if (!currentSession() || muted() || !reserveMessage()) return null;
      return { promise: blueBubbles.sendAttachment(file) };
    });
    if (!submission) return;
    await submission.promise;
    console.log('iMessage attachment submitted');
    if (ui && !sentText) ui.state.forwarded++;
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
    // Positive signals renew an active session even if no disconnect was received.
    if ((command === 'BTON' || command === 'LEAVE') && (ready || wasActive)) activateDriving();
    if (command === 'BTOFF' || command === 'ARRIVE') stopDriving();
    store.mark(message.id);
    console.log('Driving event:', command, 'Bluetooth:', signals.bluetooth,
      'Away:', signals.away, 'Mode:', store.active() ? 'ON' : 'OFF');
    if (wasActive && !store.active()) {
      await confirmDrivingEnd(command);
      return;
    }
    const confirmed = confirmDrivingStart(wasActive);
    if (!confirmed && env.CONTROL_ACK === 'true') await sendIMessage('Driving mode ' + (store.active() ? 'ON' : 'OFF'));
    return;
  }
  if (command === 'ON' || command === 'OFF' || command === 'STATUS') {
    const wasActive = store.active();
    if (command === 'ON') activateDriving();
    if (command === 'OFF') stopDriving();
    store.mark(message.id);
    console.log('Driving mode:', store.active() ? 'ON' : 'OFF');
    if (command === 'OFF' && wasActive) {
      await confirmDrivingEnd(command);
      return;
    }
    const confirmed = command === 'ON' && confirmDrivingStart(wasActive);
    if (!confirmed && (command === 'STATUS' || env.CONTROL_ACK === 'true'))
      await sendIMessage('Driving mode ' + (store.active() ? 'ON' : 'OFF'));
    return;
  }
  if (!store.active()) {
    if (composeCommand) console.log('Conversation command ignored: driving mode off');
    store.mark(message.id); return;
  }
  store.mark(message.id);
  if (pendingShutdown) {
    if (composeCommand) console.log('Conversation command ignored: waiting for shutdown answer');
    const answer = shutdownAnswer(message.text);
    if (answer === 'yes') {
      store.extendUntil(Date.now() + extensionHours * 3600000);
      clearPendingReply();
      console.log('Driving mode extended');
    } else if (answer === 'no') {
      stopDriving();
      console.log('Driving mode stopped');
    } else {
      console.warn('Unrecognized shutdown answer; waiting for YES or NO');
    }
    return;
  }
  if (composeCommand) {
    if (!composeEnabled) { console.log('Conversation command ignored: disabled'); return; }
    if (selectingRecipient()) {
      console.log('Conversation command cancelled: another selection was pending');
      clearPendingReply();
      await sendIMessage(notice(3, language));
      return;
    }
    if (composeCommand.type !== 'message') return;
    const contacts = store.recentContacts().map(item => item.group ? item :
      { ...item, sender: socket.contactName(item.chat, item.sender) });
    const choices = selectContacts(contacts, composeCommand.query);
    if (!choices.length) {
      console.log('Conversation command: no matching contacts');
      await sendIMessage(noContacts(language, Boolean(composeCommand.query))); return;
    }
    const window = await sendQuestion(composeList(choices, language), CHOICE_EXPIRY_MS);
    if (window) {
      pendingCompose = { ...window, choices };
      console.log('Conversation contact list submitted');
    }
    return;
  }
  if (pendingCompose) {
    const pending = pendingCompose;
    try {
      const selected = !questionExpired(pending)
        ? parseComposedMessage(message.text, pending.choices) : null;
      if (!selected) { await sendIMessage(failureMessage(language)); return; }
      try {
        await socket.sendMessage(selected.chat, { text: selected.body });
        lastReplyAt = Date.now();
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
      const choice = !questionExpired(pending)
        ? selectChoice(message.text, pending.choices) : null;
      if (!choice || !socket) {
        await sendIMessage(failureMessage(language));
        return;
      }
      await socket.sendMessage(choice.chat, { text: pending.body });
      lastReplyAt = Date.now();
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
    const window = await sendQuestion(question(reply.choices, language), CHOICE_EXPIRY_MS);
    if (window) {
      pendingReply = { ...window, choices: reply.choices, body: reply.body };
    }
    return;
  }
  if (reply.type !== 'send' || !socket) {
    console.warn('Reply skipped: no recent chat or WhatsApp unavailable');
    return;
  }
  await socket.sendMessage(reply.chat, { text: reply.body });
  lastReplyAt = Date.now();
  console.log('WhatsApp reply submitted');
}

async function checkDrivingTimeout() {
  if (!store.active()) return;
  const now = Date.now();
  // Let existing recipient questions finish before asking another question.
  if (!pendingShutdown && (pendingReply || pendingCompose)) {
    const pending = pendingReply || pendingCompose;
    if (questionExpired(pending, now)) clearPendingReply();
    else return;
  }
  if (pendingShutdown && pendingShutdown.deadline === null) return;
  const action = expiryAction({ deadline: store.data.until, lastReplyAt,
    warningDeadline: pendingShutdown?.deadline || 0 }, now, activityMinutes * 60000);
  if (action.type === 'defer') store.extendUntil(action.until);
  if (action.type === 'stop') {
    stopDriving();
    console.log('Driving mode stopped after unanswered timeout warning');
  }
  if (action.type === 'warn' && now >= warningRetryAt) {
    // Retry if BlueBubbles or the message limits prevent the warning from being sent.
    try {
      const window = await sendQuestion(shutdownWarning(extensionHours, language), responseSeconds * 1000);
      if (window) {
        pendingShutdown = window;
        console.log('Driving timeout warning sent');
      } else {
        warningFailures++;
        warningRetryAt = Date.now() + 30000;
      }
    } catch {
      warningFailures++;
      warningRetryAt = Date.now() + 30000;
      console.warn('Driving timeout warning could not be sent; will retry');
    }
  }
  if (warningFailures >= 3 && !pendingShutdown) {
    stopDriving();
    console.warn('Driving mode stopped after repeated warning delivery failures');
  }
}

const stopVisionServer = await startVisionServer(visionServer);
process.once('exit', stopVisionServer);

socket = await startWhatsApp({
  dir, onMessage: receiveWhatsApp, debug, openPreview: !ui,
  onStatus: status => { if (ui) ui.state.whatsapp = status; },
  onQr: qr => { if (ui) void ui.qr(qr).catch(error => console.warn('Could not render pairing QR:', error.message)); },
  useMacContacts: env.MAC_CONTACTS_ENABLED === 'true', countryCode: env.MAC_CONTACTS_COUNTRY_CODE || '',
  ignoreMuted: env.IGNORE_MUTED_CHATS !== 'false',
  syncFullHistory: env.WHATSAPP_SYNC_FULL_HISTORY === 'true',
  reactions: env.FORWARD_REACTIONS || 'mine',
  onActivity: ({ chat, sender, group }) => { if (composeEnabled) store.trackContact(chat, sender, group); },
  onHistory: (chats, contacts) => { if (composeEnabled) store.mergeContacts(historyContacts(chats, contacts)); }
});
console.log('Bridge started.');
console.log('Driving confirmation:', drivingConfirmationEnabled ? 'enabled' : 'disabled',
  'Conversation commands:', composeEnabled ? 'enabled' : 'disabled');
const db = new MessagesDb({ address, dbPath: env.IMESSAGE_DB_PATH || undefined });
const listener = await db.listen(message => enqueue(() => receiveMessage(message)), positive('IMESSAGE_POLL_MS', 1000));
let checkingTimeout = false;
setInterval(() => {
  if (checkingTimeout) return;
  checkingTimeout = true;
  void refreshQuestionDelivery().then(() => enqueue(checkDrivingTimeout))
    .finally(() => { checkingTimeout = false; }).catch(() => {});
}, 1000).unref();
stopBridge = () => listener?.close();
if (startup.driving) {
  activateDriving();
  confirmDrivingStart(false);
}
console.log('Startup status:', 'Driving:', store.active() ? 'ON' : 'OFF',
  'Home:', !signals.away, 'Bluetooth:', signals.bluetooth);

if (ui) ui.state.bridge = 'running';
}

function shutdown() {
  stopBridge();
  process.exit(restarting ? 75 : 0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

try { await startBridge(); }
catch (error) {
  console.error('Bridge startup failed:', error.message);
  if (!ui) throw error;
  ui.state.bridge = 'error';
  ui.state.error = error.message + ' Save the required settings and restart the bridge.';
}
