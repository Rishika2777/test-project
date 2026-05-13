import type { SUPPORTED_CURRENCIES } from "@/config/constants";

export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export type CardType = "visa" | "mastercard" | "amex" | "unknown";

export type PaymentStatus =
  | "idle"
  | "processing"
  | "success"
  | "failed"
  | "timeout";

export interface PaymentPayload {
  transactionId: string;
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
  amount: number;
  currency: Currency;
  cardType: CardType;
}

export interface PaymentResponse {
  transactionId: string;
  outcome: "success" | "failed";
  reason?: string;
  authCode?: string;
  processedAt: string;
}

export interface Transaction {
  id: string;
  amount: number;
  currency: Currency;
  status: PaymentStatus;
  cardLast4: string;
  cardType: CardType;
  cardholderName: string;
  timestamp: string;
  attempts: number;
  reason?: string;
  authCode?: string;
}

export interface PaymentIntent {
  transactionId: string;
  payload: PaymentPayload;
  amount: number;
  currency: Currency;
  cardLast4: string;
  cardType: CardType;
  cardholderName: string;
  attempts: number;
}

export interface FormValues {
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
  amount: string;
  currency: Currency;
}

export type FormField = keyof FormValues;

export type FormErrors = Partial<Record<FormField, string>>;

export type TouchedFields = Partial<Record<FormField, boolean>>;

export type GatewayResult =
  | { kind: "success"; authCode: string }
  | { kind: "failed"; reason: string }
  | { kind: "timeout" }
  | { kind: "network-error"; message: string };
