import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSearch,
  Link2,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { api } from '../api';
import { useTheme } from '../context/ThemeContext';
import type { AiStatus, AuthUser } from '../types';

interface LoginPageProps {
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_EMAIL = 'judge@proofix.ai';
const DEMO_PASS = 'ProofixDemo2026!';
const ROLE_OPTIONS = [
  'Security Engineer',
  'Compliance Auditor',
  'Product Lead',
  'Judge / Reviewer',
];

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Security Engineer');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getHealth()
      .then((res) => {
        if (active) setAiStatus(res.ai);
      })
      .catch(() => {
        if (active) setAiStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email: trimmedEmail, password })
          : await api.register({ name: name.trim(), email: trimmedEmail, password, role });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASS);
    setMode('login');
    setDemoLoading(true);
    try {
      const res = await api.login({ email: DEMO_EMAIL, password: DEMO_PASS });
      onAuthenticated(res.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not sign in with the demo account. Ensure the backend is running.'
      );
    } finally {
      setDemoLoading(false);
    }
  };

  const isBusy = submitting || demoLoading;

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] cyber-grid-bg flex flex-col lg:flex-row">
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute right-4 top-4 z-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-2.5 text-[var(--text-secondary)] backdrop-blur-md hover:border-cyan-500/40 hover:text-cyan-400 transition-colors cursor-pointer"
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        aria-label="Toggle color theme"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* Left Brand Showcase Panel */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#071326] via-[#0c1d3a] to-[#083344] p-8 sm:p-12 lg:w-[50%] xl:w-[52%] text-white border-b lg:border-b-0 lg:border-r border-cyan-500/20">
        {/* Decorative ambient glow */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative z-10">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-cyan-400 text-white shadow-lg shadow-cyan-500/25">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xl font-extrabold tracking-tight text-white">PROOFIX</span>
                <span className="rounded bg-cyan-400/20 border border-cyan-400/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  AI
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-300 tracking-wide">
                Grounded Spec-to-Compliance Checker
              </p>
            </div>
          </div>

          {/* Headline */}
          <div className="mt-12 lg:mt-16 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
              <Sparkles className="h-3 w-3" />
              Evidence-Grounded Security Audits
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
              Don’t just claim compliance.{' '}
              <span className="text-cyan-400">Prove it with evidence.</span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Analyse software architecture specs, API security policies, and technical documentation against formal compliance controls—with verbatim citations, preserved page numbers, contradiction detection, and zero fabricated proof.
            </p>
          </div>

          {/* Feature Highlights */}
          <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {[
              {
                icon: FileSearch,
                title: '8-Step Pipeline',
                desc: 'Real PDF, DOCX & TXT extraction with semantic vector retrieval.',
              },
              {
                icon: Link2,
                title: 'Full Traceability',
                desc: 'Every verdict links directly to source document & page number.',
              },
              {
                icon: CheckCircle2,
                title: 'Zero Guesswork',
                desc: 'Detects negations, vague claims, and cross-document conflicts.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-400/15 bg-slate-900/45 p-3.5 backdrop-blur-sm"
                >
                  <Icon className="h-4 w-4 text-cyan-400" />
                  <p className="mt-2 text-xs font-bold text-white">{item.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Status */}
        <div className="relative z-10 mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-400/15 pt-5 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus
                  ? aiStatus.is_local_fallback
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                  : 'bg-slate-400'
              }`}
            />
            {aiStatus ? aiStatus.label : 'Connecting to verification backend...'}
          </span>
          <span className="font-mono text-[10px] text-cyan-300/90">SQLite Session Auth · HttpOnly</span>
        </div>
      </section>

      {/* Right Authentication Form Panel */}
      <section className="flex flex-1 items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="surface-card w-full max-w-md rounded-2xl p-6 sm:p-8 animate-fade-in">
          <div>
            <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
              {mode === 'login' ? 'Sign in to PROOFIX AI' : 'Create your workspace account'}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {mode === 'login'
                ? 'Access your compliance documents, requirements, and audit reports.'
                : 'Register an auditor or engineer account stored securely in SQLite.'}
            </p>
          </div>

          {/* Sign In / Register Switch */}
          <div className="mt-5 grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Error Alert */}
          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                      autoComplete="name"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-10 pr-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/60 focus:outline-none transition-colors"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-role"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Role
                  </label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-cyan-500/60 focus:outline-none"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-10 pr-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/60 focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-10 pr-10 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/60 focus:outline-none transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-cyan-400 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            Hackathon Demo Access
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          {/* Demo Account Button */}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleDemoLogin}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 py-2.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {demoLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Signing into Demo Workspace...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Continue with Judge Demo Account
              </>
            )}
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-[var(--text-muted)]">
            Demo credentials: <span className="font-mono text-[var(--text-secondary)]">{DEMO_EMAIL}</span>{' '}
            /{' '}
            <span className="font-mono text-[var(--text-secondary)]">{DEMO_PASS}</span>
            <br />
            Sample workspace only — not formal regulatory certification.
          </p>
        </div>
      </section>
    </div>
  );
};
