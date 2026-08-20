import path from 'path';
import fs from 'fs';
import { put } from '@vercel/blob';
import { getUserUploadsDir, getUserUploadsUrl } from './userUploads';

/**
 * Persistent media storage for uploaded / AI-generated files.
 *
 * In production (when BLOB_READ_WRITE_TOKEN is set) media is stored in
 * Vercel Blob and a persistent public URL is returned. This is required on
 * serverless because the filesystem is read-only (except /tmp) and /tmp is
 * ephemeral, so media for scheduled posts must live in persistent storage.
 *
 * In local development / self-hosting (no token) it falls back to writing to
 * public/uploads so the existing offline demo keeps working.
 */
export function isBlobConfigured(): boolean {
	return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export interface SavedMedia {
	/** Full public URL (Vercel Blob) in production, or relative /uploads/... URL in dev. */
	url: string;
	/** True when the file lives in Vercel Blob (persistent external storage). */
	external: boolean;
}

export async function saveMedia(
	buffer: Buffer,
	ext: string,
	userId: string,
	opts?: { contentType?: string }
): Promise<SavedMedia> {
	const cleanExt = (ext || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png';
	const uniqueName = `${Date.now()}_${Math.floor(Math.random() * 1000000)}.${cleanExt}`;

	if (isBlobConfigured()) {
		const key = `uploads/${userId}/${uniqueName}`;
		const blob = await put(key, buffer, {
			access: 'public',
			contentType: opts?.contentType,
			addRandomSuffix: false,
		});
		return { url: blob.url, external: true };
	}

	// Local development / self-hosted fallback
	try {
		const dir = getUserUploadsDir(userId);
		if (!fs.existsSync(dir)) {
			fs.mkdirSync(dir, { recursive: true });
		}
		fs.writeFileSync(path.join(dir, uniqueName), buffer);
		return { url: getUserUploadsUrl(userId, uniqueName), external: false };
	} catch (err) {
		console.warn('Local disk write failed (read-only filesystem); falling back to Data URL:', err);
		const mime = opts?.contentType || (cleanExt === 'jpg' || cleanExt === 'jpeg' ? 'image/jpeg' : cleanExt === 'mp4' ? 'video/mp4' : 'image/png');
		const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
		return { url: dataUrl, external: true };
	}
}
