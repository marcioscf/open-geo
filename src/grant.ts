import { SignJWT, jwtVerify } from 'jose';

export const CAPTURE_COOKIE = 'geo_markdown_capture';
export const grantLifetime = 300;
const audience = 'geo-markdown:capture';

function signingKey(secret: string): Uint8Array {
  const key = new TextEncoder().encode(secret);
  if (key.length < 32) throw new TypeError('GEO_CAPTURE_SECRET must contain at least 32 bytes');
  return key;
}

export function createCaptureGrant(secret: string, page: URL): Promise<string> {
  return new SignJWT({ pathname: page.pathname })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(page.origin)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(grantLifetime + 's')
    .sign(signingKey(secret));
}

export async function verifyCaptureGrant(request: Request, secret: string, page: URL): Promise<boolean> {
  if (request.headers.get('origin') !== page.origin) return false;
  const token = request.headers.get('cookie')?.split(';').map((pair) => pair.trim())
    .find((pair) => pair.startsWith(CAPTURE_COOKIE + '='))?.slice(CAPTURE_COOKIE.length + 1);
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, signingKey(secret), {
      algorithms: ['HS256'], issuer: page.origin, audience, maxTokenAge: grantLifetime,
    });
    return payload.pathname === page.pathname;
  } catch {
    return false;
  }
}
