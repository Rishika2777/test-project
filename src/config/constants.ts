export const PAYMENT_LIMITS = {
  maxAttempts: 3,
  maxAmount: 1_000_000,
} as const;

export const TIMINGS = {
  clientAbortMs: 6000,
  serverProcessingMs: { min: 1800, max: 2200 },
  serverFailureMs: { min: 1500, max: 2000 },
  serverTimeoutMs: 8000,
} as const;

export const GATEWAY_OUTCOMES = {
  successProbability: 0.6,
  failureProbability: 0.25,
} as const;

export const STORAGE_KEYS = {
  transactions: "payment-gateway:history:v1",
} as const;

export const SUPPORTED_CURRENCIES = ["INR", "USD"] as const;

export const FAILURE_REASONS = [
  "Insufficient funds",
  "Card declined by issuer",
  "Authentication failed",
  "Suspected fraud, contact your bank",
] as const;
