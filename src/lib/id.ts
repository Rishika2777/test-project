export function generateTransactionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const segments = [8, 4, 4, 4, 12];
  return segments
    .map((length) =>
      Array.from({ length }, () =>
        Math.floor(Math.random() * 16).toString(16),
      ).join(""),
    )
    .join("-");
}
