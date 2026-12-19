import { createHash, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

/**
 * Session check delegated to the PHP dashboard, the same bridge the Flask app behind
 * /cuan uses: forward the browser's cookies to auth-check.php and believe its answer.
 * With no AUTH_CHECK_URL configured (local development) every request is let through.
 */
const { checkUrl, checkHost, cacheSeconds, loginUrl, apiToken } = config.auth;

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

const MIN_TOKEN_LENGTH = 32;
const sha256 = (value) => createHash('sha256').update(value).digest();

/**
 * Optional API_TOKEN for other apps: a bearer token on an /api/ path is the whole answer,
 * right or wrong. Everything else (pages, requests without one) goes to the session check.
 */
export function authMiddleware() {
  const session = sessionMiddleware();
  if (!apiToken) return session;
  if (apiToken.length < MIN_TOKEN_LENGTH) {
    console.warn(`[auth] API_TOKEN ignored: shorter than ${MIN_TOKEN_LENGTH} characters`);
    return session;
  }
  console.log('[auth] API token accepted on /api/');
  const expected = sha256(apiToken);
  return (req, res, next) => {
    const bearer = /^Bearer(?: +(.*))?$/i.exec(req.headers.authorization ?? '');
    if (!bearer || !req.path.startsWith('/api/')) return session(req, res, next);
    // hashing gives both sides the same length, which timingSafeEqual needs
    if (timingSafeEqual(sha256(bearer[1] ?? ''), expected)) return next();
    res.status(401).json({ error: 'invalid API token' });
  };
}

function sessionMiddleware() {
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
