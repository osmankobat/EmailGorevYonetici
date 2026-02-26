// Security middleware - XSS and CSRF protection
import crypto from 'crypto';

// Sanitize input to prevent XSS
export function sanitizeInput(obj) {
  if (typeof obj === 'string') {
    return obj
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');
  }

  if (Array.isArray(obj)) {
    return obj.map(sanitizeInput);
  }

  if (obj && typeof obj === 'object') {
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      sanitized[key] = sanitizeInput(value);
    }
    return sanitized;
  }

  return obj;
}

// XSS protection middleware
export function xssProtection(req, res, next) {
  // Sanitize body
  if (req.body) {
    req.body = sanitizeInput(req.body);
  }

  // Sanitize query params
  if (req.query) {
    req.query = sanitizeInput(req.query);
  }

  // Set security headers
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  next();
}

// CSRF token generation and validation
const csrfTokens = new Map();

export function generateCsrfToken(sessionId) {
  const token = crypto.randomBytes(32).toString('hex');
  csrfTokens.set(sessionId, {
    token,
    createdAt: Date.now()
  });

  // Cleanup old tokens
  for (const [key, value] of csrfTokens.entries()) {
    if (Date.now() - value.createdAt > 24 * 60 * 60 * 1000) { // 24 hours
      csrfTokens.delete(key);
    }
  }

  return token;
}

export function csrfProtection(req, res, next) {
  // Skip for GET, HEAD, OPTIONS
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const sessionId = req.user?.id || req.ip;
  const token = req.headers['x-csrf-token'] || req.body._csrf;
  const storedToken = csrfTokens.get(sessionId);

  if (!token || !storedToken || token !== storedToken.token) {
    return res.status(403).json({ error: 'Invalid CSRF token' });
  }

  next();
}

// Security headers middleware
export function securityHeaders(req, res, next) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}

// SQL injection prevention helper
export function escapeSqlLike(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[%_\\]/g, '\\$&');
}

export default {
  sanitizeInput,
  xssProtection,
  generateCsrfToken,
  csrfProtection,
  securityHeaders,
  escapeSqlLike
};
