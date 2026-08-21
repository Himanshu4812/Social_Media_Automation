import type { PublishInput, PublishResult, SocialPlatform } from './types';
import { linkedinService } from './linkedin';
import { xService } from './x';
import { instagramService } from './instagram';
import { youtubeService } from './youtube';
import { facebookService } from './facebook';
import { fetchSafe, readCappedBody } from '@/lib/security/ssrf';

const MAX_FETCHED_MEDIA_BYTES = 15 * 1024 * 1024; // 15 MB cap for remote images fetched server-side

const MAX_CAPTION: Record<SocialPlatform, number> = {
	linkedin: 3000,
	instagram: 2200,
	x: 280,
	facebook: 63206,
	youtube: 5000,
};

const IMAGE_REQUIRED: Record<SocialPlatform, boolean> = {
	linkedin: false,
	instagram: true,
	x: false,
	facebook: false,
	youtube: false,
};

const IMAGE_AS_DATA_URL: Record<SocialPlatform, boolean> = {
	linkedin: true,
	instagram: false,
	x: true,
	facebook: true,
	youtube: true,
};

const SERVICE_MAP: Record<SocialPlatform, { publish(input: PublishInput): Promise<PublishResult> }> = {
	linkedin: linkedinService,
	instagram: instagramService,
	x: xService,
	facebook: facebookService,
	youtube: youtubeService,
};

export async function publishToPlatform(
	platform: SocialPlatform,
	input: { 
		accessToken: string; 
		accountId?: string; 
		caption: string; 
		imageUrl?: string; 
		videoUrl?: string; 
		mediaType?: string; 
		contentFormat?: string;
		carouselImages?: string[];
		linkUrl?: string;
		scopes?: string[]; 
		visibility?: string; 
		categoryId?: string; 
		madeForKids?: boolean; 

		// LinkedIn-specific extensions
		slides?: { imageUrl?: string }[];
		size?: '4/5' | '1/1';
		link?: string;
		linkedInContentType?: string;
		documentDataUrl?: string;
		documentName?: string;
		articleTitle?: string;
		articleDescription?: string;
		articleThumbnail?: string;
		videoDataUrl?: string;
		videoName?: string;
		videoType?: string;
		videoTitle?: string;
	}
): Promise<PublishResult> {
	const caption = input.caption ? input.caption.trim() : '';
	const hasMedia = !!input.imageUrl || !!input.videoUrl || (Array.isArray(input.carouselImages) && input.carouselImages.length > 0) || !!input.documentDataUrl || !!input.videoDataUrl || (Array.isArray(input.slides) && input.slides.length > 0) || !!input.linkUrl || !!input.link;
	if (!caption && !hasMedia) {
		throw new Error('Caption or media/link is required.');
	}

	const maxLen = MAX_CAPTION[platform];
	if (caption && caption.length > maxLen) {
		throw new Error(`Caption exceeds the ${maxLen}-character limit for ${platform}.`);
	}
	if (IMAGE_REQUIRED[platform] && !input.imageUrl && !input.videoUrl && !(input.slides && input.slides.length > 0)) {
		throw new Error('This platform requires an image or video to publish.');
	}

	let imageUrl: string | undefined = input.imageUrl;
	let videoUrl: string | undefined = input.videoUrl;

	const formatNormalized = (input.contentFormat || input.mediaType || '').toLowerCase();
	const isVideoFormat = formatNormalized === 'reel' || formatNormalized === 'video' || formatNormalized === 'short';

	// Auto-promote imageUrl to videoUrl if format is video-based or URL has video extension
	if ((isVideoFormat || !videoUrl) && imageUrl) {
		const lowerImg = imageUrl.toLowerCase();
		if (isVideoFormat || lowerImg.includes('.mp4') || lowerImg.includes('.mov') || lowerImg.includes('.webm') || lowerImg.includes('.mkv') || lowerImg.includes('.avi') || lowerImg.startsWith('data:video/')) {
			videoUrl = imageUrl;
			imageUrl = undefined;
		}
	}

	if (platform === 'instagram') {
		if (imageUrl) {
			imageUrl = await ensureInstagramPublicMediaUrl(imageUrl);
		}
		if (videoUrl) {
			videoUrl = await ensureInstagramPublicMediaUrl(videoUrl);
		}
		if (input.carouselImages && input.carouselImages.length > 0) {
			input.carouselImages = await Promise.all(input.carouselImages.map(img => ensureInstagramPublicMediaUrl(img)));
		}
	} else {
		if (imageUrl && imageUrl.startsWith('/uploads/')) {
			if (platform === 'x' && process.env.BUFFER_API_KEY) {
				const publicHost = process.env.LINKEDIN_REDIRECT_URI
					? new URL(process.env.LINKEDIN_REDIRECT_URI).origin
					: '';
				imageUrl = `${publicHost}${imageUrl}`;
			} else {
				try {
					const fs = require('fs');
					const path = require('path');
					const cleanRel = imageUrl.replace(/^[\/\\]+/, '');
					const filePath = path.join(process.cwd(), 'public', cleanRel);
					if (fs.existsSync(filePath)) {
						const buffer = fs.readFileSync(filePath);
						const ext = path.extname(filePath).toLowerCase();
						let mime = 'image/png';
						if (ext === '.mp4') mime = 'video/mp4';
						else if (ext === '.mov') mime = 'video/quicktime';
						else if (ext === '.webm') mime = 'video/webm';
						else if (ext === '.mkv') mime = 'video/x-matroska';
						else if (ext === '.avi') mime = 'video/x-msvideo';
						else if (ext === '.jpeg' || ext === '.jpg') mime = 'image/jpeg';
						else if (ext === '.webp') mime = 'image/webp';
						
						imageUrl = `data:${mime};base64,${buffer.toString('base64')}`;
					}
				} catch (e) {
					console.error('Failed to read local uploaded file for publishing:', e);
				}
			}
		} else if (imageUrl && imageUrl.startsWith('http') && IMAGE_AS_DATA_URL[platform]) {
			imageUrl = await fetchToDataUrl(imageUrl);
		}

		if (videoUrl && videoUrl.startsWith('/uploads/')) {
			if (platform === 'x' && process.env.BUFFER_API_KEY) {
				const publicHost = process.env.LINKEDIN_REDIRECT_URI
					? new URL(process.env.LINKEDIN_REDIRECT_URI).origin
					: '';
				videoUrl = `${publicHost}${videoUrl}`;
			}
		}
	}

	return SERVICE_MAP[platform].publish({
		accessToken: input.accessToken,
		accountId: input.accountId,
		caption,
		imageUrl,
		videoUrl,
		mediaType: input.mediaType,
		scopes: input.scopes,
		visibility: input.visibility,
		categoryId: input.categoryId,
		madeForKids: input.madeForKids,

		// Forward LinkedIn-specific arguments
		slides: input.slides,
		size: input.size,
		link: input.link,
		linkedInContentType: input.linkedInContentType as any,
		documentDataUrl: input.documentDataUrl,
		documentName: input.documentName,
		articleTitle: input.articleTitle,
		articleDescription: input.articleDescription,
		articleThumbnail: input.articleThumbnail,
		videoDataUrl: input.videoDataUrl,
		videoName: input.videoName,
		videoType: input.videoType,
		videoTitle: input.videoTitle,

		// Forward Format Parameters
		contentFormat: input.contentFormat,
		carouselImages: input.carouselImages,
		linkUrl: input.linkUrl,
	});
}

