import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Package,
  RefreshCw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { CAMPAIGN_IMAGES, mergeCategoriesWithDefaults } from '../lib/assets';
import { isValidEmailFormat } from '../lib/validation';
import { subscribeToNewsletter } from '../lib/storeService';
import { ProductCard } from './ProductCard';
import { ChristmasAnnouncementSection } from './ChristmasAnnouncementSection';
import { CampaignSectionDisplay } from './CampaignDisplays';
import type {
  BrandRecord,
  CategoryRecord,
  ChristmasCampaignConfig,
  PageRoute,
  Product,
  Promotion,
  PromotionalCampaign,
  Review,
} from '../types/store';

interface HomePageProps {
  products: Product[];
  productsLoading: boolean;
  productsError: string | null;
  onRetryProducts: () => void;
  promotions: Promotion[];
  promotionsLoading: boolean;
  promotionsError: string | null;
  reviews: Review[];
  reviewsLoading: boolean;
  reviewsError: string | null;
  categories?: CategoryRecord[];
  brands?: BrandRecord[];
  campaigns?: PromotionalCampaign[];
  christmasCampaign?: ChristmasCampaignConfig;
  onNavigate: (route: PageRoute) => void;
  onAddToBag: (product: Product, size: string, colour?: string) => void;
}

