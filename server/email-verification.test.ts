import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailVerification } from './email-verification';

function verification() {
  const deliver = vi.fn(async (_address: string, _code: string) => {});
  return { service: new EmailVerification(deliver), deliver };
}

afterEach(() => vi.useRealTimers());

describe('email verification', () => {
  it('binds each delivered code to one guest and consumes it on success', async () => {
    const { service, deliver } = verification();
    await service.request('a', 'player@example.com');
    const [address, code] = deliver.mock.calls[0];
    expect(code).toMatch(/^\d{6}$/);
    expect(() => service.confirm('b', code)).toThrow();
    expect(service.confirm('a', code)).toBe(address);
    expect(() => service.confirm('a', code)).toThrow();
  });

  it('limits resends by guest and destination and expires old codes', async () => {
    vi.useFakeTimers();
    const { service, deliver } = verification();
    await service.request('a', 'player@example.com');
    await expect(service.request('b', 'player@example.com')).rejects.toThrow();
    await expect(service.request('a', 'second@example.com')).rejects.toThrow();
    vi.advanceTimersByTime(600000);
    expect(() => service.confirm('a', deliver.mock.calls[0][1])).toThrow();
  });

  it('invalidates a challenge after five incorrect guesses', async () => {
    const { service, deliver } = verification();
    await service.request('a', 'player@example.com');
    for (let i = 0; i < 5; i++) expect(() => service.confirm('a', '000000')).toThrow();
    expect(() => service.confirm('a', deliver.mock.calls[0][1])).toThrow();
  });
});
