import { phrases } from './language.js';

// Match HTTP links and common bare domains while leaving email addresses alone.
const linkPattern = /(?<![\p{L}\p{N}_@.-])(?:https?:\/\/[^\s<>"\u201c\u201d]+|www\.[^\s<>"\u201c\u201d]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?::\d{1,5})?(?:[/?#][^\s<>"\u201c\u201d]*)?)/giu;

function splitPunctuation(value) {
  let link = value;
  let suffix = '';
  while (link) {
    const last = link.at(-1);
    const unbalanced = { ')': '(', ']': '[', '}': '{' };
    const closing = unbalanced[last];
    const extraClosing = closing && link.split(last).length > link.split(closing).length;
    if (!/[.,!?;:'’]/u.test(last) && !extraClosing) break;
    suffix = last + suffix;
    link = link.slice(0, -1);
  }
  return [link, suffix];
}

export function describeLinks(text, language = 'en') {
  if (typeof text !== 'string') return { text, urls: [] };
  const urls = [];
  const label = phrases(language).link;
  const spoken = text.replace(linkPattern, match => {
    const [link, suffix] = splitPunctuation(match);
    try {
      const url = new URL(/^https?:\/\//i.test(link) ? link : 'https://' + link);
      if (!url.hostname || !['http:', 'https:'].includes(url.protocol)) return match;
      if (!urls.includes(link)) urls.push(link);
      return label + ' ' + url.hostname.replace(/^www\./i, '') + suffix;
    } catch { return match; }
  });
  return { text: spoken, urls };
}
