import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { getAuthSession } from '@/lib/auth/jwt';
import { saveMedia } from '@/lib/files/mediaStore';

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
	'video/avi',
	'video/msvideo',
	'video/x-msvideo',
]);

// Helper to resolve MIME type from extension if browser sends empty type
function getFallbackMimeType(ext: string): string | null {
	switch (ext) {
		case '.mp4': return 'video/mp4';
		case '.mov': return 'video/quicktime';
		case '.webm': return 'video/webm';
		case '.mkv': return 'video/x-matroska';
		case '.avi': return 'video/x-msvideo';
		case '.png': return 'image/png';
		case '.jpg':
		case '.jpeg': return 'image/jpeg';
		case '.webp': return 'image/webp';
		case '.gif': return 'image/gif';
		default: return null;
	}
}

export async function POST(req: NextRequest) {
	try {
		const session = await getAuthSession();
		if (!session) {
			return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

			// Extension check
			if (!ALLOWED_EXTENSIONS.has(ext)) {
				return NextResponse.json(
					{ error: `File extension "${ext}" is not supported.` },
					{ status: 400 }
				);
			}

			// Extension + MIME type validation
			let mimeType = (file.type || '').toLowerCase();
			if (!mimeType) {
				mimeType = getFallbackMimeType(ext) || '';
			}

			if (!ALLOWED_MIME_TYPES.has(mimeType)) {
				return NextResponse.json(
					{ error: `MIME type "${mimeType}" is not supported for uploads.` },
					{ status: 400 }
				);
			}

			const cleanExt = ext.replace('.', '') || 'png';
			const saved = await saveMedia(buffer, cleanExt, session.userId, { contentType: mimeType });
			uploadUrls.push(saved.url);
		}

		return NextResponse.json({ urls: uploadUrls });
	} catch (error) {
		console.error('Upload API Error:', error);
		return NextResponse.json({ error: 'Failed to upload files.' }, { status: 500 });
	}
}
