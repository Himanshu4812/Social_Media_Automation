/**
 * Lightweight in-memory rate limiter (fixed sliding-window).
 *
 * IMPORTANT (Vercel serverless): module state is per-function-instance, so this
 * limiter is a per-instance best-effort throttle, not a global one. It is still
 * valuable against naive abuse and fully effective on single-node dev/self-host.
 * To enforce globally, swap the backing store for Vercel KV/Upstash — the
 * checkRateLimit() interface is intentionally storage-agnostic.
 */

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;

export interface RateLimitResult {
	ok: boolean;
	retryAfterMs: number;
}

export function checkRateLimit(key: string, max: number, windowMs: number): RateLimitResult {
	const now = Date.now();
	const cutoff = now - windowMs;

	let timestamps = buckets.get(key);
	if (!timestamps) {
		if (buckets.size >= MAX_BUCKETS) {
			const oldest = buckets.keys().next().value;
			if (oldest !== undefined) buckets.delete(oldest);
		}
		timestamps = [];
		buckets.set(key, timestamps);
	}

	timestamps = timestamps.filter((t) => t > cutoff);
	buckets.set(key, timestamps);

	if (timestamps.length >= max) {
		const retryAfterMs = Math.max(0, timestamps[0] + windowMs - now);
		return { ok: false, retryAfterMs };
	}

	timestamps.push(now);
	return { ok: true, retryAfterMs: 0 };
}

export function clientIp(req: Request): string {
	const fwd = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
	return fwd || req.headers.get('x-real-ip') || 'unknown';
}