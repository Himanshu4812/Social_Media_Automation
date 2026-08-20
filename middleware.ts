import { NextRequest, NextResponse } from 'next/server';

// Cookie presence is the fast first gate. Real JWT signature verification
// happens server-side in the (dashboard)/(onboarding) layouts + API routes via
// getAuthSession(), so a forged cookie still gets rejected there.
export function middleware(req: NextRequest) {
	const hasAuthCookie = req.cookies.has('auth_token');
	const { pathname } = req.nextUrl;

	if (!hasAuthCookie && (pathname.startsWith('/dashboard') || pathname.startsWith('/onboarding'))) {
		const loginUrl = req.nextUrl.clone();
		loginUrl.pathname = '/login';
		loginUrl.search = '';
		return NextResponse.redirect(loginUrl);
	}

	return NextResponse.next();
}

export const config = {
	matcher: ['/dashboard/:path*', '/onboarding/:path*'],
};