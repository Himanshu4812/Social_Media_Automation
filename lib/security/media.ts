export const MEDIA_MIME_EXT: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
	'video/webm': 'webm',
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

const IMAGE_MAGIC_BYTES: Array<{ signature: number[]; mime: string }> = [
	{ signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], mime: 'image/png' },
	{ signature: [0xff, 0xd8, 0xff], mime: 'image/jpeg' },
	{ signature: [0x47, 0x49, 0x46, 0x38], mime: 'image/gif' },
	{ signature: [0x52, 0x49, 0x46, 0x46], mime: 'image/webp' }, // RIFF....WEBP
];

const VIDEO_MAGIC_BYTES: Array<{ signature: number[]; mime: string }> = [
	{ signature: [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], mime: 'video/mp4' }, // ....ftyp
	{ signature: [0x1a, 0x45, 0xdf, 0xa3], mime: 'video/webm' }, // EBML
];

/**
 * Sniffs a file buffer's magic bytes and returns the detected MIME type,
 * or null if the content does not match a supported type.
 */
export function sniffMediaMime(buffer: Buffer): string | null {
	for (const img of IMAGE_MAGIC_BYTES) {
		if (buffer.length >= img.signature.length && img.signature.every((b, i) => buffer[i] === b)) {
			// RIFF prefix could be WAV; confirm the WEBP chunk marker at offset 8.
			if (img.mime === 'image/webp') {
				const webp = buffer.toString('latin1', 8, 12);
				if (webp === 'WEBP') return 'image/webp';
				continue;
			}
			return img.mime;
		}
	}
	for (const vid of VIDEO_MAGIC_BYTES) {
		if (buffer.length >= vid.signature.length && vid.signature.every((b, i) => buffer[i] === b)) {
			if (vid.mime === 'video/mp4') {
				// ftyp box followed by a known brand (isom/mp42/avc1/M4V ).
				const brand = buffer.toString('latin1', 4, 8);
				const brands = ['isom', 'mp42', 'avc1', 'M4V ', 'mp41', 'qt  '];
				if (!brands.includes(brand)) continue;
			}
			return vid.mime;
		}
	}
	return null;
}