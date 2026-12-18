export const mediaTypes = new Set(['image', 'sticker', 'voice', 'audio', 'video', 'document']);

export function parseMediaTypes(value = '') {
  const types = new Set(value.split(',').map(type => type.trim().toLowerCase()).filter(Boolean));
  for (const type of types) if (!mediaTypes.has(type)) throw new Error('Unsupported MEDIA_FORWARD_TYPES entry: ' + type);
  return types;
}

// Use generated filenames only. Never pass a sender-supplied path to BlueBubbles.
const extensions = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'image/heic': 'heic', 'image/heif': 'heif', 'video/mp4': 'mp4', 'video/quicktime': 'mov',
  'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a',
  'audio/aac': 'aac', 'audio/wav': 'wav', 'application/pdf': 'pdf',
  'application/zip': 'zip', 'text/plain': 'txt'
};

export function mediaFileType(mime) {
  const normalized = String(mime || '').split(';')[0].trim().toLowerCase();
  const extension = extensions[normalized] || 'bin';
  return { mime: extension === 'bin' ? 'application/octet-stream' : normalized, name: 'attachment.' + extension };
}

export async function collectMedia(stream, maxBytes) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of stream) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > maxBytes) throw new Error('Attachment exceeds size limit');
      chunks.push(bytes);
    }
    if (!size) throw new Error('Empty attachment');
    return Buffer.concat(chunks, size);
  } finally { stream.destroy?.(); }
}
