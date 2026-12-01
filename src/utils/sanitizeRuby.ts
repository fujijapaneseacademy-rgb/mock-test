const ALLOWED_RUBY_TAGS = new Set(['ruby', 'rt', 'rb', 'rp']);
const DROP_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math']);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeAllowedNode(node: Node): string {
  if (node.nodeType === 3 /* Node.TEXT_NODE */) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== 1 /* Node.ELEMENT_NODE */) {
    return '';
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (DROP_CONTENT_TAGS.has(tag)) {
    return '';
  }

  let inner = '';
  for (let i = 0; i < el.childNodes.length; i++) {
    inner += serializeAllowedNode(el.childNodes[i]);
  }

  if (ALLOWED_RUBY_TAGS.has(tag)) {
    return `<${tag}>${inner}</${tag}>`;
  }

  return inner;
}

/**
 * Sanitizes furigana HTML strings, allowing only <ruby>, <rt>, <rb>, <rp>
 * tags with all attributes, scripts, and other HTML stripped.
 */
export function sanitizeRubyHtml(input: string | null | undefined): string {
  if (!input || typeof input !== 'string') return '';

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(input, 'text/html');
    let out = '';
    for (let i = 0; i < doc.body.childNodes.length; i++) {
      out += serializeAllowedNode(doc.body.childNodes[i]);
    }
    return out;
  }

  // Fallback for non-DOM environments
  const withoutDangerous = input
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*\/?>/gi, '');

  return withoutDangerous.replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g, (match, rawTag) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_RUBY_TAGS.has(tag)) {
      return '';
    }
    const isClosing = match.startsWith('</');
    return isClosing ? `</${tag}>` : `<${tag}>`;
  });
}
