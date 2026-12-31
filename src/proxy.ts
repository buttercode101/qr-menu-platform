import { NextRequest, NextResponse } from 'next/server';

// Simple proxy that just checks for a session cookie
// Actual session verification happens in API routes
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // Allow public paths
  const publicPaths = [
    '/',
    '/login',
    '/signup',
    '/api/auth',
    '/api/restaurants',
    '/api/menus',
    '/api/orders',
    '/m/'
  ];
  
  const pathIsPublic = publicPaths.some(path => 
    pathname === path || pathname.startsWith(path)
  );
  
  if (pathIsPublic) {
    return NextResponse.next();
  }
  
  // Check for session cookie
  const token = request.cookies.get('session_token')?.value;
  
  if (!token) {
    // Redirect to login
    return NextResponse.redirect(new URL('/login', request.url));
  }
  
  // Session exists, let the page/api handle verification
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};