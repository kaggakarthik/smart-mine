import React, { useState } from 'react';
import { Lock, ShieldCheck, Truck, UserCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../services/api';
import type { AdminUser } from '../types/mine';

interface AuthScreenProps {
  needsSetup: boolean;
  envPasscodeConfigured: boolean;
  onAuthenticated: (admin: AdminUser, token: string) => void;
}

export function AuthScreen({
  needsSetup,
  envPasscodeConfigured,
  onAuthenticated,
}: AuthScreenProps) {
  const [username, setUsername] = useState('mineadmin');
  const [fullName, setFullName] = useState('Chief Dispatch Administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (username.trim().length < 3) {
        setError('Username must be at least 3 characters.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const payload = needsSetup
        ? { username: username.trim(), fullName: fullName.trim(), password }
        : { username: username.trim(), password };

      const res = await apiFetch<{ token: string; admin: AdminUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setAuthToken(res.token);
      onAuthenticated(res.admin, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B111E] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#131C2E] border border-[#263349] rounded-lg p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-md bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Truck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">
              MineFleet Ops
            </h1>
            <p className="text-xs text-slate-400">
              Smart Mine Logistics & Dispatch Control
            </p>
          </div>
        </div>

        <div className="border-t border-[#263349] pt-6">
          <h2 className="text-base font-semibold text-slate-100 mb-1">
            {needsSetup
              ? 'Initialize Administrator Account'
              : 'Administrator Sign In'}
          </h2>
          <p className="text-xs text-slate-400 mb-5 leading-relaxed">
            {needsSetup
              ? 'Create the primary mine operations administrator credentials to lock this workspace and enable dispatch control.'
              : envPasscodeConfigured
                ? 'Enter the configured administrator passcode to access fleet operations.'
                : 'Sign in with your mine operations administrator credentials.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-md bg-red-950/50 border border-red-700/60 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!envPasscodeConfigured && (
              <div>
                <label
                  htmlFor="auth-username"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Administrator Username
                </label>
                <div className="relative">
                  <UserCheck
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    placeholder="mineadmin"
                  />
                </div>
              </div>
            )}

            {needsSetup && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Full Name / Title
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  placeholder="Chief Dispatch Administrator"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {envPasscodeConfigured ? 'Administrator Passcode' : 'Password'}
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type="password"
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  placeholder={needsSetup ? 'Minimum 6 characters' : 'Enter password'}
                />
              </div>
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="auth-confirm"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-[#0B111E] border border-[#2C3B54] rounded-md px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Verifying...'
                  : needsSetup
                    ? 'Create Admin & Enter Console'
                    : 'Sign In to Dispatch Console'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
