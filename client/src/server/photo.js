export const MAX_PHOTO_DATA_URL_LEN = 180_000;

/**
 * Pure validator/sanitizer for profile & doctor avatar data URLs.
 * Allows JPEG, PNG, and WebP base64 images up to 180 KB; rejects anything else.
 */
export function sanitizePhotoDataUrl(raw) {
  if (typeof raw !== "string" || raw.length > MAX_PHOTO_DATA_URL_LEN) return "";
  if (
    raw.startsWith("data:image/jpeg;base64,") ||
    raw.startsWith("data:image/png;base64,") ||
    raw.startsWith("data:image/webp;base64,")
  ) {
    return raw;
  }
  return "";
}
