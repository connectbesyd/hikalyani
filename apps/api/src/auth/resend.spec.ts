import { describe, expect, it, vi } from 'vitest';
import { ResendMailSender } from './mail.sender.js';

const keys = { resendApiKey: 're_123', from: 'Hello Kalyani <login@example.com>' };

describe('ResendMailSender', () => {
  it('sends the code to the guest through Resend', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    await new ResendMailSender(keys, fetchMock as unknown as typeof fetch).sendSignInCode('anu@example.com', '123456');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer re_123');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ from: keys.from, to: ['anu@example.com'] });
    expect(body.subject).toContain('123456');
    expect(body.text).toContain('123456');
  });

  it('fails loudly when Resend refuses, so the request does not claim a code was sent', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 403 }));
    await expect(new ResendMailSender(keys, fetchMock as unknown as typeof fetch).sendSignInCode('a@b.co', '111111')).rejects.toThrow(/403/);
  });
});
