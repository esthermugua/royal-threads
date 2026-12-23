import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Settings,
  ShoppingBag,
  Star,
  User,
} from 'lucide-react';
import {
  changeCurrentPassword,
  evaluatePasswordStrength,
  mapAuthError,
  type ResolvedAccount,
} from '../lib/authService';
import {
  fetchCustomerOrders,
  submitCustomerReview,
  updateCustomerAddresses,
  updateOwnUserAccount,
} from '../lib/storeService';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatMoney,
  formatWhatsAppDisplay,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import { OrderProgressTracker } from './OrderProgressTracker';
import { RoyalThreadsLogo } from './RoyalThreadsLogo';
import { WorkplaceWatermark } from './WorkplaceWatermark';
import { WhatsAppIcon } from './WhatsAppSupport';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type BagLineItem,
  type OrderRecord,
  type PageRoute,
  type StoreSettings,
} from '../types/store';

type CustomerTab = 'dashboard' | 'orders' | 'cart' | 'profile' | 'addresses' | 'settings';

export function CustomerWorkspace({
  account,
  activeTab,
  bagItems,
  settings,
  onOpenBag,
  onNavigate,
  onSignOut,
  onAccountRefresh,
}: {
  account: ResolvedAccount;
  activeTab: CustomerTab;
  bagItems: BagLineItem[];
  settings?: StoreSettings | null;
  onOpenBag: () => void;
  onNavigate: (route: PageRoute) => void;
  onSignOut: () => Promise<void>;
  onAccountRefresh: () => Promise<void>;
}) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  const [fullName, setFullName] = useState(account.fullName);
  const [phoneNumber, setPhoneNumber] = useState(account.userAccount?.phoneNumber || '');
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [defaultAddress, setDefaultAddress] = useState(
    account.customerProfile?.defaultAddress || ''
  );
  const [newAddress, setNewAddress] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<string[]>(
    account.customerProfile?.savedAddresses || []
  );
  const [addrMsg, setAddrMsg] = useState<string | null>(null);

  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Review submission state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchCustomerOrders(account.uid)
      .then((list) => {
        if (active) setOrders(list);
      })
      .catch(() => {
        if (active) setOrders([]);
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [account.uid]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (fullName.trim().length < 2) {
      setProfileMsg({ type: 'err', text: 'Full name must be at least 2 characters.' });
      return;
    }
    try {
      await updateOwnUserAccount(account.uid, { fullName, phoneNumber });
      await onAccountRefresh();
      setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
    } catch {
      setProfileMsg({ type: 'err', text: 'Unable to update profile right now.' });
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newAddress.trim();
    if (!cleaned) return;
    const next = Array.from(new Set([cleaned, ...savedAddresses])).slice(0, 5);
    const nextDefault = defaultAddress || cleaned;
    try {
      await updateCustomerAddresses(account.uid, nextDefault, next);
      setSavedAddresses(next);
      setDefaultAddress(nextDefault);
      setNewAddress('');
      setAddrMsg('Delivery address saved.');
      await onAccountRefresh();
    } catch {
      setAddrMsg('Could not save address right now.');
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (!evaluatePasswordStrength(newPass).valid) {
      setPassMsg({ type: 'err', text: 'Choose a stronger password (8+ characters with mixed types).' });
      return;
    }
    try {
      await changeCurrentPassword(newPass);
      setNewPass('');
      setPassMsg({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setPassMsg({ type: 'err', text: mapAuthError(err) });
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReviewMsg(null);
    if (reviewTitle.trim().length < 2 || reviewComment.trim().length < 10) {
      setReviewMsg({ type: 'err', text: 'Please include a title and at least 10 characters of feedback.' });
      return;
    }
    try {
      await submitCustomerReview({
        authorId: account.uid,
        authorName: account.fullName,
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewMsg({
        type: 'ok',
        text: 'Thank you. Your review has been submitted for verification before appearing publicly.',
      });
    } catch {
      setReviewMsg({ type: 'err', text: 'Unable to submit review right now.' });
    }
  };

  const navItems: { id: CustomerTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'cart', label: 'Shopping Bag', icon: ShoppingBag },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const bagCount = bagItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-[#101010] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="relative z-20 lg:w-72 bg-[#080808] text-white shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10">
        <div className="px-6 py-6 border-b border-white/10">
          <RoyalThreadsLogo compact showSubtitle onClick={() => onNavigate({ page: 'home' })} />
          <p className="mt-4 text-[11px] tracking-[0.2em] uppercase text-[#D8B66D]">
            Customer Account
          </p>
          <p className="mt-1 font-editorial text-xl truncate">{account.fullName}</p>
        </div>

        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-visible px-3 py-3 lg:py-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate({ page: 'customer', tab: item.id })}
                className={`px-4 py-3 rounded-[15px] text-left text-xs font-medium tracking-[0.06em] flex items-center gap-3 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#D8B66D] text-[#080808]'
                    : 'text-white/80 hover:bg-white/5 hover:text-[#D8B66D]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto px-5 py-5 border-t border-white/10 hidden lg:flex flex-col gap-2">
          <a
            href={buildWhatsAppChatUrl(
              resolveSupportWhatsAppNumber(settings?.whatsappNumber),
              DEFAULT_WHATSAPP_SUPPORT_MESSAGE
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-semibold tracking-[0.04em] flex items-center justify-center gap-2 transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0" />
            <span>WhatsApp Support</span>
          </a>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
            className="w-full py-2.5 rounded-full border border-white/20 text-xs uppercase tracking-[0.12em] hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors"
          >
            Continue Shopping
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full py-2.5 rounded-full text-xs uppercase tracking-[0.12em] text-[#A8A8A8] hover:text-white flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative flex-1 p-6 sm:p-10 lg:p-12 max-w-[1100px]">
        <WorkplaceWatermark tone="light" />
        <div className="relative z-10">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#101010]/10 mb-8">
          <div>
            <h1 className="font-editorial text-[36px] font-medium capitalize">
              {activeTab === 'cart' ? 'Shopping Bag' : activeTab}
            </h1>
            <p className="text-xs text-[#666666]">{account.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="lg:hidden px-4 py-2 rounded-full border border-[#101010]/20 text-xs font-medium"
          >
            Sign Out
          </button>
        </div>

        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="rounded-[20px] bg-white border border-[#101010]/8 p-6 shadow-[0_8px_24px_rgba(0,0,0,0.03)]">
                <p className="text-xs uppercase tracking-[0.1em] text-[#777777]">Orders</p>
                <p className="mt-2 font-editorial text-4xl tabular-nums">{orders.length}</p>
              </div>
              <div className="rounded-[20px] bg-white border border-[#101010]/8 p-6 shadow-[0_8px_24px_rgba(0,0,0,0.03)]">
                <p className="text-xs uppercase tracking-[0.1em] text-[#777777]">Items in Bag</p>
                <p className="mt-2 font-editorial text-4xl tabular-nums">{bagCount}</p>
              </div>
              <div className="rounded-[20px] bg-white border border-[#101010]/8 p-6 shadow-[0_8px_24px_rgba(0,0,0,0.03)]">
                <p className="text-xs uppercase tracking-[0.1em] text-[#777777]">Saved Addresses</p>
                <p className="mt-2 font-editorial text-4xl tabular-nums">{savedAddresses.length}</p>
              </div>
            </div>

            <div className="rounded-[20px] bg-white border border-[#25D366]/35 p-6 shadow-[0_8px_24px_rgba(37,211,102,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#1A8A45]">
                  Official WhatsApp Customer Support
                </p>
                <p className="font-editorial text-2xl text-[#101010] tabular-nums">
                  {formatWhatsAppDisplay(settings?.whatsappNumber)}
                </p>
                <p className="text-xs text-[#555555]">
                  Need help with products, sizing, orders, delivery, or payments?
                </p>
              </div>
              <a
                href={buildWhatsAppChatUrl(
                  resolveSupportWhatsAppNumber(settings?.whatsappNumber),
                  DEFAULT_WHATSAPP_SUPPORT_MESSAGE
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white px-6 py-3 text-xs font-semibold tracking-[0.04em] whitespace-nowrap transition-colors shrink-0"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>

            <div className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)]">
              <h2 className="font-editorial text-2xl mb-3">Share a Boutique Review</h2>
              <p className="text-sm text-[#666666] mb-6">
                Feedback is reviewed by our team before appearing publicly on Premier Collection.
              </p>
              {reviewMsg && (
                <p className={`mb-4 rounded-[18px] text-xs px-4 py-3 border ${reviewMsg.type === 'ok' ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]' : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'}`}>
                  {reviewMsg.text}
                </p>
              )}
              <form onSubmit={handleReviewSubmit} className="space-y-4">
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setReviewRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-1"
                    >
                      <Star className={`w-5 h-5 ${n <= reviewRating ? 'fill-[#D8B66D] text-[#D8B66D]' : 'text-[#CCC]'}`} />
                    </button>
                  ))}
                </div>
                <input
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Headline for your review"
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
                />
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share your experience with Premier Collection..."
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
                />
                <button
                  type="submit"
                  className="px-6 py-3 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
                >
                  Submit Review
                </button>
              </form>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)]">
            {ordersLoading ? (
              <p className="text-sm text-[#666666]">Loading orders...</p>
            ) : orders.length === 0 ? (
              <div className="py-10 text-center">
                <Package className="w-8 h-8 text-[#9E7D38] mx-auto mb-3" strokeWidth={1.4} />
                <h2 className="font-editorial text-2xl mb-2">No Orders Yet</h2>
                <p className="text-sm text-[#666666] mb-6">
                  When you place an order, delivery progress and details will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
                  className="px-6 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E8D39C] transition-colors"
                >
                  Shop Collection
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#101010]/10">
                {orders.map((order) => (
                  <li key={order.id} className="py-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-serif text-xl font-medium text-[#101010]">
                          {order.orderNumber}
                        </p>
                        <p className="text-xs text-[#666666] mt-0.5">
                          {order.town}, {order.county} · {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·{' '}
                          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </p>
                        <p className="text-xs text-[#777777] mt-0.5">
                          {order.itemCount} item(s) · {order.shippingAddress}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-base font-semibold tabular-nums">
                          {formatMoney(order.totalAmount, order.currency)}
                        </p>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9A7A35] mt-0.5">
                          {ORDER_STATUS_LABELS[order.status]}
                        </p>
                      </div>
                    </div>
                    <OrderProgressTracker status={order.status} compact />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'cart' && (
          <div className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)] flex items-center justify-between gap-6">
            <div>
              <h2 className="font-editorial text-2xl">
                {bagCount === 0 ? 'Your shopping bag is empty' : `${bagCount} item(s) in your bag`}
              </h2>
              <p className="text-sm text-[#666666] mt-1">
                Open the shopping bag drawer to update quantities or remove pieces.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBag}
              className="px-6 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase whitespace-nowrap hover:bg-[#E8D39C] transition-colors"
            >
              Open Bag Drawer
            </button>
          </div>
        )}

        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)] space-y-5 max-w-xl">
            {profileMsg && (
              <p className={`rounded-[18px] text-xs px-4 py-3 border ${profileMsg.type === 'ok' ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]' : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'}`}>
                {profileMsg.text}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.08em] mb-1.5">Full name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.08em] mb-1.5">Email address</label>
              <input value={account.email} disabled className="w-full rounded-[15px] border border-[#E5E2DC] bg-[#F6F5F2] px-4 py-2.5 text-sm text-[#777777]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.08em] mb-1.5">Phone number</label>
              <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]" />
            </div>
            <button type="submit" className="px-7 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E8D39C] transition-colors">
              Save Profile
            </button>
          </form>
        )}

        {activeTab === 'addresses' && (
          <div className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)] max-w-xl space-y-6">
            {addrMsg && (
              <p className="rounded-[18px] text-xs px-4 py-3 border border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327] flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{addrMsg}</span>
              </p>
            )}
            {savedAddresses.length === 0 ? (
              <p className="text-sm text-[#666666]">No saved delivery addresses yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {savedAddresses.map((addr) => (
                  <li key={addr} className="rounded-[15px] border border-[#101010]/10 px-4 py-3 text-sm flex items-center justify-between gap-4">
                    <span>{addr}</span>
                    {defaultAddress === addr && (
                      <span className="rounded-full bg-[#FAF5E9] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#9A7A35] shrink-0">Default</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={handleAddAddress} className="flex gap-3">
              <input
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Add new delivery address"
                className="flex-1 rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
              />
              <button type="submit" className="px-6 py-2.5 rounded-full bg-[#101010] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#D8B66D] hover:text-[#080808] transition-colors">
                Add
              </button>
            </form>
          </div>
        )}

        {activeTab === 'settings' && (
          <form onSubmit={handlePasswordChange} className="rounded-[24px] bg-white border border-[#101010]/8 p-8 shadow-[0_8px_24px_rgba(0,0,0,0.03)] space-y-5 max-w-xl">
            <h2 className="font-editorial text-2xl">Update Password</h2>
            {passMsg && (
              <p className={`rounded-[18px] text-xs px-4 py-3 border ${passMsg.type === 'ok' ? 'border-[#6D8B5E]/35 bg-[#F4F8F2] text-[#2F5327]' : 'border-[#A84444]/30 bg-[#FBF4F4] text-[#7F2C2C]'}`}>
                {passMsg.text}
              </p>
            )}
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Enter new strong password"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-2.5 text-sm focus:outline-none focus:border-[#D8B66D]"
            />
            <button type="submit" className="px-7 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E8D39C] transition-colors">
              Update Password
            </button>
          </form>
        )}
        </div>
      </main>
    </div>
  );
}
