import { Mail, MapPin } from 'lucide-react';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import { WhatsAppIcon } from './WhatsAppSupport';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatWhatsAppDisplay,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import type { PageRoute, StoreSettings } from '../types/store';

interface FooterProps {
  onNavigate: (route: PageRoute) => void;
  settings?: StoreSettings | null;
}

export function Footer({ onNavigate, settings }: FooterProps) {
  const year = new Date().getFullYear();
  const supportWa = resolveSupportWhatsAppNumber(settings?.whatsappNumber);
  const supportWaDisplay = formatWhatsAppDisplay(supportWa);
  const supportWaUrl = buildWhatsAppChatUrl(supportWa, DEFAULT_WHATSAPP_SUPPORT_MESSAGE);

  return (
    <footer className="bg-[#080808] text-white border-t border-white/10">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-12 py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8">
          <div className="lg:col-span-4">
            <RoyalThreadsLogo showSubtitle onClick={() => onNavigate({ page: 'home' })} />
            <p className="mt-5 text-sm text-[#A5A5A5] leading-relaxed max-w-sm">
              Men&apos;s fashion store for everyday and formal style — clothing, footwear, and
              accessories. Style. Quality. Confidence.
            </p>
            <div className="mt-6 space-y-2.5 text-sm text-[#CCCCCC]">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#D8B66D] shrink-0" strokeWidth={1.5} />
                <a
                  href={`mailto:${settings?.supportEmail || 'concierge@royalthreads.com'}`}
                  className="hover:text-[#D8B66D] transition-colors"
                >
                  {settings?.supportEmail || 'concierge@royalthreads.com'}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <WhatsAppIcon className="w-4 h-4 text-[#25D366] shrink-0" />
                <a
                  href={supportWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#25D366] transition-colors tabular-nums"
                >
                  WhatsApp: {supportWaDisplay}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#D8B66D] shrink-0" strokeWidth={1.5} />
                <span>Online Men&apos;s Fashion Store</span>
              </div>
              <div className="pt-2">
                <a
                  href={supportWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white px-4 py-2 text-xs font-semibold tracking-[0.04em] transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0" />
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold tracking-[0.14em] uppercase text-[#D8B66D] mb-5">
              Shop
            </h3>
            <ul className="space-y-3 text-sm text-[#B8B8B8]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
                  className="hover:text-white transition-colors"
                >
                  Shop All
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'new' })}
                  className="hover:text-white transition-colors"
                >
                  New Arrivals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', category: 'shirts' })}
                  className="hover:text-white transition-colors"
                >
                  Shirts
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', category: 'trousers' })}
                  className="hover:text-white transition-colors"
                >
                  Trousers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', category: 'suits' })}
                  className="hover:text-white transition-colors"
                >
                  Suits &amp; Official Wear
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', category: 'shoes' })}
                  className="hover:text-white transition-colors"
                >
                  Shoes &amp; Accessories
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold tracking-[0.14em] uppercase text-[#D8B66D] mb-5">
              The House
            </h3>
            <ul className="space-y-3 text-sm text-[#B8B8B8]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'about' })}
                  className="hover:text-white transition-colors"
                >
                  About Premier Collection
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', collection: 'royal-collection' })}
                  className="hover:text-white transition-colors"
                >
                  The Premier Collection
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'offers' })}
                  className="hover:text-white transition-colors"
                >
                  Special Offers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'bestsellers' })}
                  className="hover:text-white transition-colors"
                >
                  Best Sellers
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold tracking-[0.14em] uppercase text-[#D8B66D] mb-5">
              Client Service
            </h3>
            <ul className="space-y-3 text-sm text-[#B8B8B8]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'track-order' })}
                  className="hover:text-white transition-colors"
                >
                  Track Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'contact' })}
                  className="hover:text-white transition-colors"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'account' })}
                  className="hover:text-white transition-colors"
                >
                  My Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'returns' })}
                  className="hover:text-white transition-colors"
                >
                  Returns &amp; Refunds
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'privacy' })}
                  className="hover:text-white transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'terms' })}
                  className="hover:text-white transition-colors"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-xs font-semibold tracking-[0.14em] uppercase text-[#D8B66D] mb-5">
              Connect
            </h3>
            <ul className="space-y-3 text-sm text-[#B8B8B8]">
              <li>
                <a
                  href={supportWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#25D366] hover:text-[#4AE084] transition-colors"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp Support</span>
                </a>
              </li>
              <li>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Instagram
                </a>
              </li>
              <li>
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Facebook
                </a>
              </li>
              <li>
                <a
                  href="https://x.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white transition-colors"
                >
                  X (Twitter)
                </a>
              </li>
              <li>
                <a
                  href="https://pinterest.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Pinterest
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8C8C8C]">
          <p>&copy; {year} Premier Collection. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'privacy' })}
              className="hover:text-white transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'terms' })}
              className="hover:text-white transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'returns' })}
              className="hover:text-white transition-colors"
            >
              Returns
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
