"use client";

import { useCallback, useMemo, useState } from "react";
import type {
  CardType,
  FormErrors,
  FormField,
  FormValues,
  TouchedFields,
} from "@/types/payment";
import { detectCardType } from "@/lib/card-type";
import {
  formatAmount,
  formatCardNumber,
  formatCvv,
  formatExpiry,
} from "@/lib/formatting";
import {
  isFormValid,
  validateField,
  validateForm,
} from "@/lib/validation";

const INITIAL_VALUES: FormValues = {
  cardholderName: "",
  cardNumber: "",
  expiry: "",
  cvv: "",
  amount: "",
  currency: "INR",
};

export interface PaymentFormApi {
  values: FormValues;
  errors: FormErrors;
  touched: TouchedFields;
  cardType: CardType;
  isValid: boolean;
  setField: <K extends FormField>(field: K, value: FormValues[K]) => void;
  blurField: (field: FormField) => void;
  markAllTouched: () => void;
  reset: () => void;
}

function applyFormatting<K extends FormField>(
  field: K,
  rawValue: FormValues[K],
  prev: FormValues,
): FormValues[K] {
  if (typeof rawValue !== "string") return rawValue;

  switch (field) {
    case "cardNumber":
      return formatCardNumber(rawValue, detectCardType(rawValue)) as FormValues[K];
    case "expiry":
      return formatExpiry(rawValue) as FormValues[K];
    case "cvv":
      return formatCvv(rawValue, detectCardType(prev.cardNumber)) as FormValues[K];
    case "amount":
      return formatAmount(rawValue) as FormValues[K];
    default:
      return rawValue;
  }
}

export function usePaymentForm(): PaymentFormApi {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = useState<TouchedFields>({});
  const [errors, setErrors] = useState<FormErrors>({});

  const cardType = useMemo(
    () => detectCardType(values.cardNumber),
    [values.cardNumber],
  );

  const setField = useCallback(
    <K extends FormField>(field: K, value: FormValues[K]): void => {
      setValues((prev) => {
        const next: FormValues = {
          ...prev,
          [field]: applyFormatting(field, value, prev),
        };

        setErrors((prevErrors) => {
          const updated: FormErrors = { ...prevErrors };
          if (touched[field]) {
            updated[field] = validateField(field, next);
          }
          if (field === "cardNumber" && touched.cvv) {
            updated.cvv = validateField("cvv", next);
          }
          return updated;
        });

        return next;
      });
    },
    [touched],
  );

  const blurField = useCallback(
    (field: FormField): void => {
      setTouched((prev) => ({ ...prev, [field]: true }));
      setErrors((prev) => ({
        ...prev,
        [field]: validateField(field, values),
      }));
    },
    [values],
  );

  const markAllTouched = useCallback((): void => {
    setTouched({
      cardholderName: true,
      cardNumber: true,
      expiry: true,
      cvv: true,
      amount: true,
      currency: true,
    });
    setErrors(validateForm(values));
  }, [values]);

  const reset = useCallback((): void => {
    setValues(INITIAL_VALUES);
    setTouched({});
    setErrors({});
  }, []);

  const isValid = useMemo(() => isFormValid(values), [values]);

  return {
    values,
    errors,
    touched,
    cardType,
    isValid,
    setField,
    blurField,
    markAllTouched,
    reset,
  };
}
