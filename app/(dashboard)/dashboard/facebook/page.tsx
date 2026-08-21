'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
	Facebook,
	Upload,
	CheckCircle,
	AlertTriangle,
	Sparkles,
	RefreshCw,
	ExternalLink,
	BarChart3,
	Image as ImageIcon,
	Video,
	BookOpen,
	Plus,
	X,
	Check,
	Clock,
	AlertCircle,
	Download,
	Wand2,
	Play,
	Zap,
	Trash2,
	Layers,
	Eye,
	Globe,
	Lock,
	ShieldCheck,
	FileVideo,
	Star,
	ChevronLeft,
	ChevronRight,
	ChevronDown,
	FileText,
	Send,
	MessageSquare,
	ThumbsUp,
	Share2,
	Calendar,
	Type,
} from 'lucide-react';
import { FacebookReelPreview, FacebookStoryPreview } from '@/components/facebook/FacebookPreviews';
import { useDropzone } from 'react-dropzone';
import { notifyAccountsChanged } from '@/lib/hooks/useSocialAccounts';

interface FacebookAccount {
	accountId: string;
	accountName: string;
	connected: boolean;
	avatarUrl?: string;
}

interface PublishHistoryItem {
	id: string;
	caption: string;
	format: string;
	status: string;
	scheduledAt?: string;
	url?: string;
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
	useEffect(() => {
		const t = setTimeout(onClose, 5000);
		return () => clearTimeout(t);
	}, [onClose]);

	const isError = message.toLowerCase().includes('error') || message.toLowerCase().includes('failed') || message.toLowerCase().includes('unable') || message.toLowerCase().includes('denied');
	return (
		<div className={`fixed bottom-5 right-5 z-[99999] flex items-center space-x-3 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-semibold border animate-slide-up backdrop-blur-xl ${
			isError
				? 'bg-red-50 text-red-700 border-red-200 shadow-red-100'
				: 'bg-white text-slate-800 border-slate-200 shadow-slate-100'
		}`}>
			{isError ? <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" /> : <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" />}
			<span>{message}</span>
			<button onClick={onClose} className="ml-2 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
		</div>
	);
}

const getPublishOptionLabel = (option: string) => {
	switch (option) {
		case 'prioritize': return 'Prioritize';
		case 'next_available': return 'Next Available';
		case 'now': return 'Publish Now';
		default: return 'Custom';
	}
};

async function renderStoryImageWithTextOverlay(
	imageUrlOrFile: string | File,
	captionText: string,
	brandName?: string
): Promise<Blob> {
	return new Promise((resolve, reject) => {
		if (typeof window === 'undefined') {
			return resolve(new Blob());
		}
		const img = new window.Image();
		img.crossOrigin = 'anonymous';
		
		img.onload = () => {
			const canvas = document.createElement('canvas');
			const width = 1080;
			const height = 1920; // Standard 9:16 vertical Story dimensions
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d');
			if (!ctx) return reject(new Error('Canvas context not available'));

			// 1. Draw base image cover
			const scale = Math.max(width / img.width, height / img.height);
			const x = (width / 2) - (img.width / 2) * scale;
			const y = (height / 2) - (img.height / 2) * scale;
			ctx.drawImage(img, x, y, img.width * scale, img.height * scale);

			if (captionText && captionText.trim()) {
				// 2. Draw gradient scrim for legibility
				const scrim = ctx.createLinearGradient(0, height * 0.45, 0, height);
				scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
				scrim.addColorStop(0.5, 'rgba(0, 0, 0, 0.65)');
				scrim.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
				ctx.fillStyle = scrim;
				ctx.fillRect(0, height * 0.45, width, height * 0.55);

				// 3. Dynamic font scaling & word wrapping to fit 100% of text
				const padding = 60;
				const boxWidth = width - (padding * 2);
				const maxTextWidth = boxWidth - 48;
				const textLen = captionText.trim().length;

				// Scale font size dynamically based on length
				const fontSize = textLen > 300 ? 22 : textLen > 150 ? 28 : 34;
				const lineHeight = Math.round(fontSize * 1.35);

				ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
				const words = captionText.trim().split(/\s+/);
				let line = '';
				const lines: string[] = [];

				for (let n = 0; n < words.length; n++) {
					const testLine = line + words[n] + ' ';
					const metrics = ctx.measureText(testLine);
					if (metrics.width > maxTextWidth && n > 0) {
						lines.push(line.trim());
						line = words[n] + ' ';
					} else {
						line = testLine;
					}
				}
				lines.push(line.trim());

				// Cap lines to max 7 lines for clean vertical fit
				const displayLines = lines.slice(0, 7);
				const textBlockHeight = displayLines.length * lineHeight;
				const startY = height - 160 - textBlockHeight;

				// Draw background glass card for text
				ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
				ctx.beginPath();
				ctx.roundRect(padding, startY - 20, boxWidth, textBlockHeight + 40, 20);
				ctx.fill();

				// Top brand pill badge
				if (brandName) {
					ctx.fillStyle = '#1877F2'; // Facebook blue
					ctx.beginPath();
					ctx.roundRect(padding + 20, startY - 56, 230, 36, 18);
					ctx.fill();

					ctx.font = 'bold 18px system-ui, sans-serif';
					ctx.fillStyle = '#FFFFFF';
					ctx.fillText(brandName.toUpperCase(), padding + 36, startY - 32);
				}

				// Draw text lines
				ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
				ctx.fillStyle = '#FFFFFF';
				displayLines.forEach((l, idx) => {
					ctx.fillText(l, padding + 20, startY + (idx + 1) * lineHeight - 8);
				});
			}

			canvas.toBlob((blob) => {
				if (blob) resolve(blob);
				else reject(new Error('Canvas blob generation failed'));
			}, 'image/png');
		};

		img.onerror = (err) => reject(err);

		if (typeof imageUrlOrFile === 'string') {
			img.src = imageUrlOrFile;
		} else {
			img.src = URL.createObjectURL(imageUrlOrFile);
		}
	});
}

async function renderTextStoryCanvas(captionText: string, brandName?: string): Promise<Blob> {
	return new Promise((resolve, reject) => {
		if (typeof window === 'undefined') return resolve(new Blob());
		const canvas = document.createElement('canvas');
		const width = 1080;
		const height = 1920;
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d');
		if (!ctx) return reject(new Error('Canvas context not available'));

		// 1. Draw rich modern gradient background
		const bg = ctx.createLinearGradient(0, 0, width, height);
		bg.addColorStop(0, '#0F172A');   // Deep slate
		bg.addColorStop(0.5, '#1E1B4B'); // Indigo
		bg.addColorStop(1, '#312E81');   // Rich blue-indigo
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, width, height);

		// Ambient decorative glow
		const radGlow = ctx.createRadialGradient(width * 0.7, height * 0.25, 40, width * 0.7, height * 0.25, 500);
		radGlow.addColorStop(0, 'rgba(59, 130, 246, 0.4)');
		radGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
		ctx.fillStyle = radGlow;
		ctx.fillRect(0, 0, width, height);

		const padding = 80;
		const maxTextWidth = width - (padding * 2);
		const textLen = captionText.trim().length;

		// Dynamic font size
		const fontSize = textLen > 300 ? 32 : textLen > 150 ? 40 : 50;
		const lineHeight = Math.round(fontSize * 1.4);

		ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
		const words = captionText.trim().split(/\s+/);
		let line = '';
		const lines: string[] = [];

		for (let n = 0; n < words.length; n++) {
			const testLine = line + words[n] + ' ';
			const metrics = ctx.measureText(testLine);
			if (metrics.width > maxTextWidth && n > 0) {
				lines.push(line.trim());
				line = words[n] + ' ';
			} else {
				line = testLine;
			}
		}
		lines.push(line.trim());

		const totalTextHeight = lines.length * lineHeight;
		const startY = (height / 2) - (totalTextHeight / 2) + 20;

		// Decorative brand pill badge at top
		if (brandName) {
			ctx.fillStyle = '#1877F2';
			ctx.beginPath();
			ctx.roundRect(padding, 220, 260, 52, 26);
			ctx.fill();

			ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
			ctx.fillStyle = '#FFFFFF';
			ctx.fillText(brandName.toUpperCase(), padding + 28, 254);
		}

		// Text card container
		ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
		ctx.beginPath();
		ctx.roundRect(padding - 20, startY - 40, maxTextWidth + 40, totalTextHeight + 60, 24);
		ctx.fill();

		// Draw text lines
		ctx.fillStyle = '#FFFFFF';
		ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
		lines.forEach((l, idx) => {
			ctx.fillText(l, padding, startY + (idx * lineHeight));
		});

		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(new Error('Canvas text story blob generation failed'));
		}, 'image/png');
	});
}

