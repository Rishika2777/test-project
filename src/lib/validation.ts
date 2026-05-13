import { PAYMENT_LIMITS } from "@/config/constants";
import type {
  CardType,
  FormErrors,
  FormField,
  FormValues,
} from "@/types/payment";
import {
  detectCardType,
  expectedCardLength,
  expectedCvvLength,
} from "@/lib/card-type";

function passesLuhn(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    const char = digits.charAt(i);
    let value = Number.parseInt(char, 10);
    if (shouldDouble) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateCardholderName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Cardholder name is required";
  if (trimmed.length < 2) return "Name is too short";
  if (trimmed.length > 50) return "Name is too long";
  if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(trimmed)) {
    return "Letters, spaces, and . ' - only";
  }
  return undefined;
}

export function validateCardNumber(value: string): string | undefined {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "Card number is required";
  const type = detectCardType(digits);
  if (type === "unknown") return "Unsupported card type";
  const expected = expectedCardLength(type);
  if (digits.length !== expected) return `Card number must be ${expected} digits`;
  if (!passesLuhn(digits)) return "Card number is invalid";
  return undefined;
}

export function validateExpiry(value: string): string | undefined {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "Expiry is required";
  if (digits.length < 4) return "Use MM/YY format";

  const month = Number.parseInt(digits.slice(0, 2), 10);
  const year = Number.parseInt(digits.slice(2, 4), 10);
  if (Number.isNaN(month) || month < 1 || month > 12) return "Invalid month";

  const now = new Date();
  const currentYear = now.getFullYear() % 100;
  const currentMonth = now.getMonth() + 1;

  if (year < currentYear) return "Card has expired";
  if (year === currentYear && month < currentMonth) return "Card has expired";
  if (year > currentYear + 20) return "Expiry too far in the future";

  return undefined;
}

export function validateCvv(value: string, cardType: CardType): string | undefined {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "CVV is required";
  const expected = expectedCvvLength(cardType);
  if (digits.length !== expected) return `CVV must be ${expected} digits`;
  return undefined;
}

export function validateAmount(value: string): string | undefined {
  if (!value) return "Amount is required";
  const num = Number(value);
  if (Number.isNaN(num)) return "Enter a valid amount";
  if (num <= 0) return "Amount must be greater than 0";
  if (num > PAYMENT_LIMITS.maxAmount) return "Amount exceeds limit";
  return undefined;
}

export function validateField(field: FormField, values: FormValues): string | undefined {
  switch (field) {
    case "cardholderName":
      return validateCardholderName(values.cardholderName);
    case "cardNumber":
      return validateCardNumber(values.cardNumber);
    case "expiry":
      return validateExpiry(values.expiry);
    case "cvv":
      return validateCvv(values.cvv, detectCardType(values.cardNumber));
    case "amount":
      return validateAmount(values.amount);
    case "currency":
      return undefined;
  }
}

export function validateForm(values: FormValues): FormErrors {
  return {
    cardholderName: validateCardholderName(values.cardholderName),
    cardNumber: validateCardNumber(values.cardNumber),
    expiry: validateExpiry(values.expiry),
    cvv: validateCvv(values.cvv, detectCardType(values.cardNumber)),
    amount: validateAmount(values.amount),
  };
}

export function isFormComplete(values: FormValues): boolean {
  return Boolean(
    values.cardholderName &&
      values.cardNumber &&
      values.expiry &&
      values.cvv &&
      values.amount,
  );
}

export function isFormValid(values: FormValues): boolean {
  if (!isFormComplete(values)) return false;
  const errors = validateForm(values);
  return Object.values(errors).every((error) => !error);
}
