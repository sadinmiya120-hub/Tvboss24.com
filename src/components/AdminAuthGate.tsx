import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';

interface AdminAuthGateProps {
  onAuthenticated: (token: string) => void;
  onBack: () => void;
}

export function AdminAuthGate({ onAuthenticated, onBack }: AdminAuthGateProps) {
  const [status, setStatus] = useState<'loading' | 'setup' | 'login' | 'error'>('loading');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchStatus = async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/status', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('api_unavailable');
      }
      const data = (await res.json()) as { configured?: boolean };
      setStatus(data.configured ? 'login' : 'setup');
    } catch (err) {
      setStatus('error');
      const isHtmlFallback = err instanceof Error && err.message === 'api_unavailable';
      setErrorMsg(
        isHtmlFallback
          ? 'লাইভ সাইটে অ্যাডমিন API এখনো সক্রিয় হয়নি। GitHub-এ নতুন কোড পুশ করে Cloudflare Pages-এ নতুন করে Deploy করুন (অথবা Preview লিংকে ব্যবহার করুন)।'
          : 'অ্যাডমিন সার্ভারের সাথে সংযোগ করা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setErrorMsg('কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড দিন।');
      return;
    }

    if (status === 'setup' && trimmed !== confirmPasscode.trim()) {
      setErrorMsg('দুটি পাসওয়ার্ড এক মেলেনি।');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = status === 'setup' ? '/api/admin/setup' : '/api/admin/login';
      const payload =
        status === 'setup'
          ? { passcode: trimmed, confirmPasscode: confirmPasscode.trim() }
          : { passcode: trimmed };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };

      if (!res.ok || !data.token) {
        setErrorMsg(data.error || 'ভুল পাসওয়ার্ড! আবার চেষ্টা করুন।');
        if (res.status === 409) {
          fetchStatus();
        }
        return;
      }

      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token);
    } catch {
      setErrorMsg('নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[70vh] bg-[#F1F3F6] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-[420px] bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-[#2E3E50] px-6 py-5 text-white flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
            {status === 'setup' ? (
              <ShieldCheck className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight">
              {status === 'setup' ? 'প্রথমবার পাসওয়ার্ড সেট করুন' : 'অ্যাডমিন প্যানেল লগইন'}
            </h1>
            <p className="text-xs text-white/75 mt-0.5">Tvboss24.com — প্রাইভেট কন্ট্রোল প্যানেল</p>
          </div>
        </div>

        <div className="p-6">
          {status === 'loading' ? (
            <div className="py-10 text-center text-sm font-medium text-slate-600">
              যাচাই করা হচ্ছে...
            </div>
          ) : status === 'error' ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={fetchStatus}
                className="w-full py-2.5 rounded-lg bg-[#2E3E50] hover:bg-[#1E2B37] text-white text-sm font-semibold cursor-pointer"
              >
                আবার চেষ্টা করুন
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {status === 'setup' && (
                <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                  প্রথমবার প্রবেশ করার জন্য আপনার পছন্দের অ্যাডমিন পাসওয়ার্ড সেট করুন। একবার সেট
                  হলে এটি লক হয়ে যাবে এবং পরবর্তীতে শুধু এই পাসওয়ার্ড দিয়েই প্যানেল খোলা যাবে।
                </p>
              )}

              <div>
                <label
                  htmlFor="admin-passcode-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  {status === 'setup' ? 'নতুন পাসওয়ার্ড' : 'অ্যাডমিন পাসওয়ার্ড'}
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-passcode-input"
                    type={showPasscode ? 'text' : 'password'}
                    autoFocus
                    autoComplete={status === 'setup' ? 'new-password' : 'current-password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="পাসওয়ার্ড লিখুন"
                    className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {status === 'setup' && (
                <div>
                  <label
                    htmlFor="admin-passcode-confirm"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    পাসওয়ার্ড নিশ্চিত করুন
                  </label>
                  <input
                    id="admin-passcode-confirm"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="আবার একই পাসওয়ার্ড লিখুন"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E3E50]"
                  />
                </div>
              )}

              {errorMsg && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-[#E61E1E] hover:bg-[#C81818] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'যাচাই হচ্ছে...'
                  : status === 'setup'
                    ? 'সেট করে প্রবেশ করুন'
                    : 'প্রবেশ করুন'}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onBack}
            className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>মূল সাইটে ফিরে যান</span>
          </button>
        </div>
      </div>
    </div>
  );
}
