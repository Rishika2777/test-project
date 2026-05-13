import type { CardType, Currency } from "@/types/payment";
import { expectedCardLength, expectedCvvLength } from "@/lib/card-type";

export function formatCardNumber(value: string, type: CardType): string {
  const max = expectedCardLength(type);
  const digits = value.replace(/\D/g, "").slice(0, max);

  if (type === "amex") {
    const segments: string[] = [];
    if (digits.length > 0) segments.push(digits.slice(0, 4));
    if (digits.length > 4) segments.push(digits.slice(4, 10));
    if (digits.length > 10) segments.push(digits.slice(10, 15));
    return segments.join(" ");
  }

  return digits.replace(/(.{4})/g, "$1 ").trim();
}

export function formatExpiry(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length < 3) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function formatCvv(value: string, type: CardType): string {
  const max = expectedCvvLength(type);
  return value.replace(/\D/g, "").slice(0, max);
}

export function formatAmount(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  if (rest.length === 0) return whole ?? "";
  const fraction = rest.join("").slice(0, 2);
  return `${whole}.${fraction}`;
}

export function formatCurrency(amount: number, currency: Currency): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function getCardLast4(formatted: string): string {
  const digits = formatted.replace(/\D/g, "");
  return digits.slice(-4).padStart(4, "0");
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
