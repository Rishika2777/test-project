# SecurePay — Payment Gateway (Demo)

A simulated card-payment flow built with Next.js (App Router), TypeScript, and Zustand. No real payment SDK is used — the "gateway" is a Next.js route handler that returns randomised outcomes so the entire frontend lifecycle (validation → processing → success / failure / timeout → retry → history) can be exercised end-to-end.

This was built as a take-home, so I focused on three things: keeping the architecture honest, making the UX feel real, and writing code I'd be comfortable handing to a teammate.

## Stack and why

- **Next.js 15 (App Router)** — server route at `/api/pay`, static client UI, zero config overhead.
- **React 19 + TypeScript (strict)** — types live in `src/types/payment.ts` and flow through every layer. No `any`.
- **Zustand** — chosen over Redux Toolkit because the state surface is small (payment lifecycle + history + selection). RTK would have added a slice/createApi setup that this project doesn't earn. The store is intentionally **pure state + slim setters**; orchestration lives in a hook (`usePaymentFlow`) so the store stays easy to reason about.
- **CSS Modules** — no Tailwind / no UI kit. Tokens are defined once in `globals.css` so the visual identity is consistent and tweakable.

## Setup

Requires Node 18.18+ (Next 15 requirement) and npm.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Other scripts:

```bash
npm run build   # production build
npm run start   # run the built app
npm run lint    # next/eslint
```

If your `~/.npm` cache has the well-known root-owned-files issue, install once with a fresh cache:

```bash
npm install --cache /tmp/npm-cache-payment
```

## Architecture at a glance

```
src/
  app/
    api/pay/route.ts          mock gateway (POST, validated, randomised)
    layout.tsx, page.tsx, globals.css
  components/
    feedback/                 StatusScreen (processing / success / failed / timeout)
    form/                     reusable form primitives (TextField, AmountField)
    payment/                  CardPreview, CardBadge, PaymentForm, PaymentScreen
    transactions/             TransactionHistory + TransactionItem
  config/
    constants.ts              attempts, timeouts, probabilities, storage keys
  hooks/
    usePaymentForm.ts         local form state + per-field validation
    usePaymentFlow.ts         orchestration: submit, retry, cancel, reset
  lib/
    card-type.ts              brand detection
    formatting.ts             card / expiry / CVV / amount / currency / timestamp
    gateway-client.ts         fetch + 6s AbortController + result mapping
    id.ts                     crypto.randomUUID (with fallback)
    storage.ts                localStorage read/write + runtime shape check
    validation.ts             Luhn + per-field + form-level validation
  store/
    payment-store.ts          Zustand: status, intent, transactions, hydration
  types/
    payment.ts                PaymentPayload, Transaction, PaymentStatus, etc.
```

A few deliberate choices worth flagging:

1. **The store doesn't do orchestration.** The store just holds state. The submit/retry/cancel flow lives in `usePaymentFlow`, which is the only place that talks to the gateway and writes timestamped transaction records. This keeps the store easy to test and reason about, and avoids the common Zustand smell of stuffing async logic into actions.

2. **Form state is local; payment state is global.** `usePaymentForm` owns the controlled inputs and validation. Once the user hits Pay, the form values are mapped to a `PaymentIntent` and handed to `usePaymentFlow` — at that point the form can unmount without breaking retry, because the intent (including the cleaned card payload) lives in the store.

3. **One `TextField`, several specialised inputs.** Rather than `CardNumberInput`, `ExpiryInput`, `CvvInput` as separate components, there is one accessible `TextField` and the field-specific behaviour (formatting, masking, max-length, badge) is composed in `PaymentForm`. Less surface area, same correctness.

4. **Retries reuse the same transaction ID.** The ID is generated client-side with `crypto.randomUUID()` before the first attempt. Retries simply increment the `attempts` counter on the same intent and `upsert` the transaction in history. History never contains duplicates.

## Payment lifecycle

```
idle ──► processing ──► success
                  │
                  ├──► failed   ──┐
                  └──► timeout ───┴──► retry (up to maxAttempts) ──► …
                                          │
                                          └──► final failure (no retry)
```

On the wire:
- The client sends `POST /api/pay` with the JSON payload **and** an `Idempotency-Key` header set to the transaction ID.
- The server randomises an outcome: ~60% success after ~2s, ~25% failure with a reason after ~1.7s, ~15% timeout responding after 8s.
- The client uses `AbortController` to cancel any request that exceeds 6s. Aborts are mapped to a distinct `timeout` state (different from `failed`) so the UI can speak about it correctly.

The 6s vs 8s gap is the exact failure mode the spec asks for — the request gets aborted client-side before the server replies.

## Error handling

The gateway client returns a discriminated union, never a raw error:

```ts
type GatewayResult =
  | { kind: "success"; authCode: string }
  | { kind: "failed"; reason: string }
  | { kind: "timeout" }
  | { kind: "network-error"; message: string }
```

- **Network errors** (fetch rejects for any reason except `AbortError`) get a friendly "check your connection" message.
- **API failures** carry the gateway's `reason` string ("Insufficient funds", etc.).
- **Timeouts** are detected by checking `error.name === "AbortError"` and have their own status.
- **The user never sees a raw error object.** The status screen always shows a short, written sentence.

## Accessibility