async function fetchToDataUrl(url: string): Promise<string> {
	const res = await fetchSafe(url, {}, { maxBytes: MAX_FETCHED_MEDIA_BYTES });
	if (!res.ok) throw new Error('Failed to fetch the image for publishing.');
	const contentType = res.headers.get('content-type') || 'image/png';
	const buffer = await readCappedBody(res, MAX_FETCHED_MEDIA_BYTES);
	return `data:${contentType};base64,${buffer.toString('base64')}`;
}

async function uploadBufferToPublicBridge(buffer: Buffer, isVideo: boolean = false): Promise<string | null> {
	// 1. Primary high-speed direct CDN bridge: uguu.se
	try {
		const fd = new FormData();
		const filename = isVideo ? 'media.mp4' : 'media.jpg';
		const mime = isVideo ? 'video/mp4' : 'image/jpeg';
		fd.append('files[]', new Blob([new Uint8Array(buffer)], { type: mime }), filename);

		const res = await fetch('https://uguu.se/upload.php', {
			method: 'POST',
			body: fd,
			signal: AbortSignal.timeout(10000),
		});
		if (res.ok) {
			const data = await res.json();
			const url = data?.files?.[0]?.url;
			if (url) return url;
		}
	} catch (e) {
		console.warn('Primary public bridge upload error:', e);
	}

	// 2. Secondary fallback for images: freeimage.host
	if (!isVideo) {
		try {
			const fd = new FormData();
			fd.append('key', '6d207e02198a847aa98d0a2a901485a5');
			fd.append('action', 'upload');
			fd.append('source', buffer.toString('base64'));
			fd.append('format', 'json');

			const res = await fetch('https://freeimage.host/api/1/upload', {
				method: 'POST',
				body: fd,
				signal: AbortSignal.timeout(12000),
			});
			if (res.ok) {
				const data = await res.json();
				const publicUrl = data?.image?.url || data?.image?.display_url;
				if (publicUrl) return publicUrl;
			}
		} catch (e) {
			console.warn('Secondary image bridge upload error:', e);
		}
	}

	return null;
}

async function ensureInstagramPublicMediaUrl(mediaUrl: string, isVideo: boolean = false): Promise<string> {
	if (!mediaUrl) return mediaUrl;

	const isLocalOrTunnel = mediaUrl.startsWith('/uploads/') || mediaUrl.startsWith('data:') || mediaUrl.includes('localhost') || mediaUrl.includes('127.0.0.1') || mediaUrl.includes('.ngrok') || mediaUrl.includes('pollinations.ai');

	// If already a clean public URL (e.g. Unsplash, Cloudinary, AWS S3, etc.)
	if (!isLocalOrTunnel && (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://'))) {
		return mediaUrl;
	}

	let buffer: Buffer | null = null;
	if (mediaUrl.startsWith('data:')) {
		const match = mediaUrl.match(/^data:[^;]+;base64,(.*)$/);
		if (match) buffer = Buffer.from(match[1], 'base64');
	} else if (mediaUrl.startsWith('/uploads/') || mediaUrl.startsWith('uploads/')) {
		try {
			const fs = require('fs');
			const path = require('path');
			const cleanRel = mediaUrl.replace(/^[\/\\]+/, '');
			const filePath = path.join(process.cwd(), 'public', cleanRel);
			if (fs.existsSync(filePath)) {
				buffer = fs.readFileSync(filePath);
			}
		} catch (_) {}
	} else if (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://')) {
		try {
			const res = await fetch(mediaUrl, { signal: AbortSignal.timeout(12000) });
			if (res.ok) buffer = Buffer.from(await res.arrayBuffer());
		} catch (_) {}
	}

	if (buffer) {
		const bridgeUrl = await uploadBufferToPublicBridge(buffer, isVideo);
		if (bridgeUrl) return bridgeUrl;
	}

	return mediaUrl;
}
