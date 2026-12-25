import type { AdminTabId, PageRoute } from '../types/store';

const SLUG_REGEX = /^[a-z0-9-]{2,60}$/;

export function routeToPath(route: PageRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'shop': {
      const params = new URLSearchParams();
      if (route.category) params.set('category', route.category);
      if (route.brand) params.set('brand', route.brand);
      if (route.collection) params.set('collection', route.collection);
      if (route.filter && route.filter !== 'all') params.set('filter', route.filter);
      const qs = params.toString();
      return qs ? `/shop?${qs}` : '/shop';
    }
    case 'categories':
      return '/categories';
    case 'product':
      return `/product/${encodeURIComponent(route.productId)}`;
    case 'cart':
      return '/cart';
    case 'checkout':
      return '/checkout';
    case 'track-order':
      return route.orderNumber
        ? `/track-order?order=${encodeURIComponent(route.orderNumber)}`
        : '/track-order';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'returns':
      return '/returns';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'verify-email':
      return '/verify-email';
    case 'forgot-password':
      return '/forgot-password';
    case 'reset-password':
      return route.oobCode
        ? `/reset-password?oobCode=${encodeURIComponent(route.oobCode)}`
        : '/reset-password';
    case 'apply':
      return route.token
        ? `/apply?token=${encodeURIComponent(route.token)}`
        : '/apply';
    case 'invite':
      return route.token
        ? `/invite?token=${encodeURIComponent(route.token)}`
        : '/invite';
    case 'account':
      return '/account';
    case 'customer':
      return !route.tab || route.tab === 'dashboard'
        ? '/account'
        : `/account/${route.tab}`;
    case 'staff':
      if (!route.tab || route.tab === 'dashboard') return '/staff';
      if (route.tab === 'sales-history') return '/staff/sales';
      return `/staff/${route.tab}`;
    case 'admin':
      if (!route.tab || route.tab === 'dashboard') return '/admin';
      if (route.tab === 'walk-in-sales') return '/admin/sales';
      return `/admin/${route.tab}`;
  }
}

