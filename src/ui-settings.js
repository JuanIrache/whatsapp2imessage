import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

// Each field has a default, a help description and an input type.
const field = (key, type, value, help, extra = {}) => ({ key, type, value, help, ...extra });
const bool = (key, value, help) => field(key, 'boolean', String(value), help);
const num = (key, value, help, min = 1, max = 2147483647) => field(key, 'number', String(value), help, { min, max });
const txt = (key, value, help, type = 'text') => field(key, type, value, help);
const choice = (key, value, options, help) => field(key, 'select', value, help, { options });
export const settings = [
  { title: 'Connection', fields: [
    txt('BLUEBUBBLES_URL', 'http://127.0.0.1:1234', 'Address of the BlueBubbles server.'),
    txt('BLUEBUBBLES_PASSWORD', '', 'BlueBubbles server password. Leave blank to keep the saved value.', 'secret'),
    txt('IMESSAGE_ADDRESS', '', 'Your iPhone sender phone number or Apple Account email.'),
    txt('IMESSAGE_CHAT_GUID', '', 'Optional direct iMessage chat GUID. Usually leave empty.'),
    txt('IMESSAGE_DB_PATH', '', 'Optional Messages database path. Empty uses the default.'),
    num('IMESSAGE_POLL_MS', 1000, 'How often to read the Messages database, in milliseconds.'),
    txt('DATA_DIR', './data', 'Directory for WhatsApp credentials and bridge state.')
  ] },
  { title: 'Messages', fields: [
    choice('MESSAGE_LANGUAGE', 'en', ['en','es','fr','de','it','pt','nl','ca'], 'Language for bridge messages.'),
    bool('IGNORE_MUTED_CHATS', true, 'Skip chats muted in WhatsApp when their settings are known.'),
    bool('WHATSAPP_SYNC_FULL_HISTORY', false, 'Request full history from WhatsApp. This may use more data.'),
    choice('FORWARD_REACTIONS', 'mine', ['none','mine','all'], 'Forward reactions to your messages or everyone’s messages.'),
    bool('MEDIA_NOTIFICATIONS', true, 'Send text notices for incoming media.'),
    txt('MEDIA_FORWARD_TYPES', '', 'Attachment types separated by commas: image,sticker,voice,audio,video,document.', 'media'),
    num('MEDIA_MAX_MB', 10, 'Maximum attachment size in MiB.', 1, 100),
    bool('FORWARD_ORIGINAL_URLS', false, 'Send original links in a separate message.'),
    txt('NSFW_REPLACEMENT', '', 'Replace matching profanity with this text. Empty disables filtering.'),
    bool('WHATSAPP_COMPOSE_ENABLED', true, 'Allow starting WhatsApp chats from iMessage.'),
    txt('WHATSAPP_COMMAND_PREFIX', 'Hey WhatsApp', 'Spoken command for starting a chat.'),
    bool('MAC_CONTACTS_ENABLED', false, 'Look up names in Mac Contacts. Requires Automation permission.'),
    txt('MAC_CONTACTS_COUNTRY_CODE', '', 'Country code for local contact numbers, such as 34.')
  ] },
  { title: 'Driving mode', fields: [
    bool('START_DRIVING_ON', false, 'Start with driving mode on. Starts a new timeout.'),
    bool('START_AT_HOME', true, 'Start with the home signal set to home. Turn off to start away.'),
    bool('START_BLUETOOTH_CONNECTED', false, 'Start with the Bluetooth signal connected.'),
    txt('CONTROL_PREFIX', '!t', 'Required prefix for driving controls.'),
    bool('CONTROL_ACK', false, 'Send a confirmation for control commands.'),
    num('DRIVING_HOURS', 5, 'Hours before the driving timeout.'),
    bool('DRIVING_CONFIRMATION', true, 'Send a message when driving mode starts.'),
    num('DRIVING_CONFIRMATION_DELAY_SECONDS', 10, 'Delay before the start message.', 0, 600),
    bool('DRIVING_CONFIRMATION_JOKE', false, 'Include a random joke in the start message.'),
    num('DRIVING_ACTIVITY_MINUTES', 30, 'Recent replies postpone the timeout warning.'),
    num('DRIVING_EXTENSION_HOURS', 1, 'Hours added when you accept a timeout extension.'),
    num('DRIVING_WARNING_RESPONSE_SECONDS', 120, 'Time to answer the timeout warning.'),
    num('QUESTION_DELIVERY_MAX_SECONDS', 900, 'Maximum wait for a question to be delivered.'),
    num('MAX_MESSAGES_PER_DAY', 100, 'Daily limit on outgoing iMessages.'),
    num('MAX_MESSAGES_PER_MINUTE', 20, 'Per minute limit on outgoing iMessages.')
  ] },
  { title: 'Voice and video', fields: [
    bool('VOICE_TRANSCRIPTION', false, 'Transcribe voice messages with whisper.cpp.'),
    choice('TRANSCRIPTION_ENGINE', 'whisper-cpp', ['whisper-cpp'], 'Local transcription engine.'),
    txt('TRANSCRIPTION_LANGUAGE', 'auto', 'Input language code or auto for detection.'),
    txt('WHISPER_CPP_BIN', '', 'Path to whisper-cli, or leave empty to use PATH.'),
    txt('WHISPER_CPP_MODEL', '', 'Path to the downloaded whisper model file.'),
    txt('FFMPEG_BIN', '', 'Path to ffmpeg, or leave empty to use PATH.'),
    txt('FFPROBE_BIN', '', 'Optional path to ffprobe.'),
    num('TRANSCRIPTION_MAX_SECONDS', 120, 'Maximum voice memo duration.', 1, 600),
    num('TRANSCRIPTION_TIMEOUT_SECONDS', 180, 'Maximum transcription time.', 1, 1800),
    bool('VIDEO_DESCRIPTIONS', false, 'Describe sampled video frames locally.'),
    bool('VIDEO_TRANSCRIPTION', false, 'Transcribe video audio locally.'),
    num('VIDEO_DESCRIPTION_FRAMES', 3, 'Number of frames to sample.', 1, 5),
    num('VIDEO_DESCRIPTION_MAX_SECONDS', 60, 'Maximum video duration to sample.', 1, 600)
  ] },
  { title: 'Images and OCR', fields: [
    bool('IMAGE_DESCRIPTIONS', false, 'Describe images and stickers with the local vision server.'),
    txt('LLAMA_CPP_DIR', '', 'Absolute path to the built llama.cpp checkout. Empty uses an existing server.'),
    txt('VISION_SERVER_URL', 'http://127.0.0.1:8080', 'Local llama.cpp server address.'),
    num('VISION_TIMEOUT_SECONDS', 120, 'Maximum time for a vision request.', 1, 1800),
    bool('IMAGE_TRANSLATION', false, 'Translate image descriptions with local Argos Translate.'),
    txt('ARGOS_TRANSLATE_BIN', '', 'Path to argos-translate, or leave empty to use PATH.'),
    choice('ARGOS_CHUNK_TYPE', 'MINISBD', ['MINISBD','DEFAULT','STANZA','SPACY','NONE'], 'Sentence splitter used by Argos.'),
    num('IMAGE_TRANSLATION_TIMEOUT_SECONDS', 60, 'Maximum translation time.', 1, 600),
    bool('IMAGE_OCR', false, 'Use Tesseract to extract text from text-heavy images.'),
    txt('TESSERACT_BIN', '', 'Path to tesseract, or leave empty to use PATH.'),
    txt('TESSERACT_LANGUAGES', '', 'Tesseract language packs such as eng+spa. Empty uses the message language.'),
    num('OCR_TIMEOUT_SECONDS', 30, 'Maximum OCR time.', 1, 600)
  ] },
  { title: 'Interface and diagnostics', fields: [
    bool('DEBUG_MODE', false, 'Log detailed diagnostics including private contact information.'),
    bool('WEB_UI_ENABLED', true, 'Start the local web interface on bridge startup.'),
    bool('WEB_UI_OPEN', true, 'Open the interface in your browser when the bridge starts.'),
    num('WEB_UI_PORT', 8765, 'Local web interface port.', 1024, 65535)
  ] }
];
export const fields = new Map(settings.flatMap(group => group.fields.map(item => [item.key, item])));

