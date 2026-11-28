/** Shared identity rules for Otomoto listing URLs. */

/**
 * Returns the durable identity of a listing URL.
 *
 * Otomoto listing URLs are identified by protocol, host and path. Query strings
 * and fragments are tracking/navigation variants and must not create separate
 * listings. Invalid or relative values are returned trimmed as a safe fallback;
 * public URL validation rejects them before they reach the storage layer.
 */
export function canonicalListingUrl(value: string): string {
  try {
    const parsed = new URL(value);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return value.trim();
  }
}
