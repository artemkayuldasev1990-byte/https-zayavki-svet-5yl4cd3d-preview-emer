import { SignJWT, jwtVerify } from 'jose';

const ADMIN_EMAIL = 'yuldasheff.artem@yandex.ru';
const TOKEN_EXPIRY = '8h';

export async function onRequestPost(context) {
  const { request, env } = context;
  
  try {
    const body = await request.json();
    const { email, password, action } = body;

    if (action === 'logout') {
      return new Response(JSON.stringify({ success: true }), {
        headers: { 
          'Content-Type': 'application/json',
          'Set-Cookie': 'auth_token=; HttpOnly; Secure; SameSite=Strict; Max-Age=0; Path=/'
        }
      });
    }

    if (action === 'verify') {
      const token = getTokenFromRequest(request);
      if (!token) {
        return new Response(JSON.stringify({ valid: false }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      const jwtSecret = env.JWT_SECRET;
      if (!jwtSecret) {
        console.error('JWT_SECRET not configured in environment');
        return new Response(JSON.stringify({ valid: false }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      
      try {
        await jwtVerify(token, new TextEncoder().encode(jwtSecret));
        return new Response(JSON.stringify({ valid: true, email: ADMIN_EMAIL }), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch {
        return new Response(JSON.stringify({ valid: false }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // Login
    if (!email || !password) {
      return new Response(JSON.stringify({ error: 'Email и пароль обязательны' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (email !== ADMIN_EMAIL) {
      return new Response(JSON.stringify({ error: 'Неверные учётные данные' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Check password against env variable
    const expectedPassword = env.ADMIN_PASSWORD;
    if (!expectedPassword || password !== expectedPassword) {
      return new Response(JSON.stringify({ error: 'Неверные учётные данные' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const jwtSecret = env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('JWT_SECRET not configured in environment');
      return new Response(JSON.stringify({ error: 'Сервер не настроен' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Create JWT token
    const token = await new SignJWT({ email, role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime(TOKEN_EXPIRY)
      .sign(new TextEncoder().encode(jwtSecret));

    return new Response(JSON.stringify({ 
      success: true, 
      token,
      email: ADMIN_EMAIL
    }), {
      headers: { 
        'Content-Type': 'application/json',
        'Set-Cookie': `auth_token=${token}; HttpOnly; Secure; SameSite=Strict; Max-Age=${8 * 60 * 60}; Path=/`
      }
    });
  } catch (err) {
    console.error('Auth error:', err);
    return new Response(JSON.stringify({ error: 'Внутренняя ошибка сервера' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

function getTokenFromRequest(request) {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;
  
  const cookies = cookieHeader.split(';').map(c => c.trim());
  const authCookie = cookies.find(c => c.startsWith('auth_token='));
  return authCookie ? authCookie.split('=')[1] : null;
}
