// utils/rateLimiter.js
import rateLimit from 'express-rate-limit';

// Standard rate limiter for general API endpoints
// Reduced from 100 to 50 requests per 15 minutes
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // limit each IP to 50 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again after 15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict rate limiter for sensitive endpoints (config, validation)
// 10 requests per 15 minutes
export const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // limit each IP to 10 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests to sensitive endpoint, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Very strict limiter for validation/auth-like endpoints
// 5 requests per 15 minutes
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: {
    success: false,
    error: 'Too many authentication attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Dedicated limiter for AI endpoints
// Stricter than general APIs to control cost and prevent abuse
// Since no auth is implemented yet, IP-based limiting is used
export const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 mins
  max: 10, // 10 requests per window
  message: {
    error: "Too many AI requests. Please try again later."
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Notion requests without the right access key. Kept apart from notionLimiter:
// behind a proxy on this computer every caller has the same IP, so a shared
// count would let anyone lock out the person who has the key.
export const notionKeyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // limit each IP to 30 failed attempts per windowMs
  message: {
    error: 'Too many attempts without the right access key. The key from NOTION_ACCESS_KEY in the backend\'s .env file still works.',
    code: 'access_key_required'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Notion requests with the right access key. One sync is about three requests.
export const notionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // limit each IP to 30 requests per windowMs
  message: {
    error: 'Too many Notion requests. Please try again in a few minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Export default for backwards compatibility
export default apiLimiter;
