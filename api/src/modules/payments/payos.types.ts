export interface PayosCreatePaymentInput {
  orderCode: number;
  amount: number;
  description: string;
  buyerEmail?: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  returnUrl: string;
  cancelUrl: string;
  expiredAt: number;
}

export interface PayosPaymentLink {
  id?: string;
  bin: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  description: string;
  orderCode: number;
  currency: string;
  paymentLinkId: string;
  status: string;
  checkoutUrl: string;
  qrCode: string;
  amountPaid?: number;
  amountRemaining?: number;
  cancellationReason?: string;
}

export interface PayosWebhookData {
  orderCode: number;
  amount: number;
  description: string;
  accountNumber: string;
  reference: string;
  transactionDateTime: string;
  currency: string;
  paymentLinkId: string;
  code: string;
  desc: string;
  [key: string]: unknown;
}

export interface PayosWebhookBody {
  code: string;
  desc: string;
  success: boolean;
  data: PayosWebhookData;
  signature: string;
}
