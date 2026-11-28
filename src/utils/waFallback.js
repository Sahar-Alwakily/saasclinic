const PROVIDER_UNAVAILABLE = new Set([
  'sender_not_online',
  'suspended',
  'provider_unavailable',
  'unavailable',
]);

/** wa.me is only a manual fallback for an unavailable provider, never for policy or validation skips. */
export function canUseWaMeFallback(result) {
  return !!result && result.ok !== true && PROVIDER_UNAVAILABLE.has(result.skipped);
}
