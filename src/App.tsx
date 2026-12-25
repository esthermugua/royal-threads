/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import {
  logAccountAuditEvent,
  resolveTrustedAccount,
  signOutAccount,
  type ResolvedAccount,
} from './lib/authService';
import { clearGmailSession } from './lib/gmailService';
import { pathToRoute, routeToPath } from './lib/router';
import {
  CHRISTMAS_CAMPAIGN_DOC_ID,
  clearUserBag,
  DEFAULT_CHRISTMAS_CAMPAIGN,
  fetchActivePromotions,
  fetchBrands,
  fetchCategories,
  fetchStoreSettings,
  fetchUserBag,
  fetchVerifiedReviews,
  removeUserBagItem,
  upsertUserBagItem,
} from './lib/storeService';
import {
  isCampaignCurrentlyActive,
  subscribeActivePublicCampaigns,
} from './lib/campaignService';
import {
  CampaignBannerDisplay,
  CampaignPopupModal,
} from './components/CampaignDisplays';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { CatalogPage } from './components/CatalogPage';
import { CartPage } from './components/CartPage';
import { CheckoutPage } from './components/CheckoutPage';
import { OrderTrackingPage } from './components/OrderTrackingPage';
import { ProductDetailPage } from './components/ProductDetailPage';
import {
  AboutPage,
  CategoriesPage,
  ContactPage,
  PolicyPage,
} from './components/InfoPages';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  StaffInvitePage,
  VerifyEmailPage,
} from './components/AuthPages';
import { CustomerWorkspace } from './components/CustomerWorkspace';
import { StaffWorkspace } from './components/StaffWorkspace';
import { AdminWorkspace } from './components/AdminWorkspace';
import { StaffApplicationPage } from './components/StaffApplicationPage';
import { AccessDeniedPage } from './components/AccessDeniedPage';
import { BagDrawer } from './components/BagDrawer';
import { SearchOverlay } from './components/SearchOverlay';
import {
  CookieConsentAndAnalytics,
  trackEcommerceEvent,
} from './components/CookieConsentAndAnalytics';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { FloatingWhatsAppButton } from './components/WhatsAppSupport';
import { applySeoMetadata, isPrivateRoute } from './lib/seo';
import type {
  BagLineItem,
  BrandRecord,
  CategoryRecord,
  ChristmasCampaignConfig,
  PageRoute,
  Product,
  Promotion,
  PromotionalCampaign,
  Review,
  StoreSettings,
} from './types/store';

const GUEST_BAG_KEY = 'royal_threads_guest_bag_v1';

