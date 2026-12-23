import type { CategoryRecord, CategorySlug, ProductGender } from '../types/store';

export const CAMPAIGN_IMAGES = {
  hero: '/src/assets/images/hero_royal_campaign_1797977329487.jpg',
  featuredCollection: '/src/assets/images/featured_royal_collection_1797977329279.jpg',
} as const;

export interface DepartmentItem {
  slug: CategorySlug;
  title: string;
  subtitle: string;
  imageUrl?: string;
  featuredPhoto: boolean;
  variationType: 'clothing' | 'footwear' | 'accessory';
}

export const DEFAULT_MENS_CATEGORIES: DepartmentItem[] = [
  {
    slug: 'formal-shirts',
    title: 'Formal Shirts',
    subtitle: 'Crisp tailored dress & boardroom shirts',
    imageUrl: '/src/assets/images/category_shirts_1797977329859.jpg',
    featuredPhoto: true,
    variationType: 'clothing',
  },
  {
    slug: 'casual-shirts',
    title: 'Casual Shirts',
    subtitle: 'Relaxed woven & smart-casual shirts',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 't-shirts',
    title: 'T-Shirts',
    subtitle: 'Premium cotton tees & everyday layers',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'polo-shirts',
    title: 'Polo Shirts',
    subtitle: 'Structured pique & knit polos',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'formal-trousers',
    title: 'Formal Trousers',
    subtitle: 'Tailored office & event trousers',
    imageUrl: '/src/assets/images/category_trousers_1797977330981.jpg',
    featuredPhoto: true,
    variationType: 'clothing',
  },
  {
    slug: 'jeans',
    title: 'Jeans',
    subtitle: 'Clean denim cuts & everyday washes',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'cargo-trousers',
    title: 'Cargo Trousers',
    subtitle: 'Utility-inspired modern silhouettes',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'chinos',
    title: 'Chinos',
    subtitle: 'Versatile cotton-twill trousers',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'suits',
    title: 'Suits',
    subtitle: 'Structured tailoring for formal moments',
    imageUrl: '/src/assets/images/category_suits_1797977330726.jpg',
    featuredPhoto: true,
    variationType: 'clothing',
  },
  {
    slug: 'blazers',
    title: 'Blazers',
    subtitle: 'Sharp single & double-breasted jackets',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'jackets',
    title: 'Jackets',
    subtitle: 'Outerwear, bombers & tailored layers',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'hoodies',
    title: 'Hoodies',
    subtitle: 'Heavyweight fleece & modern streetwear',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'sweaters',
    title: 'Sweaters',
    subtitle: 'Fine-gauge knits & seasonal warmth',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'sweatshirts',
    title: 'Sweatshirts',
    subtitle: 'Minimal crewnecks & relaxed layering',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'shorts',
    title: 'Shorts',
    subtitle: 'Tailored chino & casual weekend shorts',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'tracksuits',
    title: 'Tracksuits',
    subtitle: 'Coordinated athletic & travel sets',
    featuredPhoto: false,
    variationType: 'clothing',
  },
  {
    slug: 'sneakers',
    title: 'Sneakers',
    subtitle: 'Clean leather & lifestyle trainers',
    featuredPhoto: false,
    variationType: 'footwear',
  },
  {
    slug: 'formal-shoes',
    title: 'Formal Shoes',
    subtitle: 'Oxfords, derbies & evening footwear',
    imageUrl: '/src/assets/images/category_shoes_1797977330870.jpg',
    featuredPhoto: true,
    variationType: 'footwear',
  },
  {
    slug: 'boots',
    title: 'Boots',
    subtitle: 'Chelsea & structured leather boots',
    featuredPhoto: false,
    variationType: 'footwear',
  },
  {
    slug: 'loafers',
    title: 'Loafers',
    subtitle: 'Slip-on suede & leather dress loafers',
    featuredPhoto: false,
    variationType: 'footwear',
  },
  {
    slug: 'belts',
    title: 'Belts',
    subtitle: 'Full-grain leather & statement buckles',
    featuredPhoto: false,
    variationType: 'accessory',
  },
  {
    slug: 'ties',
    title: 'Ties',
    subtitle: 'Silk ties, bow ties & pocket squares',
    featuredPhoto: false,
    variationType: 'accessory',
  },
  {
    slug: 'caps',
    title: 'Caps',
    subtitle: 'Structured cotton & signature headwear',
    featuredPhoto: false,
    variationType: 'accessory',
  },
  {
    slug: 'wallets',
    title: 'Wallets',
    subtitle: 'Slim bifold & cardholder leather goods',
    featuredPhoto: false,
    variationType: 'accessory',
  },
  {
    slug: 'other',
    title: 'Other Men\'s Fashion',
    subtitle: 'Curated menswear & seasonal accessories',
    featuredPhoto: false,
    variationType: 'accessory',
  },
];

