import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const sessionDuration = 12 * 60 * 60;

function hash(value) {
  return createHash('sha256').update(value).digest();
}

export function createOwnerAuth(password, secret, secure) {
  const passwordHash = hash(password);
  const sign = expiry => createHmac('sha256', secret).update('album-owner:' + expiry).digest('base64url');
  const cookie = (value, maxAge) => 'album_owner=' + value
    + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : '');

  return {
    matchesPassword(submitted) {
      return typeof submitted === 'string' && timingSafeEqual(hash(submitted), passwordHash);
    },
    isOwner(cookieHeader = '') {
      const value = cookieHeader.match(/(?:^|;\s*)album_owner=([^;]+)/)?.[1] || '';
      const [expiry, signature, extra] = value.split('.');
      return Boolean(signature && extra === undefined && /^\d{13}$/.test(expiry)
        && Number(expiry) > Date.now() && timingSafeEqual(hash(signature), hash(sign(expiry))));
    },
    loginCookie() {
      const expiry = String(Date.now() + sessionDuration * 1000);
      return cookie(expiry + '.' + sign(expiry), sessionDuration);
    },
    logoutCookie() {
      return cookie('', 0);
    },
  };
}
