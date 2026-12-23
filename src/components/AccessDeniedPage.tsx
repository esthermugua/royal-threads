import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import type { PageRoute } from '../types/store';

export function AccessDeniedPage({
  email,
  returnRoute,
  returnLabel,
  reason,
  onNavigate,
  onSignOut,
}: {
  email?: string;
  returnRoute: PageRoute;
  returnLabel: string;
  reason?: string;
  onNavigate: (route: PageRoute) => void;
  onSignOut: () => Promise<void>;
}) {
  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      <header className="px-6 sm:px-10 py-6 border-b border-white/10 flex items-center justify-between gap-4">
        <RoyalThreadsLogo compact onClick={() => onNavigate({ page: 'home' })} />
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-white/75 hover:text-[#D8B66D] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Storefront</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-lg rounded-[24px] border border-[#D8B66D]/30 bg-[#141414] p-8 sm:p-10 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
          <div className="mx-auto mb-6 flex h-14 w-14 rounded-full items-center justify-center border border-[#D8B66D]/40 bg-[#080808] text-[#D8B66D]">
            <ShieldAlert className="h-7 w-7" strokeWidth={1.6} />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#D8B66D]">
            Restricted Control Centre · 403
          </p>
          <h1 className="mt-3 font-editorial text-4xl font-medium text-white">
            Access Denied
          </h1>
          <p className="mt-4 text-sm text-white/75 leading-relaxed">
            {reason ||
              'You do not have permission to access the Premier Collection Administrator Workplace. This control centre is exclusively restricted to the authorised Super Administrator account.'}
          </p>
          {email && (
            <p className="mt-4 rounded-[15px] border border-white/10 bg-[#080808] px-4 py-2.5 text-xs text-white/65">
              Signed in as <span className="font-medium text-white">{email}</span>
            </p>
          )}
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate(returnRoute)}
              className="px-6 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
            >
              {returnLabel}
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-6 py-3 rounded-full border border-white/20 text-xs uppercase tracking-[0.14em] text-white/85 hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors inline-flex items-center justify-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
