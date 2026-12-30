const RANGE_URL = 'https://api.pwnedpasswords.com/range/';

/** For new passwords; older ones keep working. */
export const MIN_PASSWORD_LENGTH = 8;

export const LEAKED_PASSWORD_MESSAGE = 'Esta senha já apareceu em vazamentos de outros sites. Escolha outra.';

/**
 * True when the password is in the Have I Been Pwned list. Only the first five characters of its
 * SHA-1 leave the device, never the password. If the service does not answer, nobody is held back.
 */
export const isLeakedPassword = async (password: string): Promise<boolean> => {
  try {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const response = await fetch(RANGE_URL + hash.slice(0, 5), {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    // Lines are SUFFIX:COUNT; padding lines have a count of zero
    return (await response.text()).split(/\r?\n/).some((line) => {
      const [suffix, count] = line.split(':');
      return suffix === hash.slice(5) && Number(count) > 0;
    });
  } catch (error) {
    console.warn('Leaked password check unavailable', error);
    return false;
  }
};
