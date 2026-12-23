import { useEffect, useState } from 'react';
import {
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
  ChevronRight,
} from 'lucide-react';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import type { PageRoute, Promotion } from '../types/store';

interface HeaderProps {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  onOpenSearch: () => void;
  onOpenBag: () => void;
  bagCount: number;
  isSignedIn: boolean;
  announcement: Promotion | null;
}

export function Header({
  currentRoute,
  onNavigate,
  onOpenSearch,
  onOpenBag,
  bagCount,
  isSignedIn,
  announcement,
}: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dismissedPromoId, setDismissedPromoId] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const showAnnouncement =
    announcement &&
    announcement.isApproved &&
    announcement.isActive &&
    dismissedPromoId !== announcement.id;

  const navTo = (route: PageRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const scrollToCategories = () => {
    setMobileOpen(false);
    if (currentRoute.page !== 'home') {
      onNavigate({ page: 'home' });
      window.setTimeout(() => {
        document.getElementById('shop-by-category')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    } else {
      document.getElementById('shop-by-category')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const desktopLinks: { label: string; active: boolean; action: () => void }[] = [
    {
      label: 'Home',
      active: currentRoute.page === 'home',
      action: () => navTo({ page: 'home' }),
    },
    {
      label: 'Marketplace',
      active:
        currentRoute.page === 'shop' &&
        !currentRoute.category &&
        !currentRoute.collection &&
        (!currentRoute.filter || currentRoute.filter === 'all'),
      action: () => navTo({ page: 'shop', filter: 'all' }),
    },
    {
      label: 'New Arrivals',
      active: currentRoute.page === 'shop' && currentRoute.filter === 'new',
      action: () => navTo({ page: 'shop', filter: 'new' }),
    },
    {
      label: 'Collections',
      active: currentRoute.page === 'shop' && currentRoute.collection === 'royal-collection',
      action: () => navTo({ page: 'shop', collection: 'royal-collection' }),
    },
    {
      label: 'Categories',
      active: false,
      action: scrollToCategories,
    },
    {
      label: 'Track Order',
      active: currentRoute.page === 'track-order',
      action: () => navTo({ page: 'track-order' }),
    },
    {
      label: 'About Us',
      active: currentRoute.page === 'about',
      action: () => navTo({ page: 'about' }),
    },
    {
      label: 'Contact',
      active: currentRoute.page === 'contact',
      action: () => navTo({ page: 'contact' }),
    },
  ];

  const mobileLinks: { label: string; action: () => void }[] = [
    { label: 'Home', action: () => navTo({ page: 'home' }) },
    { label: 'Marketplace', action: () => navTo({ page: 'shop', filter: 'all' }) },
    { label: 'New Arrivals', action: () => navTo({ page: 'shop', filter: 'new' }) },
    { label: 'Categories', action: scrollToCategories },
    {
      label: 'Collections',
      action: () => navTo({ page: 'shop', collection: 'royal-collection' }),
    },
    { label: 'Track Order', action: () => navTo({ page: 'track-order' }) },
    { label: 'About Premier Collection', action: () => navTo({ page: 'about' }) },
    { label: 'Contact', action: () => navTo({ page: 'contact' }) },
    { label: 'My Account', action: () => navTo({ page: 'account' }) },
    {
      label: `Shopping Bag (${bagCount})`,
      action: () => {
        setMobileOpen(false);
        onOpenBag();
      },
    },
  ];

  return (
    <>
      <div className="sticky top-0 z-40 w-full">
        {showAnnouncement && (
          <div className="bg-[#D8B66D] text-[#080808] min-h-[34px] px-4 py-1.5 flex items-center justify-center relative text-xs font-medium tracking-[0.04em]">
            <button
              type="button"
              onClick={() => navTo({ page: 'shop', filter: 'offers' })}
              className="hover:underline text-center pr-6 leading-snug"
            >
              {announcement.title}
              {announcement.code ? ` — Code: ${announcement.code}` : ''}
            </button>
            <button
              type="button"
              onClick={() => setDismissedPromoId(announcement.id)}
              aria-label="Dismiss announcement"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#080808]/80 hover:text-[#080808]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <header
          className={`w-full transition-colors duration-200 border-b ${
            scrolled
              ? 'bg-[#080808]/95 backdrop-blur-md border-white/10'
              : 'bg-[#080808] border-white/[0.07]'
          }`}
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-[62px] lg:h-[74px] flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="xl:hidden p-2 -ml-2 text-white/90 hover:text-[#D8B66D] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Menu className="w-5 h-5" />
              </button>
              <RoyalThreadsLogo
                compact={scrolled}
                showSubtitle={!scrolled}
                onClick={() => navTo({ page: 'home' })}
              />
            </div>

            <nav
              aria-label="Primary Navigation"
              className="hidden xl:flex items-center gap-6 2xl:gap-7"
            >
              {desktopLinks.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className={`relative py-2 text-[12px] font-medium tracking-[0.06em] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] ${
                    item.active
                      ? 'text-[#D8B66D]'
                      : 'text-white/85 hover:text-[#D8B66D]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-px bg-[#D8B66D] transition-transform duration-200 origin-left ${
                      item.active ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search catalog"
                className="rounded-full p-2.5 text-white/85 hover:text-[#D8B66D] hover:bg-white/[0.06] transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D]"
              >
                <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={() => navTo({ page: 'account' })}
                aria-label={isSignedIn ? 'My Account (Signed in)' : 'My Account'}
                className={`rounded-full p-2.5 transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] ${
                  currentRoute.page === 'account' || isSignedIn
                    ? 'text-[#D8B66D]'
                    : 'text-white/85 hover:text-[#D8B66D]'
                }`}
              >
                <User className="w-[18px] h-[18px]" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={onOpenBag}
                aria-label={`Shopping bag with ${bagCount} items`}
                className="relative rounded-full px-3.5 py-2 border border-white/12 bg-white/[0.03] text-white/90 hover:border-[#D8B66D]/60 hover:text-[#D8B66D] transition-colors min-h-[40px] flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8B66D] whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-[17px] h-[17px]" strokeWidth={1.6} />
                <span className="text-[11px] font-semibold tabular-nums text-[#D8B66D]">
                  {bagCount}
                </span>
              </button>
            </div>
          </div>
        </header>
      </div>

      {/* Mobile & Tablet Slide-Out Menu */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[86%] max-w-[360px] h-full bg-[#0C0C0C] border-r border-[#D8B66D]/20 rounded-r-[28px] flex flex-col overflow-hidden shadow-2xl">
            <div className="h-[66px] px-5 border-b border-white/10 flex items-center justify-between">
              <RoyalThreadsLogo compact onClick={() => navTo({ page: 'home' })} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full p-2 text-white/80 hover:text-[#D8B66D] hover:bg-white/[0.06] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
              <ul className="space-y-1">
                {mobileLinks.map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={item.action}
                      className="w-full rounded-[15px] px-4 py-3.5 flex items-center justify-between text-left text-sm font-medium tracking-[0.02em] text-white/90 hover:bg-white/[0.06] hover:text-[#D8B66D] transition-colors min-h-[48px]"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="w-4 h-4 text-[#D8B66D]/70" />
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="px-5 py-5 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenSearch();
                }}
                className="w-full rounded-full py-3.5 px-4 border border-[#D8B66D]/40 text-xs font-medium tracking-[0.12em] uppercase text-white flex items-center justify-center gap-2 hover:border-[#D8B66D] hover:bg-[#D8B66D]/10 hover:text-[#D8B66D] transition-colors"
              >
                <Search className="w-4 h-4" />
                <span>Search Storefront</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
