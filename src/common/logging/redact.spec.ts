import { redact } from './redact';

describe('redact', () => {
  it('masks sensitive keys at any depth', () => {
    const input = {
      id: 'req_1',
      token: 'super-secret',
      user: { email: 'a@b.com', name: 'Ann' },
      providerUrl: 'https://x',
      list: [{ apiKey: 'k' }, { ok: true }],
    };
    expect(redact(input)).toEqual({
      id: 'req_1',
      token: '[REDACTED]',
      user: { email: '[REDACTED]', name: 'Ann' },
      providerUrl: '[REDACTED]',
      list: [{ apiKey: '[REDACTED]' }, { ok: true }],
    });
  });

  it('leaves non-sensitive primitives untouched', () => {
    expect(redact('plain')).toBe('plain');
    expect(redact(42)).toBe(42);
    expect(redact(null)).toBeNull();
  });
});
