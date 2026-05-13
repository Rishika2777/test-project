import { create } from "zustand";
import type {
  PaymentIntent,
  PaymentStatus,
  Transaction,
} from "@/types/payment";
import { loadTransactions, saveTransactions } from "@/lib/storage";

interface PaymentState {
  status: PaymentStatus;
  intent: PaymentIntent | null;
  errorMessage: string | null;
  transactions: Transaction[];
  selectedTransactionId: string | null;
  hydrated: boolean;
}

interface PaymentActions {
  hydrate: () => void;
  setStatus: (status: PaymentStatus, errorMessage?: string | null) => void;
  setIntent: (intent: PaymentIntent | null) => void;
  upsertTransaction: (transaction: Transaction) => void;
  selectTransaction: (id: string | null) => void;
  resetFlow: () => void;
}

type PaymentStore = PaymentState & PaymentActions;

const INITIAL_STATE: PaymentState = {
  status: "idle",
  intent: null,
  errorMessage: null,
  transactions: [],
  selectedTransactionId: null,
  hydrated: false,
};

function upsert(list: Transaction[], next: Transaction): Transaction[] {
  const index = list.findIndex((item) => item.id === next.id);
  if (index === -1) return [next, ...list];
  const copy = list.slice();
  copy[index] = next;
  return copy;
}

export const usePaymentStore = create<PaymentStore>((set, get) => ({
  ...INITIAL_STATE,

  hydrate: () => {
    if (get().hydrated) return;
    set({ transactions: loadTransactions(), hydrated: true });
  },

  setStatus: (status, errorMessage = null) => set({ status, errorMessage }),

  setIntent: (intent) => set({ intent }),

  upsertTransaction: (transaction) => {
    const transactions = upsert(get().transactions, transaction);
    saveTransactions(transactions);
    set({ transactions });
  },

  selectTransaction: (id) => set({ selectedTransactionId: id }),

  resetFlow: () =>
    set({
      status: "idle",
      intent: null,
      errorMessage: null,
    }),
}));
