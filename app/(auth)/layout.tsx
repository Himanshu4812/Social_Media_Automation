import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthSession } from '@/lib/auth/jwt';

// Redirects users with a valid session away from the public auth pages.
// Server-side verification (not cookie presence) so expired/fake cookies simply
// render the login/signup page instead of creating a redirect loop.
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
	const session = await getAuthSession();
	if (session) {
		redirect('/dashboard');
	}

	return <>{children}</>;
}