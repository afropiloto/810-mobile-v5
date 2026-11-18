'use client';

import {useState} from 'react';
import {LogOut, Trash2, X} from 'lucide-react';
import type {MeView} from '@/lib/view/types';

interface AccountDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  me: MeView;
  onUpdateHandle: (handle: string) => Promise<boolean>;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<boolean>;
}

/** Account: handle, sign out, delete account, legal links. */
export default function AccountDrawer({isOpen, onClose, me, onUpdateHandle, onSignOut, onDeleteAccount}: AccountDrawerProps) {
  const [handle, setHandle] = useState(me.handle ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  if (!isOpen) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await onUpdateHandle(handle);
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    const ok = await onDeleteAccount();
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-zinc-950 p-5 sm:p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-zinc-50">Account</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={save} className="space-y-2">
          <label htmlFor="handle-input" className="block text-xs font-medium text-zinc-400">
            Handle (shown on the leaderboard)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-zinc-500">@</span>
              <input
                id="handle-input"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                maxLength={20}
                autoCapitalize="none"
                autoCorrect="off"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 pl-8 pr-3 text-sm text-zinc-100 focus:border-[#CCFF00] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !handle.trim() || handle === me.handle}
              className="min-h-[44px] rounded-xl bg-[#CCFF00] px-4 text-xs font-bold text-zinc-950 disabled:opacity-40 cursor-pointer"
            >
              Save
            </button>
          </div>
          <p className="text-[11px] text-zinc-500">3-20 characters: letters, numbers and _.</p>
        </form>

        {me.isAdmin && (
          <a
            href="/admin"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#CCFF00]/40 bg-[#CCFF00]/10 text-sm font-semibold text-[#CCFF00]"
          >
            Admin console
          </a>
        )}

        <button
          type="button"
          onClick={() => {
            onSignOut();
            onClose();
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 text-sm font-semibold text-zinc-100 cursor-pointer"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>

        <div className="space-y-2 rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/5 p-4">
          <p className="text-sm font-semibold text-zinc-100">Delete account</p>
          <p className="text-xs leading-relaxed text-zinc-400">
            This permanently deletes your account and handle. Your Gems are play money and will be lost. Type DELETE to confirm.
          </p>
          <div className="flex gap-2">
            <input
              value={confirmDelete}
              onChange={(e) => setConfirmDelete(e.target.value)}
              aria-label="Type DELETE to confirm"
              className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-[#EF4444] focus:outline-none"
            />
            <button
              type="button"
              onClick={remove}
              disabled={busy || confirmDelete !== 'DELETE'}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#EF4444] px-4 text-xs font-bold text-zinc-950 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>

        <div className="flex justify-center gap-4 text-xs text-zinc-500">
          <a href="/legal/privacy" className="hover:text-zinc-300 underline">Privacy</a>
          <a href="/legal/terms" className="hover:text-zinc-300 underline">Terms</a>
        </div>
      </div>
    </div>
  );
}
