import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RefreshCw, Search, ShoppingBag, SlidersHorizontal, X } from 'lucide-react';
import {
  GENDER_LABELS,
  getCategoryLabel,
  mergeCategoriesWithDefaults,
} from '../lib/assets';
import { ProductCard } from './ProductCard';
import type {
  BrandRecord,
  CategoryRecord,
  CategorySlug,
  PageRoute,
  Product,
  ProductGender,
  Promotion,
} from '../types/store';

interface CatalogPageProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  promotions: Promotion[];
  categories?: CategoryRecord[];
  brands?: BrandRecord[];
  initialCategory?: CategorySlug;
  initialBrand?: string;
  initialFilter?: 'all' | 'new' | 'offers' | 'bestsellers';
  initialCollection?: string;
  onNavigate: (route: PageRoute) => void;
  onAddToBag: (product: Product, size: string, colour?: string) => void;
}

export function CatalogPage({
  products,
  loading,
  error,
  onRetry,
  promotions,
  categories = [],
  brands = [],
  initialCategory,
  initialBrand,
  initialFilter = 'all',
  initialCollection,
  onNavigate,
  onAddToBag,
}: CatalogPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<string>(initialBrand || 'all');
  const [selectedGender, setSelectedGender] = useState<ProductGender | 'all'>('all');
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [selectedColour, setSelectedColour] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'bestsellers'>(
    initialFilter === 'bestsellers' ? 'bestsellers' : 'newest'
  );

  useEffect(() => {
    setSelectedBrand(initialBrand || 'all');
  }, [initialBrand]);

  const activeCategories = useMemo(
    () => mergeCategoriesWithDefaults(categories),
    [categories]
  );

  const activeBrands = useMemo(
    () => brands.filter((b) => b.isActive).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [brands]
  );

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.sizes.forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [products]);

  const availableColours = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => (p.colours || []).forEach((c) => set.add(c)));
    return Array.from(set).sort();
  }, [products]);

  const activeBrandObj =
    selectedBrand !== 'all'
      ? activeBrands.find((b) => b.slug === selectedBrand)
      : undefined;

  const activeHeading = initialCategory
    ? getCategoryLabel(initialCategory, categories)
    : activeBrandObj
      ? activeBrandObj.name
      : initialCollection === 'royal-collection'
        ? 'The Premier Collection'
        : initialFilter === 'new'
          ? 'New Arrivals'
          : initialFilter === 'offers'
            ? 'Special Offers'
            : initialFilter === 'bestsellers'
              ? 'Best Sellers'
              : 'Marketplace';

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const maxP = maxPrice ? Number(maxPrice) : null;
    let list = [...products];
    if (initialCategory) {
      list = list.filter((p) => p.category === initialCategory);
    }
    if (selectedBrand !== 'all') {
      const targetBrand = activeBrands.find((b) => b.slug === selectedBrand);
      list = list.filter(
        (p) =>
          (targetBrand && p.brandId === targetBrand.id) ||
          (p.brandName || '').toLowerCase() ===
            (targetBrand?.name || selectedBrand.replace(/-/g, ' ')).toLowerCase()
      );
    }
    if (initialCollection) {
      list = list.filter(
        (p) => (p.collection || '').toLowerCase() === initialCollection.toLowerCase() || p.featured
      );
    }
    if (initialFilter === 'bestsellers') {
      list = list.filter((p) => p.salesCount > 0);
    }
    if (initialFilter === 'offers') {
      list = list.filter(
        (p) => typeof p.previousPrice === 'number' && p.previousPrice > p.price
      );
    }
    if (selectedGender !== 'all') {
      list = list.filter((p) => p.gender === selectedGender);
    }
    if (selectedSize !== 'all') {
      list = list.filter((p) => p.sizes.includes(selectedSize));
    }
    if (selectedColour !== 'all') {
      list = list.filter((p) => (p.colours || []).includes(selectedColour));
    }
    if (maxP !== null && Number.isFinite(maxP) && maxP > 0) {
      list = list.filter((p) => p.price <= maxP);
    }
    if (inStockOnly) {
      list = list.filter((p) => p.inStock && p.stockCount > 0);
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.productCode || '').toLowerCase().includes(q) ||
          (p.brandName || '').toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          getCategoryLabel(p.category, categories).toLowerCase().includes(q) ||
          (p.material || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'bestsellers') return b.salesCount - a.salesCount;
      return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
    });
    return list;
  }, [
    products,
    categories,
    activeBrands,
    initialCategory,
    selectedBrand,
    initialCollection,
    initialFilter,
    selectedGender,
    selectedSize,
    selectedColour,
    maxPrice,
    inStockOnly,
    searchTerm,
    sortBy,
  ]);

  const hasActiveFilters =
    selectedBrand !== 'all' ||
    selectedGender !== 'all' ||
    selectedSize !== 'all' ||
    selectedColour !== 'all' ||
    maxPrice !== '' ||
    inStockOnly ||
    searchTerm.trim() !== '';

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedBrand('all');
    setSelectedGender('all');
    setSelectedSize('all');
    setSelectedColour('all');
    setMaxPrice('');
    setInStockOnly(false);
    if (initialBrand) {
      onNavigate({ page: 'shop', category: initialCategory, filter: 'all' });
    }
  };

  return (
    <main className="min-h-[70vh] bg-[#F6F5F2] text-[#101010]">
      <section className="bg-[#080808] text-white py-14 lg:py-20 border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D8B66D] mb-3">
            Premier Collection Store
          </p>
          <h1 className="font-editorial text-[40px] sm:text-[54px] font-medium leading-tight">
            {activeHeading}
          </h1>
          <p className="mt-3 text-sm text-white/65 max-w-xl">
            Browse available pieces with transparent KES pricing, size &amp; colour options,
            and live stock availability.
          </p>
        </div>
      </section>

      {initialFilter === 'offers' && (
        <section className="bg-[#101010] text-white border-b border-white/10 py-10">
          <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
            {promotions.length === 0 ? (
              <p className="text-sm text-[#B8B8B8]">
                No approved seasonal offers are currently active. Check back soon or
                subscribe to our newsletter on the homepage.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {promotions.map((promo) => (
                  <div key={promo.id} className="rounded-[20px] border border-[#D8B66D]/35 bg-[#141414] p-6">
                    <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#D8B66D]">
                      {promo.discountLabel}
                    </p>
                    <h2 className="font-editorial text-2xl mt-1">{promo.title}</h2>
                    <p className="text-sm text-[#C0C0C0] mt-2">{promo.subtitle}</p>
                    {promo.code && (
                      <p className="text-xs uppercase tracking-[0.14em] text-[#D8B66D] mt-3">
                        Code: <span className="text-white font-semibold">{promo.code}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <div className="max-w-[1440px] mx-auto px-6 lg:px-12 py-12 lg:py-16">
        <div className="flex flex-col gap-5 pb-8 border-b border-[#101010]/12">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
              className={`px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                !initialCategory && !initialCollection
                  ? 'bg-[#101010] text-white'
                  : 'bg-white border border-[#101010]/12 text-[#333333] hover:border-[#D8B66D]'
              }`}
            >
              All
            </button>
            {activeCategories.map((dept) => (
              <button
                key={dept.slug}
                type="button"
                onClick={() => onNavigate({ page: 'shop', category: dept.slug })}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  initialCategory === dept.slug
                    ? 'bg-[#101010] text-white'
                    : 'bg-white border border-[#101010]/12 text-[#333333] hover:border-[#D8B66D]'
                }`}
              >
                {dept.title}
              </button>
            ))}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#777777] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search styles, code, brand..."
                  className="w-full sm:w-64 rounded-full bg-white border border-[#101010]/12 pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-[#D8B66D]"
                />
              </div>

              {activeBrands.length > 0 && (
                <select
                  aria-label="Filter by brand"
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="rounded-[16px] bg-white border border-[#101010]/12 px-4 py-2.5 text-xs focus:outline-none focus:border-[#D8B66D]"
                >
                  <option value="all">All Brands</option>
                  {activeBrands.map((b) => (
                    <option key={b.id} value={b.slug}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setShowFilters((s) => !s)}
                className="inline-flex items-center gap-2 rounded-full bg-white border border-[#101010]/12 px-4 py-2.5 text-xs font-medium hover:border-[#D8B66D] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filters
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-xs text-[#9A7A32] hover:underline"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear filters
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[#777777] tabular-nums">
                {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
              </span>
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'newest' | 'price-asc' | 'price-desc' | 'bestsellers')
                }
                className="rounded-[16px] bg-white border border-[#101010]/12 px-4 py-2.5 text-xs focus:outline-none focus:border-[#D8B66D]"
              >
                <option value="newest">Sort: Newest</option>
                <option value="bestsellers">Sort: Best Sellers</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-[0_8px_28px_rgba(0,0,0,0.04)]">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777777] mb-1.5">
                  Collection / Gender
                </label>
                <select
                  value={selectedGender}
                  onChange={(e) => setSelectedGender(e.target.value as ProductGender | 'all')}
                  className="w-full rounded-[15px] border border-[#101010]/12 px-3 py-2.5 text-xs bg-white focus:outline-none focus:border-[#D8B66D]"
                >
                  <option value="all">All</option>
                  {(['women', 'men', 'unisex'] as ProductGender[]).map((g) => (
                    <option key={g} value={g}>
                      {GENDER_LABELS[g]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777777] mb-1.5">
                  Size
                </label>
                <select
                  value={selectedSize}
                  onChange={(e) => setSelectedSize(e.target.value)}
                  className="w-full rounded-[15px] border border-[#101010]/12 px-3 py-2.5 text-xs bg-white focus:outline-none focus:border-[#D8B66D]"
                >
                  <option value="all">All Sizes</option>
                  {availableSizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777777] mb-1.5">
                  Colour
                </label>
                <select
                  value={selectedColour}
                  onChange={(e) => setSelectedColour(e.target.value)}
                  className="w-full rounded-[15px] border border-[#101010]/12 px-3 py-2.5 text-xs bg-white focus:outline-none focus:border-[#D8B66D]"
                >
                  <option value="all">All Colours</option>
                  {availableColours.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777777] mb-1.5">
                  Max Price (KES)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="e.g. 5000"
                  className="w-full rounded-[15px] border border-[#101010]/12 px-3.5 py-2.5 text-xs bg-white focus:outline-none focus:border-[#D8B66D]"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="h-4 w-4 accent-[#101010]"
                  />
                  In Stock Only
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="pt-10">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="aspect-[3/4] rounded-[20px] bg-[#E6E2DA] animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-[24px] bg-white border border-[#101010]/10 p-10 text-center shadow-[0_8px_28px_rgba(0,0,0,0.04)]">
              <p className="text-sm text-[#666666] mb-5">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-[24px] bg-white border border-[#101010]/10 px-8 py-16 text-center shadow-[0_8px_28px_rgba(0,0,0,0.04)]">
              <ShoppingBag className="w-8 h-8 text-[#9E7D38] mx-auto mb-4" strokeWidth={1.4} />
              <h2 className="font-editorial text-3xl text-[#101010] mb-2">
                New Styles Coming Soon
              </h2>
              <p className="text-sm text-[#666666] max-w-md mx-auto leading-relaxed mb-7">
                {products.length === 0
                  ? 'New styles are coming soon. Please check back later.'
                  : 'No published pieces match your current filters. Try clearing your filters or check back soon.'}
              </p>
              <button
                type="button"
                onClick={() => (hasActiveFilters ? clearFilters() : onNavigate({ page: 'home' }))}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
              >
                <span>{hasActiveFilters ? 'Clear All Filters' : 'Return Home'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
              {filtered.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  variant="light"
                  onViewDetails={(productId) => onNavigate({ page: 'product', productId })}
                  onAddToBag={onAddToBag}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
