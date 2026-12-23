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
      return `/customer/${route.tab || 'dashboard'}`;
    case 'staff':
      return `/staff/${route.tab || 'dashboard'}`;
    case 'admin':
      return `/admin/${route.tab || 'dashboard'}`;
  }
}

export function pathToRoute(pathname: string, search: string): PageRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (cleanPath === '/') return { page: 'home' };
  if (cleanPath === '/categories') return { page: 'categories' };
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
      oobCode: params.get('oobCode') || undefined,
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
    const sub = cleanPath.slice('/customer/'.length);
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
    const sub = cleanPath.slice('/staff/'.length);
    const tab =
      sub === 'pos' ||
      sub === 'products' ||
      sub === 'stock' ||
      sub === 'orders' ||
      sub === 'sales-history' ||
      sub === 'requests' ||
      sub === 'notifications' ||
      sub === 'inventory' ||
      sub === 'purchases' ||
      sub === 'support' ||
      sub === 'profile' ||
      sub === 'settings'
        ? sub
        : 'dashboard';
    return { page: 'staff', tab };
  }

  const parseAdminTab = (sub: string): AdminTabId =>
    sub === 'products' ||
    sub === 'categories' ||
    sub === 'brands' ||
    sub === 'stock' ||
    sub === 'purchases' ||
    sub === 'suppliers' ||
    sub === 'pos' ||
    sub === 'walk-in-sales' ||
    sub === 'stock-requests' ||
    sub === 'orders' ||
    sub === 'inventory' ||
    sub === 'profit' ||
    sub === 'expenses' ||
    sub === 'valuation' ||
    sub === 'reports' ||
    sub === 'customers' ||
    sub === 'staff' ||
    sub === 'promotions' ||
    sub === 'whatsapp' ||
    sub === 'finance' ||
    sub === 'email' ||
    sub === 'settings' ||
    sub === 'security'
      ? sub
      : 'dashboard';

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
