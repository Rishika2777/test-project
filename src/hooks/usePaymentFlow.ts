"use client";

import { useCallback, useEffect, useRef } from "react";
import { PAYMENT_LIMITS } from "@/config/constants";
import { chargeCard } from "@/lib/gateway-client";
import { detectCardType } from "@/lib/card-type";
import { getCardLast4 } from "@/lib/formatting";
import { generateTransactionId } from "@/lib/id";
import { usePaymentStore } from "@/store/payment-store";
import type {
  FormValues,
  PaymentIntent,
  Transaction,
} from "@/types/payment";

function buildIntent(values: FormValues, transactionId: string, attempts: number): PaymentIntent {
  const cardType = detectCardType(values.cardNumber);
  const cardLast4 = getCardLast4(values.cardNumber);
  const cardholderName = values.cardholderName.trim();
  const amount = Number(values.amount);

  return {
    transactionId,
    amount,
    currency: values.currency,
    cardLast4,
    cardType,
    cardholderName,
    attempts,
    payload: {
      transactionId,
      cardholderName,
      cardNumber: values.cardNumber.replace(/\s/g, ""),
      expiry: values.expiry,
      cvv: values.cvv,
      amount,
      currency: values.currency,
      cardType,
    },
  };
}

function buildTransaction(intent: PaymentIntent): Transaction {
  return {
    id: intent.transactionId,
    amount: intent.amount,
    currency: intent.currency,
    status: "processing",
    cardLast4: intent.cardLast4,
    cardType: intent.cardType,
    cardholderName: intent.cardholderName,
    timestamp: new Date().toISOString(),
    attempts: intent.attempts,
  };
}

export interface PaymentFlowApi {
  submit: (values: FormValues) => Promise<void>;
  retry: () => Promise<void>;
  cancel: () => void;
  reset: () => void;
  canRetry: boolean;
  isFinal: boolean;
}

export function usePaymentFlow(): PaymentFlowApi {
  const status = usePaymentStore((state) => state.status);
  const intent = usePaymentStore((state) => state.intent);
  const setStatus = usePaymentStore((state) => state.setStatus);
  const setIntent = usePaymentStore((state) => state.setIntent);
  const upsertTransaction = usePaymentStore((state) => state.upsertTransaction);
  const resetFlow = usePaymentStore((state) => state.resetFlow);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runRequest = useCallback(
    async (nextIntent: PaymentIntent) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIntent(nextIntent);
      setStatus("processing");
      upsertTransaction(buildTransaction(nextIntent));

      try {
        const result = await chargeCard(nextIntent.payload, controller.signal);
        const completedAt = new Date().toISOString();

        if (result.kind === "success") {
          upsertTransaction({
            ...buildTransaction(nextIntent),
            status: "success",
            authCode: result.authCode,
            timestamp: completedAt,
          });
          setStatus("success");
          return;
        }

        if (result.kind === "failed") {
          upsertTransaction({
            ...buildTransaction(nextIntent),
            status: "failed",
            reason: result.reason,
            timestamp: completedAt,
          });
          setStatus("failed", result.reason);
          return;
        }

        if (result.kind === "timeout") {
          const reason = "The gateway took too long to respond.";
          upsertTransaction({
            ...buildTransaction(nextIntent),
            status: "timeout",
            reason,
            timestamp: completedAt,
          });
          setStatus("timeout", reason);
          return;
        }

        upsertTransaction({
          ...buildTransaction(nextIntent),
          status: "failed",
          reason: result.message,
          timestamp: completedAt,
        });
        setStatus("failed", result.message);
      } finally {
        inFlightRef.current = false;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [setIntent, setStatus, upsertTransaction],
  );

  const submit = useCallback(
    async (values: FormValues) => {
      if (status === "processing" || inFlightRef.current) return;
      const transactionId = generateTransactionId();
      const nextIntent = buildIntent(values, transactionId, 1);
      await runRequest(nextIntent);
    },
    [runRequest, status],
  );

  const retry = useCallback(async () => {
    if (!intent) return;
    if (status === "processing" || inFlightRef.current) return;
    if (intent.attempts >= PAYMENT_LIMITS.maxAttempts) return;

    const nextIntent: PaymentIntent = {
      ...intent,
      attempts: intent.attempts + 1,
    };
    await runRequest(nextIntent);
  }, [intent, runRequest, status]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    resetFlow();
  }, [resetFlow]);

  const canRetry =
    (status === "failed" || status === "timeout") &&
    (intent?.attempts ?? 0) < PAYMENT_LIMITS.maxAttempts;

  const isFinal =
    status === "success" ||
    ((status === "failed" || status === "timeout") &&
      (intent?.attempts ?? 0) >= PAYMENT_LIMITS.maxAttempts);

  return { submit, retry, cancel, reset, canRetry, isFinal };
}