// Keep DEPARTMENTS alias for backward compatibility with existing imports
export const DEPARTMENTS: DepartmentItem[] = DEFAULT_MENS_CATEGORIES;

export const LEGACY_CATEGORY_LABELS: Record<string, string> = {
  shirts: 'Shirts',
  trousers: 'Trousers',
  suits: 'Suits & Official Wear',
  tshirts: 'T-Shirts',
  jackets: 'Jackets & Knitwear',
  shoes: 'Shoes & Footwear',
  dresses: 'Dresses',
  tops: 'Tops & Blouses',
  skirts: 'Skirts',
  accessories: 'Accessories',
};

export const CATEGORY_LABELS: Record<string, string> = {
  ...LEGACY_CATEGORY_LABELS,
  ...Object.fromEntries(DEFAULT_MENS_CATEGORIES.map((c) => [c.slug, c.title])),
};

export function getCategoryLabel(
  slug: string,
  dynamicCategories?: CategoryRecord[]
): string {
  if (!slug) return 'Uncategorised';
  const foundDynamic = dynamicCategories?.find((c) => c.slug === slug);
  if (foundDynamic) return foundDynamic.name;
  if (CATEGORY_LABELS[slug]) return CATEGORY_LABELS[slug];
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function mergeCategoriesWithDefaults(
  dynamicCategories: CategoryRecord[]
): DepartmentItem[] {
  const bySlug = new Map<string, DepartmentItem>();
  // Start with active dynamic categories from Firestore sorted by sortOrder
  const activeDynamic = dynamicCategories
    .filter((c) => c.isActive)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  for (const cat of activeDynamic) {
    const fallbackDef = DEFAULT_MENS_CATEGORIES.find((d) => d.slug === cat.slug);
    const resolvedImage = cat.imageUrl || fallbackDef?.imageUrl;
    bySlug.set(cat.slug, {
      slug: cat.slug,
      title: cat.name,
      subtitle: cat.subtitle || fallbackDef?.subtitle || 'Curated Premier Collection selection',
      imageUrl: resolvedImage,
      featuredPhoto: Boolean(resolvedImage),
      variationType: cat.variationType || fallbackDef?.variationType || 'clothing',
    });
  }

  // Deactivated dynamic slugs should stay hidden from the storefront
  const inactiveSlugs = new Set(
    dynamicCategories.filter((c) => !c.isActive).map((c) => c.slug)
  );

  // Add remaining default 25 categories if not explicitly deactivated in Firestore
  for (const def of DEFAULT_MENS_CATEGORIES) {
    if (!bySlug.has(def.slug) && !inactiveSlugs.has(def.slug)) {
      bySlug.set(def.slug, def);
    }
  }

  return Array.from(bySlug.values());
}

export const GENDER_LABELS: Record<ProductGender, string> = {
  women: 'Women',
  men: 'Men',
  unisex: 'Unisex',
};

export const COMMON_CLOTHING_SIZES = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'XXXL',
  '28',
  '30',
  '32',
  '34',
  '36',
  '38',
  '40',
  '42',
  'One Size',
  'Other',
];

export const COMMON_SHOE_SIZES = [
  '38',
  '39',
  '40',
  '41',
  '42',
  '43',
  '44',
  '45',
  '46',
  'Other',
];

export const COMMON_COLOURS = [
  'Black',
  'White',
  'Blue',
  'Navy Blue',
  'Grey',
  'Brown',
  'Red',
  'Beige',
  'Green',
  'Gold',
  'Other',
];
