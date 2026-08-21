'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
	ThumbsUp,
	MessageCircle,
	Share2,
	MoreHorizontal,
	Music2,
	Heart,
	Send,
	Camera,
	Volume2,
	VolumeX,
} from 'lucide-react';

/* ─────────────────────────────────────────────
   Helpers
───────────────────────────────────────────── */

const formatCount = (n?: number | null) => {
	if (n == null) return '0';
	if (n < 1000) return String(n);
	if (n < 1_000_000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K`;
	return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
};

function isVideoSrc(src?: string | null): boolean {
	if (!src) return false;
	const s = src.trim();
	return (
		s.startsWith('blob:') ||
		s.startsWith('data:video/') ||
		/\.(mp4|mov|webm|mkv|avi)(\?|$)/i.test(s)
	);
}

function safeSrc(src: string) {
	if (src.startsWith('blob:') || src.startsWith('data:')) return src;
	return encodeURI(src.trim().replace(/\s+/g, '%20'));
}

/* ─────────────────────────────────────────────
   Avatar
───────────────────────────────────────────── */
function Avatar({ url, name, size = 32 }: { url?: string | null; name?: string; size?: number }) {
	const initial = (name?.[0] || 'F').toUpperCase();
	return (
		<div
			style={{
				width: size, height: size, borderRadius: '50%', flexShrink: 0,
				background: url ? 'transparent' : '#1877F2', color: '#fff',
				display: 'flex', alignItems: 'center', justifyContent: 'center',
				fontSize: size * 0.42, fontWeight: 700, overflow: 'hidden',
			}}
		>
			{url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initial}
		</div>
	);
}

/* ─────────────────────────────────────────────
   FrameMedia
───────────────────────────────────────────── */
function FrameMedia({ src, forceVideo = false, muted = true }: { src?: string | null; forceVideo?: boolean; muted?: boolean }) {
	const [hasError, setHasError] = useState(false);
	useEffect(() => { setHasError(false); }, [src]);

	if (src && !hasError) {
		const safe = safeSrc(src);
		const asVideo = forceVideo;
		if (asVideo) {
			return (
				<video src={safe} autoPlay muted={muted} loop playsInline preload="auto"
					onError={() => setHasError(true)}
					style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
				/>
			);
		}
		return <img src={safe} alt="" onError={() => setHasError(true)}
			style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />;
	}
	return (
		<div style={{
			position: 'absolute', inset: 0,
			background: 'linear-gradient(170deg, #1e293b 0%, #0f172a 100%)',
			display: 'flex', alignItems: 'center', justifyContent: 'center',
		}}>
			<Camera size={32} strokeWidth={1.5} style={{ opacity: 0.18, color: '#fff' }} />
		</div>
	);
}

/* ═══════════════════════════════════════════
   FACEBOOK REEL PREVIEW
   Clean 9:16 frame, no phone chrome
═══════════════════════════════════════════ */

export interface FacebookReelPreviewProps {
	handle?: string;
	avatarUrl?: string | null;
	mediaUrl?: string | null;
	caption?: string;
	audioLabel?: string;
	reactions?: number;
	comments?: number;
	shares?: number;
}

export function FacebookReelPreview({
	handle = 'your_page',
	avatarUrl = null,
	mediaUrl = null,
	caption = 'Your Reel caption preview goes here — add text to see how it looks.',
	audioLabel,
	reactions = 1240,
	comments = 87,
	shares = 32,
}: FacebookReelPreviewProps) {
	const [expanded, setExpanded] = useState(false);
	const [muted, setMuted] = useState(true);
	const displayCaption = caption || 'Your Reel caption preview goes here.';
	const captionIsLong = displayCaption.length > 90;
	const displayAudio = audioLabel || `Original audio · ${handle}`;

	return (
		<div style={{
			position: 'relative',
			aspectRatio: '9 / 16',
			width: '100%',
			maxWidth: 300,
			margin: '0 auto',
			borderRadius: 16,
			overflow: 'hidden',
			background: '#000',
			fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
			boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
		}}>
			<FrameMedia src={mediaUrl} forceVideo muted={muted} />

			{/* Bottom gradient */}
			<div style={{
				position: 'absolute', inset: 0,
				background: 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.18) 40%, transparent 65%)',
				pointerEvents: 'none',
			}} />

			{/* Top-left Reels label */}
			<div style={{
				position: 'absolute', top: 14, left: 14,
				fontSize: 17, fontWeight: 800, color: '#fff',
				letterSpacing: 0.2, textShadow: '0 1px 4px rgba(0,0,0,0.6)', zIndex: 10,
			}}>
				Reels
			</div>

			{/* Mute button */}
			<button type="button" onClick={() => setMuted(m => !m)} style={{
				position: 'absolute', top: 14, right: 14, zIndex: 10,
				background: 'rgba(0,0,0,0.45)', border: 'none', borderRadius: '50%',
				width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
			}}>
				{muted ? <VolumeX size={13} color="#fff" /> : <Volume2 size={13} color="#fff" />}
			</button>

			{/* Bottom-left: identity + caption + audio */}
			<div style={{
				position: 'absolute', bottom: 14, left: 12, right: 56,
				display: 'flex', flexDirection: 'column', gap: 7, zIndex: 10,
			}}>
				<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
					<div style={{
						width: 33, height: 33, borderRadius: '50%', overflow: 'hidden', flexShrink: 0,
						boxShadow: '0 0 0 2px #fff',
					}}>
						<Avatar url={avatarUrl} name={handle} size={33} />
					</div>
					<span style={{ fontSize: 13, fontWeight: 700, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.7)' }}>{handle}</span>
					<button type="button" style={{
						border: '1.5px solid rgba(255,255,255,0.85)', background: 'transparent',
						color: '#fff', borderRadius: 6, padding: '2px 9px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
					}}>Follow</button>
				</div>

				<p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}>
					{expanded || !captionIsLong ? displayCaption : `${displayCaption.slice(0, 90)}… `}
					{captionIsLong && (
						<button type="button" onClick={() => setExpanded(v => !v)}
							style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontWeight: 600, fontSize: 12, cursor: 'pointer', padding: 0 }}>
							{expanded ? ' less' : ' more'}
						</button>
					)}
				</p>

				<div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(255,255,255,0.92)' }}>
					<div style={{
						width: 22, height: 22, borderRadius: 6, flexShrink: 0,
						background: 'linear-gradient(135deg, #f093fb, #f5576c)',
						display: 'flex', alignItems: 'center', justifyContent: 'center',
					}}>
						<Music2 size={11} color="#fff" />
					</div>
					<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
						{displayAudio}
					</span>
				</div>
			</div>

			{/* Right action rail */}
			<div style={{
				position: 'absolute', right: 10, bottom: 16,
				display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, zIndex: 10,
			}}>
				{[
					{ label: 'Like', Icon: ThumbsUp, count: reactions },
					{ label: 'Comment', Icon: MessageCircle, count: comments },
					{ label: 'Share', Icon: Share2, count: shares },
				].map(({ label, Icon, count }) => (
					<div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
						<button type="button" aria-label={label} style={railBtn}><Icon size={24} strokeWidth={1.8} color="#fff" /></button>
						<span style={{ fontSize: 11, fontWeight: 600, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.7)' }}>{formatCount(count)}</span>
					</div>
				))}
				<button type="button" aria-label="More" style={railBtn}><MoreHorizontal size={24} strokeWidth={1.8} color="#fff" /></button>
				{/* Spinning disc */}
				<div style={{
					width: 32, height: 32, borderRadius: '50%', border: '2px solid #fff',
					background: 'linear-gradient(135deg, #f093fb, #f5576c)',
					display: 'flex', alignItems: 'center', justifyContent: 'center',
					animation: 'fb-disc-spin 4s linear infinite',
				}}>
					<Music2 size={13} color="#fff" />
				</div>
			</div>

			{/* Progress bar */}
			<div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, background: 'rgba(255,255,255,0.2)', zIndex: 10 }}>
				<div style={{ height: '100%', width: '38%', background: '#fff' }} />
			</div>
		</div>
	);
}

/* ═══════════════════════════════════════════
   FACEBOOK STORY PREVIEW
   Clean 9:16 frame, no phone chrome
═══════════════════════════════════════════ */

export interface FacebookStoryPreviewProps {
	handle?: string;
	avatarUrl?: string | null;
	segments?: { url: string; type: 'photo' | 'video' }[] | null;
	caption?: string;
	timestamp?: string;
	autoPlay?: boolean;
	segmentMs?: number;
	storyMode?: 'media_only' | 'text_only' | 'text_overlay';
}

export function FacebookStoryPreview({
	handle = 'your_page',
	avatarUrl = null,
	segments = null,
	caption = '',
	timestamp = 'Just now',
	autoPlay = true,
	segmentMs = 5000,
	storyMode = 'media_only',
}: FacebookStoryPreviewProps) {
	const frames = segments && segments.length > 0 ? segments : [{ url: '', type: 'photo' as const }];
	const [active, setActive] = useState(0);
	const [progress, setProgress] = useState(0);
	const [muted, setMuted] = useState(true);
	const rafRef = useRef<number | null>(null);
	const startRef = useRef<number | null>(null);

	const go = useCallback((dir: number) => {
		setProgress(0);
		startRef.current = null;
		if (rafRef.current) cancelAnimationFrame(rafRef.current);
		setActive(i => {
			const next = i + dir;
			if (next < 0) return 0;
			if (next >= frames.length) return frames.length - 1;
			return next;
		});
	}, [frames.length]);

	useEffect(() => {
		if (!autoPlay || frames.length === 0) return;
		const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		if (reduce) return;
		setProgress(0);
		startRef.current = null;
		const tick = (t: number) => {
			if (startRef.current == null) startRef.current = t;
			const pct = Math.min((t - startRef.current) / segmentMs, 1);
			setProgress(pct);
			if (pct >= 1) { startRef.current = null; setActive(i => (i + 1 < frames.length ? i + 1 : i)); }
			else rafRef.current = requestAnimationFrame(tick);
		};
		rafRef.current = requestAnimationFrame(tick);
		return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
	}, [active, autoPlay, frames.length, segmentMs]);

	const currentFrame = frames[active];
	const currentSrc = currentFrame?.url || '';
	const isCurrentVideo = currentFrame?.type === 'video';

	const hasMedia = !!currentSrc;
	const hasText = caption.trim().length > 0;
	const isTextOnlyStory = !hasMedia && hasText;
	// Text overlay applies to photos; video is kept cleanly as video only (no overlay)
	const shouldShowCaptionOverlay = hasMedia && !isCurrentVideo && hasText;

	return (
		<div style={{
			position: 'relative',
			aspectRatio: '9 / 16',
			width: '100%',
			maxWidth: 300,
			margin: '0 auto',
			borderRadius: 16,
			overflow: 'hidden',
			background: '#111',
			fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
			boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
		}}>
			{isTextOnlyStory ? (
				/* ── Pure Typographic Gradient Story (No media attached, text entered) ── */
				<div style={{
					position: 'absolute', inset: 0,
					background: 'linear-gradient(160deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)',
					display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
					padding: '60px 20px 80px', textAlign: 'center',
				}}>
					{/* Ambient radial glow */}
					<div style={{
						position: 'absolute', top: '25%', right: '10%', width: 140, height: 140,
						background: 'radial-gradient(circle, rgba(59,130,246,0.35) 0%, rgba(0,0,0,0) 70%)',
						pointerEvents: 'none',
					}} />

					{/* Brand pill */}
					<div style={{
						background: '#1877F2', color: '#fff', fontSize: 10, fontWeight: 800,
						letterSpacing: 1.2, textTransform: 'uppercase', padding: '4px 12px',
						borderRadius: 20, marginBottom: 18, boxShadow: '0 4px 12px rgba(24,119,242,0.3)',
					}}>
						{handle || 'FACEBOOK STORY'}
					</div>

					{/* Text Card */}
					<div style={{
						background: 'rgba(255, 255, 255, 0.08)',
						backdropFilter: 'blur(12px)',
						border: '1px solid rgba(255, 255, 255, 0.15)',
						borderRadius: 16,
						padding: '16px 14px',
						maxWidth: '100%',
						boxShadow: '0 12px 30px rgba(0,0,0,0.3)',
					}}>
						<p style={{
							margin: 0,
							fontSize: caption.length > 200 ? 12 : caption.length > 100 ? 14 : 16,
							fontWeight: 700,
							lineHeight: 1.45,
							color: '#FFFFFF',
							whiteSpace: 'pre-line',
							wordBreak: 'break-word',
						}}>
							{caption.trim()}
						</p>
					</div>
				</div>
			) : (
				/* ── Media Story (Clean Video or Photo with optional text overlay) ── */
				<FrameMedia src={currentSrc} forceVideo={isCurrentVideo} muted={muted} />
			)}

			{/* Scrims (when media is displayed) */}
			{!isTextOnlyStory && (
				<div style={{
					position: 'absolute', inset: 0,
					background: 'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.65) 100%)',
					pointerEvents: 'none', zIndex: 5,
				}} />
			)}

			{/* Progress bars */}
			<div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', gap: 4, zIndex: 20 }}>
				{frames.map((_, i) => (
					<div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
						<div style={{
							height: '100%', borderRadius: 2, background: '#fff',
							width: i < active ? '100%' : i === active ? `${progress * 100}%` : '0%',
						}} />
					</div>
				))}
			</div>

			{/* Identity row */}
			<div style={{ position: 'absolute', top: 22, left: 12, right: 12, display: 'flex', alignItems: 'center', gap: 8, zIndex: 20 }}>
				{/* Avatar with gradient ring */}
				<div style={{ padding: 2, borderRadius: '50%', background: 'linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)', flexShrink: 0 }}>
					<Avatar url={avatarUrl} name={handle} size={30} />
				</div>
				<div style={{ flex: 1 }}>
					<div style={{ fontSize: 13, fontWeight: 700, color: '#fff', textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}>{handle}</div>
					<div style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)' }}>{timestamp}</div>
				</div>
				{/* Mute for videos */}
				{isCurrentVideo && (
					<button type="button" onClick={() => setMuted(m => !m)} style={{
						background: 'rgba(0,0,0,0.4)', border: 'none', borderRadius: '50%',
						width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
					}}>
						{muted ? <VolumeX size={12} color="#fff" /> : <Volume2 size={12} color="#fff" />}
					</button>
				)}
				<span style={{
					fontSize: 10, border: '1px solid rgba(255,255,255,0.55)', borderRadius: 99,
					padding: '2px 7px', color: '#fff', opacity: 0.85,
				}}>24h</span>
				<button type="button" aria-label="More" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
					<MoreHorizontal size={18} color="#fff" />
				</button>
			</div>

			{/* Caption lower-third (ONLY in text_overlay mode for photos) */}
			{shouldShowCaptionOverlay && (
				<div style={{ position: 'absolute', left: 12, right: 12, bottom: 64, zIndex: 20 }}>
					<div style={{
						background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(14px)',
						border: '1px solid rgba(255,255,255,0.15)', padding: '10px 13px', borderRadius: 13,
						boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
					}}>
						<p style={{ margin: 0, fontSize: 13, fontWeight: 500, lineHeight: 1.45, color: '#fff', whiteSpace: 'pre-line' }}>
							{caption}
						</p>
					</div>
				</div>
			)}

			{/* Tap navigation zones */}
			<button type="button" aria-label="Previous" onClick={() => go(-1)}
				style={{ position: 'absolute', top: 52, bottom: 78, left: 0, width: '30%', background: 'transparent', border: 'none', cursor: 'pointer', zIndex: 15 }} />
			<button type="button" aria-label="Next" onClick={() => go(1)}
				style={{ position: 'absolute', top: 52, bottom: 78, right: 0, width: '30%', background: 'transparent', border: 'none', cursor: 'pointer', zIndex: 15 }} />

			{/* Reply bar */}
			<div style={{ position: 'absolute', left: 10, right: 10, bottom: 12, display: 'flex', alignItems: 'center', gap: 8, zIndex: 20 }}>
				<div style={{
					flex: 1, border: '1.5px solid rgba(255,255,255,0.6)', borderRadius: 25,
					padding: '8px 13px', fontSize: 12, color: 'rgba(255,255,255,0.7)', background: 'rgba(0,0,0,0.2)',
					display: 'flex', alignItems: 'center', gap: 7,
				}}>
					<Avatar url={avatarUrl} name={handle} size={18} />
					<span>Reply to {handle}…</span>
				</div>
				<button type="button" aria-label="Like" style={railBtn}><Heart size={20} color="#fff" strokeWidth={1.8} /></button>
				<button type="button" aria-label="Send" style={railBtn}><Send size={18} color="#fff" strokeWidth={1.8} /></button>
			</div>
		</div>
	);
}

/* ─────────────────────────────────────────────
   Shared styles
───────────────────────────────────────────── */

const railBtn: React.CSSProperties = {
	background: 'none', border: 'none', cursor: 'pointer', padding: 0,
	display: 'flex', alignItems: 'center', justifyContent: 'center',
	filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))',
};

/* Spinning disc animation */
if (typeof document !== 'undefined') {
	const id = 'fb-preview-keyframes';
	if (!document.getElementById(id)) {
		const s = document.createElement('style');
		s.id = id;
		s.textContent = `@keyframes fb-disc-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
		document.head.appendChild(s);
	}
}

export default function FacebookPreviewsDemo() {
	return (
		<div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', padding: 32, justifyContent: 'center', background: '#e9ebee', minHeight: '100vh' }}>
			<div style={{ width: 300 }}>
				<h3 style={{ font: '600 13px system-ui', marginBottom: 12 }}>Reel preview</h3>
				<FacebookReelPreview caption="Behind the scenes 🎬 #brand #content" />
			</div>
			<div style={{ width: 300 }}>
				<h3 style={{ font: '600 13px system-ui', marginBottom: 12 }}>Story preview</h3>
				<FacebookStoryPreview caption="New collection drops tomorrow 🔥" />
			</div>
		</div>
	);
}
