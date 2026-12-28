import DOMPurify, { type Config } from 'dompurify';
import { marked } from 'marked';

const AI_PURIFY_CONFIG: Config = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'h1',
    'h2',
    'h3',
    'h4',
    'ul',
    'ol',
    'li',
    'blockquote',
    'pre',
    'code',
    'hr',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOWED_URI_REGEXP: /^(?:https?:)/i,
  KEEP_CONTENT: true,
};

let hookInstalled = false;

function ensureExternalLinkHook(): void {
  if (hookInstalled) return;
  hookInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function renderAiMarkdown(markdown: string | null | undefined): string {
  if (!markdown) return '';
  ensureExternalLinkHook();
  const raw = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: true,
  });
  const html = typeof raw === 'string' ? raw : '';
  return String(DOMPurify.sanitize(html, AI_PURIFY_CONFIG));
}

export function formatToolArgs(raw: string): string {
  if (!raw || !raw.trim()) return '{}';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function readBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || 'America/Toronto';
  } catch {
    return 'America/Toronto';
  }
}
