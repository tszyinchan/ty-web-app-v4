import DOMPurify, { type Config } from 'dompurify';
import { marked, Renderer } from 'marked';

export const BLOG_PUBLIC_BASE_URL = 'https://tychan.net/blog';

export const SLUG_KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const BLOG_PURIFY_CONFIG: Config = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'span',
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
    'h5',
    'h6',
    'ul',
    'ol',
    'li',
    'blockquote',
    'pre',
    'code',
    'hr',
    'a',
    'img',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'target', 'rel', 'class'],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
  KEEP_CONTENT: true,
};

function createBlogMarkdownRenderer(): Renderer {
  const renderer = new Renderer();
  const defaultLink = renderer.link.bind(renderer);

  renderer.link = (token) => {
    const html = defaultLink(token);
    if (!html.startsWith('<a ')) return html;
    return html.replace(
      '<a ',
      '<a target="_blank" rel="noopener noreferrer" ',
    );
  };

  return renderer;
}

const blogMarkdownRenderer = createBlogMarkdownRenderer();

export function toSlug(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(slug: string | null | undefined): boolean {
  return SLUG_KEBAB_RE.test((slug ?? '').trim());
}

export function parseTagsInput(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const tag = part.trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }

  return result;
}

export function formatTagsInput(tags: readonly string[] | null | undefined): string {
  return (tags ?? []).join(', ');
}

export function buildPublicPostUrl(slug: string | null | undefined): string {
  const clean = (slug ?? '').trim();
  return clean ? `${BLOG_PUBLIC_BASE_URL}/${clean}` : `${BLOG_PUBLIC_BASE_URL}/`;
}

export function renderBlogMarkdown(markdown: string | null | undefined): string {
  if (!markdown) return '';
  const raw = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: true,
    renderer: blogMarkdownRenderer,
  });
  const html = typeof raw === 'string' ? raw : '';
  return String(DOMPurify.sanitize(html, BLOG_PURIFY_CONFIG));
}
