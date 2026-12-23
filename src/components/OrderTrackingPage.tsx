import { useState, type FormEvent } from 'react';
import { ArrowRight, Search, ShieldCheck } from 'lucide-react';
import { lookupOrderTracking } from '../lib/storeService';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatMoney,
  formatWhatsAppDisplay,
  isValidWhatsAppPhone,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import { WhatsAppIcon } from './WhatsAppSupport';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type OrderTrackingRecord,
  type PageRoute,
  type StoreSettings,
} from '../types/store';
import { OrderProgressTracker } from './OrderProgressTracker';

interface OrderTrackingPageProps {
  initialOrderNumber?: string;
  settings: StoreSettings | null;
  onNavigate: (route: PageRoute) => void;
}

export function OrderTrackingPage({
  initialOrderNumber,
  settings,
  onNavigate,
}: OrderTrackingPageProps) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber || '');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTrackingRecord | null>(null);
  const [searched, setSearched] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    const cleanOrder = orderNumber.trim().toUpperCase();
    if (cleanOrder.length < 6) {
      setError('Please enter your complete order number (for example, RT-2026-000001).');
      return;
    }
    if (!isValidWhatsAppPhone(phone)) {
      setError('Please enter the WhatsApp phone number used when placing your order.');
      return;
    }

    setLoading(true);
    setSearched(true);
    try {
      const record = await lookupOrderTracking(cleanOrder, phone);
      if (!record) {
        setError(
          'No matching order was found for that order number and WhatsApp number. Please check both details and try again.'
        );
      } else {
        setResult(record);
      }
    } catch {
      setError('Unable to check order status right now. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const whatsappSupport = resolveSupportWhatsAppNumber(settings?.whatsappNumber);
  const whatsappDisplay = formatWhatsAppDisplay(whatsappSupport);

  return (
    <div className="min-h-[75vh] bg-[#F6F5F2] text-[#101010]">
      <section className="bg-[#080808] text-white">
        <div className="mx-auto max-w-4xl px-6 py-16 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#D8B66D]">
            Order Concierge
          </p>
          <h1 className="mt-3 font-serif text-4xl font-light tracking-wide sm:text-5xl">
            Track Your Order
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-white/70">
            Enter your Premier Collection order number and the WhatsApp phone number provided at
            checkout to check live fulfillment progress.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-12">
        <form
          onSubmit={handleSubmit}
          className="rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.04)] sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#101010]">
                Order Number
              </label>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="RT-2026-000001"
                className="mt-2 w-full rounded-[15px] border border-black/15 bg-white px-4 py-3 text-sm uppercase tracking-wider text-[#101010] outline-none transition focus:border-[#D8B66D]"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#101010]">
                WhatsApp Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 712 345 678"
                className="mt-2 w-full rounded-[15px] border border-black/15 bg-white px-4 py-3 text-sm text-[#101010] outline-none transition focus:border-[#D8B66D]"
                required
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-[#777777]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#D8B66D]" />
            <span>
              Your personal delivery address and contact details remain protected and are never
              exposed publicly.
            </span>
          </div>

          {error && (
            <div className="mt-5 rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#101010] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#D8B66D] hover:text-[#080808] disabled:opacity-60 sm:w-auto"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking Status...' : 'Track Order'}
            </button>
            <a
              href={buildWhatsAppChatUrl(
                whatsappSupport,
                orderNumber.trim()
                  ? `Hello PREMIER COLLECTION Customer Support. I need assistance tracking order ${orderNumber.trim().toUpperCase()}.`
                  : DEFAULT_WHATSAPP_SUPPORT_MESSAGE
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] px-6 py-3.5 text-xs font-semibold tracking-[0.06em] text-white transition-colors"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>WhatsApp Support ({whatsappDisplay})</span>
            </a>
          </div>
        </form>

        {result && (
          <div className="mt-8 rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.04)] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/10 pb-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                  Order Reference
                </p>
                <p className="mt-1 font-serif text-2xl font-medium text-[#101010]">
                  {result.orderNumber}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                  Current Status
                </p>
                <p className="mt-1 text-sm font-semibold uppercase tracking-[0.14em] text-[#9A7A32]">
                  {ORDER_STATUS_LABELS[result.status]}
                </p>
              </div>
            </div>

            <div className="py-7">
              <OrderProgressTracker status={result.status} />
            </div>

            <div className="grid gap-4 border-t border-black/10 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#777777]">
                  Total
                </p>
                <p className="mt-1 font-semibold text-[#101010]">
                  {formatMoney(result.totalAmount, result.currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#777777]">
                  Payment
                </p>
                <p className="mt-1 font-medium text-[#101010]">
                  {PAYMENT_STATUS_LABELS[result.paymentStatus]}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#777777]">
                  Items
                </p>
                <p className="mt-1 text-[#101010]">{result.itemCount}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#777777]">
                  Destination
                </p>
                <p className="mt-1 text-[#101010]">{result.deliveryLocation}</p>
              </div>
            </div>

            {result.deliveryReference && (
              <div className="mt-5 rounded-[18px] border border-[#D8B66D]/40 bg-[#FBF7EE] px-4 py-3 text-xs text-[#101010]">
                <span className="font-semibold uppercase tracking-[0.14em]">
                  Delivery Reference:{' '}
                </span>
                {result.deliveryReference}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop' })}
                className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#101010] transition hover:border-[#D8B66D]"
              >
                Continue Shopping
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <a
                href={buildWhatsAppChatUrl(
                  whatsappSupport,
                  `Hello PREMIER COLLECTION Customer Support. I need assistance with my order ${result.orderNumber}.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] px-5 py-2.5 text-xs font-semibold tracking-[0.06em] text-white transition-colors"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                <span>WhatsApp Support</span>
              </a>
            </div>
          </div>
        )}

        {!result && searched && !loading && !error && (
          <p className="mt-6 text-center text-xs text-[#777777]">
            Signed-in customers can also view complete order details inside their account dashboard.
          </p>
        )}
      </section>
    </div>
  );
}