export function HomePage({
  products,
  productsLoading,
  productsError,
  onRetryProducts,
  promotions,
  promotionsLoading,
  promotionsError,
  reviews,
  reviewsLoading,
  reviewsError,
  categories = [],
  brands = [],
  campaigns = [],
  christmasCampaign,
  onNavigate,
  onAddToBag,
}: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [featuredImgFailed, setFeaturedImgFailed] = useState(false);
  const [failedCats, setFailedCats] = useState<Record<string, boolean>>({});

  // Newsletter state
  const [emailInput, setEmailInput] = useState('');
  const [newsletterState, setNewsletterState] = useState<
    'idle' | 'submitting' | 'subscribed' | 'duplicate' | 'invalid' | 'error'
  >('idle');

  const allDepartments = mergeCategoriesWithDefaults(categories);
  const photoDepartments = allDepartments.filter((d) => d.featuredPhoto);
  const editorialDepartments = allDepartments.filter((d) => !d.featuredPhoto);
  const activeBrands = brands
    .filter((b) => b.isActive)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const newArrivals = [...products]
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
    .slice(0, 4);

  const bestSellers = [...products]
    .filter((p) => p.salesCount > 0)
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 4);

  const activeOffers = promotions.filter((p) => !p.isAnnouncement);

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmailFormat(emailInput)) {
      setNewsletterState('invalid');
      return;
    }
    setNewsletterState('submitting');
    try {
      const result = await subscribeToNewsletter(emailInput, 'homepage');
      if (result.status === 'invalid') {
        setNewsletterState('invalid');
      } else if (result.status === 'duplicate') {
        setNewsletterState('duplicate');
      } else {
        setNewsletterState('subscribed');
        setEmailInput('');
      }
    } catch {
      setNewsletterState('error');
    }
  };

  return (
    <main>
      {/* 1. HERO CAMPAIGN BANNER */}
      <section className="relative bg-[#080808] overflow-hidden min-h-[600px] lg:min-h-[760px] flex items-center">
        {!heroImgFailed ? (
          <img
            src={CAMPAIGN_IMAGES.hero}
            alt="Men's fashion look from Premier Collection"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-[72%_20%] sm:object-right"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#080808] via-[#141414] to-[#1F1A12]" />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080808]/95 via-[#080808]/75 to-[#080808]/15"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#080808] via-transparent to-[#080808]/35"
        />

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 lg:px-12 py-20 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-[12px] font-medium tracking-[0.26em] uppercase text-[#D8B66D] mb-5">
              Premier Collection · Men&apos;s Fashion Store
            </p>
            <h1 className="font-editorial text-[42px] sm:text-[56px] lg:text-[68px] font-medium leading-[1.06] tracking-[0.01em] text-white uppercase">
              Style. Quality. Confidence.
            </h1>
            <p className="mt-6 text-[15px] sm:text-[17px] text-[#D8D8D8] leading-relaxed max-w-lg font-normal">
              Complete men&apos;s fashion for everyday and formal style — clothing, footwear, and accessories.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
                className="px-8 py-4 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E5C98B] transition-all duration-200 flex items-center justify-center gap-2.5 whitespace-nowrap shadow-[0_8px_24px_rgba(216,182,109,0.22)] hover:-translate-y-0.5"
              >
                <span>Shop Now</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate({ page: 'shop', collection: 'royal-collection' })
                }
                className="px-8 py-4 rounded-full border border-white/35 bg-white/[0.04] backdrop-blur-xs text-white text-xs font-semibold tracking-[0.16em] uppercase hover:border-[#D8B66D] hover:text-[#D8B66D] transition-all duration-200 whitespace-nowrap"
              >
                Explore Collections
              </button>
            </div>
          </div>
        </div>
      </section>

      {campaigns.length > 0 ? (
        campaigns.map((campaign) => (
          <CampaignSectionDisplay
            key={campaign.campaignId}
            campaign={campaign}
            onNavigate={onNavigate}
          />
        ))
      ) : (
        christmasCampaign && (
          <ChristmasAnnouncementSection
            config={christmasCampaign}
            onExplore={() => onNavigate({ page: 'shop', filter: 'all' })}
          />
        )
      )}

      {/* 2. SHOP BY CATEGORY */}
      <section
        id="shop-by-category"
        className="bg-[#101010] border-t border-white/[0.06] py-20 lg:py-28"
      >
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-14">
            <div>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D] mb-3">
                Departments
              </p>
              <h2 className="font-editorial text-[34px] sm:text-[44px] font-medium text-white leading-tight">
                Shop by Category
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
              className="self-start md:self-auto text-xs font-medium tracking-[0.14em] uppercase text-white/85 hover:text-[#D8B66D] transition-colors pb-1 border-b border-[#D8B66D]/50 flex items-center gap-2 whitespace-nowrap"
            >
              <span>View Full Catalogue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Primary 4 Photographic Department Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {photoDepartments.map((dept) => {
              const failed = failedCats[dept.slug];
              return (
                <button
                  key={dept.slug}
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', category: dept.slug })}
                  className="group relative aspect-[3/4] w-full rounded-[20px] overflow-hidden bg-[#181818] border border-white/[0.08] hover:border-[#D8B66D]/50 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B66D]"
                >
                  {dept.imageUrl && !failed ? (
                    <img
                      src={dept.imageUrl}
                      alt={dept.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedCats((prev) => ({ ...prev, [dept.slug]: true }))
                      }
                      className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-b from-[#1D1D1D] to-[#0D0D0D] flex items-center justify-center">
                      <Shirt className="w-10 h-10 text-[#D8B66D]/50" strokeWidth={1.2} />
                    </div>
                  )}

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#080808]/92 via-[#080808]/25 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-6 flex flex-col">
                    <h3 className="font-editorial text-[26px] font-medium text-white group-hover:text-[#D8B66D] transition-colors leading-tight">
                      {dept.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-[#C8C8C8] leading-relaxed">
                      {dept.subtitle}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#D8B66D]">
                      <span>Shop</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Complementary Category Cards (All 25+ Men's Fashion Categories) */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {editorialDepartments.map((dept) => (
              <button
                key={dept.slug}
                type="button"
                onClick={() => onNavigate({ page: 'shop', category: dept.slug })}
                className="group relative rounded-[20px] border border-white/10 bg-[#141414] hover:border-[#D8B66D]/55 hover:-translate-y-0.5 transition-all duration-200 p-5 text-left flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B66D]"
              >
                <div>
                  <span className="inline-flex h-9 w-9 rounded-[12px] items-center justify-center border border-[#D8B66D]/30 bg-[#1A1610] text-[10px] font-semibold tracking-[0.14em] text-[#D8B66D] mb-3">
                    {dept.title
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </span>
                  <h3 className="font-editorial text-[20px] font-medium text-white group-hover:text-[#D8B66D] transition-colors leading-tight">
                    {dept.title}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-[#A8A8A8] leading-relaxed line-clamp-2">
                    {dept.subtitle}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#D8B66D]">
                  <span>Browse</span>
                  <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-1" />
                </span>
              </button>
            ))}
          </div>

          {/* Shop by Brand */}
          <div className="mt-16 pt-12 border-t border-white/[0.08]">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D] mb-2">
                  Curated Labels
                </p>
                <h2 className="font-editorial text-[30px] sm:text-[38px] font-medium text-white leading-tight">
                  Shop by Brand
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
                className="self-start md:self-auto text-xs font-medium tracking-[0.14em] uppercase text-white/80 hover:text-[#D8B66D] transition-colors pb-1 border-b border-[#D8B66D]/50 whitespace-nowrap"
              >
                Explore All Styles
              </button>
            </div>

            {activeBrands.length === 0 ? (
              <div className="rounded-[20px] border border-white/10 bg-[#141414] px-6 py-8 text-center">
                <p className="text-sm text-[#B8B8B8]">
                  Brand collections will appear here as labels are added by Premier Collection.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {activeBrands.map((brand) => (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'shop', brand: brand.slug })}
                    className="group rounded-[20px] border border-white/10 bg-[#141414] hover:border-[#D8B66D]/60 hover:-translate-y-0.5 transition-all duration-200 p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[112px]"
                  >
                    {brand.logoUrl ? (
                      <img
                        src={brand.logoUrl}
                        alt={brand.name}
                        referrerPolicy="no-referrer"
                        className="h-10 max-w-full object-contain rounded-[10px]"
                      />
                    ) : (
                      <span className="h-10 w-10 rounded-full border border-[#D8B66D]/40 bg-[#1A1610] flex items-center justify-center text-xs font-semibold text-[#D8B66D] tracking-[0.14em]">
                        {brand.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="text-xs font-medium tracking-[0.08em] uppercase text-white group-hover:text-[#D8B66D] transition-colors">
                      {brand.name}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="mt-5 text-[11px] text-[#777777]">
              Third-party brand names and trademarks, where displayed, belong to their respective owners and do not imply endorsement or official partnership unless explicitly stated.
            </p>
          </div>
        </div>
      </section>

      {/* 3. NEW ARRIVALS (Light Stone Contrast Gallery) */}
      <section className="bg-[#F6F5F2] text-[#101010] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-14">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#777777] mb-3">
                Latest Releases
              </p>
              <h2 className="font-editorial text-[34px] sm:text-[44px] font-medium text-[#101010] leading-tight">
                New Arrivals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'new' })}
              className="self-start md:self-auto text-xs font-semibold tracking-[0.14em] uppercase text-[#101010] hover:text-[#9A7A35] transition-colors pb-1 border-b border-[#101010]/30 flex items-center gap-2 whitespace-nowrap"
            >
              <span>Shop All New</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {productsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse rounded-[20px] p-3 bg-white border border-black/[0.06]">
                  <div className="aspect-[3/4] rounded-[16px] bg-[#E6E2DA]" />
                  <div className="mt-4 h-3 w-20 rounded-full bg-[#E6E2DA]" />
                  <div className="mt-2 h-6 w-3/4 rounded-full bg-[#E6E2DA]" />
                  <div className="mt-2 h-4 w-1/3 rounded-full bg-[#E6E2DA]" />
                </div>
              ))}
            </div>
          ) : productsError ? (
            <div className="rounded-[24px] border border-[#101010]/10 bg-white p-10 text-center shadow-[0_12px_32px_rgba(0,0,0,0.04)]">
              <p className="font-editorial text-2xl text-[#101010] mb-2">
                Unable to load catalogue
              </p>
              <p className="text-sm text-[#666666] mb-6">{productsError}</p>
              <button
                type="button"
                onClick={onRetryProducts}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            </div>
          ) : newArrivals.length === 0 ? (
            <div className="rounded-[24px] border border-[#101010]/10 bg-white px-8 py-16 text-center shadow-[0_12px_32px_rgba(0,0,0,0.04)]">
              <div className="w-12 h-12 rounded-full mx-auto mb-5 border border-[#D8B66D]/60 bg-[#FAF6ED] flex items-center justify-center text-[#9E7D38]">
                <ShoppingBag className="w-5 h-5" strokeWidth={1.4} />
              </div>
              <h3 className="font-editorial text-[28px] text-[#101010] mb-3">
                New Season Arriving Soon
              </h3>
              <p className="text-sm text-[#666666] max-w-md mx-auto leading-relaxed mb-8">
                Our catalogue currently holds no published arrivals. Join the
                newsletter below to receive word as soon as new pieces are added
                to the store.
              </p>
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('newsletter-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="px-7 py-3.5 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.15em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
              >
                Join Mailing List
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {newArrivals.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  variant="light"
                  onViewDetails={(productId) =>
                    onNavigate({ page: 'product', productId })
                  }
                  onAddToBag={onAddToBag}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. BEST SELLERS (Real Sales Data Only) */}
      <section className="bg-[#101010] text-white py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-14">
            <div>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D] mb-3">
                Client Favourites
              </p>
              <h2 className="font-editorial text-[34px] sm:text-[44px] font-medium text-white leading-tight">
                Best Sellers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'bestsellers' })}
              className="self-start md:self-auto text-xs font-medium tracking-[0.14em] uppercase text-white/85 hover:text-[#D8B66D] transition-colors pb-1 border-b border-[#D8B66D]/50 flex items-center gap-2 whitespace-nowrap"
            >
              <span>Explore Catalogue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {productsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse rounded-[20px] p-3 bg-[#151515] border border-white/[0.06]">
                  <div className="aspect-[3/4] rounded-[16px] bg-[#1F1F1F]" />
                  <div className="mt-4 h-3 w-20 rounded-full bg-[#1F1F1F]" />
                  <div className="mt-2 h-6 w-3/4 rounded-full bg-[#1F1F1F]" />
                </div>
              ))}
            </div>
          ) : productsError ? (
            <div className="rounded-[24px] border border-white/10 bg-[#141414] p-10 text-center">
              <p className="text-sm text-[#B8B8B8]">{productsError}</p>
            </div>
          ) : bestSellers.length === 0 ? (
            <div className="rounded-[24px] border border-white/10 bg-[#141414] px-8 py-14 text-center">
              <h3 className="font-editorial text-[26px] text-white mb-2.5">
                Rankings Update With Verified Orders
              </h3>
              <p className="text-sm text-[#9A9A9A] max-w-md mx-auto leading-relaxed">
                Premier Collection never displays artificial rankings. Once verified
                customer purchases are recorded, our most requested pieces will
                appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {bestSellers.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  variant="dark"
                  onViewDetails={(productId) =>
                    onNavigate({ page: 'product', productId })
                  }
                  onAddToBag={onAddToBag}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. FEATURED COLLECTION BANNER */}
      <section className="relative bg-[#080808] overflow-hidden min-h-[500px] lg:min-h-[600px] flex items-center">
        {!featuredImgFailed ? (
          <img
            src={CAMPAIGN_IMAGES.featuredCollection}
            alt="Premier Collection menswear gallery with jackets, shirts, trousers, and knitwear"
            referrerPolicy="no-referrer"
            onError={() => setFeaturedImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#151310] to-[#080808]" />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080808]/92 via-[#080808]/68 to-[#080808]/25"
        />

        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 lg:px-12 py-20 lg:py-24">
          <div className="max-w-xl">
            <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D8B66D] mb-4">
              Signature Range
            </p>
            <h2 className="font-editorial text-[38px] sm:text-[52px] font-medium text-white leading-[1.08]">
              The Premier Collection
            </h2>
            <p className="mt-5 text-[15px] sm:text-base text-[#D4D4D4] leading-relaxed">
              From casual tees, jeans, hoodies, and sneakers to crisp shirts, formal shoes, watches, and suits — built for everyday confidence.
            </p>
            <div className="mt-9">
              <button
                type="button"
                onClick={() =>
                  onNavigate({ page: 'shop', collection: 'royal-collection' })
                }
                className="px-8 py-4 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E5C98B] transition-all duration-200 inline-flex items-center gap-2.5 whitespace-nowrap shadow-[0_8px_24px_rgba(216,182,109,0.22)] hover:-translate-y-0.5"
              >
                <span>Discover the Collection</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. PROMOTIONS (Approved Active Database Offers Only) */}
      <section className="bg-[#0C0C0C] border-t border-white/[0.08] py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D] mb-2">
                Seasonal Privileges
              </p>
              <h2 className="font-editorial text-[32px] sm:text-[40px] font-medium text-white leading-tight">
                Special Offers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'offers' })}
              className="self-start md:self-auto text-xs font-medium tracking-[0.14em] uppercase text-white/80 hover:text-[#D8B66D] transition-colors whitespace-nowrap"
            >
              View Offers
            </button>
          </div>

          {promotionsLoading ? (
            <div className="h-36 rounded-[24px] border border-white/10 bg-[#141414] animate-pulse" />
          ) : promotionsError ? (
            <div className="rounded-[24px] border border-white/10 bg-[#141414] p-8 text-sm text-[#A5A5A5]">
              {promotionsError}
            </div>
          ) : activeOffers.length === 0 ? (
            <div className="rounded-[24px] border border-[#D8B66D]/25 bg-[#141414] px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h3 className="font-editorial text-[26px] text-white">
                  No Active Seasonal Offers Right Now
                </h3>
                <p className="mt-1.5 text-sm text-[#A8A8A8] max-w-xl">
                  Only approved, currently active offers appear here. Subscribe to
                  our mailing list to hear about upcoming seasonal releases and
                  private promotions.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('newsletter-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="self-start md:self-auto px-6 py-3 rounded-full border border-[#D8B66D] text-[#D8B66D] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors whitespace-nowrap shrink-0"
              >
                Get Notified
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeOffers.map((promo) => (
                <div
                  key={promo.id}
                  className="rounded-[24px] border border-[#D8B66D]/35 bg-[#141414] p-8 flex flex-col justify-between gap-6 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
                >
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D8B66D] mb-2">
                      {promo.discountLabel}
                    </p>
                    <h3 className="font-editorial text-[30px] text-white leading-tight">
                      {promo.title}
                    </h3>
                    <p className="mt-2.5 text-sm text-[#C0C0C0] leading-relaxed">
                      {promo.subtitle}
                    </p>
                    {promo.code && (
                      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#D8B66D]/30 bg-[#1B1710] px-4 py-1.5 text-xs tracking-[0.14em] uppercase text-[#D8B66D]">
                        Use Code: <span className="font-semibold text-white">{promo.code}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'shop', filter: 'offers' })}
                      className="px-6 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E5C98B] transition-colors inline-flex items-center gap-2"
                    >
                      <span>{promo.ctaLabel || 'Shop Offer'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. WHY PREMIER COLLECTION */}
      <section className="bg-[#F6F5F2] text-[#101010] py-20 lg:py-24">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#777777] mb-3">
              Men&apos;s Fashion Store
            </p>
            <h2 className="font-editorial text-[34px] sm:text-[44px] font-medium text-[#101010] leading-tight">
              Why Premier Collection
            </h2>
            <p className="mt-4 text-[15px] text-[#555555] leading-relaxed">
              From everyday essentials to smart and formal occasions, find your
              complete look at Premier Collection.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: Award,
                title: 'Complete Wardrobe',
                copy: 'T-shirts, polos, shirts, jeans, trousers, hoodies, sweaters, jackets, coats, and formal wear.',
              },
              {
                icon: Shirt,
                title: 'Footwear & Accessories',
                copy: 'Sneakers, formal and casual shoes, sandals, watches, belts, wallets, bags, caps, socks, and underwear.',
              },
              {
                icon: ShieldCheck,
                title: 'Quality & Confidence',
                copy: 'Clear sizing information, real product details, and responsive direct WhatsApp support.',
              },
              {
                icon: Package,
                title: 'Convenient Shopping',
                copy: 'Intuitive department browsing, live search, and a seamless saved shopping bag.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[20px] bg-white border border-black/[0.06] px-7 py-9 shadow-[0_8px_28px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D8B66D]/50"
                >
                  <div className="w-11 h-11 rounded-full bg-[#FAF5E9] border border-[#D8B66D]/30 flex items-center justify-center mb-5">
                    <Icon
                      className="w-5 h-5 text-[#9E7D38]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-editorial text-[24px] font-medium text-[#101010] mb-2.5">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#555555] leading-relaxed">
                    {item.copy}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. CUSTOMER REVIEWS (Verified Reviews Only) */}
      <section className="bg-[#101010] text-white py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-14">
            <div>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D8B66D] mb-3">
                Verified Voices
              </p>
              <h2 className="font-editorial text-[34px] sm:text-[44px] font-medium text-white leading-tight">
                Customer Reviews
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'account' })}
              className="self-start md:self-auto text-xs font-medium tracking-[0.14em] uppercase text-white/85 hover:text-[#D8B66D] transition-colors pb-1 border-b border-[#D8B66D]/50 whitespace-nowrap"
            >
              Share Feedback
            </button>
          </div>

          {reviewsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-44 rounded-[20px] border border-white/10 bg-[#151515] animate-pulse" />
              ))}
            </div>
          ) : reviewsError ? (
            <div className="rounded-[24px] border border-white/10 bg-[#141414] p-8 text-sm text-[#A5A5A5]">
              {reviewsError}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-[24px] border border-white/10 bg-[#141414] px-8 py-14 text-center">
              <h3 className="font-editorial text-[26px] text-white mb-2.5">
                Awaiting First Verified Reviews
              </h3>
              <p className="text-sm text-[#9A9A9A] max-w-md mx-auto leading-relaxed mb-7">
                We publish genuine, verified customer feedback only. Sign in to
                your Premier Collection account if you would like to submit a review
                for verification.
              </p>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'account' })}
                className="px-7 py-3 rounded-full border border-white/25 text-white text-xs font-semibold tracking-[0.14em] uppercase hover:border-[#D8B66D] hover:text-[#D8B66D] transition-colors"
              >
                Go to My Account
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.slice(0, 6).map((review) => (
                <article
                  key={review.id}
                  className="rounded-[20px] border border-white/10 bg-[#141414] p-8 flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="flex items-center gap-1 mb-4 text-[#D8B66D]"
                      aria-label={`Rated ${review.rating} out of 5`}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= review.rating ? 'fill-[#D8B66D]' : 'opacity-30'
                          }`}
                        />
                      ))}
                    </div>
                    <h3 className="font-editorial text-[22px] text-white mb-2.5">
                      {review.title}
                    </h3>
                    <p className="text-sm text-[#C0C0C0] leading-relaxed">
                      {review.comment}
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-[#9A9A9A]">
                    <span className="text-white/90 font-medium">{review.authorName}</span>
                    <span>Verified Review</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 9. NEWSLETTER */}
      <section
        id="newsletter-section"
        className="bg-[#080808] text-white border-t border-white/10 py-20 lg:py-24"
      >
        <div className="max-w-2xl mx-auto px-6 text-center">
          <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D8B66D] mb-3">
            Private Dispatch
          </p>
          <h2 className="font-editorial text-[34px] sm:text-[46px] font-medium text-white leading-tight">
            Stay With Premier Collection
          </h2>
          <p className="mt-4 text-sm sm:text-[15px] text-[#A8A8A8] leading-relaxed">
            Subscribe to receive early notice of new arrivals, seasonal drops,
            and approved store offers.
          </p>

          <form
            onSubmit={handleNewsletterSubmit}
            noValidate
            className="mt-9 flex flex-col sm:flex-row gap-3"
          >
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                if (newsletterState !== 'idle' && newsletterState !== 'submitting') {
                  setNewsletterState('idle');
                }
              }}
              placeholder="Enter your email address"
              autoComplete="email"
              maxLength={254}
              className="flex-1 rounded-[15px] bg-[#141414] border border-white/15 px-5 py-3.5 text-sm text-white placeholder:text-[#777777] focus:outline-none focus:border-[#D8B66D] transition-colors"
            />
            <button
              type="submit"
              disabled={newsletterState === 'submitting'}
              className="px-8 py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E5C98B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {newsletterState === 'submitting' ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>

          {newsletterState === 'subscribed' && (
            <p className="mt-4 text-sm text-[#D8B66D] inline-flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>Thank you. You are now subscribed to Premier Collection updates.</span>
            </p>
          )}
          {newsletterState === 'duplicate' && (
            <p className="mt-4 text-sm text-[#E5C98B]">
              This email address is already subscribed to Premier Collection.
            </p>
          )}
          {newsletterState === 'invalid' && (
            <p className="mt-4 text-sm text-[#E08A8A]">
              Please enter a valid email address.
            </p>
          )}
          {newsletterState === 'error' && (
            <p className="mt-4 text-sm text-[#E08A8A]">
              Unable to save your subscription right now. Please try again.
            </p>
          )}

          <p className="mt-5 text-[11px] text-[#777777]">
            We respect your inbox. Read our{' '}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'privacy' })}
              className="underline hover:text-[#D8B66D]"
            >
              Privacy Policy
            </button>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
