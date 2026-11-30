import { jwtVerify } from 'jose';

const PUBLIC_PATHS = ['/api/auth', '/api/requests'];

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = newURL(request.url);
  const path = url.pathname;

  // Skip auth for public API endpoints and static assets
  if (path.startsWith('/api/auth') || 
      (path.startsWith('/api/requests') && request.method === 'POST') ||
      path.match(/\.(js|css|png|jpg|jpeg|svg|ico|woff|woff2)$/)) {
    return next();
  }

  // Protect admin pages and admin API endpoints
  if (path.startsWith('/admin') || 
      (path.startsWith('/api/requests') && ['GET', 'PATCH', 'DELETE'].includes(request.method))) {
    
    const token = getTokenFromRequest(request);
    if (!token) {
      if (path.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'Требуется авторизация' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      // Redirect to login for admin pages
      return new Response(null, {
        status: 302,
        headers: { 'Location': '/admin.html?login=required' }
      });
    }

    const jwtSecret = env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('JWT_SECRET not configured in environment');
      if (path.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'Сервер не настроен' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(null, {
        status: 302,
        headers: { 'Location': '/admin.html?login=error' }
      });
    }

    try {
      await jwtVerify(token, new TextEncoder().encode(jwtSecret));
      return next();
    } catch {
      if (path.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'Недействительный токен' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(null, {
        status: 302,
        headers: { 'Location': '/admin.html?login=expired' }
      });
    }
  }

  return next();
}

function getTokenFromRequest(request) {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;
  
  const cookies = cookieHeader.split(';').map(c => c.trim());
  const authCookie = cookies.find(c => c.startsWith('auth_token='));
  return authCookie ? authCookie.split('=')[1] : null;
}
