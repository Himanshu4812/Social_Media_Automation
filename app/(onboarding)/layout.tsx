import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthSession } from '@/lib/auth/jwt';
import { dbConnect } from '@/lib/db/mongoose';
import { BrandProfile } from '@/models/BrandProfile';
import { memoryStore } from '@/lib/db/memoryStore';

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
	const session = await getAuthSession();
	if (!session) {
		redirect('/login');
	}

	let hasProfile = false;
	try {
		await dbConnect();
		const profile = await BrandProfile.findOne({ userId: session.userId });
		if (profile) {
			hasProfile = true;
		}
	} catch (dbErr) {
		const memProfile = memoryStore.getBrandProfile(session.userId);
		if (memProfile) {
			hasProfile = true;
		}
	}

	if (hasProfile) {
		redirect('/dashboard');
	}

	return <>{children}</>;
}