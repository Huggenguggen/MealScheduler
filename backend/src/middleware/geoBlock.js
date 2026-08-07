import { env } from '../config/env.js';

export function geoBlock(req, res, next) {
  if (!env.geoBlockEnabled) return next();
  // Check headers set by WAF/CDN: cf-ipcountry or x-verified-country or x-country
  const country = (
    req.headers['cf-ipcountry'] ||
    req.headers['x-verified-country'] ||
    req.headers['x-country'] ||
    ''
  ).toString().toUpperCase();
  // If no header present in prod, deny by default? For now allow if missing when not enforced strictly
  // But spec says block outside SG, so if header present and not SG -> block
  if (country && country !== 'SG') {
    return res.status(403).json({ error: { code: 'GEO_BLOCKED', message: 'Access restricted to Singapore only' } });
  }
  if (!country) {
    // No geo header -> treat as blocked in strict mode
    return res.status(403).json({ error: { code: 'GEO_BLOCKED', message: 'Access restricted to Singapore only' } });
  }
  next();
}
