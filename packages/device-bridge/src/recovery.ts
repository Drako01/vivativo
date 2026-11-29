const RETRYABLE = new Set([
  "scrcpy-video-ended",
  "scrcpy-video-idle-timeout",
  "scrcpy-video-not-started",
  "scrcpy-control-disconnected",
  "video-truncated-stream",
  "preview-delivery-failed",
]);

// Only known transport failures are eligible for an explicit new session.
// An unconfirmed cleanup, decoder incompatibility or integrity error is not.
export function canOfferPreviewRetry(error: unknown): boolean {
  return error instanceof Error && RETRYABLE.has(error.message);
}

export function canOfferSnapshot(error: unknown): boolean {
  return (
    canOfferPreviewRetry(error) ||
    (error instanceof Error && error.message === "preview-decoder-unavailable")
  );
}