- Every input has a visible label tied via `htmlFor` / `id`.
- Errors are linked to inputs with `aria-describedby` and rendered with `role="alert"`.
- The status screen heading receives focus on every lifecycle transition (`tabIndex={-1}` + `ref.focus()`), so screen readers announce "Payment successful" / "Payment failed" without losing the user's place.
- The status region itself is `aria-live="polite"` with `aria-busy` toggled while processing.
- Focus rings are visible on all interactive elements (`:focus-visible`).
- The card type badge has `aria-label="Card type: Visa"` and the decorative chip / icons are `aria-hidden`.
- The history list uses `aria-expanded` / `aria-controls` to indicate the disclosure pattern.

## Responsive design

The layout is a two-column grid on desktop (form + sticky history sidebar) and stacks under 900px. Inputs that share a row (expiry / CVV) collapse cleanly. I tested at 375px, 768px, 1280px.

## Preventing double submission and other UX guards

- Submit is `disabled` while a request is in flight **and** `inFlightRef` blocks reentrancy at the hook level, so even rapid Enter-key presses cannot fire two requests.
- The `<fieldset>` is `disabled` during processing, so users cannot edit values mid-request.
- Retries reuse the original intent — users can't accidentally retry with different data.
- A previous in-flight controller is aborted when a new request is started or the flow is reset, preventing zombie responses from overwriting newer state.
- After 3 attempts the retry button is removed entirely; only "Start over" remains, which clears the intent.

## Assumptions I made

These weren't spelled out in the brief, so I made calls:

- **Card number length:** 16 digits for Visa / Mastercard, 15 for Amex.
- **Luhn check** is applied to card numbers in addition to length and prefix detection.
- **Amount limits:** > 0 and ≤ 1,000,000 (mirrors the kind of guardrails a real gateway enforces).
- **History order:** newest first. Retries update the existing row in place rather than appending.
- **Retry edits:** the user can't change card details between retries — the same intent is re-submitted. Real gateways usually behave this way; if you need to change something, "Start over" is the path.
- **Timeout retry attempts count.** A timeout consumes one of the 3 attempts (same as a hard failure). The spec didn't distinguish, and this keeps the counter simple.
- **localStorage corruption:** if the stored JSON is malformed or items don't match the expected shape, I drop them silently rather than crashing.
- **Currency:** INR and USD only, formatted via `Intl.NumberFormat`.
- **Server-side outcome is fully random.** Real gateways are deterministic per transaction ID; I deliberately did not implement that because the spec asks for randomised outcomes and the demo is more illustrative when retries can succeed.

## What I'd improve given more time

In rough order of value:

1. **Tests.** Unit tests for `validation`, `formatting`, and the Luhn helper. Component tests for `PaymentForm` (validation behaviour, submit gating) and `StatusScreen` (focus management, retry button visibility). Integration test using `msw` to stub `/api/pay` and exercise the full lifecycle in JSDOM.
2. **Real idempotency on the server.** Cache results by `Idempotency-Key` for some TTL so retries after a successful response return the cached success instead of rolling again. This is what real gateways do and would make the demo's "same transaction ID on retry" behaviour more honest.
3. **`zod` for payload validation** on the API route. Right now I hand-roll a `parsePayload` guard; `zod` would shrink that and produce better error messages.
4. **Telemetry hooks.** A `usePaymentFlow` that emits lifecycle events (`payment.submitted`, `payment.failed`, `payment.timed_out`, `payment.retried`) would make it trivial to wire up Segment / PostHog / DataDog later.
5. **Saved cards / wallet UX.** Persist a "saved card" with last4 + brand (never the PAN) and offer one-click reuse. Small change but a big UX win.
6. **Optimistic UI for the processing state** — render the success card skeleton during processing so the transition isn't jarring.
7. **Cancel button on the processing screen.** The flow already supports `cancel()` via the abort controller; I just didn't wire a UI affordance because the spec didn't require it and it complicates the "no double submission" guarantees.
8. **Internationalisation.** `next-intl` for strings, locale-aware number formatting beyond INR/USD, RTL support for the card preview.
9. **Stricter card brand detection** using full IIN ranges (current Mastercard check covers 2-series and 5-series prefixes, but real BIN tables are richer).
10. **3DS challenge step** as a state in the lifecycle (`requires_challenge`) — this is the most common real-world divergence from the simple Idle → Processing → Result flow.
11. **A `dark` theme.** The CSS tokens are already centralised; it'd be ~30 lines.
12. **Move `StatusScreen` into a real `<dialog>`** with proper focus trapping for mobile, instead of an inline section.

## Smoke test (what I ran before shipping)

- `npx tsc --noEmit` — clean.
- `npm run build` — clean, ~3s compile.
- `curl POST /api/pay` over five iterations — got all three outcomes (success, failure with reason, 8s timeout).
- `curl POST /api/pay -d '{}'` — returns `400 Invalid payment payload`.
- Manual run through the dev server: typed a Visa number, watched the badge appear, hit Pay, saw the spinner, watched the timeout get aborted at 6s on a slow response, retried twice, hit the 3-attempt cap, started over, refreshed the page — history persisted.

## Trade-offs I'm aware of

- **CSS Modules over Tailwind:** more files, but the constraint forced me to be deliberate about tokens and the styling never bleeds.
- **No barrel files (`index.ts`).** I prefer direct imports because they make refactors and tree-shaking easier to reason about. Some teams disagree.
- **`hidden` form trick was removed.** In the previous iteration I kept the form mounted with `hidden` to preserve state across status screens. That was a workaround for the form owning the submission. The current design lifts submission to a hook, so the form can unmount cleanly and remount with reset state when the user clicks "Make another payment". Less clever, easier to follow.
