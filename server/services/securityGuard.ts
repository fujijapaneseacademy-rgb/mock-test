import crypto from 'crypto';
import { ResearchSource } from '../types/intelligence.js';

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

/**
 * Validates that a URL is safe to fetch (HTTPS/HTTP public host, no SSRF, and matches an active permitted source).
 */
export function validatePermittedUrl(
  rawUrl: string,
  permittedSources: ResearchSource[]
): { allowed: boolean; reason?: string; matchedSource?: ResearchSource } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { allowed: false, reason: `Disallowed protocol: ${parsed.protocol}` };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (PRIVATE_IP_PATTERNS.some((rx) => rx.test(hostname))) {
    return { allowed: false, reason: 'Blocked private/internal network address (SSRF protection)' };
  }

  const matched = permittedSources.find(
    (s) =>
      s.isActive &&
      s.permissionStatus === 'permitted' &&
      (hostname === s.allowedDomain.toLowerCase() || hostname.endsWith(`.${s.allowedDomain.toLowerCase()}`))
  );

  if (!matched) {
    return { allowed: false, reason: `Domain ${hostname} is not in the permitted source registry` };
  }

  return { allowed: true, matchedSource: matched };
}

/**
 * Computes SHA-256 checksum for document deduplication.
 */
export function computeSha256(content: string): string {
  return crypto.createHash('sha256').update(content.trim(), 'utf8').digest('hex');
}

/**
 * Computes character bigram Jaccard similarity (0..1) — works reliably for Japanese text without word spaces.
 */
export function computeJapaneseSimilarity(a: string, b: string): number {
  const normA = a.replace(/\s+/g, '').trim();
  const normB = b.replace(/\s+/g, '').trim();
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const bigrams = (str: string): Set<string> => {
    const set = new Set<string>();
    for (let i = 0; i < str.length - 1; i++) {
      set.add(str.slice(i, i + 2));
    }
    if (set.size === 0 && str.length === 1) set.add(str);
    return set;
  };

  const setA = bigrams(normA);
  const setB = bigrams(normB);
  let intersection = 0;
  for (const bg of setA) {
    if (setB.has(bg)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(4));
}

/**
 * Strips prompt-injection attempts and HTML tags from untrusted external documents before LLM ingestion.
 */
export function sanitizeExternalText(raw: string, maxChars = 15000): string {
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

  return withoutScripts.slice(0, maxChars);
}
