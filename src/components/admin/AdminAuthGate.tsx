import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Shield } from 'lucide-react';

interface AdminAuthGateProps {
  token: string | null;
  onAuthenticated: (token: string) => void;
  onBackToStore: () => void;
}

export function AdminAuthGate({
  token,
  onAuthenticated,
  onBackToStore,
}: AdminAuthGateProps) {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'claim' | 'login'>('login');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function checkStatus() {
      setLoading(true);
      try {
        const res = await fetch('/api/admin/auth-status', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.authenticated && token) {
          onAuthenticated(token);
          return;
        }
        setMode(data.configured ? 'login' : 'claim');
      } catch {
        if (!cancelled) {
          setError('Unable to reach server authentication service.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    checkStatus();
    return () => {
      cancelled = true;
    };
  }, [token, onAuthenticated]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'claim') {
      if (password.length < 8) {
        setError('Choose a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'claim' ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      if (data.token) {
        onAuthenticated(data.token);
      }
    } catch {
      setError('Network error during authentication.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-md mx-auto px-4 py-20 text-center">
        <p className="text-sm text-[#475569]">Verifying admin access...</p>
      </main>
    );
  }

  return (
    <main className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-7">
        <div className="w-10 h-10 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center text-[#0F172A] mb-4">
          {mode === 'claim' ? <Shield className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
        </div>

        <h1 className="font-display text-xl font-bold text-[#0F172A]">
          {mode === 'claim' ? 'Initial Admin Setup' : 'Operations Console Sign In'}
        </h1>
        <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
          {mode === 'claim'
            ? 'Set the primary administrator password for Vektor BD. This one-time setup locks once claimed.'
            : 'Enter your administrator password to manage orders, suppliers, and catalog margins.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-[#0F172A] mb-1.5">
              {mode === 'claim' ? 'Create Admin Password' : 'Admin Password'}
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={mode === 'claim' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {mode === 'claim' && (
            <div>
              <label htmlFor="admin-password-confirm" className="block text-xs font-medium text-[#0F172A] mb-1.5">
                Confirm Password
              </label>
              <input
                id="admin-password-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-[#1E293B] disabled:opacity-50"
          >
            {submitting
              ? 'Processing...'
              : mode === 'claim'
                ? 'Claim Admin Access'
                : 'Sign In to Console'}
          </button>
        </form>

        <button
          type="button"
          onClick={onBackToStore}
          className="mt-4 w-full py-2 text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
        >
          Return to Storefront
        </button>
      </div>
    </main>
  );
}
