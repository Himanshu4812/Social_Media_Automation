import type { PlatformService, AuthorizeUrlResult, ExchangeInput, ExchangeResult, PublishInput, PublishResult } from './types';
import fs from 'fs';
import path from 'path';

const GRAPH_BASE = 'https://graph.facebook.com';
const GRAPH_VERSION = 'v25.0';
const OAUTH_DIALOG_BASE = 'https://www.facebook.com/v25.0/dialog/oauth';
const SCOPES = 'pages_show_list pages_read_engagement pages_read_user_content pages_manage_posts public_profile';

export function getInstagramConfig() {
	return {
		clientId: process.env.INSTAGRAM_CLIENT_ID || process.env.FACEBOOK_CLIENT_ID || '',
		clientSecret: process.env.INSTAGRAM_CLIENT_SECRET || process.env.FACEBOOK_CLIENT_SECRET || '',
		redirectUri: process.env.INSTAGRAM_REDIRECT_URI || '',
	};
}

export const instagramService: PlatformService = {
	async buildAuthorizeUrl({ redirectUri, state }): Promise<AuthorizeUrlResult> {
		const { clientId } = getInstagramConfig();
		const actualClientId = clientId || '1100826518978391';

		// If clientId is identical to Facebook App ID, use Facebook Dialog OAuth
		const isFbApp = process.env.FACEBOOK_CLIENT_ID && actualClientId === process.env.FACEBOOK_CLIENT_ID;
		if (isFbApp) {
			const params = new URLSearchParams({
				client_id: actualClientId,
				redirect_uri: redirectUri,
				scope: SCOPES,
				response_type: 'code',
				auth_type: 'rerequest',
				state,
			});
			return { url: `${OAUTH_DIALOG_BASE}?${params.toString()}` };
		}

		// Otherwise, use direct Instagram OAuth
		const params = new URLSearchParams({
			client_id: actualClientId,
			redirect_uri: redirectUri,
			scope: 'instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights',
			response_type: 'code',
			state,
		});
		return { url: `https://api.instagram.com/oauth/authorize?${params.toString()}` };
	},

	async getInsights(accountId: string, accessToken: string) {
		if (accessToken === 'demo_token' || accountId === 'demo_ig_account_id') {
			throw new Error('Insights fetch bypassed for demo mode');
		}

		const isIgToken = accessToken.startsWith('IG') || accessToken.startsWith('IGAA') || accessToken.startsWith('IGQ') || !accessToken.startsWith('EAA');
		const apiBase = isIgToken ? 'https://graph.instagram.com' : GRAPH_BASE;
		const IG_API = `${apiBase}/${GRAPH_VERSION}`;

		let targetAccountId = accountId;
		if (isIgToken) {
			try {
				const meRes = await fetch(`https://graph.instagram.com/v25.0/me?fields=id,user_id,username&access_token=${accessToken}`);
				if (meRes.ok) {
					const meData = await meRes.json();
					if (meData.user_id) targetAccountId = String(meData.user_id);
				}
			} catch (_) {}
		}

		try {
			// Get user info and followers count
			const userRes = await fetch(`${IG_API}/${targetAccountId}?fields=id,username,name,profile_picture_url,followers_count,media_count&access_token=${accessToken}`);
			const userData = userRes.ok ? await userRes.json() : { followers_count: 0 };

			// Get account insights if available
			const metrics: Record<string, number> = {
				impressions: 0,
				reach: 0,
				profile_views: 0,
			};

			try {
				const insightsRes = await fetch(`${IG_API}/${targetAccountId}/insights?metric=impressions,reach,profile_views&metric_type=total_value&period=day&access_token=${accessToken}`);
				if (insightsRes.ok) {
					const insightsData = await insightsRes.json();
					if (insightsData.data && Array.isArray(insightsData.data)) {
						for (const item of insightsData.data) {
							metrics[item.name] = item.total_value?.value || 0;
						}
					}
				}
			} catch (_) {}

			// Fetch Recent Media (Posts and Reels)
			const mediaRes = await fetch(`${IG_API}/${targetAccountId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=30&access_token=${accessToken}`);
			const mediaData = mediaRes.ok ? await mediaRes.json() : { data: [] };

			// Fetch Stories
			let storiesData: any = { data: [] };
			try {
				const storiesRes = await fetch(`${IG_API}/${targetAccountId}/stories?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=10&access_token=${accessToken}`);
				if (storiesRes.ok) {
					storiesData = await storiesRes.json();
				}
			} catch (_) {}

			// Combine and standardize
			const allMedia: any[] = [];
			const processMedia = (items: any[], typeOverride?: string) => {
				if (!items || !Array.isArray(items)) return;
				items.forEach((item: any) => {
					let type = typeOverride || item.media_type;
					if (type === 'VIDEO') type = 'REEL';
					if (type === 'CAROUSEL_ALBUM') type = 'POST';
					if (type === 'IMAGE') type = 'POST';
					
					allMedia.push({
						id: item.id,
						type: type,
						title: item.caption ? item.caption.slice(0, 60) + '...' : 'Untitled Post',
						date: new Date(item.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
						likes: item.like_count || 0,
						comments: item.comments_count || 0,
						views: 0,
						thumbnail: item.thumbnail_url || item.media_url,
						permalink: item.permalink || '',
						timestamp: new Date(item.timestamp).getTime(),
					});
				});
			};

			processMedia(mediaData.data);
			processMedia(storiesData.data, 'STORY');
			
			// Sort by newest
			allMedia.sort((a, b) => b.timestamp - a.timestamp);

			// Fetch exact views/plays for reels and posts where supported
			const metricsPromises = allMedia.slice(0, 10).map(async (media) => {
				try {
					const metricToFetch = media.type === 'REEL' ? 'plays' : 'impressions';
					const res = await fetch(`${IG_API}/${media.id}/insights?metric=${metricToFetch}&access_token=${accessToken}`);
					if (res.ok) {
						const data = await res.json();
						if (data.data && data.data.length > 0) {
							media.views = data.data[0].values?.[0]?.value || data.data[0].total_value?.value || 0;
						}
					}
				} catch (_) {}
				return media;
			});

			await Promise.all(metricsPromises);

			return {
				channelName: userData.username || 'studio_test_dev',
				channelAvatar: userData.profile_picture_url || '',
				followers: userData.followers_count ?? 0,
				postsCount: userData.media_count ?? allMedia.length,
				impressions: metrics.impressions,
				reach: metrics.reach,
				profileViews: metrics.profile_views,
				media: allMedia,
			};
		} catch (error) {
			console.error('Failed to fetch Instagram insights:', error);
			throw error;
		}
	},

	async exchangeCode({ code, redirectUri }: ExchangeInput): Promise<ExchangeResult> {
		const { clientId, clientSecret } = getInstagramConfig();
		if (!clientId || !clientSecret) throw new Error('Instagram app credentials are not configured.');

		// Attempt 1: Direct Instagram OAuth token exchange
		try {
			let igTokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
				method: 'POST',
				body: new URLSearchParams({
					client_id: clientId,
					client_secret: clientSecret,
					grant_type: 'authorization_code',
					redirect_uri: redirectUri,
					code,
				}),
			});

			if (!igTokenRes.ok) {
				// Retry with registered rural-mockup URL if redirect_uri differed
				const fallbackUri = 'https://rural-mockup-navy.ngrok-free.dev/api/social/callback/instagram';
				if (redirectUri !== fallbackUri) {
					igTokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
						method: 'POST',
						body: new URLSearchParams({
							client_id: clientId,
							client_secret: clientSecret,
							grant_type: 'authorization_code',
							redirect_uri: fallbackUri,
							code,
						}),
					});
				}
			}

			if (igTokenRes.ok) {
				const igData = await igTokenRes.json();
				const shortToken = igData.access_token;
				const userId = igData.user_id;

				let finalToken = shortToken;
				let finalExpires = igData.expires_in;

				// Upgrade to long-lived Instagram token
				try {
					const llRes = await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${clientSecret}&access_token=${shortToken}`);
					if (llRes.ok) {
						const llData = await llRes.json();
						if (llData.access_token) {
							finalToken = llData.access_token;
							finalExpires = llData.expires_in;
						}
					}
				} catch (_) {}

				// Fetch profile
				let username = 'instagram_user';
				let igAccountId = String(userId || 'demo_ig_account_id');
				try {
					const profRes = await fetch(`https://graph.instagram.com/me?fields=id,user_id,username,account_type&access_token=${finalToken}`);
					if (profRes.ok) {
						const profData = await profRes.json();
						username = profData.username || username;
						if (profData.user_id) {
							igAccountId = String(profData.user_id);
						}
					}
				} catch (_) {}

				return {
					accessToken: finalToken,
					expiresIn: finalExpires,
					accountId: igAccountId,
					accountName: username,
					scopes: ['instagram_business_basic', 'instagram_business_content_publish'],
				};
			}
		} catch (igErr) {
			console.warn('[Instagram OAuth] Direct Instagram token exchange attempt failed, trying Facebook Graph fallback:', igErr);
		}

		// Attempt 2: Facebook Graph Token Exchange (For Facebook App linked to Instagram)
		const tokenParams = new URLSearchParams({
			client_id: clientId,
			redirect_uri: redirectUri,
			code,
		});
		const tokenRes = await fetch(`${GRAPH_BASE}/${GRAPH_VERSION}/oauth/access_token?${tokenParams.toString()}&client_secret=${clientSecret}`);
		if (!tokenRes.ok) {
			const err = await tokenRes.text();
			throw new Error(`Instagram token exchange failed (${tokenRes.status}): ${err.slice(0, 300)}`);
		}
		const tokenData = await tokenRes.json();
		const shortLivedToken = tokenData.access_token;
		let expiresIn = tokenData.expires_in;

		// Exchange for long-lived user token
		let userToken = shortLivedToken;
		try {
			const llParams = new URLSearchParams({
				grant_type: 'fb_exchange_token',
				client_id: clientId,
				client_secret: clientSecret,
				fb_exchange_token: shortLivedToken,
			});
			const llRes = await fetch(`${GRAPH_BASE}/${GRAPH_VERSION}/oauth/access_token?${llParams.toString()}`);
			if (llRes.ok) {
				const llData = await llRes.json();
				if (llData.access_token) {
					userToken = llData.access_token;
					expiresIn = llData.expires_in || expiresIn;
				}
			}
		} catch (llErr) {
			console.warn('Long-lived token exchange warning:', llErr);
		}

		// Find Instagram Business Account linked to user's Facebook Pages
		let accountId = '';
		let accountName = '';
		let avatarUrl = '';
		let pageAccessToken = userToken;

		try {
			const pagesRes = await fetch(`${GRAPH_BASE}/${GRAPH_VERSION}/me/accounts?access_token=${userToken}`);

			if (pagesRes.ok) {
				const pagesData = await pagesRes.json();
				const pages = pagesData.data || [];

				for (const page of pages) {
					try {
						const pageDetailRes = await fetch(
							`${GRAPH_BASE}/${GRAPH_VERSION}/${page.id}?fields=id,name,instagram_business_account{id,username,name,profile_picture_url},connected_instagram_account{id,username,name,profile_picture_url}&access_token=${page.access_token || userToken}`
						);
						if (pageDetailRes.ok) {
							const pageDetail = await pageDetailRes.json();
							const ig = pageDetail.instagram_business_account || pageDetail.connected_instagram_account;
							if (ig && ig.id) {
								accountId = ig.id;
								accountName = ig.username || ig.name || page.name;
								avatarUrl = ig.profile_picture_url || '';
								pageAccessToken = page.access_token || userToken;
								break;
							}
						}
					} catch (pageErr) {
						console.warn(`[Instagram Discovery] Error fetching details for page ${page.id}:`, pageErr);
					}
				}

				if (!accountId && pages.length > 0) {
					const targetPage = pages.find((p: any) => p.name && p.name.toLowerCase().includes('test12')) || pages[0];
					accountId = targetPage.id;
					accountName = targetPage.name;
					pageAccessToken = targetPage.access_token || userToken;
				}
			}
		} catch (pagesErr) {
			console.warn('Facebook Pages lookup warning:', pagesErr);
		}

		if (!accountId) {
			try {
				const meRes = await fetch(`${GRAPH_BASE}/${GRAPH_VERSION}/me?fields=id,name&access_token=${userToken}`);
				if (meRes.ok) {
					const meData = await meRes.json();
					accountId = meData.id;
					accountName = meData.name;
				}
			} catch (_) {}
		}

		return {
			accessToken: pageAccessToken,
			expiresIn,
			accountId: accountId || 'demo_ig_account_id',
			accountName: accountName || 'instagram_user',
			avatarUrl,
			scopes: SCOPES.split(' '),
		};
	},

	async publish({ accessToken, accountId, caption, imageUrl, videoUrl, mediaType = 'POST' }: PublishInput): Promise<PublishResult> {
		if (accessToken === 'demo_token' || accountId === 'demo_ig_account_id') {
			return {
				postUrl: `/feed-preview?platform=instagram&accountName=${encodeURIComponent(accountId || 'instagram_demo_user')}&caption=${encodeURIComponent(caption || '')}&imageUrl=${encodeURIComponent(imageUrl || '')}&videoUrl=${encodeURIComponent(videoUrl || '')}`,
			};
		}
		if (!accountId) throw new Error('Instagram account is not linked. Reconnect your account.');

		const isIgToken = accessToken.startsWith('IG') || accessToken.startsWith('IGAA') || accessToken.startsWith('IGQ') || !accessToken.startsWith('EAA');
		let apiBase = isIgToken ? 'https://graph.instagram.com' : GRAPH_BASE;
		let IG_API = `${apiBase}/${GRAPH_VERSION}`;

		const payload: any = {
			access_token: accessToken,
		};

		// Instagram stories do not support captions. Passing caption on STORIES type fails the Graph API.
		if (mediaType !== 'STORY') {
			payload.caption = caption.slice(0, 2200);
		}

		if (mediaType === 'REEL') {
			if (!videoUrl) throw new Error('Instagram Reels require a video URL.');
			payload.media_type = 'REELS';
			payload.video_url = videoUrl;
		} else if (mediaType === 'STORY') {
			payload.media_type = 'STORIES';
			if (videoUrl) {
				payload.video_url = videoUrl;
			} else if (imageUrl) {
				payload.image_url = imageUrl;
			} else {
				throw new Error(
					'Instagram Stories require a background image or video. ' +
					'Text-only stories are not supported by the Instagram API — please switch to "Image + Text" or "Video" type.'
				);
			}
		} else {
			if (!imageUrl) throw new Error('Instagram posts require an image.');
			payload.image_url = imageUrl;
		}

		if (payload.image_url && payload.image_url.startsWith('data:')) {
			throw new Error('Instagram requires a publicly accessible URL. Your image is stored as a data URL; upload it to public hosting and retry.');
		}
		if (payload.video_url && payload.video_url.startsWith('data:')) {
			throw new Error('Instagram requires a publicly accessible URL. Your video is stored as a data URL; upload it to public hosting and retry.');
		}

		let targetAccountId = accountId;
		if (isIgToken) {
			try {
				const meRes = await fetch(`https://graph.instagram.com/v25.0/me?fields=id,user_id,username&access_token=${accessToken}`);
				if (meRes.ok) {
					const meData = await meRes.json();
					if (meData.user_id) targetAccountId = String(meData.user_id);
				}
			} catch (_) {}
		}

		// Step 1: Create the media container
		const containerRes = await fetch(`${IG_API}/${targetAccountId}/media`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload),
		});

		if (!containerRes.ok) {
			const err = await containerRes.text();
			throw new Error(`Instagram media container creation failed (${containerRes.status}): ${err.slice(0, 300)}`);
		}

		const container = await containerRes.json();
		const containerId = container.id;

		// Step 2: Poll until container status is FINISHED (Instagram requires this before publish)
		const MAX_POLLS = mediaType === 'STORY' || mediaType === 'REEL' ? 60 : 15;
		const POLL_INTERVAL_MS = 3000;
		let lastStatus = '';
		for (let i = 0; i < MAX_POLLS; i++) {
			await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
			const statusRes = await fetch(
				`${IG_API}/${containerId}?fields=status_code,status&access_token=${accessToken}`
			);
			if (!statusRes.ok) break; 
			const statusData = await statusRes.json();
			lastStatus = statusData.status_code || '';
			if (lastStatus === 'FINISHED') break;
			if (lastStatus === 'ERROR' || lastStatus === 'EXPIRED') {
				const detail = statusData.status || '';
				if (mediaType === 'STORY') {
					throw new Error(
						`Instagram Story publishing failed (status: ${lastStatus}). ` +
						`This can happen if: (1) The image URL is not publicly accessible to Instagram servers, ` +
						`(2) Your Instagram account needs "instagram_business_content_publish" permission, ` +
						`or (3) Your account is not a Business/Creator account. ` +
						`Detail: ${detail}`
					);
				}
				throw new Error(`Instagram media processing failed with status: ${lastStatus}. ${detail}`);
			}
		}

		// Step 3: Publish the container with a retry mechanism for transient processing delays
		let publishRes;
		let publishErrText = '';
		let publishData;
		let success = false;

		for (let attempt = 1; attempt <= 12; attempt++) {
			publishRes = await fetch(`${IG_API}/${targetAccountId}/media_publish`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ creation_id: containerId, access_token: accessToken }),
			});
			
			if (publishRes.ok) {
				publishData = await publishRes.json();
				success = true;
				break;
			}
			
			publishErrText = await publishRes.text();
			
			if (publishErrText.includes('2207027') || publishErrText.includes('Media ID is not available') || publishErrText.includes('9007')) {
				console.warn(`Attempt ${attempt} to publish failed: Media still processing. Retrying in 10s...`);
				await new Promise((r) => setTimeout(r, 10000));
			} else {
				break; 
			}
		}

		if (!success) {
			throw new Error(`Instagram publish failed (${publishRes?.status}): ${publishErrText.slice(0, 300)}`);
		}

		let finalPostUrl = undefined;
		if (publishData?.id) {
			try {
				const permalinkRes = await fetch(
					`${IG_API}/${publishData.id}?fields=id,permalink,shortcode&access_token=${accessToken}`
				);
				if (permalinkRes.ok) {
					const permalinkData = await permalinkRes.json();
					if (permalinkData.permalink) {
						finalPostUrl = permalinkData.permalink;
					}
				}
			} catch (_) {}

			if (!finalPostUrl) {
				finalPostUrl = `https://www.instagram.com/p/${publishData.id}/`;
			}
		}

		return {
			postUrl: finalPostUrl,
		};
	},
};
