import { Injectable, Logger } from '@nestjs/common';
import { maskEmail } from './email.js';

/** Sends the sign-in code by email. A real provider replaces the dev sender before launch. */
export abstract class MailSender {
  abstract sendSignInCode(email: string, code: string): Promise<void>;
}

/** Development: prints the code to the API console instead of sending an email. */
@Injectable()
export class ConsoleMailSender extends MailSender {
  private readonly logger = new Logger('Mail');

  async sendSignInCode(email: string, code: string): Promise<void> {
    this.logger.log(`Sign-in code for ${maskEmail(email)}: ${code}`);
  }
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Production: sends the sign-in code through Resend's HTTP API (no SDK needed).
 * The sender address must be on a domain verified at Resend (SPF and DKIM), or the mail lands in spam.
 */
export class ResendMailSender extends MailSender {
  constructor(
    private readonly keys: { resendApiKey: string; from: string },
    private readonly send: typeof fetch = fetch,
  ) {
    super();
  }

  async sendSignInCode(email: string, code: string): Promise<void> {
    const res = await this.send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${this.keys.resendApiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: this.keys.from,
        to: [email],
        subject: `${code} is your Hello Kalyani sign-in code`,
        text: `Your Hello Kalyani sign-in code is ${code}.\n\nIt works for a few minutes. If you did not ask for it, you can ignore this email.`,
        html: `<p>Your Hello Kalyani sign-in code is</p><p style="font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(code)}</p><p>It works for a few minutes. If you did not ask for it, you can ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend refused the email (${res.status})`);
  }
}
