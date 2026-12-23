import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import type { AppConfig } from '../config.js';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
}

/** The part of Razorpay's API we use. Tests replace it with a fake. */
export abstract class RazorpayClient {
  abstract createOrder(input: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder>;
}

/** Talks to Razorpay over HTTPS with the key id and secret (HTTP basic auth). No SDK needed. */
export class HttpRazorpayClient extends RazorpayClient {
  constructor(private readonly keys: NonNullable<AppConfig['razorpay']> | null) {
    super();
  }

  async createOrder(input: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder> {
    if (!this.keys) throw new ServiceUnavailableException('Payments are not set up yet.');
    let res: Response;
    try {
      res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Basic ${Buffer.from(`${this.keys.keyId}:${this.keys.keySecret}`).toString('base64')}`,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach the payment service. Try again in a moment.');
    }
    if (!res.ok) throw new BadGatewayException('The payment service refused the request. Try again in a moment.');
    const order = (await res.json()) as RazorpayOrder;
    return { id: order.id, amount: order.amount, currency: order.currency };
  }
}
