import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { zohoConfig } from '../zoho-auth/zoho-oauth.config';

function settings() {
  const { accounts, clientId, clientSecret } = zohoConfig();
  const redirect =
    process.env.ZOHO_LOGIN_REDIRECT_URI ||
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173/login');
  if (!clientId || !clientSecret || !/^(https:\/\/|http:\/\/localhost[:/])/.test(redirect))
    throw new ServiceUnavailableException('Zoho login is not configured.');
  return { accounts, clientId, clientSecret, redirect };
}

export function zohoAuthorization(state: string, challenge: string) {
  const { accounts, clientId, redirect } = settings();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return accounts + '/oauth/v2/auth?' + params;
}

export async function zohoEmail(code: string, verifier: string): Promise<string> {
  const { accounts, clientId, clientSecret, redirect } = settings();
  try {
    // Only accept ID tokens directly from the configured issuer over authenticated
    // TLS (OIDC Core 3.1.3.7). Never accept a browser-supplied token or follow redirects.
    const response = await fetch(accounts + '/oauth/v2/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirect,
      }),
    });
    if (!response.ok) throw new Error();
    const { id_token } = (await response.json()) as { id_token: string };
    const parts = id_token.split('.');
    if (parts.length !== 3 || !parts[2]) throw new Error();
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (
      ![accounts, new URL(accounts).host].includes(claims.iss) ||
      claims.aud !== clientId ||
      (claims.azp && claims.azp !== clientId) ||
      !claims.sub ||
      !Number.isFinite(claims.exp) ||
      claims.exp * 1000 <= Date.now() ||
      claims.email_verified !== true ||
      !isEmail(claims.email)
    )
      throw new Error();
    return claims.email.toLowerCase();
  } catch {
    throw new UnauthorizedException('Zoho sign-in failed.');
  }
}
