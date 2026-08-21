import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth/jwt';
import { fetchSafe, readCappedBody } from '@/lib/security/ssrf';
import { checkRateLimit, clientIp } from '@/lib/security/rateLimit';

export const dynamic = 'force-dynamic';

const MAX_BODY = 512 * 1024; // 512 KB of HTML is plenty for meta tags

function isPrivateHost(hostname: string): boolean {
	const host = hostname.toLowerCase();
	if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return true;
	if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
		const parts = host.split('.').map(Number);
		if (parts[0] === 10) return true;
		if (parts[0] === 127) return true;
		if (parts[0] === 169 && parts[1] === 254) return true;
		if (parts[0] === 192 && parts[1] === 168) return true;
		if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
	}
	return false;
}

function decode(str: string): string {
	return str
		.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/\s+/g, ' ')
		.trim();
}

function getMeta(html: string, property: string): string {
	const propRe = new RegExp(
		`<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["'][^>]*>`,
		'i'
	);
	const attrRe = new RegExp(
		`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${property}["'][^>]*>`,
		'i'
	);
	const m = html.match(propRe) || html.match(attrRe);
	return m ? decode(m[1]) : '';
}

export async function GET(req: NextRequest) {
	const session = await getAuthSession();
	if (!session) {
		return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
	}

	const rate = checkRateLimit(`og-metadata:${clientIp(req)}`, 60, 60 * 1000);
	if (!rate.ok) {
		return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
	}

	const rawUrl = req.nextUrl.searchParams.get('url') || '';
	if (!rawUrl.trim()) {
		return NextResponse.json({ error: 'Missing url parameter.' }, { status: 400 });
	}

	let normalizedUrl = rawUrl.trim();
	if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
		normalizedUrl = `https://${normalizedUrl}`;
	}

	let target: URL;
	try {
		target = new URL(normalizedUrl);
	} catch {
		return NextResponse.json({ error: 'Invalid URL.' }, { status: 400 });
	}

	if (target.protocol !== 'http:' && target.protocol !== 'https:') {
		return NextResponse.json({ error: 'Only http(s) URLs are supported.' }, { status: 400 });
	}
	if (isPrivateHost(target.hostname)) {
		return NextResponse.json({ error: 'URL is not allowed.' }, { status: 400 });
	}

	try {
		const res = await fetchSafe(target.toString(), {
			headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 BrandStudio/1.0' },
		});
		if (!res.ok) {
			// Even if HTTP fetch returns 403 or non-200, return clean domain title and favicon as fallback
			const domainTitle = target.hostname.replace(/^www\./, '');
			const favicon = `https://www.google.com/s2/favicons?domain=${target.hostname}&sz=256`;
			return NextResponse.json({
				title: domainTitle.charAt(0).toUpperCase() + domainTitle.slice(1),
				description: `Explore content and stories from ${domainTitle}`,
				image: favicon,
				url: target.toString(),
			});
		}
		const html = (await readCappedBody(res, MAX_BODY)).toString('utf-8');

		const title =
			getMeta(html, 'og:title') ||
			getMeta(html, 'twitter:title') ||
			decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '') ||
			target.hostname.replace(/^www\./, '');

		const description =
			getMeta(html, 'og:description') ||
			getMeta(html, 'description') ||
			getMeta(html, 'twitter:description') ||
			'';

		let image =
			getMeta(html, 'og:image') ||
			getMeta(html, 'twitter:image') ||
			getMeta(html, 'og:image:secure_url') ||
			'';

		if (image) {
			if (!image.startsWith('http://') && !image.startsWith('https://') && !image.startsWith('data:')) {
				try {
					image = new URL(image, target.origin).toString();
				} catch {}
			}
		} else {
			// Clean domain icon fallback
			image = `https://www.google.com/s2/favicons?domain=${target.hostname}&sz=256`;
		}

		return NextResponse.json({ title, description, image, url: target.toString() });
	} catch (err: any) {
		console.warn('[og-metadata] fetch failed, providing fallback:', err?.message || err);
		const domainTitle = target.hostname.replace(/^www\./, '');
		const favicon = `https://www.google.com/s2/favicons?domain=${target.hostname}&sz=256`;
		return NextResponse.json({
			title: domainTitle.charAt(0).toUpperCase() + domainTitle.slice(1),
			description: `Explore content from ${domainTitle}`,
			image: favicon,
			url: target.toString(),
		});
	}
}
