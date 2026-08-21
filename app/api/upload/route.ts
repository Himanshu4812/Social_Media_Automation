import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { getAuthSession } from '@/lib/auth/jwt';
import { saveMedia } from '@/lib/files/mediaStore';
import { sniffMediaMime } from '@/lib/security/media';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500 MB
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.mov', '.webm', '.mkv', '.avi']);
const ALLOWED_MIME_TYPES = new Set([
	'image/jpeg',
	'image/png',
	'image/webp',
	'image/gif',
	'video/mp4',
	'video/quicktime',
	'video/webm',
	'video/x-matroska',
	'video/x-msvideo',
]);

export async function POST(req: NextRequest) {
	try {
		const session = await getAuthSession();
		if (!session) {
			return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
		}

		const rate = checkRateLimit(`upload:${session.userId}`, 30, 60 * 1000);
		if (!rate.ok) {
			return NextResponse.json({ error: 'Too many uploads. Please try again later.' }, { status: 429 });
		}

		const formData = await req.formData();
		const files = formData.getAll('files') as File[];
		if (!files || files.length === 0) {
			return NextResponse.json({ error: 'No files provided.' }, { status: 400 });
		}

		const uploadUrls: string[] = [];

		for (const file of files) {
			const buffer = Buffer.from(await file.arrayBuffer());

			// Size validation
			if (buffer.length > MAX_FILE_SIZE) {
				return NextResponse.json(
					{ error: `File "${file.name}" exceeds the 500 MB size limit.` },
					{ status: 400 }
				);
			}

			const originalName = file.name || 'file';
			const ext = (path.extname(originalName) || '').toLowerCase();

			// Extension + MIME type validation
			const mimeType = (file.type || '').toLowerCase();
			if (!ALLOWED_EXTENSIONS.has(ext)) {
				return NextResponse.json(
					{ error: `File "${originalName}" has a disallowed file type.` },
					{ status: 400 }
				);
			}
			if (!ALLOWED_MIME_TYPES.has(mimeType)) {
				return NextResponse.json(
					{ error: `File "${originalName}" has a disallowed MIME type.` },
					{ status: 400 }
				);
			}

			// Magic-byte verification: the file content must actually match its declared type
			const sniffedMime = sniffMediaMime(buffer);
			const declaredCategory = mimeType.startsWith('image/') ? 'image' : mimeType.startsWith('video/') ? 'video' : '';
			const sniffedCategory = sniffedMime ? (sniffedMime.startsWith('image/') ? 'image' : 'video') : '';
			if (!sniffedMime || sniffedCategory !== declaredCategory) {
				return NextResponse.json(
					{ error: `File "${originalName}" content does not match its declared type.` },
					{ status: 400 }
				);
			}

			const cleanExt = (sniffedMime.split('/')[1] === 'jpeg' ? 'jpg' : sniffedMime.split('/')[1]) || 'png';
			const saved = await saveMedia(buffer, cleanExt, session.userId, { contentType: sniffedMime });
			uploadUrls.push(saved.url);
		}

		return NextResponse.json({ urls: uploadUrls });
	} catch (error) {
		console.error('Upload API Error:', error);
		return NextResponse.json({ error: 'Failed to upload files.' }, { status: 500 });
	}
}
