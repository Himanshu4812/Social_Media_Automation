export const MEDIA_MIME_EXT: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
	'video/webm': 'webm',
	'video/x-matroska': 'mkv',
	'video/x-msvideo': 'avi',
};

/**
 * Maps a client-supplied MIME type to a safe extension + canonical content type.
 * Returns null for any MIME type we must not store (e.g. text/html, image/svg+xml).
 */
export function safeMediaFromMime(mimeType: string): { ext: string; contentType: string } | null {
	const key = (mimeType || '').split(';')[0].trim().toLowerCase();
	const ext = MEDIA_MIME_EXT[key];
	if (!ext) return null;
	return { ext, contentType: key };
}

/**
 * Sniffs a file buffer's magic bytes and returns the detected MIME type,
 * or null if the content does not match a supported type.
 */
export function sniffMediaMime(buffer: Buffer): string | null {
	if (!buffer || buffer.length < 8) return null;

	// 1. Images
	// PNG: \x89PNG\r\n\x1a\n
	if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
		return 'image/png';
	}

	// JPEG: \xff\xd8\xff
	if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
		return 'image/jpeg';
	}

	// GIF: GIF87a or GIF89a
	if (buffer.length >= 6 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
		return 'image/gif';
	}

	// RIFF container: WEBP or AVI
	if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF') {
		const riffType = buffer.toString('latin1', 8, 12);
		if (riffType === 'WEBP') return 'image/webp';
		if (riffType === 'AVI ') return 'video/x-msvideo';
	}

	// 2. Videos
	// MP4 / MOV / M4V: ISO Base Media File Format
	// Byte 4..8 contains the box type (usually 'ftyp', 'moov', 'mdat', 'wide', or 'skip')
	if (buffer.length >= 12) {
		const boxType = buffer.toString('latin1', 4, 8);
		if (boxType === 'ftyp') {
			const majorBrand = buffer.toString('latin1', 8, 12);
			if (majorBrand === 'qt  ') return 'video/quicktime';
			return 'video/mp4';
		}
		if (boxType === 'moov' || boxType === 'mdat' || boxType === 'wide' || boxType === 'free' || boxType === 'skip') {
			return 'video/mp4';
		}
	}

	// WebM / MKV: EBML Header 0x1A 0x45 0xDF 0xA3
	if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
		return 'video/webm';
	}

	return null;
}