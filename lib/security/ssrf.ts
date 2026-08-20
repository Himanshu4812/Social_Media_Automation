import dns from 'dns';
import { promisify } from 'util';

const lookupAll = promisify(dns.lookup);

const PRIVATE_V4_RANGES: Array<[number, number]> = [
	[0x00000000, 0x00ffffff], // 0.0.0.0/8
	[0x0a000000, 0x0affffff], // 10.0.0.0/8
	[0x64400000, 0x647fffff], // 100.64.0.0/10 (CGNAT)
	[0x7f000000, 0x7fffffff], // 127.0.0.0/8 (loopback)
	[0xa9fe0000, 0xa9feffff], // 169.254.0.0/16 (link-local)
	[0xac100000, 0xac1fffff], // 172.16.0.0/12
	[0xc0000000, 0xc00000ff], // 192.0.0.0/24
	[0xc0000200, 0xc00002ff], // 192.0.2.0/24 (TEST-NET-1)
	[0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16
	[0xc6120000, 0xc613ffff], // 198.18.0.0/15
	[0xc6336400, 0xc63364ff], // 198.51.100.0/24 (TEST-NET-2)
	[0xcb007100, 0xcb0071ff], // 203.0.113.0/24 (TEST-NET-3)
	[0xe0000000, 0xefffffff], // 224.0.0.0/4 (multicast)
	[0xf0000000, 0xffffffff], // 240.0.0.0/4 (reserved)
];

function ipv4ToInt(ip: string): number {
	const parts = ip.split('.');
	return (
		((Number(parts[0]) << 24) | (Number(parts[1]) << 16) | (Number(parts[2]) << 8) | Number(parts[3])) >>> 0
	);
}

function isPrivateIpv4(ip: string): boolean {
	if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false;
	const octets = ip.split('.').map(Number);
	if (octets.some((o) => o > 255)) return false;
	const int = ipv4ToInt(ip);
	return PRIVATE_V4_RANGES.some(([lo, hi]) => int >= lo && int <= hi);
}

function isPrivateIpv6(ip: string): boolean {
	const lower = ip.toLowerCase();
	if (lower === '::' || lower === '::1') return true;
	if (lower === '::ffff' || lower.startsWith('::ffff:')) {
		const v4 = lower.replace('::ffff:', '');
		return isPrivateIpv4(v4);
	}
	if (lower.startsWith('64:ff9b::')) return true; // IPv4-translated
	if (lower.startsWith('2001:db8::')) return true; // documentation
	if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 unique local
	if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // fe80::/10 link-local
	if (lower.startsWith('ff')) return true; // multicast
	return false;
}

export function isPrivateIp(ip: string): boolean {
	return isPrivateIpv4(ip) || isPrivateIpv6(ip);
}

/**
 * Validates that a URL is http(s) and cannot target private/internal hosts.
 * For hostnames it resolves every A/AAAA record and rejects if any address
 * is private (mitigates DNS-rebinding). Returns the normalized URL.
 */
export async function assertSafeHttpUrl(input: string): Promise<URL> {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		throw new Error('Invalid URL.');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error('Only http(s) URLs are supported.');
	}

	const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
	if (!hostname) throw new Error('Invalid URL host.');

	if (isPrivateIp(hostname)) {
		throw new Error('URL is not allowed.');
	}

	const blockedHostSuffixes = ['.internal', '.local', '.localhost', '.localdomain', '.lan'];
	if (
		blockedHostSuffixes.some((s) => hostname.endsWith(s)) ||
		hostname === 'localhost' ||
		hostname === 'metadata.google.internal'
	) {
		throw new Error('URL is not allowed.');
	}

	if (/^[\d.]+$/.test(hostname) || hostname.includes(':')) {
		return url; // raw IP literal already checked
	}

	try {
		const addresses = await lookupAll(hostname, { all: true });
		for (const { address } of addresses) {
			if (isPrivateIp(address)) {
				throw new Error('URL resolves to a private address.');
			}
		}
	} catch (err: any) {
		if (err instanceof Error && err.message === 'URL resolves to a private address.') {
			throw err;
		}
		throw new Error('URL could not be resolved.');
	}

	return url;
}

async function readCapped(res: Response, maxBytes: number): Promise<Buffer> {
	if (!res.body) {
		return Buffer.from(await res.arrayBuffer());
	}
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			throw new Error('Response body is too large.');
		}
		chunks.push(value);
	}
	return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export interface FetchSafeOptions {
	maxRedirects?: number;
	maxBytes?: number;
}

/**
 * fetch() that re-validates the host on every redirect hop and optionally
 * caps the response body size. Never follows redirects to private hosts.
 */
export async function fetchSafe(
	url: string | URL,
	init: RequestInit = {},
	opts: FetchSafeOptions = {}
): Promise<Response> {
	const maxRedirects = opts.maxRedirects ?? 5;
	let current = await assertSafeHttpUrl(String(url));

	let res = await fetch(current, { ...init, redirect: 'manual' });
	for (let i = 0; i < maxRedirects; i++) {
		if (res.status >= 300 && res.status < 400) {
			const location = res.headers.get('location');
			if (!location) break;
			current = await assertSafeHttpUrl(new URL(location, current).toString());
			res = await fetch(current, { ...init, redirect: 'manual' });
			continue;
		}
		break;
	}

	if (opts.maxBytes && !init.method) {
		// Re-read the body capped when the caller uses the plain body reader.
		const contentLength = Number(res.headers.get('content-length') || 0);
		if (contentLength > opts.maxBytes) {
			throw new Error('Response body is too large.');
		}
	}
	return res;
}

export async function readCappedBody(res: Response, maxBytes: number): Promise<Buffer> {
	return readCapped(res, maxBytes);
}