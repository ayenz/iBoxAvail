import { config } from './config.js';

/**
 * Session check delegated to the PHP dashboard, the same bridge the Flask app behind
 * /cuan uses: forward the browser's cookies to auth-check.php and believe its answer.
 * With no AUTH_CHECK_URL configured (local development) every request is let through.
 */
const { checkUrl, checkHost, cacheSeconds, loginUrl } = config.auth;

const cache = new Map(); // cookie -> { at, ok }

async function verify(cookie) {
  const hit = cache.get(cookie);
  if (hit && Date.now() - hit.at < cacheSeconds * 1000) return hit.ok;
  let ok = false;
  try {
    const res = await fetch(checkUrl, {
      headers: {
        Cookie: cookie,
        'User-Agent': 'iBoxAvail-auth-bridge',
        ...(checkHost ? { Host: checkHost } : {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) ok = Boolean((await res.json())?.authenticated);
  } catch (err) {
    console.warn('[auth] bridge unreachable:', err.message);
    return false; // fail closed: an unreachable bridge must not open the app
  }
  if (cache.size > 500) cache.clear();
  cache.set(cookie, { at: Date.now(), ok });
  return ok;
}

export function authMiddleware() {
  if (!checkUrl) {
    console.log('[auth] disabled (no AUTH_CHECK_URL)');
    return (req, res, next) => next();
  }
  console.log(`[auth] session checked against ${checkUrl}`);
  return async (req, res, next) => {
    const cookie = req.headers.cookie;
    if (cookie && (await verify(cookie))) return next();
    // the dashboard owns the login form, so send people there
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'not signed in', loginUrl });
    res.redirect(302, loginUrl);
  };
}
