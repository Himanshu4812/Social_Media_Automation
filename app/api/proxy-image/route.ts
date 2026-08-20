import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
	const imageUrl = req.nextUrl.searchParams.get('url');
	if (!imageUrl) {
		return new Response('Missing url parameter', { status: 400 });
	}

	try {
		const targetUrl = new URL(imageUrl);
		if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
			return new Response('Invalid protocol', { status: 400 });
		}

		const res = await fetch(targetUrl.toString(), {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
				'Referer': targetUrl.origin,
			},
			redirect: 'follow',
		});

		if (!res.ok) {
			return new Response(`Failed to fetch remote image: ${res.status}`, { status: res.status });
		}

		const contentType = res.headers.get('content-type') || 'image/jpeg';
		const arrayBuffer = await res.arrayBuffer();
		const buffer = Buffer.from(arrayBuffer);

		return new Response(buffer, {
			headers: {
				'Content-Type': contentType,
				'Cache-Control': 'public, max-age=86400',
			},
		});
	} catch (err: any) {
		console.error('[proxy-image] failed:', err);
		return new Response('Internal error', { status: 500 });
	}
}
