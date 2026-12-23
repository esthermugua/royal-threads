import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Info,
  Lock,
  MessageCircle,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import {
  placeOrderTransactional,
  type PlaceOrderResult,
} from '../lib/storeService';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatMoney,
  formatWhatsAppDisplay,
  isValidEmailFormat,
  isValidWhatsAppPhone,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import { WhatsAppIcon } from './WhatsAppSupport';
import {
  PAYMENT_METHOD_LABELS,
  type BagLineItem,
  type PageRoute,
  type PaymentMethod,
  type StoreSettings,
  type UserAccount,
} from '../types/store';

interface CheckoutPageProps {
  bag: BagLineItem[];
  currentUser: UserAccount | null;
  settings: StoreSettings | null;
  onOrderComplete: (result: PlaceOrderResult) => void;
  onNavigate: (route: PageRoute) => void;
}

const DEFAULT_PAYMENTS: PaymentMethod[] = [
  'mpesa',
  'airtel_money',
  'bank_transfer',
  'cash_on_delivery',
];

export function CheckoutPage({
  bag,
  currentUser,
  settings,
  onOrderComplete,
  onNavigate,
}: CheckoutPageProps) {
  const [step, setStep] = useState<'details' | 'review' | 'confirmed'>('details');
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [whatsappPhone, setWhatsappPhone] = useState(currentUser?.phoneNumber || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [country, setCountry] = useState('Kenya');
  const [county, setCounty] = useState('');
  const [town, setTown] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const availablePayments = useMemo<PaymentMethod[]>(
    () =>
      settings?.enabledPayments && settings.enabledPayments.length > 0
        ? settings.enabledPayments
        : DEFAULT_PAYMENTS,
    [settings]
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    availablePayments[0] || 'mpesa'
  );
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState<PlaceOrderResult | null>(null);
  const idempotencyKeyRef = useRef<string>(
    `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const deliveryFee = Math.max(0, Number(settings?.defaultDeliveryFee) || 0);
  const activeLines = useMemo(
    () => bag.filter((item) => Boolean(item.product)),
    [bag]
  );
  const currency = activeLines[0]?.product?.currency || 'KES';
  const subtotal = useMemo(
    () =>
      activeLines.reduce(
        (sum, line) => sum + (line.product?.price || 0) * line.quantity,
        0
      ),
    [activeLines]
  );
  const totalAmount = subtotal + deliveryFee;

  const validateDetails = (): string | null => {
    if (fullName.trim().length < 2) return 'Please enter your full name.';
    if (!isValidWhatsAppPhone(whatsappPhone)) {
      return 'Please enter a valid international or Kenyan WhatsApp phone number (e.g., +254 712 345 678).';
    }
    if (email.trim() && !isValidEmailFormat(email)) {
      return 'Please enter a valid email address or leave email blank.';
    }
    if (country.trim().length < 2) return 'Please enter your country.';
    if (county.trim().length < 2) return 'Please enter your county or region.';
    if (town.trim().length < 2) return 'Please enter your town or estate.';
    if (shippingAddress.trim().length < 4) {
      return 'Please provide your delivery street, building, or landmark.';
    }
    return null;
  };

  const handleReviewContinue = (e: FormEvent) => {
    e.preventDefault();
    const validationErr = validateDetails();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    const validationErr = validateDetails();
    if (validationErr) {
      setError(validationErr);
      setStep('details');
      return;
    }
    if (!activeLines.length) {
      setError('Your shopping bag is empty.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await placeOrderTransactional({
        customerId: currentUser?.uid || 'guest',
        customerName: fullName.trim(),
        customerEmail: email.trim() || undefined,
        whatsappPhone,
        country: country.trim(),
        county: county.trim(),
        town: town.trim(),
        shippingAddress: shippingAddress.trim(),
        deliveryInstructions: deliveryInstructions.trim() || undefined,
        paymentMethod,
        whatsappConsent,
        deliveryFee,
        idempotencyKey: idempotencyKeyRef.current,
        items: activeLines.map((line) => ({
          productId: line.productId,
          size: line.size,
          colour: line.colour || 'Standard',
          quantity: line.quantity,
        })),
      });
      setOrderResult(result);
      setStep('confirmed');
      onOrderComplete(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'We could not place your order. Please verify stock availability and try again.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'confirmed' && orderResult) {
    const waStatus = orderResult.whatsappResult.status;
    const boutiqueWa = resolveSupportWhatsAppNumber(settings?.whatsappNumber);

    return (
      <div className="min-h-[75vh] bg-[#F6F5F2] py-16 text-[#101010]">
        <div className="mx-auto max-w-2xl rounded-[28px] border border-black/8 bg-white p-8 shadow-[0_14px_40px_rgba(0,0,0,0.05)] sm:p-12">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#101010] text-[#D8B66D]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.26em] text-[#9A7A32]">
              Order Received
            </p>
            <h1 className="mt-2 font-serif text-3xl font-light sm:text-4xl">
              Thank You for Shopping With Premier Collection
            </h1>
            <p className="mt-3 max-w-md text-sm text-[#777777]">
              Your order has been securely recorded. Keep your order number and WhatsApp phone
              handy to track fulfillment progress.
            </p>
          </div>

          <div className="mt-8 rounded-[20px] border border-[#D8B66D]/50 bg-[#FBF7EE] p-5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#777777]">
              Order Number
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold tracking-wider text-[#101010]">
              {orderResult.orderNumber}
            </p>
          </div>

          <div className="mt-6 space-y-3 border-t border-b border-black/10 py-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Items</span>
              <span className="text-right font-medium text-[#101010]">{orderResult.itemCount}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Subtotal</span>
              <span>{formatMoney(orderResult.subtotal, orderResult.currency)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Delivery Fee</span>
              <span>
                {orderResult.deliveryFee > 0
                  ? formatMoney(orderResult.deliveryFee, orderResult.currency)
                  : 'Confirmed on dispatch'}
              </span>
            </div>
            <div className="flex justify-between gap-4 border-t border-black/10 pt-3 font-semibold">
              <span>Order Total</span>
              <span>{formatMoney(orderResult.totalAmount, orderResult.currency)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Payment Method</span>
              <span>{PAYMENT_METHOD_LABELS[paymentMethod]}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Payment Status</span>
              <span className="font-medium text-amber-700">
                Unpaid — Awaiting confirmation
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777777]">Delivery Location</span>
              <span className="text-right">{orderResult.deliveryLocation}</span>
            </div>
          </div>

          <div
            className={`mt-6 rounded-[18px] border px-4 py-3.5 text-xs ${
              waStatus === 'sent'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : waStatus === 'not_configured'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : waStatus === 'skipped'
                ? 'border-black/10 bg-[#F6F5F2] text-[#777777]'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold uppercase tracking-[0.14em]">
                  WhatsApp Notification:{' '}
                  {waStatus === 'sent'
                    ? 'Sent'
                    : waStatus === 'not_configured'
                    ? 'Not Configured Yet'
                    : waStatus === 'skipped'
                    ? 'Opted Out'
                    : 'Not Delivered'}
                </p>
                <p className="mt-1 leading-relaxed">
                  {waStatus === 'sent'
                    ? `An automated confirmation message was sent to ${orderResult.whatsappPhone}.`
                    : waStatus === 'not_configured'
                    ? 'Your order is saved safely. Automated WhatsApp Cloud API delivery is not configured on this server yet, so our team will follow up directly.'
                    : waStatus === 'skipped'
                    ? 'You chose not to receive automated WhatsApp updates for this order.'
                    : orderResult.whatsappResult.error ||
                      'Your order is saved safely, though the automated WhatsApp message could not be sent.'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate({ page: 'track-order', orderNumber: orderResult.orderNumber })
              }
              className="flex-1 rounded-full bg-[#101010] px-6 py-3.5 text-center text-xs font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#D8B66D] hover:text-[#080808]"
            >
              Track This Order
            </button>
            <a
              href={buildWhatsAppChatUrl(
                boutiqueWa,
                `Hello PREMIER COLLECTION Customer Support. I just placed order ${orderResult.orderNumber} (${formatMoney(orderResult.totalAmount, orderResult.currency)}) and need assistance.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] px-5 py-3.5 text-xs font-semibold tracking-[0.06em] text-white transition-colors"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!activeLines.length) {
    return (
      <div className="min-h-[65vh] bg-[#F6F5F2] py-20 text-center text-[#101010]">
        <div className="mx-auto max-w-md rounded-[24px] border border-black/8 bg-white p-10 shadow-[0_12px_32px_rgba(0,0,0,0.04)]">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#D8B66D]" />
          <h1 className="mt-4 font-serif text-3xl font-light">Your Bag Is Empty</h1>
          <p className="mt-2 text-sm text-[#777777]">
            Explore the marketplace to add garments before proceeding to checkout.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'shop' })}
            className="mt-6 rounded-full bg-[#101010] px-7 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-white transition hover:bg-[#D8B66D] hover:text-[#080808]"
          >
            Shop Marketplace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#F6F5F2] text-[#101010]">
      <section className="bg-[#080808] text-white">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <button
            type="button"
            onClick={() => (step === 'review' ? setStep('details') : onNavigate({ page: 'shop' }))}
            className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D8B66D] transition hover:text-[#E8D39C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {step === 'review' ? 'Edit Delivery Details' : 'Back to Marketplace'}
          </button>
          <h1 className="mt-3 font-serif text-3xl font-light sm:text-4xl">
            {step === 'review' ? 'Review & Confirm Order' : 'Boutique Checkout'}
          </h1>
          <div className="mt-4 flex items-center gap-6 text-[11px] uppercase tracking-[0.18em]">
            <span className={step === 'details' ? 'text-[#D8B66D] font-semibold' : 'text-white/60'}>
              1. Delivery & Payment
            </span>
            <span className={step === 'review' ? 'text-[#D8B66D] font-semibold' : 'text-white/60'}>
              2. Review & Confirm
            </span>
            <span className="text-white/40">3. Confirmation</span>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {error && (
            <div className="mb-6 rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {step === 'details' ? (
            <form
              onSubmit={handleReviewContinue}
              className="space-y-6 rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.04)] sm:p-8"
            >
              <div>
                <h2 className="font-serif text-2xl font-light">Customer & WhatsApp Contact</h2>
                <p className="mt-1 text-xs text-[#777777]">
                  {currentUser
                    ? `Signed in as ${currentUser.email}.`
                    : 'Guest checkout is enabled — no account required.'}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                    placeholder="Grace Mwangi"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                    WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                    placeholder="+254 712 345 678"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                  placeholder="you@example.com"
                />
              </div>

              <div className="border-t border-black/10 pt-6">
                <h2 className="flex items-center gap-2 font-serif text-2xl font-light">
                  <Truck className="h-5 w-5 text-[#9A7A32]" />
                  Delivery Details
                </h2>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Country *
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                      County / Region *
                    </label>
                    <input
                      type="text"
                      value={county}
                      onChange={(e) => setCounty(e.target.value)}
                      placeholder="Nairobi"
                      className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Town / Estate *
                    </label>
                    <input
                      type="text"
                      value={town}
                      onChange={(e) => setTown(e.target.value)}
                      placeholder="Westlands"
                      className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                      required
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                    Street / Building / Landmark *
                  </label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Apartment, road name, office block, or nearest landmark"
                    className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                    required
                  />
                </div>

                <div className="mt-4">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.16em]">
                    Delivery Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="Preferred delivery window or gate instructions"
                    className="mt-1.5 w-full rounded-[15px] border border-black/15 px-3.5 py-2.5 text-sm outline-none focus:border-[#D8B66D]"
                  />
                </div>
              </div>

              <div className="border-t border-black/10 pt-6">
                <h2 className="font-serif text-2xl font-light">Payment Method</h2>
                <p className="mt-1 text-xs text-[#777777]">
                  Orders are created as <strong className="text-[#101010]">Unpaid</strong> until
                  payment is verified by Premier Collection. No fake charges are processed here.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {availablePayments.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-full border px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em] transition ${
                        paymentMethod === method
                          ? 'border-[#101010] bg-[#101010] text-[#D8B66D]'
                          : 'border-black/15 bg-white text-[#101010] hover:border-[#D8B66D]'
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[method]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-[18px] border border-black/8 bg-[#F6F5F2] p-4 text-xs text-[#101010]">
                <input
                  type="checkbox"
                  checked={whatsappConsent}
                  onChange={(e) => setWhatsappConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#101010]"
                />
                <span>
                  Send me order confirmation and fulfillment status updates on WhatsApp at the
                  number provided above.
                </span>
              </label>

              <button
                type="submit"
                className="w-full rounded-full bg-[#101010] px-6 py-4 text-xs font-semibold uppercase tracking-[0.22em] text-white transition hover:bg-[#D8B66D] hover:text-[#080808]"
              >
                Continue to Review Order
              </button>
            </form>
          ) : (
            <div className="space-y-6 rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.04)] sm:p-8">
              <h2 className="font-serif text-2xl font-light">Confirm Your Details</h2>
              <div className="grid gap-5 text-sm sm:grid-cols-2">
                <div className="rounded-[18px] border border-black/10 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                    Contact
                  </p>
                  <p className="mt-1 font-semibold">{fullName}</p>
                  <p className="text-[#777777]">{whatsappPhone}</p>
                  {email && <p className="text-[#777777]">{email}</p>}
                </div>
                <div className="rounded-[18px] border border-black/10 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                    Delivery Address
                  </p>
                  <p className="mt-1">{shippingAddress}</p>
                  <p className="text-[#777777]">
                    {town}, {county}, {country}
                  </p>
                  {deliveryInstructions && (
                    <p className="mt-1 text-xs text-[#777777]">Note: {deliveryInstructions}</p>
                  )}
                </div>
              </div>

              <div className="rounded-[18px] border border-black/10 p-4 text-sm">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                  Payment & Updates
                </p>
                <p className="mt-1 font-medium">{PAYMENT_METHOD_LABELS[paymentMethod]}</p>
                <p className="mt-1 text-xs text-[#777777]">
                  WhatsApp updates: {whatsappConsent ? 'Enabled' : 'Opted out'}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  disabled={submitting}
                  className="rounded-full border border-black/15 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#101010] transition hover:border-[#D8B66D] disabled:opacity-50"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={handlePlaceOrder}
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#101010] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.22em] text-[#D8B66D] transition hover:bg-[#D8B66D] hover:text-[#080808] disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {submitting
                    ? 'Submitting Order...'
                    : `Place Order — ${formatMoney(totalAmount, currency)}`}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.04)] sm:sticky sm:top-24">
            <h2 className="font-serif text-2xl font-light">Order Summary</h2>
            <div className="mt-5 divide-y divide-black/10">
              {activeLines.map((line) => {
                const product = line.product!;
                return (
                  <div key={line.id} className="flex gap-4 py-4">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-20 w-16 shrink-0 rounded-[12px] bg-[#F6F5F2] object-cover"
                    />
                    <div className="flex-1 text-sm">
                      <p className="font-medium text-[#101010]">{product.name}</p>
                      <p className="mt-0.5 text-xs text-[#777777]">
                        Size {line.size}
                        {line.colour && line.colour !== 'Standard' ? ` · ${line.colour}` : ''} · Qty{' '}
                        {line.quantity}
                      </p>
                      <p className="mt-1.5 font-semibold text-[#101010]">
                        {formatMoney(product.price * line.quantity, product.currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 space-y-2.5 border-t border-black/10 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#777777]">Subtotal</span>
                <span>{formatMoney(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777777]">Delivery Fee</span>
                <span>
                  {deliveryFee > 0 ? formatMoney(deliveryFee, currency) : 'TBD on confirmation'}
                </span>
              </div>
              <div className="flex justify-between border-t border-black/10 pt-3 text-base font-semibold">
                <span>Total</span>
                <span>{formatMoney(totalAmount, currency)}</span>
              </div>
            </div>
            {settings?.shippingNote && (
              <p className="mt-4 border-t border-black/10 pt-3 text-xs leading-relaxed text-[#777777]">
                {settings.shippingNote}
              </p>
            )}
            <div className="mt-5 border-t border-black/10 pt-4 space-y-2.5">
              <p className="text-[11px] font-medium text-[#555555]">
                Need help with sizing, delivery, or payments before placing your order?
              </p>
              <a
                href={buildWhatsAppChatUrl(
                  resolveSupportWhatsAppNumber(settings?.whatsappNumber),
                  DEFAULT_WHATSAPP_SUPPORT_MESSAGE
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] px-5 py-2.5 text-xs font-semibold tracking-[0.04em] text-white transition-colors"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                <span>
                  WhatsApp Support ({formatWhatsAppDisplay(settings?.whatsappNumber)})
                </span>
              </a>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