export function pathToRoute(pathname: string, search: string): PageRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  // Handle Firebase Auth email action links landing on root or /reset-password
  const fbMode = params.get('mode');
  const fbOobCode = params.get('oobCode') || undefined;
  if (fbMode === 'resetPassword' && fbOobCode) {
    return { page: 'reset-password', oobCode: fbOobCode };
  }
  if (fbMode === 'verifyEmail') {
    return { page: 'verify-email' };
  }

  if (cleanPath === '/') return { page: 'home' };
  if (cleanPath === '/categories') return { page: 'categories' };
  if (cleanPath === '/cart') return { page: 'cart' };
  if (cleanPath === '/checkout') return { page: 'checkout' };
  if (cleanPath === '/track-order') {
    return {
      page: 'track-order',
      orderNumber: params.get('order') || undefined,
    };
  }
  if (cleanPath === '/about') return { page: 'about' };
  if (cleanPath === '/contact') return { page: 'contact' };
  if (cleanPath === '/privacy') return { page: 'privacy' };
  if (cleanPath === '/terms') return { page: 'terms' };
  if (cleanPath === '/returns') return { page: 'returns' };
  if (cleanPath === '/login') return { page: 'login' };
  if (cleanPath === '/register') return { page: 'register' };
  if (cleanPath === '/verify-email') return { page: 'verify-email' };
  if (cleanPath === '/forgot-password') return { page: 'forgot-password' };
  if (cleanPath === '/reset-password') {
    return {
      page: 'reset-password',
      oobCode: fbOobCode,
    };
  }
  if (cleanPath === '/apply' || cleanPath === '/staff-apply') {
    return {
      page: 'apply',
      token: params.get('token') || undefined,
    };
  }
  if (cleanPath === '/invite') {
    return {
      page: 'invite',
      token: params.get('token') || undefined,
    };
  }
  if (cleanPath === '/account') return { page: 'account' };

  if (cleanPath.startsWith('/account/')) {
    const sub = cleanPath.slice('/account/'.length);
    const tab =
      sub === 'orders' ||
      sub === 'cart' ||
      sub === 'profile' ||
      sub === 'addresses' ||
      sub === 'settings'
        ? sub
        : 'dashboard';
    return { page: 'customer', tab };
  }

  if (cleanPath === '/shop') {
    const rawCat = params.get('category')?.trim().toLowerCase() || '';
    const category = SLUG_REGEX.test(rawCat) ? rawCat : undefined;
    const rawBrand = params.get('brand')?.trim().toLowerCase() || '';
    const brand = SLUG_REGEX.test(rawBrand) ? rawBrand : undefined;
    const rawFilter = params.get('filter');
    const filter =
      rawFilter === 'new' ||
      rawFilter === 'offers' ||
      rawFilter === 'bestsellers' ||
      rawFilter === 'all'
        ? rawFilter
        : undefined;
    const collection = params.get('collection') || undefined;
    return { page: 'shop', category, brand, filter, collection };
  }

  if (cleanPath.startsWith('/product/')) {
    const id = decodeURIComponent(cleanPath.slice('/product/'.length));
    if (id) return { page: 'product', productId: id };
  }

  if (cleanPath === '/customer' || cleanPath.startsWith('/customer/')) {
    const sub = cleanPath === '/customer' ? '' : cleanPath.slice('/customer/'.length);
    const tab =
      sub === 'orders' ||
      sub === 'cart' ||
      sub === 'profile' ||
      sub === 'addresses' ||
      sub === 'settings'
        ? sub
        : 'dashboard';
    return { page: 'customer', tab };
  }

  if (cleanPath === '/staff' || cleanPath.startsWith('/staff/')) {
    const sub = cleanPath === '/staff' ? '' : cleanPath.slice('/staff/'.length);
    const normalizedSub = sub === 'sales' ? 'sales-history' : sub;
    const tab =
      normalizedSub === 'pos' ||
      normalizedSub === 'products' ||
      normalizedSub === 'stock' ||
      normalizedSub === 'orders' ||
      normalizedSub === 'customers' ||
      normalizedSub === 'sales-history' ||
      normalizedSub === 'requests' ||
      normalizedSub === 'notifications' ||
      normalizedSub === 'inventory' ||
      normalizedSub === 'purchases' ||
      normalizedSub === 'support' ||
      normalizedSub === 'profile' ||
      normalizedSub === 'settings'
        ? normalizedSub
        : 'dashboard';
    return { page: 'staff', tab };
  }

  const parseAdminTab = (sub: string): AdminTabId => {
    const normalized = sub === 'sales' ? 'walk-in-sales' : sub;
    return normalized === 'products' ||
      normalized === 'categories' ||
      normalized === 'brands' ||
      normalized === 'stock' ||
      normalized === 'purchases' ||
      normalized === 'suppliers' ||
      normalized === 'pos' ||
      normalized === 'walk-in-sales' ||
      normalized === 'stock-requests' ||
      normalized === 'orders' ||
      normalized === 'inventory' ||
      normalized === 'profit' ||
      normalized === 'expenses' ||
      normalized === 'valuation' ||
      normalized === 'reports' ||
      normalized === 'customers' ||
      normalized === 'staff' ||
      normalized === 'promotions' ||
      normalized === 'campaigns' ||
      normalized === 'christmas' ||
      normalized === 'whatsapp' ||
      normalized === 'finance' ||
      normalized === 'email' ||
      normalized === 'sharing' ||
      normalized === 'settings' ||
      normalized === 'security'
      ? normalized
      : 'dashboard';
  };

  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    const sub = cleanPath === '/admin' ? '' : cleanPath.slice('/admin/'.length);
    return { page: 'admin', tab: parseAdminTab(sub) };
  }

  if (cleanPath === '/control-centre' || cleanPath.startsWith('/control-centre/')) {
    const sub =
      cleanPath === '/control-centre' ? '' : cleanPath.slice('/control-centre/'.length);
    return { page: 'admin', tab: parseAdminTab(sub) };
  }

  return { page: 'home' };
}
