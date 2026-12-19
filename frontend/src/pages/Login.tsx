import { FormEvent, useEffect, useState } from 'react';
import { BACKEND } from '../lib/api';
import { useNavigate } from 'react-router-dom';
import { LockKeyhole, Mail } from 'lucide-react';

import { Button } from '../components/ui/button';
import { toast } from '../components/ui/toast';
import { useAuth } from '../services/context/AuthContext';

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [zohoBusy, setZohoBusy] = useState(false);

  async function startZoho() {
    setZohoBusy(true);
    setError('');
    try {
      const state = encode(crypto.getRandomValues(new Uint8Array(32)));
      const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const response = await fetch(BACKEND + '/auth/zoho/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state, challenge: encode(new Uint8Array(digest)) }),
      });
      if (!response.ok) throw new Error();
      const { url } = await response.json();
      sessionStorage.setItem('zohoLogin', JSON.stringify({ state, verifier }));
      window.location.assign(url);
    } catch {
      setError('Zoho is unavailable. Try again or sign in with your email and password.');
    } finally {
      setZohoBusy(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('code') && !params.has('error')) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    async function finishZoho() {
      setZohoBusy(true);
      try {
        const pending = JSON.parse(sessionStorage.getItem('zohoLogin') || '{}');
        sessionStorage.removeItem('zohoLogin');
        const code = params.get('code');
        if (
          !code ||
          params.has('error') ||
          !pending.verifier ||
          pending.state !== params.get('state')
        )
          throw new Error();
        await login({ code, verifier: pending.verifier });
        navigate('/', { replace: true });
      } catch {
        setError('Zoho sign-in failed. Try again with the email linked to your account.');
      } finally {
        setZohoBusy(false);
      }
    }
    void finishZoho();
  }, [login, navigate]);

  // ============================================================
  // LOGIN
  // ============================================================

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError('');
    setLoading(true);

    try {
      await login({ email, password });

      // In-app navigation only — no full page reload.
      // By the time login() resolves, AuthContext has already
      // flushSync'd isAuthenticated to true, so this is safe
      // and instant. (RequireGuest in App.tsx would also catch
      // this on its own, but navigating explicitly here keeps
      // intent clear and leaves room for a "redirect to
      // originally requested page" feature later.)
      navigate('/', { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message ? err.message : 'Login failed. Please try again.';
      setError(message);
      toast.add({ title: 'Sign-in failed', description: message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Heading */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Sign in to access your IT Management account.
        </p>
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 w-full gap-2 border-border bg-white text-slate-900 hover:bg-slate-50 hover:text-slate-900"
        disabled={loading || zohoBusy}
        loading={zohoBusy}
        onClick={startZoho}
      >
        Continue with
        <img src="/brand/zoho.svg" alt="Zoho" className="h-7 w-auto" />
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex-1 border-t border-border" />
        or sign in with email
        <span className="flex-1 border-t border-border" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Email */}
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-foreground">
            Email address
          </label>

          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              autoComplete="email"
              required
              className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-foreground">
              Password
            </label>

            <button
              type="button"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={() => {
                // TODO: Forgot password flow
              }}
            >
              Forgot password?
            </button>
          </div>

          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive-border bg-destructive-muted px-3 py-2.5 text-sm text-destructive-strong"
          >
            {error}
          </div>
        )}

        {/* Submit */}
        <Button
          type="submit"
          disabled={zohoBusy}
          loading={loading}
          size="lg"
          className="h-11 w-full justify-center"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      {/* Security Message */}
      <div className="mt-8 border-t border-border pt-5">
        <p className="text-center text-xs leading-5 text-muted-foreground">
          Your account access is protected by secure authentication. Contact your system
          administrator if you need assistance.
        </p>
      </div>
    </div>
  );
}
