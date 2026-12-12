const buckets = new Map();

/**
 * Lightweight sliding-window rate limiter middleware (no external dependencies).
 */
export function createRateLimiter({ windowMs = 60_000, max = 60, keyPrefix = "api" } = {}) {
    return (req, res, next) => {
        const ip = req.ip || req.socket?.remoteAddress || "unknown";
        const key = `${keyPrefix}:${ip}`;
        const now = Date.now();

        let entry = buckets.get(key);
        if (!entry || now - entry.windowStart >= windowMs) {
            entry = { windowStart: now, count: 1 };
            buckets.set(key, entry);
            return next();
        }

        entry.count += 1;
        if (entry.count > max) {
            return res.status(429).json({
                success: false,
                error: "Too many requests. Please wait a moment and try again."
            });
        }

        return next();
    };
}
