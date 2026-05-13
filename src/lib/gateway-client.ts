import { TIMINGS } from "@/config/constants";
import type {
  GatewayResult,
  PaymentPayload,
  PaymentResponse,
} from "@/types/payment";

const ENDPOINT = "/api/pay";

export async function chargeCard(
  payload: PaymentPayload,
  signal?: AbortSignal,
): Promise<GatewayResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    TIMINGS.clientAbortMs,
  );

  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": payload.transactionId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        kind: "network-error",
        message: "We could not reach the payment service. Please try again.",
      };
    }

    const data = (await response.json()) as PaymentResponse;

    if (data.outcome === "success" && data.authCode) {
      return { kind: "success", authCode: data.authCode };
    }

    return {
      kind: "failed",
      reason: data.reason ?? "Your payment was declined.",
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { kind: "timeout" };
    }
    return {
      kind: "network-error",
      message: "Network error. Please check your connection and try again.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