export default function FacebookStudioPage() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const [connectedAccount, setConnectedAccount] = useState<FacebookAccount | null>(null);
	const [isConnecting, setIsConnecting] = useState(false);
	const [notification, setNotification] = useState<string | null>(null);
	const [isLoadingHistory, setIsLoadingHistory] = useState(true);
	const [isLoadingAccount, setIsLoadingAccount] = useState(true);

	// Media format (POST = standard post/carousel, REEL = video reel, STORY = image story, LINK = destination link)
	const [mediaType, setMediaType] = useState<'POST' | 'REEL' | 'STORY' | 'LINK'>('POST');

	// Media Input Modes: 'upload' (Direct computer upload) | 'ai' (AI generated)
	const [uploadMode, setUploadMode] = useState<'upload' | 'ai'>('upload');

	// Caption & hashtags
	const [caption, setCaption] = useState('');
	const [hashtags, setHashtags] = useState<string[]>(['marketing', 'business', 'community']);
	const [suggestedHashtags, setSuggestedHashtags] = useState<string[]>([]);
	const [hashtagInput, setHashtagInput] = useState('');

	// Destination Link fields
	const [destinationUrl, setDestinationUrl] = useState('');
	const [ogTitle, setOgTitle] = useState('');
	const [ogDesc, setOgDesc] = useState('');
	const [ogThumbnailUrl, setOgThumbnailUrl] = useState('');
	const [isFetchingOg, setIsFetchingOg] = useState(false);

	// Toggle to include Brand Profile guidelines in AI Generation
	const [includeBrandProfile, setIncludeBrandProfile] = useState(true);

	// Desktop Notification Permission
	const [notifyOnComplete, setNotifyOnComplete] = useState(false);
	const notifyRef = useRef(notifyOnComplete);
	useEffect(() => {
		notifyRef.current = notifyOnComplete;
	}, [notifyOnComplete]);

	// Publishing & progress states
	const [isPublishing, setIsPublishing] = useState(false);
	const [uploadProgress, setUploadProgress] = useState(0);
	const [publishedPostUrl, setPublishedPostUrl] = useState<string | null>(null);

	// AI Generation states (Image/Video/Carousel)
	const [aiPrompt, setAiPrompt] = useState('');
	const [isBoosting, setIsBoosting] = useState(false);
	const [isGeneratingImage, setIsGeneratingImage] = useState(false);
	const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
	const [isGeneratingCarousel, setIsGeneratingCarousel] = useState(false);
	const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
	const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
	const [carouselSlides, setCarouselSlides] = useState<{ imageUrl: string }[]>([]);
	const [activeSlideIdx, setActiveSlideIdx] = useState(0);

	// Manual media URL
	const [manualMediaUrl, setManualMediaUrl] = useState('');

	// Local uploaded files
	const [uploadedImages, setUploadedImages] = useState<{ file: File; url: string; name: string }[]>([]);
	const [uploadedVideo, setUploadedVideo] = useState<{ file: File; url: string; name: string } | null>(null);

	// Multi-slide Story state
	const [storySlides, setStorySlides] = useState<{ url: string; type: 'photo' | 'video'; name: string; file?: File }[]>([]);
	const [activeStorySlide, setActiveStorySlide] = useState(0);

	// History
	const [history, setHistory] = useState<PublishHistoryItem[]>([]);
	const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);

	// Custom schedule picker states
	const [schedOption, setSchedOption] = useState<'next_available' | 'prioritize' | 'now' | 'custom'>('next_available');
	const [isSchedMenuOpen, setIsSchedMenuOpen] = useState(false);
	const [schedMenuSubView, setSchedMenuSubView] = useState<'options' | 'calendar'>('options');
	const [calMonth, setCalMonth] = useState<number>(() => new Date().getMonth());
	const [calYear, setCalYear] = useState<number>(() => new Date().getFullYear());
	const [selectedDate, setSelectedDate] = useState<Date>(() => {
		const tomorrow = new Date();
		tomorrow.setDate(tomorrow.getDate() + 1);
		tomorrow.setHours(9, 0, 0, 0);
		return tomorrow;
	});
	const [timeHours, setTimeHours] = useState<string>('09');
	const [timeMinutes, setTimeMinutes] = useState<string>('00');
	const [customSchedDate, setCustomSchedDate] = useState<string | null>(null);

	const schedMenuRef = useRef<HTMLDivElement>(null);

	const showToast = (msg: string) => {
		setNotification(msg);
	};

	// Dropzone configs
	const onDrop = useCallback((acceptedFiles: File[]) => {
		if (acceptedFiles.length === 0) return;

		if (mediaType === 'REEL') {
			const file = acceptedFiles[0];
			if (!file.type.startsWith('video/')) {
				showToast('Please upload a video file for Reels.');
				return;
			}
			const url = URL.createObjectURL(file);
			setUploadedVideo({ file, url, name: file.name });
			setUploadedImages([]);
			showToast(`🎬 Attached video: ${file.name}`);
		} else if (mediaType === 'STORY') {
			// Multi-slide Story: accept photos + videos, append to storySlides
			const newSlides = acceptedFiles
				.filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'))
				.map(f => ({
					url: URL.createObjectURL(f),
					type: (f.type.startsWith('video/') ? 'video' : 'photo') as 'photo' | 'video',
					name: f.name,
					file: f,
				}));
			if (newSlides.length === 0) {
				showToast('Please upload image or video files for Story slides.');
				return;
			}
			setStorySlides(prev => [...prev, ...newSlides]);
			showToast(`✅ Added ${newSlides.length} story slide(s). Total: ${storySlides.length + newSlides.length}`);
		} else {
			// POST
			const imageFiles = acceptedFiles.filter(f => f.type.startsWith('image/'));
			if (imageFiles.length === 0) {
				showToast('Please upload image files.');
				return;
			}
			const newImages = imageFiles.map(file => ({
				file,
				url: URL.createObjectURL(file),
				name: file.name
			}));
			setUploadedImages(prev => [...prev, ...newImages]);
			setUploadedVideo(null);
			showToast(`📸 Attached ${imageFiles.length} image(s)`);
		}
	}, [mediaType, storySlides.length]);

	const { getRootProps, getInputProps, isDragActive } = useDropzone({
		onDrop,
		accept: mediaType === 'REEL'
			? { 'video/*': ['.mp4', '.mov', '.webm', '.mkv', '.avi'] }
			: mediaType === 'STORY'
				? { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'], 'video/*': ['.mp4', '.mov', '.webm'] }
				: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'] },
		multiple: mediaType === 'POST' || mediaType === 'STORY',
	});

	const removeUploadedImage = (idx: number) => {
		setUploadedImages(prev => {
			const copy = [...prev];
			URL.revokeObjectURL(copy[idx].url);
			copy.splice(idx, 1);
			return copy;
		});
	};

	// Connect / Disconnect
	const handleConnect = async () => {
		setIsConnecting(true);
		try {
			const res = await fetch('/api/social/connect', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ platform: 'facebook', returnTo: window.location.pathname }),
			});
			const data = await res.json();
			if (res.ok && data.url) {
				if (data.demo) {
					// Demo mode: credentials not configured correctly, connect with mock account
					setConnectedAccount({ accountId: 'fb_demo_page_id', accountName: 'Facebook Demo Page', connected: true });
					notifyAccountsChanged();
					showToast('Connected in Demo Mode.');
				} else {
					router.push(data.url);
				}
			} else {
				showToast(data.error || 'Failed to initiate Facebook login.');
			}
		} catch {
			showToast('Failed to connect Facebook account.');
		} finally {
			setIsConnecting(false);
		}
	};

	const handleDisconnect = async () => {
		try {
			const res = await fetch('/api/social/disconnect', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ platform: 'facebook' }),
			});
			if (res.ok) {
				setConnectedAccount(null);
				notifyAccountsChanged();
				showToast('Disconnected Facebook account.');
			}
		} catch {
			showToast('Failed to disconnect.');
		}
	};

	// Close schedule menu on click outside
	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (schedMenuRef.current && !schedMenuRef.current.contains(event.target as Node)) {
				setIsSchedMenuOpen(false);
			}
		};
		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	}, []);

	// Sync subview when closing
	useEffect(() => {
		if (!isSchedMenuOpen) setSchedMenuSubView('options');
	}, [isSchedMenuOpen]);

	// Load account and history
	useEffect(() => {
		async function fetchAccount() {
			try {
				const res = await fetch('/api/social/accounts');
				if (res.ok) {
					const data = await res.json();
					const fb = (data.accounts || []).find((a: any) => a.platform === 'facebook' && a.connected);
					if (fb) setConnectedAccount({ accountId: fb.accountId, accountName: fb.accountName, connected: true });
				}
			} catch {} finally {
				setIsLoadingAccount(false);
			}
		}
		async function fetchHistory() {
			try {
				const res = await fetch('/api/social/schedule');
				if (res.ok) {
					const data = await res.json();
					const fbHistory = (data.posts || [])
						.filter((p: any) => p.platform === 'facebook')
						.sort((a: any, b: any) => new Date(b.scheduledAt || b.createdAt || 0).getTime() - new Date(a.scheduledAt || a.createdAt || 0).getTime());
					setHistory(fbHistory.map((p: any) => ({
						id: p.id || p._id,
						caption: p.caption || (p.format === 'story' ? 'Facebook Story' : p.format === 'link' ? 'Link Card Share' : p.format === 'reel' ? 'Facebook Reel' : 'Facebook Post'),
						format: p.format === 'reel' ? 'Reel' : p.format === 'story' ? 'Story' : p.format === 'link' ? 'Link' : 'Post',
						status: p.status,
						scheduledAt: p.scheduledAt ? new Date(p.scheduledAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : undefined,
						url: p.postUrl || p.url || undefined
					})));
				}
			} catch {} finally {
				setIsLoadingHistory(false);
			}
		}
		fetchAccount();
		fetchHistory();
	}, []);

	// Handle OAuth redirect feedback from URL params (success/error)
	useEffect(() => {
		const connected = searchParams.get('connected');
		const socialError = searchParams.get('social_error');
		if (connected === 'facebook') {
			notifyAccountsChanged();
			showToast('✅ Facebook page connected successfully!');
		} else if (socialError) {
			// Show the specific error so user knows what went wrong
			if (socialError.includes('client secret') || socialError.includes('Error validating')) {
				showToast('❌ Facebook app secret is invalid. Please update FACEBOOK_CLIENT_SECRET in .env.local');
			} else {
				showToast(`❌ ${decodeURIComponent(socialError)}`);
			}
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Notification Permission Toggle
	const handleNotifyToggle = async (checked: boolean) => {
		setNotifyOnComplete(checked);
		if (checked && 'Notification' in window) {
			const permission = await Notification.requestPermission();
			if (permission !== 'granted') {
				setNotifyOnComplete(false);
				showToast('Desktop notification permission denied.');
			} else {
				showToast('You will be notified once the Facebook post goes live!');
			}
		}
	};

	// ── Smart Hashtag Generator from Topic ──
	const generateSmartHashtags = (topicText: string) => {
		if (!topicText || !topicText.trim()) return [];
		const cleaned = topicText
			.replace(/[^\w\s]/gi, '')
			.split(/\s+/)
			.filter(w => w.length > 2 && !['and', 'the', 'for', 'with', 'about', 'this', 'that', 'from', 'your', 'our', 'post'].includes(w.toLowerCase()));
		
		const generated: string[] = [];
		cleaned.forEach(word => {
			const capitalized = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
			generated.push(capitalized);
		});
		if (cleaned.length >= 2) {
			generated.push(cleaned.slice(0, 2).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(''));
		}
		const genericContext: Record<string, string[]> = {
			tech: ['TechTrends', 'Innovation', 'DigitalTransformation', 'FutureOfTech'],
			marketing: ['DigitalMarketing', 'GrowthHacking', 'ContentStrategy', 'BrandBuilding'],
			fitness: ['FitnessMotivation', 'HealthyLiving', 'GymLife', 'WellnessJourney'],
			business: ['BusinessGrowth', 'Entrepreneurship', 'Leadership', 'StartupLife'],
			design: ['CreativeDesign', 'VisualAesthetics', 'DesignInspiration', 'UIUX'],
			sale: ['SpecialOffer', 'Discounts', 'ShopNow', 'BestDeals'],
		};
		const lowerTopic = topicText.toLowerCase();
		Object.entries(genericContext).forEach(([key, tags]) => {
			if (lowerTopic.includes(key)) {
				generated.push(...tags);
			}
		});
		generated.push('Trending', 'ViralPost', 'FacebookPage');
		return Array.from(new Set(generated)).slice(0, 10);
	};

	// ── AI Copywriter Caption ──
	const handleAiCaption = async (explicitPrompt?: string) => {
		const promptToUse = explicitPrompt || aiPrompt.trim() || caption.trim();
		if (!promptToUse) { showToast('Please enter post topic prompt.'); return; }
		setIsBoosting(true);
		try {
			const res = await fetch('/api/generate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ topic: promptToUse, prompt: promptToUse, platform: 'facebook', includeBrand: includeBrandProfile }),
			});
			const data = await res.json();
			const generatedText = data.caption || data.generatedText || (data.variations && data.variations[0]);
			if (res.ok && generatedText) {
				const foundTags: string[] = [];
				const lines = generatedText.split('\n');
				lines.forEach((l: string) => {
					const matches = l.match(/#([a-zA-Z0-9_]+)/g);
					if (matches) {
						matches.forEach((m: string) => foundTags.push(m.replace('#', '')));
					}
				});
				const topicTags = generateSmartHashtags(promptToUse);
				const allSuggested = Array.from(new Set([...foundTags, ...topicTags, ...(data.hashtags || [])]));
				setSuggestedHashtags(allSuggested);
				setCaption(generatedText);
				if (allSuggested.length > 0) {
					setHashtags(allSuggested.slice(0, 8));
				}
				showToast('✨ Caption and smart hashtags generated!');
			} else {
				showToast(data.error || 'Failed to generate caption.');
			}
		} catch (e) { showToast('Network error. Try again.'); }
		finally { setIsBoosting(false); }
	};

	// ── AI Image Generation ──
	const handleGenerateImage = async () => {
		if (!aiPrompt.trim()) { showToast('Enter a topic/prompt first.'); return; }
		setIsGeneratingImage(true);
		setGeneratedImageUrl(null);
		try {
			const res = await fetch('/api/generate-image', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ prompt: aiPrompt, width: 1080, height: mediaType === 'STORY' ? 1920 : 1080 }),
			});
			const data = await res.json();
			if (data.imageUrl) {
				setGeneratedImageUrl(data.imageUrl);
				if (mediaType === 'STORY') {
					setStorySlides(prev => [...prev, { url: data.imageUrl, type: 'photo', name: `AI Image Slide ${prev.length + 1}` }]);
				}
				showToast('✨ Image generated!');
				// If caption is currently empty, also auto-generate a matching caption
				if (!caption.trim()) {
					handleAiCaption(aiPrompt);
				}
			}
			else showToast(data.error || 'Image generation failed.');
		} catch { showToast('Image generation failed.'); }
		finally { setIsGeneratingImage(false); }
	};

	// ── AI Video Generation (Fal.ai) ──
	const handleGenerateVideo = async () => {
		if (!aiPrompt.trim()) { showToast('Enter a topic/prompt first.'); return; }
		setIsGeneratingVideo(true);
		setGeneratedVideoUrl(null);
		showToast('🎬 Requesting AI video generation...');
		try {
			const res = await fetch('/api/generate-video', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ prompt: aiPrompt }),
			});
			const data = await res.json();
			if (res.ok && data.videoUrl) {
				setGeneratedVideoUrl(data.videoUrl);
				if (mediaType === 'STORY') {
					setStorySlides(prev => [...prev, { url: data.videoUrl, type: 'video', name: `AI Video Slide ${prev.length + 1}` }]);
				}
				showToast('🎬 Video generated successfully!');
			} else {
				const errMsg = data.error || 'Video generation failed.';
				if (errMsg.includes('Exhausted balance') || errMsg.includes('locked')) {
					showToast('❌ Fal.ai balance exhausted. Please top up Fal.ai account or attach a video file.');
				} else {
					showToast(`❌ ${errMsg}`);
				}
			}
		} catch { showToast('Network error during video generation.'); }
		finally { setIsGeneratingVideo(false); }
	};

	// ── AI Carousel Slides Generation ──
	const handleGenerateCarousel = async () => {
		if (!aiPrompt.trim()) { showToast('Enter a topic/prompt first.'); return; }
		setIsGeneratingCarousel(true);
		setCarouselSlides([]);
		showToast('✨ Generating 3 AI carousel slides...');
		try {
			const promises = [1, 2, 3].map((num) => 
				fetch('/api/generate-image', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ prompt: `${aiPrompt} - slide page ${num} infographic style, clean modern graphics`, width: 1080, height: 1350 }),
				}).then(r => r.json())
			);
			
			const results = await Promise.all(promises);
			const slidesArr = results.filter(r => r.imageUrl).map(r => ({ imageUrl: r.imageUrl }));
			if (slidesArr.length > 0) {
				setCarouselSlides(slidesArr);
				setActiveSlideIdx(0);
				showToast(`✨ Generated ${slidesArr.length} slides!`);
			} else {
				showToast('Carousel generation failed.');
			}
		} catch { showToast('Carousel generation failed.'); }
		finally { setIsGeneratingCarousel(false); }
	};

	// ── Hashtag helpers ──
	const addHashtag = () => {
		const trimmed = hashtagInput.replace(/^#/, '').trim();
		if (trimmed && !hashtags.includes(trimmed)) {
			setHashtags(prev => [...prev, trimmed]);
			// Also add to caption
			const formattedTag = `#${trimmed}`;
			if (!caption.includes(formattedTag)) {
				setCaption(prev => (prev.trim() ? `${prev.trim()} ${formattedTag}` : formattedTag));
			}
		}
		setHashtagInput('');
	};
	const removeHashtag = (tag: string) => {
		setHashtags(prev => prev.filter(t => t !== tag));
		const formattedTag = `#${tag}`;
		if (caption.includes(formattedTag)) {
			const regex = new RegExp(`\\s*${formattedTag}\\b`, 'gi');
			setCaption(prev => prev.replace(regex, '').trim());
		}
	};

	const toggleAddHashtagToCaption = (tag: string) => {
		const cleanTag = tag.replace(/^#/, '').trim();
		const formattedTag = `#${cleanTag}`;

		if (caption.includes(formattedTag)) {
			// Remove from caption
			const regex = new RegExp(`\\s*${formattedTag}\\b`, 'gi');
			setCaption(prev => prev.replace(regex, '').trim());
			showToast(`Removed ${formattedTag} from caption`);
		} else {
			// Append to caption text cleanly
			setCaption(prev => (prev.trim() ? `${prev.trim()} ${formattedTag}` : formattedTag));
			showToast(`✨ Added ${formattedTag} to caption!`);
		}
	};

	// Automatically generate and update hashtags below textarea as user types a topic prompt
	useEffect(() => {
		const trimmed = aiPrompt.trim();
		if (trimmed.length >= 3) {
			const tags = generateSmartHashtags(trimmed);
			setHashtags(prev => {
				// Keep any existing custom tags that are in caption, and merge generated ones
				const activeCaptionTags = prev.filter(t => caption.includes(`#${t}`));
				return Array.from(new Set([...activeCaptionTags, ...tags]));
			});
		}
	}, [aiPrompt]);

	// ── Fetch Link OG Metadata ──
	const handleFetchLinkOg = async (overrideUrl?: string) => {
		let targetUrl = (overrideUrl || destinationUrl).trim();
		if (!targetUrl) return;
		if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
			targetUrl = `https://${targetUrl}`;
			setDestinationUrl(targetUrl);
		}
		setIsFetchingOg(true);
		try {
			const res = await fetch(`/api/og-metadata?url=${encodeURIComponent(targetUrl)}`);
			if (res.ok) {
				const data = await res.json();
				if (data.title) setOgTitle(data.title);
				if (data.description) setOgDesc(data.description);
				if (data.image) setOgThumbnailUrl(data.image);
				if (data.title || data.description || data.image) {
					showToast('🌐 Link details resolved automatically!');
				}
			}
		} catch (err) {
			console.warn('OG fetch error:', err);
		} finally {
			setIsFetchingOg(false);
		}
	};

	// ── Publish / Schedule Post ──
	const handlePublishPost = async (overrideDate?: string) => {
		if (!connectedAccount) { showToast('Connect a Facebook Page first.'); return; }
		if (mediaType === 'STORY') {
			const hasStoryMedia = storySlides.length > 0 || !!generatedImageUrl || !!generatedVideoUrl || !!manualMediaUrl || uploadedImages.length > 0 || !!uploadedVideo;
			if (!hasStoryMedia && !caption.trim()) {
				showToast('Please enter text for your story or add a photo/video.');
				return;
			}
		} else {
			if (!caption.trim()) { showToast('Caption is required.'); return; }
		}

		setIsPublishing(true);
		setUploadProgress(0);
		setPublishedPostUrl(null);

		// Animate upload progress bar for premium experience
		const progressInterval = setInterval(() => {
			setUploadProgress(prev => {
				if (prev >= 90) { clearInterval(progressInterval); return 90; }
				return prev + Math.floor(Math.random() * 15) + 5;
			});
		}, 250);

		try {
			const activeOption = overrideDate ? 'custom' : schedOption;
			const fullCaption = caption + (hashtags.length > 0 ? '\n\n' + hashtags.map(t => `#${t}`).join(' ') : '');

			// ── MULTI-SLIDE STORY: publish each slide as a separate story call ──
			if (mediaType === 'STORY' && storySlides.length > 0) {
				showToast(`📤 Publishing ${storySlides.length} story slide(s)...`);
				let successCount = 0;
				for (let i = 0; i < storySlides.length; i++) {
					const slide = storySlides[i];
					setUploadProgress(Math.round(((i) / storySlides.length) * 90));
					showToast(`📤 Uploading slide ${i + 1} of ${storySlides.length}...`);

					// Upload file if local or burn text overlay
					let slideUrl = slide.url;
					if (slide.type === 'photo' && fullCaption.trim()) {
						try {
							const brandName = connectedAccount?.accountName || 'Facebook Story';
							const burnedBlob = await renderStoryImageWithTextOverlay(slide.file || slide.url, fullCaption, brandName);
							const fd = new FormData();
							fd.append('files', new File([burnedBlob], `story-slide-${i + 1}.png`, { type: 'image/png' }));
							const up = await fetch('/api/upload', { method: 'POST', body: fd });
							if (up.ok) {
								const upData = await up.json();
								if (upData.urls?.[0]) slideUrl = upData.urls[0];
							}
						} catch (overlayErr) {
							console.warn('Text overlay burn warning:', overlayErr);
						}
					} else if (slide.file) {
						const fd = new FormData();
						fd.append('files', slide.file);
						const up = await fetch('/api/upload', { method: 'POST', body: fd });
						if (up.ok) {
							const upData = await up.json();
							if (upData.urls?.[0]) slideUrl = upData.urls[0];
						}
					}

					// Build per-slide payload
					const slidePayload: any = {
						platform: 'facebook',
						caption: '',
						contentFormat: 'story',
					};
					if (slide.type === 'video') {
						slidePayload.videoUrl = slideUrl;
					} else {
						slidePayload.imageUrl = slideUrl;
					}

					let endpoint = '/api/social/publish';
					if (activeOption !== 'now') {
						endpoint = '/api/social/schedule';
						Object.assign(slidePayload, {
							format: 'story',
							publishOption: activeOption,
							customDate: activeOption === 'custom' ? (overrideDate || customSchedDate) : undefined,
						});
					}

					const res = await fetch(endpoint, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify(slidePayload),
					});
					const data = await res.json();
					if (res.ok && data.ok) successCount++;
				}

				clearInterval(progressInterval);
				setUploadProgress(100);
				showToast(`🎉 Published ${successCount}/${storySlides.length} story slides!`);
				setStorySlides([]);
				setActiveStorySlide(0);
				setCaption('');
				setIsPublishing(false);
				return;
			}

			// ── All other formats: single-payload publish ──
			let localFilesToUpload: File[] = [];
			if (uploadedVideo) {
				localFilesToUpload = [uploadedVideo.file];
			} else if (mediaType === 'POST' || mediaType === 'STORY') {
				if (uploadMode !== 'ai') {
					localFilesToUpload = uploadedImages.map(img => img.file);
				}
			}

			// Phase 1: Upload local files to server /api/upload
			let uploadedUrls: string[] = [];
			if (localFilesToUpload.length > 0) {
				setUploadProgress(20);
				const formData = new FormData();
				localFilesToUpload.forEach(file => formData.append('files', file));
				const uploadRes = await fetch('/api/upload', {
					method: 'POST',
					body: formData
				});
				if (!uploadRes.ok) {
					const errBody = await uploadRes.json().catch(() => ({}));
					throw new Error(errBody.error || 'Failed to upload local media to server.');
				}
				const uploadData = await uploadRes.json();
				uploadedUrls = uploadData.urls || [];
				setUploadProgress(60);
			}

			// Phase 2: Gather payloads depending on format
			let payload: any = {
				platform: 'facebook',
				caption: fullCaption,
			};

			const vUrl = (uploadedVideo && uploadedUrls[0]) || generatedVideoUrl || (manualMediaUrl && (manualMediaUrl.includes('.mp4') || manualMediaUrl.includes('.mov') || manualMediaUrl.includes('.webm')) ? manualMediaUrl : '');

			if (mediaType === 'REEL') {
				if (!vUrl) { showToast('Please upload or generate a video first.'); return; }
				payload.videoUrl = vUrl;
				payload.contentFormat = 'reel';
			} else if (mediaType === 'STORY') {
				let singleUrl = (uploadedUrls && uploadedUrls[0]) || generatedImageUrl || generatedVideoUrl || manualMediaUrl;
				const isVid = (generatedVideoUrl || (manualMediaUrl && (manualMediaUrl.includes('.mp4') || manualMediaUrl.includes('.mov') || manualMediaUrl.includes('.webm'))) || (uploadedVideo && uploadedUrls[0]));

				// 1. Text-Only Story: User entered text with no media attached
				if (!singleUrl && fullCaption.trim()) {
					try {
						const brandName = connectedAccount?.accountName || 'Facebook Story';
						const textBlob = await renderTextStoryCanvas(fullCaption, brandName);
						const fd = new FormData();
						fd.append('files', new File([textBlob], `story-text-${Date.now()}.png`, { type: 'image/png' }));
						const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
						if (upRes.ok) {
							const upData = await upRes.json();
							if (upData.urls?.[0]) singleUrl = upData.urls[0];
						}
					} catch (textErr) {
						console.warn('Text-only Story rendering failed:', textErr);
					}
					payload.imageUrl = singleUrl;
				} else if (singleUrl) {
					if (isVid) {
						// Video is kept cleanly as video only (no text overlay burned on video)
						payload.videoUrl = singleUrl;
					} else if (fullCaption.trim()) {
						// Photo with text: auto-burn sleek text overlay
						try {
							const brandName = connectedAccount?.accountName || 'Facebook Story';
							const burnedBlob = await renderStoryImageWithTextOverlay(singleUrl, fullCaption, brandName);
							const fd = new FormData();
							fd.append('files', new File([burnedBlob], `story-overlay-${Date.now()}.png`, { type: 'image/png' }));
							const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
							if (upRes.ok) {
								const upData = await upRes.json();
								if (upData.urls?.[0]) singleUrl = upData.urls[0];
							}
						} catch (overlayErr) {
							console.warn('Single Story overlay burn warning:', overlayErr);
						}
						payload.imageUrl = singleUrl;
					} else {
						// Clean photo with no text
						payload.imageUrl = singleUrl;
					}
				} else {
					showToast('Please enter text or add a photo/video for your Story.');
					setIsPublishing(false);
					return;
				}

				payload.contentFormat = 'story';
			} else if (mediaType === 'LINK') {
				let dest = destinationUrl.trim();
				if (!dest) { showToast('Destination URL is required.'); setIsPublishing(false); return; }
				if (!dest.startsWith('http://') && !dest.startsWith('https://')) {
					dest = `https://${dest}`;
				}
				payload.linkUrl = dest;
				payload.contentFormat = 'link';
			} else {
				// POST (Standard post: supports image, multiple images, text-only)
				payload.contentFormat = 'post';
				if (uploadMode === 'ai' && carouselSlides.length > 0) {
					payload.contentFormat = 'carousel';
					payload.carouselImages = carouselSlides.map(s => s.imageUrl);
				} else if (uploadedUrls.length > 1) {
					payload.contentFormat = 'carousel';
					payload.carouselImages = uploadedUrls;
				} else {
					const img = uploadedUrls[0] || generatedImageUrl || manualMediaUrl;
					if (img) payload.imageUrl = img;
				}
			}

			let endpoint = '/api/social/publish';
			if (activeOption !== 'now') {
				if (activeOption === 'custom') {
					const chosenTime = new Date(overrideDate || customSchedDate || 0).getTime();
					if (!customSchedDate || chosenTime <= Date.now()) {
						clearInterval(progressInterval);
						setUploadProgress(100);
						showToast('⚠️ Please select a future date and time to schedule.');
						setIsPublishing(false);
						return;
					}
				}
				endpoint = '/api/social/schedule';
				payload = {
					...payload,
					format: mediaType === 'REEL' ? 'reel' : mediaType === 'STORY' ? 'story' : mediaType === 'LINK' ? 'link' : 'post',
					contentFormat: mediaType === 'REEL' ? 'reel' : mediaType === 'STORY' ? 'story' : mediaType === 'LINK' ? 'link' : 'post',
					publishOption: activeOption,
					customDate: activeOption === 'custom' ? (overrideDate || customSchedDate) : undefined,
				};
			}

			setUploadProgress(80);
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload),
			});
			const data = await res.json();

			clearInterval(progressInterval);
			setUploadProgress(100);

			if (res.ok && data.ok) {
				if (activeOption !== 'now') {
					showToast(data.message || '📅 Scheduled successfully!');
					const newItem: PublishHistoryItem = {
						id: data.post?._id || 'sched-' + Date.now(),
						caption: fullCaption,
						format: mediaType === 'REEL' ? 'Reel' : mediaType === 'STORY' ? 'Story' : mediaType === 'LINK' ? 'Link' : 'Post',
						status: 'queued',
						scheduledAt: new Date(payload.customDate || Date.now() + 2 * 60 * 60 * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
					};
					setHistory(prev => [newItem, ...prev]);
					refreshHistory();
				} else {
					const rawUrl = data.postUrl || null;
					const formattedUrl = rawUrl ? (rawUrl.startsWith('http') || rawUrl.startsWith('/') ? rawUrl : `https://${rawUrl}`) : null;
					setPublishedPostUrl(formattedUrl);
					showToast('🎉 Published to Facebook Page successfully!');
					refreshHistory();
					
					if (typeof window !== 'undefined' && 'Notification' in window) {
						if (Notification.permission === 'granted') {
							new Notification('Auto Studio: Published to Facebook! 🚀', {
								body: `Your Facebook update has been shared live.`,
							});
						} else if (Notification.permission !== 'denied') {
							Notification.requestPermission().then(permission => {
								if (permission === 'granted') {
									new Notification('Auto Studio: Published to Facebook! 🚀', {
										body: `Your Facebook update has been shared live.`,
									});
								}
							});
						}
					}

					if (data.mode === 'demo') {
						showToast('Published in Demo Broadcast mode.');
					}

					// Reset form
					setCaption(''); setUploadedImages([]); setUploadedVideo(null); setGeneratedImageUrl(null); setGeneratedVideoUrl(null); setManualMediaUrl(''); setCarouselSlides([]); setDestinationUrl(''); setOgTitle(''); setOgDesc(''); setOgThumbnailUrl('');
					setStorySlides([]); setActiveStorySlide(0);
				}
			} else {
				showToast(data.error || 'Publish failed.');
			}
		} catch (err: any) {
			clearInterval(progressInterval);
			setUploadProgress(100);
			showToast(`Error: ${err.message || 'Server timeout'}`);
		} finally {
			setIsPublishing(false);
		}
	};

	const refreshHistory = async () => {
		setIsRefreshingHistory(true);
		try {
			const res = await fetch('/api/social/schedule');
			if (res.ok) {
				const data = await res.json();
				const fbHistory = (data.posts || [])
					.filter((p: any) => p.platform === 'facebook')
					.sort((a: any, b: any) => new Date(b.scheduledAt || b.createdAt || 0).getTime() - new Date(a.scheduledAt || a.createdAt || 0).getTime());
				setHistory(fbHistory.map((p: any) => ({
					id: p.id || p._id,
					caption: p.caption,
					format: p.format === 'reel' ? 'Reel' : p.format === 'story' ? 'Story' : p.format === 'link' ? 'Link' : 'Post',
					status: p.status,
					scheduledAt: p.scheduledAt ? new Date(p.scheduledAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : undefined,
					url: p.postUrl || p.url || undefined
				})));
			}
		} catch {}
		setIsRefreshingHistory(false);
	};

	const getStorySegments = (): { url: string; type: 'photo' | 'video' }[] => {
		if (storySlides.length > 0) return storySlides.map(s => ({ url: s.url, type: s.type }));
		const single = uploadedVideo?.url || uploadedImages[0]?.url || generatedVideoUrl || generatedImageUrl || manualMediaUrl || '';
		if (!single) return [];
		const isVid = (uploadedVideo && uploadedVideo.url === single) || (generatedVideoUrl && generatedVideoUrl === single) || (manualMediaUrl && (manualMediaUrl.includes('.mp4') || manualMediaUrl.includes('.mov') || manualMediaUrl.includes('.webm')));
		return [{ url: single, type: isVid ? 'video' : 'photo' }];
	};

	const getFinalMediaPreview = () => {
		let raw = '';
		if (mediaType === 'REEL') {
			raw = uploadedVideo?.url || generatedVideoUrl || manualMediaUrl || '';
		} else if (mediaType === 'STORY') {
			raw = storySlides[0]?.url || uploadedVideo?.url || uploadedImages[0]?.url || generatedVideoUrl || generatedImageUrl || manualMediaUrl || '';
		} else if (mediaType === 'LINK') {
			raw = ogThumbnailUrl || '';
		} else if (uploadMode === 'ai' && carouselSlides.length > 0) {
			raw = carouselSlides[activeSlideIdx]?.imageUrl || '';
		} else if (uploadedImages.length > 1) {
			raw = uploadedImages[activeSlideIdx]?.url || '';
		} else {
			raw = uploadedImages[0]?.url || generatedImageUrl || manualMediaUrl || '';
		}

		if (!raw) return '';
		const trimmed = raw.trim();
		if (trimmed.startsWith('blob:') || trimmed.startsWith('data:') || trimmed.startsWith('/api/')) return trimmed;
		return encodeURI(trimmed.replace(/\s+/g, '%20'));
	};

	const mediaTypeOptions = [
		{ id: 'POST' as const, label: 'Post', icon: <ImageIcon className="w-4 h-4" />, desc: 'Standard update / multi-image' },
		{ id: 'REEL' as const, label: 'Reel', icon: <Play className="w-4 h-4" />, desc: 'Short video Reel' },
		{ id: 'STORY' as const, label: 'Story', icon: <BookOpen className="w-4 h-4" />, desc: 'Multi-slide 24h story' },
		{ id: 'LINK' as const, label: 'Link Card', icon: <FileText className="w-4 h-4" />, desc: 'External clickable card' },
	];

	// Time constraints picker
	const handlePrevMonth = () => {
		const now = new Date();
		if (calYear < now.getFullYear() || (calYear === now.getFullYear() && calMonth <= now.getMonth())) {
			return;
		}
		if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1); }
		else setCalMonth(m => m - 1);
	};
	const handleNextMonth = () => {
		if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1); }
		else setCalMonth(m => m + 1);
	};

	const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
	const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
	const firstDayIndex = new Date(calYear, calMonth, 1).getDay();

	const handleDateSelect = (day: number) => {
		const newDate = new Date(calYear, calMonth, day);
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		if (newDate < today) {
			showToast('⚠️ Cannot select a past date.');
			return;
		}
		setSelectedDate(newDate);
	};

	const handleSaveCustomTime = () => {
		const h = Math.min(23, Math.max(0, parseInt(timeHours || '0')));
		const m = Math.min(59, Math.max(0, parseInt(timeMinutes || '0')));
		const targetDate = new Date(selectedDate);
		targetDate.setHours(h, m, 0, 0);

		if (targetDate.getTime() <= Date.now() + 60 * 1000) {
			showToast('⚠️ Please select a future date and time (at least 1 minute from now).');
			return;
		}

		setTimeHours(String(h).padStart(2, '0'));
		setTimeMinutes(String(m).padStart(2, '0'));
		setCustomSchedDate(targetDate.toISOString());
		setSchedOption('custom');
		setIsSchedMenuOpen(false);
		showToast(`📅 Scheduled for ${targetDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`);
	};

	return (
		<div className="p-6 max-w-7xl mx-auto animate-fade-in pb-24 text-slate-900">
			{notification && <Toast message={notification} onClose={() => setNotification(null)} />}

			{/* Style injections */}
			<style>{`
				@keyframes shine { 100% { transform: translateX(100%); } }
				.animate-shine { animation: shine 1.8s infinite; }
				@keyframes pulse-glow-blue {
					0%, 100% { box-shadow: 0 4px 10px 0 rgba(24, 119, 242, 0.3); }
					50% { box-shadow: 0 4px 16px 5px rgba(24, 119, 242, 0.45); }
				}
				.animate-pulse-glow:not(:disabled) { animation: pulse-glow-blue 2s infinite ease-in-out; }
			`}</style>

			{/* Page Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
				<div className="flex items-center space-x-3">
					<div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 flex items-center justify-center shadow-lg shadow-blue-500/25 animate-fade-in">
						<Facebook className="w-6 h-6 text-white fill-current" />
					</div>
					<div>
						<h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Facebook Studio</h1>
						<p className="text-sm text-slate-500 font-medium">Create, generate, publish and schedule posts, reels & stories.</p>
					</div>
				</div>
				<Link href="/dashboard/insights?platform=facebook" className="inline-flex items-center space-x-2 px-4 py-2 border border-slate-200 bg-white text-sm font-bold text-slate-700 rounded-xl hover:bg-slate-50 transition-colors shadow-sm">
					<BarChart3 className="w-4 h-4 text-blue-600" /><span>Facebook Insights</span>
				</Link>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				{/* Column 1: Composer & Inputs */}
				<div className="lg:col-span-7 space-y-6">
					
					{/* Account connection */}
					<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
						<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
							<h2 className="text-sm font-bold text-slate-700 flex items-center space-x-2">
								<Facebook className="w-4 h-4 text-[#1877F2] fill-current" />
								<span>Facebook Page</span>
							</h2>
							
							{connectedAccount ? (
								<div className="flex items-center space-x-4 bg-slate-50 border border-slate-200 rounded-xl p-2.5 px-4">
									<div className="flex items-center space-x-2.5">
										<div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs uppercase shadow-sm">
											{connectedAccount.accountName.slice(0, 2)}
										</div>
										<div>
											<h4 className="text-xs font-bold text-slate-800">@{connectedAccount.accountName}</h4>
											<p className="text-[9px] text-emerald-600 font-extrabold flex items-center">
												<span className="w-1 h-1 rounded-full bg-emerald-500 mr-1 animate-pulse" />Connected Page
											</p>
										</div>
									</div>
									<button onClick={handleDisconnect} className="text-[10px] font-black text-slate-400 hover:text-red-500 transition-colors border-l border-slate-200 pl-3">Disconnect</button>
								</div>
							) : (
								<button onClick={handleConnect} disabled={isConnecting} className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-bold text-xs hover:opacity-90 active:scale-95 transition-all shadow-md shadow-blue-500/10">
									{isConnecting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Facebook className="w-3.5 h-3.5 fill-current" />}
									<span>Connect Facebook Page</span>
								</button>
							)}
						</div>
					</div>

					{/* ── Personal Profile Warning Banner ── */}
					{connectedAccount && (connectedAccount.accountId?.startsWith('personal:') || connectedAccount.accountName?.endsWith('(Personal)')) && (
						<div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-sm">
							<div className="flex items-start gap-3">
								<div className="p-2 bg-amber-100 rounded-xl flex-shrink-0">
									<AlertTriangle className="w-5 h-5 text-amber-600" />
								</div>
								<div className="flex-1 min-w-0">
									<h3 className="font-bold text-amber-900 text-sm mb-1">Facebook Page Required for Publishing</h3>
									<p className="text-amber-800 text-xs leading-relaxed mb-3">
										You&apos;re connected as a <strong>personal Facebook profile</strong>. Meta has permanently removed the ability to post to personal timelines via API. To publish from this studio, you need a <strong>Facebook Page</strong> (Business or Creator).
									</p>
									<div className="flex flex-wrap gap-2">
										<a
											href="https://www.facebook.com/pages/create"
											target="_blank"
											rel="noopener noreferrer"
											className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1877F2] hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm"
										>
											<Facebook className="w-3.5 h-3.5 fill-current" />
											Create a Free Facebook Page
										</a>
										<button
											onClick={handleConnect}
											className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold transition-all border border-amber-300"
										>
											<RefreshCw className="w-3.5 h-3.5" />
											Reconnect (after creating Page)
										</button>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* Content Format selector */}
					<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
						<h2 className="text-sm font-bold text-slate-700">Select Format</h2>
						<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
							{mediaTypeOptions.map((opt) => (
								<button key={opt.id} onClick={() => { setMediaType(opt.id); setUploadedImages([]); setUploadedVideo(null); setGeneratedImageUrl(null); setGeneratedVideoUrl(null); setCarouselSlides([]); }}
									className={`flex flex-col items-center p-3.5 rounded-xl border-2 transition-all text-center ${
										mediaType === opt.id 
											? 'border-blue-600 bg-blue-50 text-blue-700 shadow-sm' 
											: 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50/30'
									}`}>
									<span className={`mb-1 ${mediaType === opt.id ? 'text-blue-600' : 'text-slate-400'}`}>{opt.icon}</span>
									<span className="text-xs font-bold">{opt.label}</span>
									<span className="text-[9px] text-slate-400 mt-0.5 leading-none">{opt.desc}</span>
								</button>
							))}
						</div>
					</div>

					{/* Destination Link configuration for LINK Card */}
					{mediaType === 'LINK' && (
						<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
							<div className="flex items-center justify-between">
								<h2 className="text-sm font-bold text-slate-700">Destination URL Config</h2>
								{isFetchingOg && (
									<span className="text-[10px] text-blue-600 font-bold flex items-center space-x-1 animate-pulse">
										<RefreshCw className="w-3 h-3 animate-spin" />
										<span>Auto-resolving link details...</span>
									</span>
								)}
							</div>
							<div className="space-y-3">
								<div className="flex gap-2">
									<input
										type="text"
										placeholder="e.g. news.ycombinator.com or https://github.com"
										value={destinationUrl}
										onChange={e => {
											const val = e.target.value;
											setDestinationUrl(val);
											clearTimeout((window as any)._ogTimer);
											const trimmed = val.trim();
											if (trimmed.length >= 4 && (trimmed.includes('.') || trimmed.startsWith('http'))) {
												(window as any)._ogTimer = setTimeout(() => handleFetchLinkOg(trimmed), 400);
											}
										}}
										onPaste={e => {
											const pasted = e.clipboardData.getData('text');
											if (pasted && pasted.trim()) {
												clearTimeout((window as any)._ogTimer);
												(window as any)._ogTimer = setTimeout(() => handleFetchLinkOg(pasted.trim()), 50);
											}
										}}
										onBlur={() => handleFetchLinkOg()}
										className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
									/>
									<button
										onClick={() => handleFetchLinkOg()}
										disabled={isFetchingOg || !destinationUrl.trim()}
										className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all"
									>
										{isFetchingOg ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
										<span>{isFetchingOg ? 'Fetching...' : 'Fetch Link Details'}</span>
									</button>
								</div>
								<div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
									<div className="space-y-1">
										<label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">OG Link Title</label>
										<input
											type="text"
											placeholder="Card Title"
											value={ogTitle}
											onChange={e => setOgTitle(e.target.value)}
											className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
										/>
									</div>
									<div className="space-y-1">
										<label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">OG Description</label>
										<input
											type="text"
											placeholder="Short preview description"
											value={ogDesc}
											onChange={e => setOgDesc(e.target.value)}
											className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
										/>
									</div>
									<div className="space-y-1">
										<label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">OG Thumbnail URL</label>
										<input
											type="text"
											placeholder="https://example.com/cover.png"
											value={ogThumbnailUrl}
											onChange={e => setOgThumbnailUrl(e.target.value)}
											className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
										/>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* Media Source Selector (for non-Link posts) */}
					{mediaType !== 'LINK' && (
						<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
							<div className="flex items-center justify-between">
								<h2 className="text-sm font-bold text-slate-700 flex items-center space-x-2">
									{mediaType === 'REEL' ? <Play className="w-4 h-4 text-amber-500" /> : mediaType === 'STORY' ? <BookOpen className="w-4 h-4 text-blue-600" /> : <ImageIcon className="w-4 h-4 text-blue-600" />}
									<span>Media Asset</span>
								</h2>
								<div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
									<button onClick={() => setUploadMode('upload')}
										className={`px-2.5 py-1.5 rounded-md transition-all ${uploadMode === 'upload' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
										Direct Upload
									</button>
									<button onClick={() => setUploadMode('ai')}
										className={`px-2.5 py-1.5 rounded-md transition-all ${uploadMode === 'ai' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
										Generate with AI
									</button>
								</div>
							</div>

							{uploadMode === 'upload' ? (
								<div className="space-y-4">
									<div {...getRootProps()} className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
										isDragActive ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
									}`}>
										<input {...getInputProps()} />
										<Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
										<p className="text-xs font-bold text-slate-700">Drag & drop your media files here</p>
										<p className="text-[10px] text-slate-400 mt-1">
											{mediaType === 'REEL'
												? 'Supports MP4, MOV, MKV, AVI, or WEBM Reels (Max 500MB)'
												: mediaType === 'STORY'
												? 'Drop photos (JPG/PNG) or videos (MP4/MOV) — multiple slides allowed'
												: 'Upload standard image files for post/carousel'}
										</p>
									</div>

									{/* ── Story Slide Tray ── */}
									{mediaType === 'STORY' && storySlides.length > 0 && (
										<div className="space-y-2">
											<div className="flex items-center justify-between">
												<p className="text-xs font-bold text-slate-700">{storySlides.length} Story Slide{storySlides.length > 1 ? 's' : ''}</p>
												<button
													onClick={() => { setStorySlides([]); setActiveStorySlide(0); }}
													className="text-[10px] font-bold text-red-500 hover:text-red-700 transition-colors"
												>
													Clear all
												</button>
											</div>
											<div className="flex gap-2 flex-wrap">
												{storySlides.map((slide, idx) => (
													<div
														key={idx}
														onClick={() => setActiveStorySlide(idx)}
														className={`relative w-14 h-20 rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${activeStorySlide === idx ? 'border-blue-500 shadow-md' : 'border-slate-200 hover:border-slate-400'}`}
													>
														{slide.type === 'video' ? (
															<div className="w-full h-full bg-slate-900 flex items-center justify-center">
																<Play className="w-5 h-5 text-white fill-white" />
															</div>
														) : (
															<img src={slide.url} alt={slide.name} className="w-full h-full object-cover" />
														)}
														{/* Slide number badge */}
														<span className="absolute top-0.5 left-1 text-[9px] font-black text-white drop-shadow">
															{idx + 1}
														</span>
														{/* Type badge */}
														<span className={`absolute bottom-0.5 left-0 right-0 text-center text-[8px] font-bold px-1 ${slide.type === 'video' ? 'text-blue-300' : 'text-white/80'}`}>
															{slide.type === 'video' ? '▶ VID' : '📷 IMG'}
														</span>
														{/* Remove button */}
														<button
															onClick={(e) => {
																e.stopPropagation();
																setStorySlides(prev => prev.filter((_, i) => i !== idx));
																if (activeStorySlide >= idx && activeStorySlide > 0) setActiveStorySlide(prev => prev - 1);
															}}
															className="absolute top-0.5 right-0.5 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center hover:bg-red-600"
														>
															<X className="w-2.5 h-2.5" />
														</button>
													</div>
												))}
												{/* Add more slides button */}
												<div
													{...getRootProps()}
													onClick={(e) => e.stopPropagation()}
													className="w-14 h-20 rounded-lg border-2 border-dashed border-slate-300 hover:border-blue-400 flex flex-col items-center justify-center cursor-pointer transition-colors bg-slate-50 hover:bg-blue-50/40"
												>
													<input {...getInputProps()} />
													<Plus className="w-4 h-4 text-slate-400" />
													<span className="text-[8px] font-bold text-slate-400 mt-1">Add</span>
												</div>
											</div>
										</div>
									)}

									{/* Upload List Summary for non-Story */}
									{mediaType !== 'STORY' && uploadedImages.length > 0 && (
										<div className="flex flex-wrap gap-2 pt-2">
											{uploadedImages.map((img, idx) => (
												<div key={idx} className="relative w-16 h-16 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 group">
													<img src={img.url} alt={img.name} className="w-full h-full object-cover" />
													<button onClick={() => removeUploadedImage(idx)} className="absolute top-1 right-1 bg-slate-900/60 hover:bg-slate-900 text-white p-0.5 rounded-full">
														<X className="w-3 h-3" />
													</button>
												</div>
											))}
										</div>
									)}

									{uploadedVideo && (
										<div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
											<div className="flex items-center space-x-2.5 min-w-0">
												<FileVideo className="w-5 h-5 text-indigo-500 flex-shrink-0" />
												<div className="truncate">
													<p className="text-xs font-bold text-slate-700 truncate">{uploadedVideo.name}</p>
													<p className="text-[10px] text-slate-400 font-semibold">Video file attached</p>
												</div>
											</div>
											<button onClick={() => setUploadedVideo(null)} className="text-slate-400 hover:text-slate-600 p-1"><X className="w-4 h-4" /></button>
										</div>
									)}
								</div>
							) : (
								/* AI Studio */
								<div className="space-y-4">
									<div className="bg-slate-900 rounded-2xl p-6 text-white relative overflow-hidden shadow-xl border border-slate-800">
										<div className="absolute top-0 right-0 p-4 opacity-10">
											<Sparkles className="w-24 h-24 text-violet-400" />
										</div>

										<div className="space-y-4 relative z-10">
											<div>
												<span className="text-[10px] font-extrabold uppercase tracking-widest text-violet-400 bg-violet-500/20 px-2.5 py-1 rounded-full border border-violet-500/30">AI Generative Engine</span>
												<h3 className="text-sm font-bold text-slate-100 mt-2">Generate media prompt</h3>
											</div>

											<div className="flex flex-col sm:flex-row gap-2">
												<input type="text" value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { if (mediaType === 'REEL') handleGenerateVideo(); else handleGenerateImage(); } }}
													placeholder="A hyper-realistic corporate logistics office in high details..."
													className="flex-1 bg-slate-800 border border-slate-700 text-slate-100 placeholder-slate-400 text-xs rounded-xl px-3.5 py-2.5 focus:border-violet-500 focus:ring-1 focus:ring-violet-500 focus:outline-none" />
												
												<div className="flex gap-2">
													{mediaType !== 'REEL' && (
														<button onClick={handleGenerateImage} disabled={isGeneratingImage || isGeneratingVideo || !aiPrompt.trim()} className="bg-violet-600 hover:bg-violet-750 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1 hover:scale-105 active:scale-95 transition-all">
															{isGeneratingImage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <><Sparkles className="w-3.5 h-3.5" /><span>Gen Image</span></>}
														</button>
													)}
													{(mediaType === 'REEL' || mediaType === 'STORY') && (
														<button onClick={handleGenerateVideo} disabled={isGeneratingImage || isGeneratingVideo || !aiPrompt.trim()} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1 hover:scale-105 active:scale-95 transition-all">
															{isGeneratingVideo ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <><Sparkles className="w-3.5 h-3.5" /><span>Gen Video</span></>}
														</button>
													)}
												</div>
											</div>
										</div>
									</div>

									{/* AI Previews */}
									{isGeneratingImage && (
										<div className="h-48 border border-slate-200 rounded-2xl flex flex-col items-center justify-center space-y-2 bg-slate-50/50 animate-pulse">
											<div className="w-5 h-5 border-2 border-violet-600 border-t-transparent rounded-full animate-spin" />
											<span className="text-xs font-semibold text-slate-400">Pollinations AI generating image...</span>
										</div>
									)}

									{isGeneratingVideo && (
										<div className="h-48 border border-slate-200 rounded-2xl flex flex-col items-center justify-center space-y-2 bg-slate-50/50 animate-pulse">
											<div className="w-5 h-5 border-2 border-violet-600 border-t-transparent rounded-full animate-spin" />
											<span className="text-xs font-semibold text-slate-400">Fal.ai Minimax generating video (approx. 1-2 mins)...</span>
										</div>
									)}

									{generatedImageUrl && (
										<div className="relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-100 group max-h-[300px]">
											<img src={generatedImageUrl} alt="Generated UI" className="w-full h-full object-contain" />
											<div className="absolute bottom-2 left-2 bg-slate-900/70 backdrop-blur-md text-[9px] font-bold text-white px-2 py-0.5 rounded flex items-center space-x-1">
												<Sparkles className="w-2.5 h-2.5 text-violet-400" />
												<span>✨ Pollinations AI</span>
											</div>
											<div className="absolute top-2 right-2 flex items-center space-x-1.5">
												<a href={generatedImageUrl} download="ai_image.png" className="p-1.5 bg-white/90 hover:bg-white rounded-lg text-slate-700 shadow-md transition-opacity">
													<Download className="w-3.5 h-3.5" />
												</a>
												<button
													type="button"
													onClick={() => {
														const urlToRemove = generatedImageUrl;
														setGeneratedImageUrl(null);
														if (mediaType === 'STORY') {
															setStorySlides(prev => prev.filter(s => s.url !== urlToRemove));
														}
														showToast('🗑️ AI Image removed.');
													}}
													className="p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-md transition-all flex items-center space-x-1 text-[10px] font-bold"
													title="Delete AI Image"
												>
													<X className="w-3.5 h-3.5" />
													<span>Delete</span>
												</button>
											</div>
										</div>
									)}

									{generatedVideoUrl && (
										<div className="relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-100 max-h-[300px]">
											<video src={generatedVideoUrl} controls className="w-full h-full object-contain" />
											<div className="absolute bottom-2 left-2 bg-slate-900/70 backdrop-blur-md text-[9px] font-bold text-white px-2 py-0.5 rounded flex items-center space-x-1">
												<FileVideo className="w-2.5 h-2.5 text-violet-400" />
												<span>🎬 Fal.ai Minimax</span>
											</div>
											<div className="absolute top-2 right-2 flex items-center space-x-1.5">
												<button
													type="button"
													onClick={() => {
														const urlToRemove = generatedVideoUrl;
														setGeneratedVideoUrl(null);
														if (mediaType === 'STORY') {
															setStorySlides(prev => prev.filter(s => s.url !== urlToRemove));
														}
														showToast('🗑️ AI Video removed.');
													}}
													className="p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-md transition-all flex items-center space-x-1 text-[10px] font-bold"
													title="Delete AI Video"
												>
													<X className="w-3.5 h-3.5" />
													<span>Delete</span>
												</button>
											</div>
										</div>
									)}
								</div>
							)}

							{/* Manual link input */}
							<div className="pt-2 border-t border-slate-100">
								<label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
									Or paste media link URL
								</label>
								<input
									type="url"
									value={manualMediaUrl}
									onChange={e => setManualMediaUrl(e.target.value)}
									placeholder={mediaType === 'REEL' ? 'https://cdn.example.com/video.mp4' : 'https://cdn.example.com/asset.jpg'}
									className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl px-3 py-2 focus:border-blue-500 focus:outline-none"
								/>
							</div>
						</div>
					)}

					{/* Caption & Metadata Input */}
					<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
						<h2 className="font-extrabold text-slate-900 text-sm">Caption & Metadata</h2>

						{/* AI Booster Prompt Input */}
						<div className="bg-slate-50 border border-violet-100 rounded-xl p-3.5 space-y-3">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-violet-700 flex items-center space-x-1"><Sparkles className="w-3.5 h-3.5" /><span>AI SEO Copywriter</span></span>
								<span className="text-[10px] text-slate-400 font-semibold">Uses OpenRouter API</span>
							</div>

							<div className="flex gap-2">
								<input type="text" value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAiCaption()}
									placeholder="Describe your post topic or keywords..."
									className="flex-1 bg-white border border-slate-200 text-xs rounded-xl px-3 py-2.5 focus:border-violet-500 focus:outline-none" />
								<button onClick={() => handleAiCaption()} disabled={isBoosting || (!aiPrompt.trim() && !caption.trim())} className="bg-violet-600 hover:bg-violet-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center space-x-1 hover:scale-105 active:scale-95 transition-all">
									{isBoosting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <><Sparkles className="w-3.5 h-3.5" /><span>Boost Caption</span></>}
								</button>
							</div>

							{/* Include Brand Profile Toggle */}
							<div className="flex items-center space-x-2 pt-1">
								<input type="checkbox" id="includeBrandProfile" checked={includeBrandProfile} onChange={e => setIncludeBrandProfile(e.target.checked)}
									className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 border-slate-350 cursor-pointer" />
								<label htmlFor="includeBrandProfile" className="text-[10px] font-extrabold text-slate-500 tracking-wider cursor-pointer select-none">
									Apply Brand guidelines (Voice, Taglines, CTAs, handles)
								</label>
							</div>
						</div>

						<textarea placeholder="Write something on this Facebook Page..." value={caption} onChange={(e) => setCaption(e.target.value)} rows={5}
							className="w-full border border-slate-200 rounded-xl p-3.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium" />
						<p className="text-[10px] font-bold text-slate-400 text-right">{caption.length} / 63,206</p>

						{/* Tags */}
						<div className="space-y-2 pt-2 border-t border-slate-100">
							<div className="flex items-center justify-between">
								<label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Hashtags</label>
								<div className="flex items-center space-x-2">
									<span className="text-[9px] text-slate-400 font-medium">Click tag to add to caption</span>
									{hashtags.length > 0 && (
										<button
											type="button"
											onClick={() => {
												hashtags.forEach(tag => {
													const formatted = `#${tag}`;
													if (!caption.includes(formatted)) {
														setCaption(prev => (prev.trim() ? `${prev.trim()} ${formatted}` : formatted));
													}
												});
												showToast('⚡ Added all hashtags to caption!');
											}}
											className="text-[10px] font-bold text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
										>
											+ Add All
										</button>
									)}
								</div>
							</div>
							<div className="flex flex-wrap gap-1.5">
								{hashtags.map((tag) => {
									const isInsideCaption = caption.includes(`#${tag}`);
									return (
										<span
											key={tag}
											onClick={() => toggleAddHashtagToCaption(tag)}
											className={`inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] font-bold rounded-full transition-all cursor-pointer select-none ${
												isInsideCaption
													? 'bg-blue-600 text-white shadow-xs border border-blue-700 font-extrabold scale-[1.02]'
													: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 hover:border-slate-350'
											}`}
											title={isInsideCaption ? 'Click to remove from caption' : 'Click to add into caption'}
										>
											<span>{isInsideCaption ? '✓' : '+'}</span>
											<span>#{tag}</span>
											<button
												type="button"
												onClick={(e) => { e.stopPropagation(); removeHashtag(tag); }}
												className={`ml-1 hover:text-red-400 ${isInsideCaption ? 'text-white/80' : 'text-slate-400'}`}
												title="Delete tag"
											>
												<X className="w-3 h-3" />
											</button>
										</span>
									);
								})}
							</div>
							<div className="flex space-x-2 pt-1.5">
								<input type="text" placeholder="Add custom hashtag..." value={hashtagInput} onChange={(e) => setHashtagInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addHashtag(); } }}
									className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500" />
								<button onClick={addHashtag} className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold">Add</button>
							</div>
						</div>
					</div>
				</div>

				{/* ── RIGHT COLUMN (Mockups & Actions - Span 5) ── */}
				<div className="lg:col-span-5 space-y-6">

					{/* Live device preview mockup */}
					<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
						<div className="flex items-center justify-between pb-2 border-b border-slate-100">
							<h3 className="font-bold text-slate-800 text-xs flex items-center space-x-1.5"><Eye className="w-4 h-4 text-slate-500" /><span>Post Preview Mockup</span></h3>
							<span className="text-[9px] text-blue-600 font-extrabold uppercase px-2 py-0.5 bg-blue-50 rounded border border-blue-200">Facebook</span>
						</div>

						{/* Format Switcher Preview Renderer */}
						{mediaType === 'REEL' ? (
							<div key="reel-preview" className="py-2 flex justify-center animate-fade-in">
								<FacebookReelPreview
									handle={connectedAccount ? connectedAccount.accountName : 'your_page'}
									avatarUrl={connectedAccount?.avatarUrl || null}
									mediaUrl={getFinalMediaPreview()}
									caption={caption + (hashtags.length > 0 ? '\n\n' + hashtags.map(t => `#${t}`).join(' ') : '')}
									audioLabel={`Original audio · ${connectedAccount ? connectedAccount.accountName : 'your_page'}`}
								/>
							</div>
						) : mediaType === 'STORY' ? (
							<div key="story-preview" className="py-2 flex justify-center animate-fade-in">
								<FacebookStoryPreview
									handle={connectedAccount ? connectedAccount.accountName : 'your_page'}
									avatarUrl={connectedAccount?.avatarUrl || null}
									segments={getStorySegments().length > 0 ? getStorySegments() : null}
									caption={caption}
								/>
							</div>
						) : (
							/* Standard Facebook Post / Link Card Preview */
							<div className="w-full max-w-[500px] mx-auto bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden font-sans text-slate-900 animate-fade-in transition-all">
								{/* Header */}
								<div className="p-4 flex items-center justify-between border-b border-slate-100 bg-white">
									<div className="flex items-center space-x-3">
										<div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#1877F2] to-blue-600 text-white font-black text-sm flex items-center justify-center shadow-md ring-2 ring-blue-100 flex-shrink-0">
											{(connectedAccount?.accountName || 'FB').charAt(0).toUpperCase()}
										</div>
										<div>
											<div className="flex items-center space-x-1.5">
												<span className="font-bold text-sm text-slate-900">@{connectedAccount ? connectedAccount.accountName : 'yourhandle'}</span>
												<CheckCircle className="w-4 h-4 fill-[#1877F2] text-white flex-shrink-0" />
											</div>
											<div className="flex items-center space-x-1 text-xs text-slate-400 font-medium">
												<span>Just now</span>
												<span>•</span>
												<span className="text-slate-500">🌐 Public</span>
												<span>•</span>
												<span className="text-[#1877F2] font-bold">Facebook</span>
											</div>
										</div>
									</div>

									<button className="p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors">
										<span className="text-slate-400 font-black text-sm">•••</span>
									</button>
								</div>

								{/* Caption Text */}
								<div className="px-4 py-3 text-sm text-slate-800 leading-relaxed font-normal whitespace-pre-line bg-white">
									{caption || 'No commentary entered yet. Type some text to generate preview...'}
									{hashtags.length > 0 && (
										<p className="text-[#1877F2] font-semibold mt-2">
											{hashtags.map(t => `#${t}`).join(' ')}
										</p>
									)}
								</div>

								{/* Media Display */}
								{mediaType === 'LINK' ? (
									/* LINK Card style */
									<a href={destinationUrl || '#'} target="_blank" rel="noopener noreferrer" className="block w-full border-y border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 transition-colors cursor-pointer group">
										{isFetchingOg ? (
											<div className="h-44 bg-slate-900 flex flex-col items-center justify-center space-y-2 text-white animate-pulse">
												<div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
												<span className="text-xs font-semibold text-slate-300">Fetching live link details...</span>
											</div>
										) : (ogThumbnailUrl || getFinalMediaPreview()) ? (
											<div className="relative w-full h-48 sm:h-56 bg-slate-900 overflow-hidden flex items-center justify-center">
												<img
													src={ogThumbnailUrl || getFinalMediaPreview()}
													alt="Link Cover"
													className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
													onError={(e) => {
														// If remote image fails to load, gracefully hide img
														(e.currentTarget as HTMLElement).style.display = 'none';
													}}
												/>
											</div>
										) : (
											<div className="h-32 bg-gradient-to-r from-slate-900 via-slate-850 to-blue-950 border-b border-slate-800 p-5 flex flex-col justify-between text-white relative overflow-hidden">
												<div className="absolute right-3 top-3 text-white/10 font-black text-6xl select-none pointer-events-none">🌐</div>
												<span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-400 bg-blue-500/20 px-2 py-0.5 rounded-full border border-blue-400/30 w-fit">
													LINK PREVIEW
												</span>
												<h3 className="text-sm font-bold text-slate-100 line-clamp-2 leading-snug drop-shadow-md">
													{ogTitle || 'Visit Link Destination'}
												</h3>
											</div>
										)}
										<div className="p-3.5 bg-[#F2F4F7] border-t border-slate-200/60 space-y-1">
											<div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate flex items-center space-x-1">
												<span>
													{(() => {
														if (!destinationUrl) return 'DOMAIN.COM';
														try {
															const urlString = destinationUrl.trim().startsWith('http') ? destinationUrl.trim() : 'https://' + destinationUrl.trim();
															return new URL(urlString).hostname.replace(/^www\./, '');
														} catch {
															return 'DOMAIN.COM';
														}
													})()}
												</span>
												<ExternalLink className="w-3 h-3 text-slate-400" />
											</div>
											<h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors">
												{ogTitle || 'Learn More Details'}
											</h4>
											{ogDesc && <p className="text-[11px] text-slate-500 line-clamp-1">{ogDesc}</p>}
										</div>
									</a>
								) : getFinalMediaPreview() ? (
									/* Standard POST images or videos */
									<div className="w-full bg-slate-100 overflow-hidden border-y border-slate-100 relative">
										{getFinalMediaPreview()?.endsWith('.mp4') || getFinalMediaPreview()?.endsWith('.mov') || getFinalMediaPreview()?.endsWith('.webm') ? (
											<video src={getFinalMediaPreview()} controls={false} autoPlay muted loop playsInline className="w-full h-full object-contain max-h-[400px]" />
										) : (
											<img src={getFinalMediaPreview()} alt="Facebook Preview" className="w-full h-auto object-cover max-h-[350px]" />
										)}

										{/* Multi-slide carousel indicators */}
										{(carouselSlides.length > 1 || uploadedImages.length > 1) && (
											<div className="absolute bottom-3 right-3 bg-slate-900/65 text-white px-2 py-0.5 rounded-md text-[9px] font-extrabold">
												{activeSlideIdx + 1} / {uploadMode === 'ai' ? carouselSlides.length : uploadedImages.length}
											</div>
										)}
									</div>
								) : null}

								{(mediaType === 'POST' && (uploadMode === 'ai' ? carouselSlides.length > 1 : uploadedImages.length > 1)) && (
									<div className="flex justify-between items-center px-4 py-2 border-b border-slate-100 bg-slate-50/50">
										<span className="text-[10px] text-slate-400 font-bold">Infographic Carousel Pages</span>
										<div className="flex space-x-1">
											<button onClick={() => setActiveSlideIdx(i => Math.max(0, i - 1))} className="p-1 hover:bg-slate-200 rounded text-slate-600"><ChevronLeft className="w-3.5 h-3.5" /></button>
											<button onClick={() => setActiveSlideIdx(i => Math.min((uploadMode === 'ai' ? carouselSlides.length : uploadedImages.length) - 1, i + 1))} className="p-1 hover:bg-slate-200 rounded text-slate-600"><ChevronRight className="w-3.5 h-3.5" /></button>
										</div>
									</div>
								)}

								{/* Facebook Engagement & Reactions Bar */}
								<div className="px-4 py-2.5 flex items-center justify-between text-xs text-slate-500 border-b border-slate-100 bg-white">
									<div className="flex items-center space-x-1.5">
										<div className="flex -space-x-1">
											<span className="w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center text-[10px] font-black shadow-sm ring-1 ring-white">👍</span>
											<span className="w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center text-[10px] font-black shadow-sm ring-1 ring-white">❤️</span>
										</div>
										<span className="font-semibold text-slate-700">128</span>
									</div>
									<div className="flex items-center space-x-3 font-medium text-slate-500">
										<span>12 comments</span>
										<span>•</span>
										<span>5 shares</span>
									</div>
								</div>

								{/* Interactive Action Buttons */}
								<div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/50 py-1">
									<button className="py-2 flex items-center justify-center space-x-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-all hover:bg-slate-100">
										<ThumbsUp className="w-4 h-4" />
										<span>Like</span>
									</button>
									<button className="py-2 flex items-center justify-center space-x-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-all hover:bg-slate-100">
										<MessageSquare className="w-4 h-4" />
										<span>Comment</span>
									</button>
									<button className="py-2 flex items-center justify-center space-x-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-all hover:bg-slate-100">
										<Share2 className="w-4 h-4" />
										<span>Share</span>
									</button>
								</div>
							</div>
						)}
					</div>

					{/* ── Publishing Actions & Release Settings (Exact Instagram Studio layout) ── */}
					<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
						<h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Release Settings</h3>

						{/* Notification Toggle (Notify on Complete) */}
						<div className="flex items-center justify-between pb-3 border-b border-slate-100">
							<div>
								<h4 className="text-xs font-bold text-slate-800">Notification Alerts</h4>
								<p className="text-[9px] text-slate-400 font-semibold mt-0.5">Desktop notification when publication completes.</p>
							</div>
							<input type="checkbox" checked={notifyOnComplete} onChange={e => handleNotifyToggle(e.target.checked)}
								className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer" />
						</div>

						{/* Scheduling Selector Dropdown & Action Button */}
						{isPublishing ? (
							<div className="space-y-2 py-0.5">
								<div className="flex justify-between text-[11px] font-bold text-slate-500">
									<span className="flex items-center space-x-1.5"><RefreshCw className="w-3 h-3 text-blue-600 animate-spin" /><span>Uploading to Facebook...</span></span>
									<span>{uploadProgress}%</span>
								</div>
								<div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
									<div className="h-full bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 transition-all rounded-full" style={{ width: `${uploadProgress}%` }} />
								</div>
							</div>
						) : connectedAccount ? (
							<div className="flex items-center relative w-full" ref={schedMenuRef}>

								{/* When to Post Button with Tooltip */}
								<div className="relative group/tooltip">
									<div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-slate-800 text-white text-[10px] font-bold px-2 py-1 rounded shadow-md pointer-events-none opacity-0 group-hover/tooltip:opacity-100 transition-opacity whitespace-nowrap z-50">
										When to Post
									</div>
									<button
										onClick={() => setIsSchedMenuOpen(!isSchedMenuOpen)}
										disabled={isPublishing}
										className="flex items-center space-x-1 px-3 py-3 border border-slate-200 rounded-l-xl bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-xs z-10 h-11"
									>
										<Clock className="w-3.5 h-3.5 text-slate-400" />
										<span>{
											schedOption === 'next_available' ? 'Next Available'
											: schedOption === 'prioritize' ? 'Prioritize'
											: schedOption === 'now' ? 'Now'
											: 'Set Date & Time'
										}</span>
									</button>
								</div>

								{/* Dropdown Options Popup */}
								{isSchedMenuOpen && (
									<div className="absolute bottom-full left-0 mb-3 w-80 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl p-4 z-[99] text-xs text-slate-100 animate-scale-in">
										{schedMenuSubView === 'options' ? (
											<div className="space-y-2">
												{/* Next Available */}
												<button
													onClick={() => { setSchedOption('next_available'); setIsSchedMenuOpen(false); }}
													className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-all text-left border ${schedOption === 'next_available' ? 'bg-blue-950/40 text-blue-100 border-blue-700/40' : 'hover:bg-neutral-800 border-transparent'}`}
												>
													<div className="flex items-start space-x-3">
														{schedOption === 'next_available' ? <Check className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0" />}
														<div>
															<p className="font-extrabold text-sm text-slate-100">Next Available</p>
															<p className="text-[11px] text-slate-400 font-semibold mt-0.5">Use the next available posting slot in your queue.</p>
														</div>
													</div>
													<div className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center flex-shrink-0 ml-1">
														<Star className="w-3 h-3 text-amber-500 fill-amber-400" />
													</div>
												</button>

												{/* Prioritize */}
												<button
													onClick={() => { setSchedOption('prioritize'); setIsSchedMenuOpen(false); }}
													className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-all text-left border ${schedOption === 'prioritize' ? 'bg-blue-950/40 text-blue-100 border-blue-700/40' : 'hover:bg-neutral-800 border-transparent'}`}
												>
													<div className="flex items-start space-x-3">
														{schedOption === 'prioritize' ? <Check className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0" />}
														<div>
															<p className="font-extrabold text-sm text-slate-100">Prioritize</p>
															<p className="text-[11px] text-slate-400 font-semibold mt-0.5">Bump your post to the top of the queue.</p>
														</div>
													</div>
												</button>

												{/* Now */}
												<button
													onClick={() => { setSchedOption('now'); setIsSchedMenuOpen(false); }}
													className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-all text-left border ${schedOption === 'now' ? 'bg-blue-950/40 text-blue-100 border-blue-700/40' : 'hover:bg-neutral-800 border-transparent'}`}
												>
													<div className="flex items-start space-x-3">
														{schedOption === 'now' ? <Check className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0" />}
														<div>
															<p className="font-extrabold text-sm text-slate-100">Now</p>
															<p className="text-[11px] text-slate-400 font-semibold mt-0.5">Publish your post right away.</p>
														</div>
													</div>
												</button>

												{/* Set Date and Time */}
												<button
													onClick={() => setSchedMenuSubView('calendar')}
													className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-all text-left border ${schedOption === 'custom' ? 'bg-blue-950/40 text-blue-100 border-blue-700/40' : 'hover:bg-neutral-800 border-transparent'}`}
												>
													<div className="flex items-start space-x-3">
														{schedOption === 'custom' ? <Check className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0" />}
														<div>
															<p className="font-extrabold text-sm text-slate-100">Set Date and Time</p>
															<p className="text-[11px] text-slate-400 font-semibold mt-0.5">{schedOption === 'custom' && customSchedDate ? new Date(customSchedDate).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Choose a specific time to post, or use our recommendation.'}</p>
														</div>
													</div>
												</button>

												{/* Customize button */}
												<button className="w-full mt-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center space-x-1.5 transition-colors shadow-sm">
													<span>Customize for each network</span>
													<span>→</span>
												</button>
											</div>
										) : (
											<div>
												{/* Calendar Month Header */}
												<div className="flex items-center justify-between pb-3 border-b border-neutral-800">
													<span className="font-extrabold text-sm text-slate-100">
														{monthNames[calMonth]} {calYear}
													</span>
													<div className="flex items-center space-x-2">
														<button
															disabled={calYear < new Date().getFullYear() || (calYear === new Date().getFullYear() && calMonth <= new Date().getMonth())}
															onClick={(e) => { e.stopPropagation(); handlePrevMonth(); }}
															className="p-1 hover:bg-neutral-800 rounded text-slate-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-opacity"
															title="Previous Month"
														>
															<ChevronLeft className="w-4 h-4" />
														</button>
														<button onClick={(e) => { e.stopPropagation(); handleNextMonth(); }} className="p-1 hover:bg-neutral-800 rounded text-slate-400 hover:text-white" title="Next Month">
															<ChevronRight className="w-4 h-4" />
														</button>
													</div>
												</div>

												{/* Days Grid */}
												<div className="grid grid-cols-7 gap-y-2 gap-x-1 justify-items-center font-bold mt-4 text-[10px]">
													{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
														<span key={`hdr-${idx}`} className="text-slate-500 font-extrabold pb-2">{d}</span>
													))}
													{Array.from({ length: new Date(calYear, calMonth, 1).getDay() }).map((_, i) => {
														const prevMonthDays = new Date(calYear, calMonth, 0).getDate();
														const day = prevMonthDays - new Date(calYear, calMonth, 1).getDay() + 1 + i;
														return <span key={`prev-${i}`} className="h-8 w-8 flex items-center justify-center text-neutral-700 select-none cursor-not-allowed text-[10px]">{day}</span>;
													})}
													{Array.from({ length: new Date(calYear, calMonth + 1, 0).getDate() }).map((_, i) => {
														const day = i + 1;
														const thisDate = new Date(calYear, calMonth, day);
														const todayObj = new Date();
														todayObj.setHours(0, 0, 0, 0);
														const isPast = thisDate < todayObj;
														const isToday = new Date().getDate() === day && new Date().getMonth() === calMonth && new Date().getFullYear() === calYear;
														const isSelected = selectedDate.getDate() === day && selectedDate.getMonth() === calMonth && selectedDate.getFullYear() === calYear;
														return (
															<button
																key={`day-${day}`}
																disabled={isPast}
																onClick={(e) => {
																	e.stopPropagation();
																	if (!isPast) handleDateSelect(day);
																}}
																className={`h-8 w-8 flex items-center justify-center rounded-full text-center font-black focus:outline-none transition-all text-[10px] ${
																	isPast
																		? 'text-neutral-600 cursor-not-allowed opacity-30 select-none'
																		: isSelected
																		? 'bg-blue-600 text-white border border-blue-400 shadow-md scale-105'
																		: isToday
																		? 'bg-blue-500/30 text-blue-300 font-black border border-blue-500/40'
																		: 'text-slate-200 hover:bg-neutral-800'
																}`}
															>
																{day}
															</button>
														);
													})}
													{Array.from({ length: 42 - (new Date(calYear, calMonth, 1).getDay() + new Date(calYear, calMonth + 1, 0).getDate()) }).map((_, i) => (
														<span key={`next-${i}`} className="h-8 w-8 flex items-center justify-center text-neutral-700 select-none cursor-not-allowed text-[10px]">{i + 1}</span>
													))}
												</div>

												{/* Time Input */}
												<div className="border-t border-neutral-800 mt-4 pt-4">
													<p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Time</p>
													<div className="flex items-center justify-between border border-blue-500 bg-blue-950/20 text-blue-400 px-3 py-2.5 rounded-xl text-xs font-semibold w-full mt-2 focus-within:ring-1 focus-within:ring-blue-500">
														<div className="flex items-center space-x-1.5">
															<Clock className="w-4 h-4 text-blue-500 mr-1.5 flex-shrink-0" />
															<input type="text" pattern="[0-9]*" inputMode="numeric" maxLength={2} value={timeHours}
																onChange={(e) => setTimeHours(e.target.value.replace(/[^0-9]/g, ''))}
																onBlur={() => { let num = parseInt(timeHours); if (isNaN(num) || num < 0 || num > 23) setTimeHours('13'); else setTimeHours(num.toString().padStart(2, '0')); }}
																className="bg-neutral-800/80 border border-blue-500/25 text-blue-400 rounded-lg px-2 py-1 w-11 text-center focus:outline-none focus:border-blue-500 text-xs font-bold" />
															<span className="text-blue-500/60 font-bold">:</span>
															<input type="text" pattern="[0-9]*" inputMode="numeric" maxLength={2} value={timeMinutes}
																onChange={(e) => setTimeMinutes(e.target.value.replace(/[^0-9]/g, ''))}
																onBlur={() => { let num = parseInt(timeMinutes); if (isNaN(num) || num < 0 || num > 59) setTimeMinutes('00'); else setTimeMinutes(num.toString().padStart(2, '0')); }}
																className="bg-neutral-800/80 border border-blue-500/25 text-blue-400 rounded-lg px-2 py-1 w-11 text-center focus:outline-none focus:border-blue-500 text-xs font-bold" />
														</div>
														<span className="text-[10px] uppercase font-black text-blue-500/80 tracking-wider">Asia/Kolkata</span>
													</div>
												</div>

												{/* Calendar Footer */}
												<div className="border-t border-neutral-800 mt-4 pt-3 flex items-center justify-between">
													<button onClick={(e) => { e.stopPropagation(); setSchedMenuSubView('options'); }}
														className="flex items-center space-x-1 px-1 py-1 hover:text-white text-slate-400 transition-colors font-extrabold text-[11px]">
														<span>←</span>
														<span>More Posting Actions</span>
													</button>
													<button onClick={(e) => { e.stopPropagation(); handleSaveCustomTime(); }}
														className="flex items-center space-x-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-lg transition-colors text-[11px]">
														<span>✓</span>
														<span>Done</span>
													</button>
												</div>
											</div>
										)}
									</div>
								)}

								{/* Action trigger button */}
								<button onClick={() => handlePublishPost()} disabled={isPublishing}
									className="relative flex-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white font-extrabold py-3 rounded-r-xl text-xs flex items-center justify-center space-x-1.5 border-none disabled:opacity-40 hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 overflow-hidden group animate-pulse-glow -ml-[1px] h-11 shadow-md">
									<div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full animate-shine z-0" />
									<Facebook className="w-4 h-4 fill-current text-white z-10" />
									<span className="z-10 uppercase tracking-wider">{schedOption === 'now' ? `Publish ${mediaType === 'REEL' ? 'Reel' : mediaType === 'STORY' ? 'Story' : 'Post'}` : 'Schedule Post'}</span>
								</button>
							</div>
						) : (
							<button disabled className="w-full bg-slate-100 text-slate-400 font-extrabold py-3 rounded-xl text-xs flex items-center justify-center space-x-1.5 border-none opacity-50 cursor-not-allowed">
								<Facebook className="w-4 h-4 fill-current text-slate-400" />
								<span className="uppercase tracking-wider">Publish Post</span>
							</button>
						)}
					</div>

					{/* ── Recent Queue & History (Matches Instagram Studio design) ── */}
					{connectedAccount && (
						<div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
							<div className="flex items-center justify-between pb-2 border-b border-slate-100">
								<h3 className="font-bold text-slate-800 text-xs flex items-center space-x-1.5">
									<Clock className="w-4 h-4 text-blue-600" />
									<span>Recent Queue & History</span>
								</h3>
								<div className="flex items-center space-x-2">
									<button onClick={refreshHistory} disabled={isRefreshingHistory} className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-slate-50 transition-colors">
										<RefreshCw className={`w-3 h-3 ${isRefreshingHistory ? 'animate-spin' : ''}`} />
									</button>
									<span className="text-[10px] text-slate-400 font-bold">{history.length} logged</span>
								</div>
							</div>

							{isLoadingHistory ? (
								<div className="space-y-2">
									{[1, 2, 3].map((n) => (
										<div key={n} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-b-0 px-2 -mx-2 rounded-xl animate-pulse">
											<div className="space-y-1.5 flex-1 pr-3">
												<div className="h-3 bg-slate-200 rounded w-2/3"></div>
												<div className="flex space-x-2">
													<div className="h-2.5 bg-slate-200 rounded w-8"></div>
													<div className="h-2.5 bg-slate-200 rounded w-16"></div>
												</div>
											</div>
											<div className="w-12 h-4.5 bg-slate-200 rounded"></div>
										</div>
									))}
								</div>
							) : history.length === 0 ? (
								<p className="text-[10px] text-slate-400 font-medium text-center py-2">No posts logged in schedule queue.</p>
							) : (
								<div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
									{history.map((item) => (
										<div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-b-0 hover:bg-slate-50/50 px-2 -mx-2 rounded-xl transition-colors">
											<div className="space-y-0.5 truncate flex-1 pr-3">
												<h4 className="font-bold text-slate-800 text-[10.5px] truncate block max-w-[180px]">{item.caption}</h4>
												<div className="flex items-center space-x-2 text-[9px] font-semibold text-slate-400">
													<span className={`px-1 rounded text-[7px] uppercase tracking-wider font-extrabold border ${item.format === 'Reel' || item.format === 'reel' ? 'bg-amber-50 text-amber-600 border-amber-100' : item.format === 'Story' || item.format === 'story' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-indigo-50 text-indigo-500 border-indigo-100'}`}>
														{item.format}
													</span>
													<span>{item.scheduledAt || 'Just now'}</span>
												</div>
											</div>

											{item.status === 'sent' && item.url ? (
												<a
													href={item.url}
													target="_blank"
													rel="noopener noreferrer"
													className="flex items-center justify-center p-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-blue-600 hover:text-blue-700 shadow-2xs hover:scale-105 active:scale-95 transition-all mr-2"
													title="View Post"
												>
													<ExternalLink className="w-3.5 h-3.5" />
												</a>
											) : null}

											{item.status === 'sent' ? (
												<span className="text-[8px] font-black uppercase text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">sent</span>
											) : item.status === 'failed' ? (
												<span className="text-[8px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">failed</span>
											) : (
												<span className="text-[8px] font-black uppercase text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">queued</span>
											)}
										</div>
									))}
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

