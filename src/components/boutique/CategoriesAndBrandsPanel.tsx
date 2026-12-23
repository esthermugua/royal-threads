import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ImagePlus,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import type { BrandRecord, CategoryRecord } from '../../types/store';
import { DEFAULT_MENS_CATEGORIES } from '../../lib/assets';
import {
  deleteBrand,
  deleteCategory,
  saveBrand,
  saveCategory,
  uploadCatalogAsset,
} from '../../lib/storeService';

interface CategoriesAndBrandsPanelProps {
  initialSection: 'categories' | 'brands';
  categories: CategoryRecord[];
  brands: BrandRecord[];
  onRefresh: () => Promise<void>;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export const CategoriesAndBrandsPanel: React.FC<CategoriesAndBrandsPanelProps> = ({
  initialSection,
  categories,
  brands,
  onRefresh,
}) => {
  const [section, setSection] = useState<'categories' | 'brands'>(initialSection);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Category Form State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSubtitle, setCatSubtitle] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catOrder, setCatOrder] = useState('10');
  const [catType, setCatType] = useState<'clothing' | 'footwear' | 'accessory'>('clothing');
  const [catActive, setCatActive] = useState(true);

  // Brand Form State
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandSlug, setBrandSlug] = useState('');
  const [brandDesc, setBrandDesc] = useState('');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandOrder, setBrandOrder] = useState('10');
  const [brandActive, setBrandActive] = useState(true);

  const missingDefaults = useMemo(() => {
    const existingSlugs = new Set(categories.map((c) => c.slug));
    return DEFAULT_MENS_CATEGORIES.filter((d) => !existingSlugs.has(d.slug));
  }, [categories]);

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatSlug('');
    setCatSubtitle('');
    setCatImageUrl('');
    setCatOrder('10');
    setCatType('clothing');
    setCatActive(true);
  };

  const resetBrandForm = () => {
    setEditingBrandId(null);
    setBrandName('');
    setBrandSlug('');
    setBrandDesc('');
    setBrandLogoUrl('');
    setBrandOrder('10');
    setBrandActive(true);
  };

  const handleUploadAsset = async (
    folder: 'categories' | 'brands',
    file?: File
  ) => {
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      const url = await uploadCatalogAsset(folder, file);
      if (folder === 'categories') setCatImageUrl(url);
      else setBrandLogoUrl(url);
      setNotice({ type: 'ok', text: 'Image uploaded successfully. Click Save to apply.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catName.trim().length < 2) {
      setNotice({ type: 'err', text: 'Please enter a category name.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await saveCategory(
        {
          name: catName.trim(),
          slug: catSlug.trim() || slugify(catName),
          subtitle: catSubtitle.trim() || undefined,
          imageUrl: catImageUrl.trim() || undefined,
          sortOrder: Number(catOrder) || 0,
          isActive: catActive,
          variationType: catType,
        },
        editingCatId || undefined
      );
      setNotice({ type: 'ok', text: `Category "${catName.trim()}" saved.` });
      resetCatForm();
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not save category.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (brandName.trim().length < 2) {
      setNotice({ type: 'err', text: 'Please enter a brand name.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await saveBrand(
        {
          name: brandName.trim(),
          slug: brandSlug.trim() || slugify(brandName),
          description: brandDesc.trim() || undefined,
          logoUrl: brandLogoUrl.trim() || undefined,
          sortOrder: Number(brandOrder) || 0,
          isActive: brandActive,
        },
        editingBrandId || undefined
      );
      setNotice({ type: 'ok', text: `Brand "${brandName.trim()}" saved.` });
      resetBrandForm();
      await onRefresh();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not save brand.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDefaultCategory = (slug: string) => {
    const def = DEFAULT_MENS_CATEGORIES.find((d) => d.slug === slug);
    if (!def) return;
    setEditingCatId(null);
    setCatName(def.title);
    setCatSlug(def.slug);
    setCatSubtitle(def.subtitle);
    setCatImageUrl(def.imageUrl || '');
    setCatType(def.variationType);
    setCatOrder(String((DEFAULT_MENS_CATEGORIES.indexOf(def) + 1) * 10));
    setCatActive(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-[#D8B66D]">
            Storefront Structure
          </p>
          <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-white">
            Categories &amp; Brands Management
          </h2>
          <p className="mt-1 text-sm text-white/60">
            Manage all 25+ men&apos;s fashion categories, category photos, and brand listings dynamically.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-white/15 bg-[#080808] p-1 self-start">
          <button
            type="button"
            onClick={() => setSection('categories')}
            className={`px-4 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              section === 'categories'
                ? 'bg-[#D8B66D] text-[#080808]'
                : 'text-white/70 hover:text-white'
            }`}
          >
            Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('brands')}
            className={`px-4 py-2 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              section === 'brands'
                ? 'bg-[#D8B66D] text-[#080808]'
                : 'text-white/70 hover:text-white'
            }`}
          >
            Brands ({brands.length})
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-400/30 bg-red-500/10 text-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {section === 'categories' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveCategory}
            className="rounded-xl border border-white/10 bg-[#121212] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#D8B66D]" />
                {editingCatId ? 'Edit Category' : 'Add / Customize Category'}
              </p>
              {editingCatId && (
                <button
                  type="button"
                  onClick={resetCatForm}
                  className="text-xs text-white/60 hover:text-white cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => {
                    setCatName(e.target.value);
                    if (!editingCatId) setCatSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Formal Shirts"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Slug *
                </label>
                <input
                  type="text"
                  required
                  value={catSlug}
                  onChange={(e) => setCatSlug(slugify(e.target.value))}
                  placeholder="formal-shirts"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Variation Type
                </label>
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as typeof catType)}
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  <option value="clothing">Clothing (Sizes + Colours)</option>
                  <option value="footwear">Footwear (Shoe Sizes + Colours)</option>
                  <option value="accessory">Accessory (Colour / Design / Size)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Subtitle / Description
                </label>
                <input
                  type="text"
                  value={catSubtitle}
                  onChange={(e) => setCatSubtitle(e.target.value)}
                  placeholder="Short editorial line shown under the category"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Category Image
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={catImageUrl}
                    onChange={(e) => setCatImageUrl(e.target.value)}
                    placeholder="Upload image or paste URL"
                    className="flex-1 rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-3 py-2.5 text-xs text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4" />
                    {uploading ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset('categories', e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="accent-[#D8B66D]"
                />
                Visible on public storefront
              </label>
              <button
                type="submit"
                disabled={busy || uploading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D8B66D] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#080808] hover:bg-[#E8D097] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Saving...' : editingCatId ? 'Update Category' : 'Save Category'}
              </button>
            </div>
          </form>

          {/* Built-in 25 Preset Loader */}
          {missingDefaults.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#121212] p-5 space-y-3">
              <p className="text-xs uppercase tracking-[0.18em] text-[#D8B66D]">
                Standard Men&apos;s Fashion Categories Available to Customize ({missingDefaults.length})
              </p>
              <p className="text-xs text-white/55">
                All 25 standard categories already appear on the storefront. Click any category below to load it into the form to upload a custom photo, rename, reorder, or hide it.
              </p>
              <div className="flex flex-wrap gap-2">
                {missingDefaults.map((d) => (
                  <button
                    key={d.slug}
                    type="button"
                    onClick={() => handleLoadDefaultCategory(d.slug)}
                    className="rounded-md border border-white/15 bg-[#080808] px-3 py-1.5 text-xs text-white/80 hover:border-[#D8B66D] hover:text-[#E8D097] transition-colors cursor-pointer"
                  >
                    {d.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Saved Firestore Categories */}
          <div className="rounded-xl border border-white/10 bg-[#121212] overflow-hidden">
            {categories.length === 0 ? (
              <div className="p-8 text-center text-sm text-white/55">
                No custom category overrides saved yet. All 25 default men&apos;s fashion categories are active on your storefront.
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {categories.map((cat) => (
                  <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-12 h-12 rounded-md object-cover bg-white/5 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-md border border-white/10 bg-[#080808] flex items-center justify-center text-xs font-serif text-[#D8B66D] shrink-0">
                          {cat.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {cat.name}{' '}
                          <span
                            className={`ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${
                              cat.isActive
                                ? 'border-emerald-400/30 text-emerald-300 bg-emerald-500/10'
                                : 'border-white/15 text-white/45 bg-white/5'
                            }`}
                          >
                            {cat.isActive ? 'Active' : 'Hidden'}
                          </span>
                        </p>
                        <p className="text-xs text-white/50 truncate">
                          /{cat.slug} · Order {cat.sortOrder} · {cat.variationType || 'clothing'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatName(cat.name);
                          setCatSlug(cat.slug);
                          setCatSubtitle(cat.subtitle || '');
                          setCatImageUrl(cat.imageUrl || '');
                          setCatOrder(String(cat.sortOrder));
                          setCatType(cat.variationType || 'clothing');
                          setCatActive(cat.isActive);
                        }}
                        className="p-2 rounded-lg border border-white/15 text-white/75 hover:border-[#D8B66D] hover:text-[#E8D097] cursor-pointer"
                        title="Edit category"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteCategory(cat.id);
                            await onRefresh();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-2 rounded-lg border border-white/15 text-red-300 hover:border-red-400/50 cursor-pointer"
                        title="Delete override"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#D8B66D]/30 bg-[#D8B66D]/5 px-4 py-3 flex items-start gap-3 text-xs text-white/80">
            <Info className="w-4 h-4 text-[#D8B66D] shrink-0 mt-0.5" />
            <span>
              Only add brands you genuinely carry. Listings in <strong>Shop by Brand</strong> do not imply official brand endorsement, partnership, or sponsorship unless verified by the store.
            </span>
          </div>

          <form
            onSubmit={handleSaveBrand}
            className="rounded-xl border border-white/10 bg-[#121212] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#D8B66D]" />
                {editingBrandId ? 'Edit Brand' : 'Add Brand'}
              </p>
              {editingBrandId && (
                <button
                  type="button"
                  onClick={resetBrandForm}
                  className="text-xs text-white/60 hover:text-white cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => {
                    setBrandName(e.target.value);
                    if (!editingBrandId) setBrandSlug(slugify(e.target.value));
                  }}
                  placeholder="Enter brand name"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Slug *
                </label>
                <input
                  type="text"
                  required
                  value={brandSlug}
                  onChange={(e) => setBrandSlug(slugify(e.target.value))}
                  placeholder="brand-slug"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={brandOrder}
                  onChange={(e) => setBrandOrder(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Short Note (Optional)
                </label>
                <input
                  type="text"
                  value={brandDesc}
                  onChange={(e) => setBrandDesc(e.target.value)}
                  placeholder="Optional note about items stocked"
                  className="w-full rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.16em] text-white/60 mb-1.5">
                  Brand Logo (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={brandLogoUrl}
                    onChange={(e) => setBrandLogoUrl(e.target.value)}
                    placeholder="Upload logo or paste URL"
                    className="flex-1 rounded-lg border border-white/15 bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8B66D]/40 bg-[#D8B66D]/10 px-3 py-2.5 text-xs text-[#E8D097] hover:bg-[#D8B66D]/20 cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4" />
                    {uploading ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset('brands', e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brandActive}
                  onChange={(e) => setBrandActive(e.target.checked)}
                  className="accent-[#D8B66D]"
                />
                Show in Shop by Brand
              </label>
              <button
                type="submit"
                disabled={busy || uploading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D8B66D] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#080808] hover:bg-[#E8D097] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Saving...' : editingBrandId ? 'Update Brand' : 'Save Brand'}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-white/10 bg-[#121212] overflow-hidden">
            {brands.length === 0 ? (
              <div className="p-8 text-center text-sm text-white/55">
                No brands added yet. Add verified brands carried by PREMIER COLLECTION using the form above.
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {brands.map((brand) => (
                  <div key={brand.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {brand.logoUrl ? (
                        <img
                          src={brand.logoUrl}
                          alt={brand.name}
                          className="w-12 h-12 rounded-md object-contain bg-white/5 p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-md border border-white/10 bg-[#080808] flex items-center justify-center text-xs font-serif text-[#D8B66D] shrink-0">
                          {brand.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {brand.name}{' '}
                          <span
                            className={`ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${
                              brand.isActive
                                ? 'border-emerald-400/30 text-emerald-300 bg-emerald-500/10'
                                : 'border-white/15 text-white/45 bg-white/5'
                            }`}
                          >
                            {brand.isActive ? 'Active' : 'Hidden'}
                          </span>
                        </p>
                        <p className="text-xs text-white/50 truncate">
                          /{brand.slug} · Order {brand.sortOrder}
                          {brand.description ? ` · ${brand.description}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBrandId(brand.id);
                          setBrandName(brand.name);
                          setBrandSlug(brand.slug);
                          setBrandDesc(brand.description || '');
                          setBrandLogoUrl(brand.logoUrl || '');
                          setBrandOrder(String(brand.sortOrder));
                          setBrandActive(brand.isActive);
                        }}
                        className="p-2 rounded-lg border border-white/15 text-white/75 hover:border-[#D8B66D] hover:text-[#E8D097] cursor-pointer"
                        title="Edit brand"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteBrand(brand.id);
                            await onRefresh();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="p-2 rounded-lg border border-white/15 text-red-300 hover:border-red-400/50 cursor-pointer"
                        title="Delete brand"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
