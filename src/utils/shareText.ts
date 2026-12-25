// A text for home, by clipboard or the share button of the phone. It leaves the phone only through what the user
// chooses.

export function canShareText(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** Falls back to a temporary text field when the clipboard is missing or refused, for example without a gesture. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // The fallback follows below.
  }
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export type ShareResult = 'shared' | 'cancelled' | 'unavailable' | 'failed';

export async function shareText(title: string, text: string): Promise<ShareResult> {
  if (!canShareText()) return 'unavailable';
  try {
    await navigator.share({ title, text });
    return 'shared';
  } catch (e) {
    // Closing the share window is no error.
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
