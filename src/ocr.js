import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { languageCode } from './language.js';

const exec = promisify(execFile);
const codes = { en: 'eng', es: 'spa', fr: 'fra', de: 'deu', it: 'ita', pt: 'por', nl: 'nld', ca: 'cat' };

export function ocrConfig(env, language) {
  if (env.IMAGE_OCR !== 'true') return { enabled: false };
  const languages = env.TESSERACT_LANGUAGES || codes[languageCode(language)];
  if (!/^[a-z]{3}(?:_[a-z0-9]+)*(?:\+[a-z]{3}(?:_[a-z0-9]+)*)*$/.test(languages)) throw new Error('Invalid TESSERACT_LANGUAGES');
  const timeout = Number(env.OCR_TIMEOUT_SECONDS || 30);
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 600) throw new Error('Invalid OCR_TIMEOUT_SECONDS');
  return { enabled: true, binary: env.TESSERACT_BIN || 'tesseract', languages, timeout };
}

// Tesseract TSV gives word confidence and coordinates. Require substantial text coverage.
export function textFromTsv(tsv) {
  const lines = String(tsv).split(/\r?\n/);
  let pageArea = 0, area = 0, weightedConfidence = 0, characters = 0;
  const rows = new Map();
  for (const line of lines.slice(1)) {
    const cols = line.split('\t');
    if (cols.length < 12) continue;
    const [level, page, block, paragraph, lineNo, , , , width, height, confidence] = cols;
    if (level === '1') pageArea += Number(width) * Number(height);
    if (level !== '5') continue;
    const word = cols.slice(11).join('\t').trim();
    const conf = Number(confidence), w = Number(width), h = Number(height);
    if (!word || !Number.isFinite(conf) || conf < 60 || !(w > 0 && h > 0)) continue;
    const key = [page, block, paragraph, lineNo].join(':');
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(word);
    const count = [...word].length;
    characters += count;
    weightedConfidence += conf * count;
    area += w * h;
  }
  if (!pageArea || characters < 60 || rows.size < 3 || area / pageArea < 0.08 ||
      weightedConfidence / characters < 75) return null;
  return [...rows.values()].map(words => words.join(' ')).join('\n').slice(0, 1000).trim() || null;
}

export async function recognizeImage(bytes, config, run = exec) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-ocr-'));
  try {
    await fs.chmod(dir, 0o700);
    const input = path.join(dir, 'image');
    await fs.writeFile(input, bytes, { mode: 0o600 });
    const { stdout } = await run(config.binary, [input, 'stdout', '-l', config.languages, '--psm', '3', 'tsv'],
      { timeout: config.timeout * 1000, maxBuffer: 4 * 1024 * 1024 });
    return textFromTsv(stdout);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
