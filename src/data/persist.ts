/**
 * Ask the browser to keep this site's storage (the sign-in and the offline copy of the log) instead
 * of clearing it when space runs low or the site goes unused for a while. Safari (iOS 17+) and Chrome
 * decide quietly, favoring a site added to the Home Screen; nothing is shown to the parent.
 * Firefox would answer with a permission prompt that has no context, so it is not asked.
 * https://webkit.org/blog/14403/updates-to-storage-policy/ · https://web.dev/articles/persistent-storage
 */
export async function keepStorage(): Promise<boolean> {
  try {
    const s = navigator.storage;
    if (!s?.persist || !s.persisted) return false;
    if (/Firefox\//.test(navigator.userAgent)) return false;
    if (await s.persisted()) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
