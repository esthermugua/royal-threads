import { useState } from 'react';
import { X } from 'lucide-react';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatWhatsAppDisplay,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import type { StoreSettings } from '../types/store';

export function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.9 11.9 0 0 0 5.73 1.46h.01c6.55 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42Zm-8.46 18.3h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.24c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.89 9.88Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.76-1.66-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

const SUPPORT_TOPICS = [
  {
    label: 'Products, Sizes & Colours',
    message:
      'Hello PREMIER COLLECTION Customer Support. I have a question about a product, size, or colour.',
  },
  {
    label: 'Stock Availability',
    message:
      'Hello PREMIER COLLECTION Customer Support. I would like to confirm item availability.',
  },
  {
    label: 'Orders & Delivery',
    message:
      'Hello PREMIER COLLECTION Customer Support. I need assistance with my order or delivery.',
  },
  {
    label: 'Payments Assistance',
    message:
      'Hello PREMIER COLLECTION Customer Support. I need help with payment details or confirmation.',
  },
];

export function FloatingWhatsAppButton({
  settings,
}: {
  settings: StoreSettings | null;
}) {
  const [open, setOpen] = useState(false);
  const supportNumber = resolveSupportWhatsAppNumber(settings?.whatsappNumber);
  const displayNumber = formatWhatsAppDisplay(supportNumber);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <div className="w-[300px] sm:w-[320px] rounded-[22px] bg-white border border-black/10 shadow-[0_18px_48px_rgba(0,0,0,0.2)] overflow-hidden text-[#101010]">
          <div className="bg-[#0B0B0B] text-white px-5 py-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#D8B66D] font-semibold">
                Official Support
              </p>
              <p className="mt-1 font-editorial text-xl leading-snug">
                WhatsApp Concierge
              </p>
              <p className="mt-0.5 text-xs text-white/75 tabular-nums">
                {displayNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp support menu"
              className="rounded-full p-1 text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-2.5">
            <p className="text-[11px] text-[#555555] leading-relaxed">
              Chat directly with our support team on WhatsApp for help with products, sizing,
              colours, stock, orders, deliveries, or payments.
            </p>

            <div className="space-y-1.5 pt-1">
              {SUPPORT_TOPICS.map((topic) => (
                <a
                  key={topic.label}
                  href={buildWhatsAppChatUrl(supportNumber, topic.message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-[12px] border border-black/10 px-3.5 py-2 text-xs font-medium text-[#101010] hover:border-[#25D366] hover:bg-[#25D366]/8 transition-colors"
                >
                  {topic.label}
                </a>
              ))}
            </div>

            <a
              href={buildWhatsAppChatUrl(supportNumber, DEFAULT_WHATSAPP_SUPPORT_MESSAGE)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white px-5 py-2.5 text-xs font-semibold tracking-[0.06em] transition-colors shadow-sm"
            >
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Chat on WhatsApp Customer Support (${displayNumber})`}
        title={`WhatsApp Customer Support: ${displayNumber}`}
        className="group flex items-center gap-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white pl-4 pr-5 py-3.5 shadow-[0_12px_28px_rgba(37,211,102,0.4)] hover:shadow-[0_16px_34px_rgba(37,211,102,0.5)] transition-all duration-200 cursor-pointer"
      >
        <WhatsAppIcon className="w-6 h-6 shrink-0" />
        <span className="hidden sm:inline text-xs font-semibold tracking-[0.04em] whitespace-nowrap">
          Chat on WhatsApp
        </span>
      </button>
    </div>
  );
}
