import { phrases } from './language.js';
import { sharedDetail } from './shared-details.js';
import { replyPhrase } from './reply-context.js';
import { reactionText } from './reactions.js';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u20e3/u;

// Count visible graphemes, so a joined family emoji counts as one.
export function cleanName(value) {
  const name = String(value || '');
  const parts = [...segmenter.segment(name)].map(part => part.segment);
  const visible = parts.filter(part => !/^\s+$/u.test(part));
  const emojis = visible.filter(part => emoji.test(part)).length;
  if (!emojis || emojis > visible.length / 2) return name;
  return parts.filter(part => !emoji.test(part)).join('').replace(/\s+/gu, ' ').trim();
}

function labelFor(sender, group) {
  const name = cleanName(sender);
  const groupName = cleanName(group);
  return `${name}${groupName ? ` (${groupName})` : ''}`;
}

export function formatReaction(sender, group, reaction, language = 'en') {
  return reactionText(labelFor(sender, group), reaction, language);
}

export function formatMessage(sender, group, text, language = 'en', reply = null) {
  if (reply) return replyPhrase(labelFor(sender, group), language, cleanName(reply.name), reply.own) + ': ' + text;
  return `${labelFor(sender, group)} ${phrases(language).says}: ${text}`;
}

export function formatMedia(sender, group, media, caption, language = 'en', reply = null) {
  const phrase = phrases(language)[media];
  if (!phrase || media === 'says') throw new Error('Unknown media type');
  if (reply) return replyPhrase(labelFor(sender, group), language, cleanName(reply.name), reply.own) + ': ' + phrase + (caption ? ': ' + caption : '');
  return `${labelFor(sender, group)} ${phrase}${caption ? ': ' + caption : ''}`;
}

export function normalizePhone(value) {
  return String(value || '').replace(/[\s()-]/g, '').replace(/^00/, '+');
}

export function extractText(message) {
  if (!message) return null;
  const inner = message.ephemeralMessage?.message || message.viewOnceMessage?.message ||
    message.viewOnceMessageV2?.message || message.viewOnceMessageV2Extension?.message || message.documentWithCaptionMessage?.message;
  if (inner) return extractText(inner);
  return message.conversation || message.extendedTextMessage?.text ||
    message.imageMessage?.caption || message.videoMessage?.caption ||
    message.documentMessage?.caption || null;
}

export function extractContent(message) {
  if (!message) return null;
  const viewOnce = message.viewOnceMessage?.message || message.viewOnceMessageV2?.message ||
    message.viewOnceMessageV2Extension?.message;
  if (viewOnce) {
    const content = extractContent(viewOnce);
    return content ? { ...content, viewOnce: true } : null;
  }
  const inner = message.ephemeralMessage?.message || message.documentWithCaptionMessage?.message;
  if (inner) return extractContent(inner);
  const media = message.imageMessage ? 'image' : message.stickerMessage ? 'sticker' :
    message.audioMessage ? (message.audioMessage.ptt ? 'voice' : 'audio') :
    message.videoMessage ? 'video' : message.documentMessage ? 'document' :
    (message.contactMessage || message.contactsArrayMessage) ? 'contact' :
    (message.locationMessage || message.liveLocationMessage) ? 'location' : null;
  const text = extractText(message);
  const detail = sharedDetail(message, media);
  return media || text ? { text, media, ...(detail ? { detail } : {}) } : null;
}
