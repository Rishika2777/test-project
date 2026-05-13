import type { CardType } from "@/types/payment";

export function detectCardType(value: string): CardType {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "unknown";
  if (/^4/.test(digits)) return "visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "mastercard";
  if (/^3[47]/.test(digits)) return "amex";
  return "unknown";
}

export function cardTypeLabel(type: CardType): string {
  switch (type) {
    case "visa":
      return "Visa";
    case "mastercard":
      return "Mastercard";
    case "amex":
      return "American Express";
    default:
      return "Card";
  }
}

export function expectedCardLength(type: CardType): number {
  return type === "amex" ? 15 : 16;
}

export function expectedCvvLength(type: CardType): number {
  return type === "amex" ? 4 : 3;
}
