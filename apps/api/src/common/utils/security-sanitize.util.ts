import sanitizeHtml from 'sanitize-html';

/**
 * Escapes HTML special characters for safe interpolation inside email templates
 * and server-side Playwright PDF HTML views.
 */
export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and escapes
 * double quotes for RFC 4180 CSV cells.
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Validates that a URL is either a safe relative path (/foo) or an http/https URL
 * (or mailto/tel when explicitly allowed). Blocks javascript:, data:, vbscript:, //.
 */
export function sanitizeSafeUrl(
  rawUrl: unknown,
  opts: { allowMailtoTel?: boolean; allowRelative?: boolean } = {},
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Reject ASCII control characters/whitespace obfuscation before protocol check
  const compact = trimmed.replace(/[\u0000-\u0020\u007F]/g, '');
  if (opts.allowRelative !== false && compact.startsWith('/') && !compact.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(compact);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'http:' || proto === 'https:') {
      return trimmed;
    }
    if (opts.allowMailtoTel && (proto === 'mailto:' || proto === 'tel:')) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Strict HTML allowlist sanitizer for CMS rich-text content using htmlparser2-backed sanitize-html.
 */
export function sanitizeCmsRichHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return sanitizeHtml(raw, {
    allowedTags: [
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'br',
      'hr',
      'blockquote',
      'pre',
      'code',
      'ul',
      'ol',
      'li',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'sub',
      'sup',
      'a',
      'img',
      'figure',
      'figcaption',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'div',
      'span',
    ],
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      '*': ['class', 'dir', 'lang'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, true),
    },
  }).trim();
}
