import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth/jwt';
import { saveMedia } from '@/lib/files/mediaStore';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
	try {
		const session = await getAuthSession();
		const userId = session?.userId || 'dev_user_123';

		const { prompt, width, height } = await req.json();
		if (!prompt || !prompt.trim()) {
			return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
		}

		const seed = Math.floor(Math.random() * 1000000);
		const w = width || 1080;
		const h = height || 1350;
		const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&nologo=true&seed=${seed}`;

		// Fetch the image from pollinations to host it locally (bypasses CORS on the client-side canvas)
		const response = await fetch(pollinationsUrl);
		if (!response.ok) {
			throw new Error(`Failed to fetch image from Pollinations: ${response.status}`);
		}

		const buffer = Buffer.from(await response.arrayBuffer());

		const saved = await saveMedia(buffer, 'png', session.userId, { contentType: 'image/png' });

		const reqHost = req.headers.get('host') || 'localhost:3000';
		const isLocal = reqHost.includes('localhost') || reqHost.includes('127.0.0.1');
		const proto = req.headers.get('x-forwarded-proto') || (isLocal ? 'http' : 'https');
		const publicHost = `${proto}://${reqHost}`;

		const imageUrl = saved.external ? saved.url : `${publicHost}${saved.url}`;

		return NextResponse.json({
			imageUrl,
			provider: 'pollinations',
		});
	} catch (error: any) {
		console.error('Image generation error:', error);
		return NextResponse.json({ error: error?.message || 'Failed to generate image' }, { status: 500 });
	}
}
