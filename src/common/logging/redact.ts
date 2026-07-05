/**
 * Defence-in-depth redaction. The service is designed never to hold secrets, but
 * this scrubs any value whose key looks sensitive before it reaches a log line,
 * so an accidental future field can't leak tokens, emails, URLs or raw payloads.
 */
const SENSITIVE_KEY = /(token|secret|authorization|password|email|signed|storage|provider|url|apikey|api_key|payload|credential)/i;

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? '[REDACTED]' : redact(v);
    }
    return out;
  }
  return value;
}
