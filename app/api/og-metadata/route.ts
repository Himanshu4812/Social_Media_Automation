import { NextRequest, NextResponse } from 'next/server';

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
	const rawUrl = req.nextUrl.searchParams.get('url') || '';
	if (!rawUrl) {
		return NextResponse.json({ error: 'Missing url parameter.' }, { status: 400 });
	}

	let target: URL;
	try {
		target = new URL(rawUrl);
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
		const res = await fetch(target.toString(), {
			headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BrandStudio/1.0)' },
			redirect: 'follow',
		});
		if (!res.ok) {
			return NextResponse.json({ error: `Failed to fetch URL (${res.status}).` }, { status: 502 });
		}
		const html = (await res.text()).slice(0, MAX_BODY);

		const title =
			getMeta(html, 'og:title') ||
			getMeta(html, 'twitter:title') ||
			decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');

		const description =
			getMeta(html, 'og:description') ||
			getMeta(html, 'description') ||
			getMeta(html, 'twitter:description') ||
			'';

		const image =
			getMeta(html, 'og:image') ||
			getMeta(html, 'twitter:image') ||
			'';

		return NextResponse.json({ title, description, image });
	} catch (err: any) {
		console.error('[og-metadata] fetch failed:', err);
		return NextResponse.json({ error: 'Failed to fetch URL.' }, { status: 502 });
	}
}