export function validateValue(key, value) {
  const item = fields.get(key);
  if (!item || typeof value !== 'string' || value.length > 4096 || /[\r\n\0]/.test(value)) throw new Error('Invalid setting: ' + key);
  if (item.type === 'boolean' && !['true', 'false'].includes(value)) throw new Error('Invalid boolean: ' + key);
  if (item.type === 'select' && !item.options.includes(value)) throw new Error('Invalid choice: ' + key);
  if (item.type === 'number' && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) ||
      Number(value) < item.min || Number(value) > item.max)) throw new Error('Invalid number: ' + key);
  if (item.type === 'media' && value && value.split(',').some(v => !['image','sticker','voice','audio','video','document'].includes(v.trim())))
    throw new Error('Invalid media types');
}

function quote(value) {
  for (const delimiter of ["'", '"', '`']) {
    if (value.includes(delimiter)) continue;
    const candidate = delimiter + value + delimiter;
    if (dotenv.parse('X=' + candidate).X === value) return candidate;
  }
  throw new Error('Value cannot be represented safely in .env');
}

export async function readSettings(file) {
  let text = '';
  try { text = await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  return dotenv.parse(text);
}

export async function saveSettings(file, changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('Invalid settings');
  for (const [key, value] of Object.entries(changes)) validateValue(key, value);
  let text = '';
  try { text = await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const original = dotenv.parse(text);
  for (const [key, value] of Object.entries(changes)) {
    const line = key + '=' + quote(value);
    const pattern = new RegExp('^([ \\t]*(?:export[ \\t]+)?)' + key + '[ \\t]*=[^\\r\\n]*', 'gm');
    if (pattern.test(text)) text = text.replace(pattern, (_, prefix) => prefix + line);
    else text += (text && !text.endsWith('\n') ? '\n' : '') + line + '\n';
  }
  const parsed = dotenv.parse(text);
  for (const [key, value] of Object.entries({ ...original, ...changes }))
    if (parsed[key] !== value) throw new Error('Cannot safely edit multiline or duplicate setting: ' + key);
  const tmp = file + '.ui-' + process.pid + '.tmp';
  await fs.writeFile(tmp, text, { mode: 0o600, flag: 'wx' });
  try { await fs.rename(tmp, file); }
  catch (error) { await fs.rm(tmp, { force: true }); throw error; }
}