function readGuestBag(): BagLineItem[] {
  try {
    const raw = window.localStorage.getItem(GUEST_BAG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as BagLineItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuestBag(items: BagLineItem[]): void {
  try {
    window.localStorage.setItem(
      GUEST_BAG_KEY,
      JSON.stringify(
        items.map(({ id, productId, size, colour, quantity }) => ({
          id,
          productId,
          size,
          colour,
          quantity,
        }))
      )
    );
  } catch {
    // Ignore storage quota errors
  }
}

function dashboardRouteForRole(role: ResolvedAccount['role']): PageRoute {
  if (role === 'admin') return { page: 'admin', tab: 'dashboard' };
  if (role === 'staff') return { page: 'staff', tab: 'dashboard' };
  return { page: 'customer', tab: 'dashboard' };
}

function RoyalThreadsApp() {
  const [route, setRoute] = useState<PageRoute>(() =>
    pathToRoute(window.location.pathname, window.location.search)
  );
  const [authReady, setAuthReady] = useState(false);
  const [account, setAccount] = useState<ResolvedAccount | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | undefined>();
  const [adminServerCheck, setAdminServerCheck] = useState<
    'idle' | 'verifying' | 'verified' | 'denied'
  >('idle');
  const [adminServerError, setAdminServerError] = useState<string | undefined>();
  const loggedDeniedRef = useRef<string | null>(null);

  // Storefront data
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [promotionsLoading, setPromotionsLoading] = useState(true);
  const [promotionsError, setPromotionsError] = useState<string | null>(null);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState<string | null>(null);

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [brands, setBrands] = useState<BrandRecord[]>([]);
  const [christmasCampaign, setChristmasCampaign] =
    useState<ChristmasCampaignConfig | null>(null);
  const [publicCampaigns, setPublicCampaigns] = useState<PromotionalCampaign[]>([]);
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null);

  // Overlays & bag
  const [bagRaw, setBagRaw] = useState<BagLineItem[]>(() => readGuestBag());
  const [bagOpen, setBagOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const navigate = useCallback((next: PageRoute, replace = false) => {
    setRoute(next);
    const targetPath = routeToPath(next);
    if (replace) {
      window.history.replaceState({}, '', targetPath);
    } else if (`${window.location.pathname}${window.location.search}` !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(pathToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadStoreData = useCallback(async () => {
    setPromotionsLoading(true);
    setReviewsLoading(true);
    setPromotionsError(null);
    setReviewsError(null);

    await Promise.all([
      fetchActivePromotions()
        .then((list) => setPromotions(list))
        .catch(() => setPromotionsError('Unable to load seasonal offers right now.'))
        .finally(() => setPromotionsLoading(false)),
      fetchVerifiedReviews()
        .then((list) => setReviews(list))
        .catch(() => setReviewsError('Unable to load customer reviews right now.'))
        .finally(() => setReviewsLoading(false)),
      fetchStoreSettings()
        .then((s) => setSettings(s))
        .catch(() => setSettings(null)),
      fetchCategories()
        .then((list) => setCategories(list))
        .catch(() => setCategories([])),
      fetchBrands()
        .then((list) => setBrands(list))
        .catch(() => setBrands([])),
    ]);
  }, []);

  useEffect(() => {
    void loadStoreData();
  }, [loadStoreData]);

  // Real-time bounded sync for published storefront products (price, stock, new arrivals)
  useEffect(() => {
    const q = query(
      collection(db, 'products'),
      where('status', '==', 'published'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setProducts(list);
        setProductsLoading(false);
        setProductsError(null);
      },
      (err) => {
        console.error('Published products live sync error:', err);
        setProductsLoading(false);
        setProductsError((prev) =>
          prev || 'Unable to reach the live product catalogue right now.'
        );
      }
    );
    return unsub;
  }, []);

  // Real-time sync for the legacy seasonal Christmas announcement (only if actually saved by admin)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'seasonal_campaigns', CHRISTMAS_CAMPAIGN_DOC_ID),
      (snap) => {
        if (!snap.exists()) {
          setChristmasCampaign(null);
          return;
        }
        const data = snap.data() as Partial<ChristmasCampaignConfig>;
        setChristmasCampaign({
          enabled: Boolean(data.enabled),
          heading:
            typeof data.heading === 'string' && data.heading.trim()
              ? data.heading
              : DEFAULT_CHRISTMAS_CAMPAIGN.heading,
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message
              : DEFAULT_CHRISTMAS_CAMPAIGN.message,
          ctaLabel:
            typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
              ? data.ctaLabel
              : DEFAULT_CHRISTMAS_CAMPAIGN.ctaLabel,
          posterUrl:
            typeof data.posterUrl === 'string' && data.posterUrl.trim()
              ? data.posterUrl.trim()
              : undefined,
          startsAt:
            typeof data.startsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.startsAt)
              ? data.startsAt
              : undefined,
          endsAt:
            typeof data.endsAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.endsAt)
              ? data.endsAt
              : undefined,
          snowfallEnabled:
            typeof data.snowfallEnabled === 'boolean'
              ? data.snowfallEnabled
              : DEFAULT_CHRISTMAS_CAMPAIGN.snowfallEnabled,
          updatedAt: data.updatedAt ?? null,
        });
      },
      () => {
        setChristmasCampaign(null);
      }
    );
    return unsub;
  }, []);

  // Real-time sync for published/scheduled promotional campaigns (zero reads on draft/disabled)
  useEffect(() => {
    const unsub = subscribeActivePublicCampaigns(
      (list) => setPublicCampaigns(list),
      () => setPublicCampaigns([])
    );
    return unsub;
  }, []);

  // Dynamically keep page title, description, canonical URL, OG/Twitter tags, robots, and JSON-LD in sync
  useEffect(() => {
    applySeoMetadata({
      route,
      products,
      productsLoading,
      categories,
      brands,
      settings,
    });
  }, [route, products, productsLoading, categories, brands, settings]);

  // Optional consent-gated GA4 view_item event for public product pages
  useEffect(() => {
    if (route.page !== 'product') return;
    const viewed = products.find((p) => p.id === route.productId);
    if (!viewed) return;
    trackEcommerceEvent('view_item', {
      currency: viewed.currency || 'KES',
      value: viewed.price,
      items: [{ item_id: viewed.id, item_name: viewed.name, item_category: viewed.category, price: viewed.price }],
    });
  }, [route, products]);

  const refreshAccount = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setAccount(null);
      return;
    }
    const resolved = await resolveTrustedAccount(current);
    setAccount(resolved);
    if (resolved) {
      setPendingEmail(resolved.email);
      const cloudBag = await fetchUserBag(resolved.uid).catch(() => null);
      if (cloudBag && cloudBag.length > 0) {
        setBagRaw(cloudBag);
      }
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setAccount(null);
        setAuthReady(true);
        return;
      }
      setPendingEmail(firebaseUser.email || undefined);
      try {
        const resolved = await resolveTrustedAccount(firebaseUser);
        if (resolved && resolved.accountStatus === 'active') {
          setAccount(resolved);
          const cloudBag = await fetchUserBag(resolved.uid).catch(() => null);
          if (cloudBag) {
            setBagRaw(cloudBag);
          }
        } else {
          setAccount(null);
        }
      } catch {
        setAccount(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Immediate real-time session revocation when an administrator deactivates or suspends a staff account
  useEffect(() => {
    if (!account || account.role !== 'staff') return;
    const unsub = onSnapshot(
      doc(db, 'staff_profiles', account.uid),
      (snap) => {
        if (!snap.exists()) {
          void signOutAccount().then(() => {
            setAccount(null);
            navigate({ page: 'login' }, true);
          });
          return;
        }
        const data = snap.data() as { accountStatus?: string };
        if (data.accountStatus && data.accountStatus !== 'active') {
          clearGmailSession();
          void signOutAccount().then(() => {
            setAccount(null);
            navigate({ page: 'login' }, true);
          });
        }
      },
      () => undefined
    );
    return unsub;
  }, [account?.uid, account?.role, navigate]);

  // Immediate real-time revocation if administrator profile is suspended/disabled
  useEffect(() => {
    if (!account || account.role !== 'admin') return;
    const unsub = onSnapshot(
      doc(db, 'admin_profiles', account.uid),
      (snap) => {
        if (!snap.exists()) {
          void signOutAccount().then(() => {
            setAccount(null);
            navigate({ page: 'login' }, true);
          });
          return;
        }
        const data = snap.data() as { accountStatus?: string };
        if (data.accountStatus && data.accountStatus !== 'active') {
          clearGmailSession();
          void signOutAccount().then(() => {
            setAccount(null);
            navigate({ page: 'login' }, true);
          });
        }
      },
      () => undefined
    );
    return unsub;
  }, [account?.uid, account?.role, navigate]);

  // Server-side cryptographic verification whenever accessing Administrator Workplace
  useEffect(() => {
    if (!authReady || route.page !== 'admin' || !account || account.role !== 'admin') {
      if (route.page !== 'admin') {
        setAdminServerCheck('idle');
        setAdminServerError(undefined);
      }
      return;
    }

    let cancelled = false;
    setAdminServerCheck('verifying');
    setAdminServerError(undefined);

    (async () => {
      try {
        const user = auth.currentUser;
        if (!user) {
          if (!cancelled) {
            setAdminServerCheck('denied');
            setAdminServerError('No active authentication session.');
          }
          return;
        }
        const idToken = await user.getIdToken();
        const res = await fetch('/api/admin/verify', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const json = (await res.json().catch(() => ({}))) as {
          authorized?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (res.ok && json.authorized) {
          setAdminServerCheck('verified');
        } else {
          setAdminServerCheck('denied');
          const reason =
            json.error ||
            (res.status === 404
              ? 'Administrator verification endpoint (/api/admin/verify) returned HTTP 404. Ensure the serverless API route is deployed.'
              : `Access denied by administrator verification service (HTTP ${res.status}).`);
          setAdminServerError(reason);
          const key = `${account.uid}:server_denied:${res.status}`;
          if (loggedDeniedRef.current !== key) {
            loggedDeniedRef.current = key;
            void logAccountAuditEvent(
              account.uid,
              'admin_access_denied',
              `Server verification denied Administrator Workplace access (HTTP ${res.status}).`,
              account.uid
            );
          }
        }
      } catch {
        if (!cancelled) {
          setAdminServerCheck('denied');
          setAdminServerError(
            'Unable to verify administrator privileges with the server right now.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, route.page, account?.uid, account?.role]);

  // Protect workspace routes strictly against unauthorized roles/sessions
  useEffect(() => {
    if (!authReady) return;

    if (route.page === 'account') {
      if (!account) {
        navigate({ page: 'login' }, true);
      } else if (!account.emailVerified) {
        navigate({ page: 'verify-email' }, true);
      } else {
        navigate(dashboardRouteForRole(account.role), true);
      }
      return;
    }

    if (route.page === 'customer' || route.page === 'staff' || route.page === 'admin') {
      if (!account) {
        navigate({ page: 'login' }, true);
        return;
      }
      if (!account.emailVerified) {
        navigate({ page: 'verify-email' }, true);
        return;
      }
      if (account.accountStatus !== 'active') {
        void signOutAccount().then(() => {
          setAccount(null);
          navigate({ page: 'login' }, true);
        });
        return;
      }
      if (route.page === 'customer' && account.role !== 'customer') {
        navigate(dashboardRouteForRole(account.role), true);
      } else if (route.page === 'staff' && account.role !== 'staff') {
        navigate(dashboardRouteForRole(account.role), true);
      } else if (route.page === 'admin' && account.role !== 'admin') {
        // Do NOT silently redirect — render Access Denied and record audit event
        const key = `${account.uid}:${route.tab || 'dashboard'}`;
        if (loggedDeniedRef.current !== key) {
          loggedDeniedRef.current = key;
          void logAccountAuditEvent(
            account.uid,
            'admin_access_denied',
            `Unauthorized role (${account.role}) attempted to access /admin/${route.tab || 'dashboard'}.`,
            account.uid
          );
        }
      }
    }
  }, [authReady, account, route, navigate]);

  const handleSignedIn = useCallback(
    (resolved: ResolvedAccount) => {
      setAccount(resolved);
      setPendingEmail(resolved.email);
      if (resolved.role === 'admin' && resolved.emailVerified) {
        void logAccountAuditEvent(
          resolved.uid,
          'admin_login',
          'Exclusive Super Administrator signed in successfully.',
          resolved.uid
        );
      }
      if (!resolved.emailVerified) {
        navigate({ page: 'verify-email' });
      } else {
        navigate(dashboardRouteForRole(resolved.role));
      }
    },
    [navigate]
  );

  const handleSignOut = useCallback(async () => {
    if (account?.role === 'admin') {
      await logAccountAuditEvent(
        account.uid,
        'admin_logout',
        'Exclusive Super Administrator signed out.',
        account.uid
      );
    }
    loggedDeniedRef.current = null;
    clearGmailSession();
    await signOutAccount();
    setAccount(null);
    setAdminServerCheck('idle');
    setPendingEmail(undefined);
    setBagRaw(readGuestBag());
    navigate({ page: 'home' });
  }, [account, navigate]);

  // Bag operations (cloud synced when signed in, localStorage for guests)
  const bagItems: BagLineItem[] = bagRaw.map((item) => ({
    ...item,
    product: products.find((p) => p.id === item.productId),
  }));
  const bagCount = bagItems.reduce((sum, i) => sum + i.quantity, 0);

  const handleAddToBag = async (
    product: Product,
    size: string,
    quantity = 1,
    colour?: string
  ) => {
    const cleanSize = size || 'Standard';
    const cleanColour = colour?.trim() || 'Standard';
    const itemId = `${product.id}_${cleanSize.replace(/[^a-zA-Z0-9_-]/g, '')}_${cleanColour.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const existing = bagRaw.find((i) => i.id === itemId);
    const nextQty = Math.min(20, (existing?.quantity || 0) + quantity);
    const next = existing
      ? bagRaw.map((i) => (i.id === itemId ? { ...i, quantity: nextQty } : i))
      : [
          ...bagRaw,
          {
            id: itemId,
            productId: product.id,
            size: cleanSize,
            colour: cleanColour,
            quantity: nextQty,
          },
        ];

    setBagRaw(next);
    trackEcommerceEvent('add_to_cart', {
      currency: product.currency || 'KES',
      value: product.price * quantity,
      items: [
        {
          item_id: product.id,
          item_name: product.name,
          item_category: product.category,
          price: product.price,
          quantity,
        },
      ],
    });
    if (account && account.accountStatus === 'active') {
      await upsertUserBagItem(
        account.uid,
        itemId,
        product.id,
        cleanSize,
        nextQty,
        cleanColour
      ).catch(() => undefined);
    } else {
      writeGuestBag(next);
    }
  };

  const handleUpdateBagQty = async (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      await handleRemoveBagItem(itemId);
      return;
    }
    const target = bagRaw.find((i) => i.id === itemId);
    if (!target) return;
    const safeQty = Math.min(20, quantity);
    const next = bagRaw.map((i) => (i.id === itemId ? { ...i, quantity: safeQty } : i));
    setBagRaw(next);
    if (account && account.accountStatus === 'active') {
      await upsertUserBagItem(
        account.uid,
        itemId,
        target.productId,
        target.size,
        safeQty,
        target.colour
      ).catch(() => undefined);
    } else {
      writeGuestBag(next);
    }
  };

  const handleRemoveBagItem = async (itemId: string) => {
    const next = bagRaw.filter((i) => i.id !== itemId);
    setBagRaw(next);
    if (account && account.accountStatus === 'active') {
      await removeUserBagItem(account.uid, itemId).catch(() => undefined);
    } else {
      writeGuestBag(next);
    }
  };

  const handleOrderComplete = async () => {
    const oldIds = bagRaw.map((i) => i.id);
    setBagRaw([]);
    writeGuestBag([]);
    trackEcommerceEvent('purchase', { currency: 'KES' });
    if (account && account.accountStatus === 'active' && oldIds.length > 0) {
      await clearUserBag(account.uid, oldIds).catch(() => undefined);
    }
    void loadStoreData();
  };

  const announcement =
    promotions.find((p) => p.isAnnouncement && p.isApproved && p.isActive) || null;

  const activeCampaigns = publicCampaigns.filter((c) => isCampaignCurrentlyActive(c));
  const activeBannerCampaign =
    activeCampaigns.find(
      (c) => c.placement === 'banner' && c.campaignId !== dismissedBannerId
    ) || null;
  const activeSectionCampaigns = activeCampaigns.filter(
    (c) => c.placement === 'section'
  );
  const activePopupCampaign =
    activeCampaigns.find((c) => c.placement === 'popup') || null;

  // Standalone Auth Screens
  if (route.page === 'login') {
    return <LoginPage onNavigate={navigate} onSignedIn={handleSignedIn} />;
  }
  if (route.page === 'register') {
    return (
      <RegisterPage
        onNavigate={navigate}
        onRegistered={() => {
          setPendingEmail(auth.currentUser?.email || undefined);
          void refreshAccount();
        }}
      />
    );
  }
  if (route.page === 'verify-email') {
    return (
      <VerifyEmailPage
        email={account?.email || pendingEmail}
        onNavigate={navigate}
        onVerified={async () => {
          const current = auth.currentUser;
          if (!current) {
            navigate({ page: 'login' });
            return;
          }
          const resolved = await resolveTrustedAccount(current);
          if (resolved) {
            setAccount(resolved);
            navigate(dashboardRouteForRole(resolved.role));
          } else {
            navigate({ page: 'login' });
          }
        }}
      />
    );
  }
  if (route.page === 'forgot-password') {
    return <ForgotPasswordPage onNavigate={navigate} />;
  }
  if (route.page === 'reset-password') {
    return <ResetPasswordPage oobCode={route.oobCode} onNavigate={navigate} />;
  }
  if (route.page === 'apply') {
    return <StaffApplicationPage token={route.token} onNavigate={navigate} />;
  }
  if (route.page === 'invite') {
    return (
      <StaffInvitePage
        token={route.token}
        onNavigate={navigate}
        onAccepted={() => {
          setPendingEmail(auth.currentUser?.email || undefined);
          void refreshAccount();
        }}
      />
    );
  }

  // Protected Role Workspaces
  if (route.page === 'customer' || route.page === 'staff' || route.page === 'admin') {
    if (!authReady || !account || !account.emailVerified) {
      return (
        <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center">
          <p className="text-xs uppercase tracking-[0.2em] text-[#D8B66D]">
            Verifying access...
          </p>
        </div>
      );
    }

    if (route.page === 'customer' && account.role === 'customer') {
      return (
        <>
          <CustomerWorkspace
            account={account}
            activeTab={route.tab || 'dashboard'}
            bagItems={bagItems}
            settings={settings}
            onOpenBag={() => setBagOpen(true)}
            onNavigate={navigate}
            onSignOut={handleSignOut}
            onAccountRefresh={refreshAccount}
          />
          <BagDrawer
            open={bagOpen}
            onClose={() => setBagOpen(false)}
            items={bagItems}
            onUpdateQty={handleUpdateBagQty}
            onRemoveItem={handleRemoveBagItem}
            onNavigate={navigate}
          />
          <FloatingWhatsAppButton settings={settings} />
        </>
      );
    }

    if (route.page === 'staff' && account.role === 'staff') {
      return (
        <StaffWorkspace
          account={account}
          activeTab={route.tab || 'dashboard'}
          onNavigate={navigate}
          onSignOut={handleSignOut}
          onAccountRefresh={refreshAccount}
        />
      );
    }

    if (route.page === 'admin') {
      if (account.role !== 'admin') {
        return (
          <AccessDeniedPage
            email={account.email}
            returnRoute={dashboardRouteForRole(account.role)}
            returnLabel="Return to My Workspace"
            onNavigate={navigate}
            onSignOut={handleSignOut}
          />
        );
      }
      if (adminServerCheck === 'idle' || adminServerCheck === 'verifying') {
        return (
          <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[#D8B66D]">
              Verifying administrator privileges...
            </p>
          </div>
        );
      }
      if (adminServerCheck === 'denied') {
        return (
          <AccessDeniedPage
            email={account.email}
            returnRoute={{ page: 'home' }}
            returnLabel="Return to Storefront"
            reason={adminServerError}
            onNavigate={navigate}
            onSignOut={handleSignOut}
          />
        );
      }
      return (
        <AdminWorkspace
          account={account}
          activeTab={route.tab || 'dashboard'}
          onNavigate={navigate}
          onSignOut={handleSignOut}
          onStoreDataChanged={loadStoreData}
        />
      );
    }

    return null;
  }

  // Public Storefront Shell
  return (
    <div className="min-h-screen flex flex-col bg-[#080808] text-white">
      <Header
        currentRoute={route}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenBag={() => setBagOpen(true)}
        bagCount={bagCount}
        isSignedIn={Boolean(account)}
        announcement={announcement}
      />

      {route.page === 'home' && activeBannerCampaign && (
        <CampaignBannerDisplay
          campaign={activeBannerCampaign}
          onNavigate={navigate}
          onDismiss={() => setDismissedBannerId(activeBannerCampaign.campaignId)}
        />
      )}

      <div className="flex-1">
        {route.page === 'home' && (
          <HomePage
            products={products}
            productsLoading={productsLoading}
            productsError={productsError}
            onRetryProducts={() => void loadStoreData()}
            promotions={promotions}
            promotionsLoading={promotionsLoading}
            promotionsError={promotionsError}
            reviews={reviews}
            reviewsLoading={reviewsLoading}
            reviewsError={reviewsError}
            categories={categories}
            brands={brands}
            campaigns={activeSectionCampaigns}
            christmasCampaign={christmasCampaign || undefined}
            onNavigate={navigate}
            onAddToBag={(p, s, c) => void handleAddToBag(p, s, 1, c)}
          />
        )}

        {route.page === 'shop' && (
          <CatalogPage
            products={products}
            loading={productsLoading}
            error={productsError}
            onRetry={() => void loadStoreData()}
            promotions={promotions.filter((p) => !p.isAnnouncement)}
            categories={categories}
            brands={brands}
            initialCategory={route.category}
            initialBrand={route.brand}
            initialFilter={route.filter}
            initialCollection={route.collection}
            onNavigate={navigate}
            onAddToBag={(p, s, c) => void handleAddToBag(p, s, 1, c)}
          />
        )}

        {route.page === 'categories' && <CategoriesPage onNavigate={navigate} />}

        {route.page === 'product' && (
          <ProductDetailPage
            product={products.find((p) => p.id === route.productId) || null}
            onNavigate={navigate}
            onAddToBag={(p, s, q, c) => void handleAddToBag(p, s, q, c)}
          />
        )}

        {route.page === 'cart' && (
          <CartPage
            items={bagItems}
            onUpdateQty={handleUpdateBagQty}
            onRemoveItem={handleRemoveBagItem}
            onNavigate={navigate}
          />
        )}

        {route.page === 'checkout' && (
          <CheckoutPage
            bag={bagItems}
            currentUser={account?.userAccount || null}
            settings={settings}
            onOrderComplete={() => void handleOrderComplete()}
            onNavigate={navigate}
          />
        )}

        {route.page === 'track-order' && (
          <OrderTrackingPage
            initialOrderNumber={route.orderNumber}
            settings={settings}
            onNavigate={navigate}
          />
        )}

        {route.page === 'about' && <AboutPage onNavigate={navigate} />}
        {route.page === 'contact' && <ContactPage settings={settings} />}

        {route.page === 'privacy' && (
          <PolicyPage
            title="Privacy Policy"
            paragraphs={[
              'Premier Collection collects only the information necessary to provide customer accounts, process orders, answer support inquiries, and deliver newsletter updates requested by subscribers.',
              'Account records and contact inquiries are isolated per authorized role using Firebase Authentication and Firestore Security Rules. We never sell personal information to third parties.',
              'To request account updates or removal of your personal details, please reach out through our Contact Us page.',
            ]}
          />
        )}

        {route.page === 'terms' && (
          <PolicyPage
            title="Terms & Conditions"
            paragraphs={[
              'All prices, stock availability, and promotional offers shown on Premier Collection reflect live published catalogue records at the time of browsing.',
              'Customers agree to provide accurate account and delivery information. Premier Collection reserves the right to suspend accounts involved in unauthorized access or fraudulent activity.',
              'Public registration grants customer access only. Staff and administrator accounts are provisioned exclusively through protected authorization processes.',
            ]}
          />
        )}

        {route.page === 'returns' && (
          <PolicyPage
            title="Returns & Refunds"
            paragraphs={[
              settings?.returnPolicyNote ||
                'For sizing exchanges, unworn item returns, or refund requests, please contact our client service team with your order reference through the Contact Us page.',
              'Returned garments should remain unworn with original tags intact. Approved refund timelines will be confirmed directly by our support team.',
            ]}
          />
        )}
      </div>

      <Footer onNavigate={navigate} settings={settings} />

      <BagDrawer
        open={bagOpen}
        onClose={() => setBagOpen(false)}
        items={bagItems}
        onUpdateQty={handleUpdateBagQty}
        onRemoveItem={handleRemoveBagItem}
        onNavigate={navigate}
      />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        products={products}
        onNavigate={navigate}
      />

      <CookieConsentAndAnalytics isPublicRoute={!isPrivateRoute(route)} />
      {route.page === 'home' && activePopupCampaign && (
        <CampaignPopupModal
          campaign={activePopupCampaign}
          onNavigate={navigate}
        />
      )}
      <FloatingWhatsAppButton settings={settings} />
      <AppUpdateBanner />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RoyalThreadsApp />
    </ErrorBoundary>
  );
}
