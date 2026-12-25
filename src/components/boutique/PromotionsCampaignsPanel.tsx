import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  FolderPlus,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Monitor,
  Plus,
  Power,
  Search,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CAMPAIGN_PLACEMENT_LABELS,
  CAMPAIGN_QUICK_LINKS,
  CAMPAIGN_STATUS_LABELS,
  createCampaignAdmin,
  createCampaignCategoryAdmin,
  DEFAULT_CAMPAIGN_CATEGORIES,
  deleteCampaignAdmin,
  deleteCampaignCategoryAdmin,
  fetchAllCampaignsAdmin,
  fetchCampaignCategories,
  getCampaignEffectiveState,
  getCampaignImages,
  OFFICIAL_CHRISTMAS_CAMPAIGN_TEMPLATE,
  setCampaignStatusAdmin,
  updateCampaignAdmin,
  uploadCampaignImage,
} from '../../lib/campaignService';
import {
  CampaignBannerDisplay,
  CampaignPopupModal,
  CampaignSectionDisplay,
} from '../CampaignDisplays';
import type {
  CampaignCategoryRecord,
  CampaignEffectiveState,
  CampaignPlacement,
  CampaignStatus,
  PromotionalCampaign,
} from '../../types/store';

interface PromotionsCampaignsPanelProps {
  adminUid: string;
  showNotice: (msg: string) => void;
}

type PanelView = 'campaigns' | 'editor' | 'categories';

interface DraftForm {
  editingId: string | null;
  title: string;
  description: string;
  category: string;
  status: CampaignStatus;
  placement: CampaignPlacement;
  priority: number;
  startDate: string;
  expiryDate: string;
  buttonText: string;
  buttonLink: string;
  snowfallEnabled: boolean;
  images: string[];
  manualImageUrl: string;
}

const EMPTY_FORM: DraftForm = {
  editingId: null,
  title: '',
  description: '',
  category: DEFAULT_CAMPAIGN_CATEGORIES[0],
  status: 'draft',
  placement: 'section',
  priority: 50,
  startDate: '',
  expiryDate: '',
  buttonText: 'EXPLORE OUR COLLECTION',
  buttonLink: '/shop',
  snowfallEnabled: false,
  images: [],
  manualImageUrl: '',
};

const STATE_BADGE_MAP: Record<CampaignEffectiveState, { label: string; className: string }> = {
  active: {
    label: 'Active Live',
    className: 'bg-[#10301E] text-[#6EE7B7] border-[#1F6A43]',
  },
  scheduled: {
    label: 'Scheduled',
    className: 'bg-[#2C2412] text-[#E8D39C] border-[#7A5E22]',
  },
  expired: {
    label: 'Expired',
    className: 'bg-[#341616] text-[#FCA5A5] border-[#7C2D2D]',
  },
  draft: {
    label: 'Draft',
    className: 'bg-[#1D1D1D] text-[#D4D4D4] border-white/15',
  },
  disabled: {
    label: 'Disabled',
    className: 'bg-[#26211A] text-[#C4B59A] border-[#524634]',
  },
};

export function PromotionsCampaignsPanel({
  adminUid,
  showNotice,
}: PromotionsCampaignsPanelProps) {
  const [view, setView] = useState<PanelView>('campaigns');
  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [customCategories, setCustomCategories] = useState<CampaignCategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CampaignEffectiveState>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Editor state
  const [form, setForm] = useState<DraftForm>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals (Zero window.alert / window.confirm)
  const [previewTarget, setPreviewTarget] = useState<PromotionalCampaign | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromotionalCampaign | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Custom category form
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, cats] = await Promise.all([
        fetchAllCampaignsAdmin(),
        fetchCampaignCategories(),
      ]);
      setCampaigns(list);
      setCustomCategories(cats);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load promotional campaigns right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allCategoryNames = useMemo(() => {
    const merged = [...DEFAULT_CAMPAIGN_CATEGORIES];
    for (const c of customCategories) {
      if (!merged.some((name) => name.toLowerCase() === c.name.toLowerCase())) {
        merged.push(c.name);
      }
    }
    return merged;
  }, [customCategories]);

  const stats = useMemo(() => {
    let active = 0;
    let scheduled = 0;
    let inactive = 0;
    for (const c of campaigns) {
      const st = getCampaignEffectiveState(c);
      if (st === 'active') active += 1;
      else if (st === 'scheduled') scheduled += 1;
      else inactive += 1;
    }
    return { total: campaigns.length, active, scheduled, inactive };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      const st = getCampaignEffectiveState(c);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (q) {
        const hit =
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [campaigns, searchQuery, statusFilter, categoryFilter]);

  const openNewCampaign = () => {
    setFormError(null);
    setForm({ ...EMPTY_FORM, category: allCategoryNames[0] || DEFAULT_CAMPAIGN_CATEGORIES[0] });
    setView('editor');
  };

  const openChristmasTemplate = () => {
    setFormError(null);
    setForm({
      ...EMPTY_FORM,
      ...OFFICIAL_CHRISTMAS_CAMPAIGN_TEMPLATE,
      images: [],
      manualImageUrl: '',
    });
    setView('editor');
    showNotice('Official Christmas template loaded. Upload your poster image and click Publish.');
  };

  const openEditCampaign = (c: PromotionalCampaign) => {
    setFormError(null);
    setForm({
      editingId: c.campaignId,
      title: c.title,
      description: c.description,
      category: c.category,
      status: c.status,
      placement: c.placement,
      priority: c.priority,
      startDate: c.startDate || '',
      expiryDate: c.expiryDate || '',
      buttonText: c.buttonText,
      buttonLink: c.buttonLink,
      snowfallEnabled: Boolean(c.snowfallEnabled),
      images: getCampaignImages(c),
      manualImageUrl: '',
    });
    setView('editor');
  };

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setFormError(null);
    setUploading(true);
    try {
      const files = Array.from(fileList).slice(0, Math.max(1, 10 - form.images.length));
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const url = await uploadCampaignImage(file);
        uploadedUrls.push(url);
      }
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploadedUrls].slice(0, 10),
      }));
      showNotice(
        uploadedUrls.length === 1
          ? 'Promotional image optimized and uploaded.'
          : `${uploadedUrls.length} promotional images optimized and uploaded.`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to upload promotional image.';
      setFormError(
        raw.includes('storage/')
          ? 'Upload could not complete because Firebase Storage rejected the request. Check that Firebase Storage and storage.rules are enabled for this project, or paste a direct https:// image URL below.'
          : raw
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddManualImageUrl = () => {
    const clean = form.manualImageUrl.trim();
    if (!clean) return;
    if (
      !(
        clean.startsWith('https://') ||
        clean.startsWith('/images/') ||
        clean.startsWith('/src/assets/') ||
        clean.startsWith('/brand/')
      )
    ) {
      setFormError('Image URL must start with https://, /images/, or /brand/.');
      return;
    }
    if (form.images.length >= 10) {
      setFormError('Maximum of 10 promotional images per campaign.');
      return;
    }
    setFormError(null);
    setForm((prev) => ({
      ...prev,
      images: prev.images.includes(clean) ? prev.images : [...prev.images, clean],
      manualImageUrl: '',
    }));
  };

  const handleMakePrimaryImage = (idx: number) => {
    setForm((prev) => {
      const next = [...prev.images];
      const [picked] = next.splice(idx, 1);
      if (!picked) return prev;
      return { ...prev, images: [picked, ...next] };
    });
  };

  const handleRemoveImage = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveCampaign = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.startDate && form.expiryDate && form.expiryDate < form.startDate) {
      setFormError('Expiry date cannot be earlier than start date.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        imageUrl: form.images[0] || undefined,
        imageUrls: form.images.length > 1 ? form.images.slice(1) : undefined,
        category: form.category,
        status: form.status,
        placement: form.placement,
        priority: form.priority,
        startDate: form.startDate || undefined,
        expiryDate: form.expiryDate || undefined,
        buttonText: form.buttonText,
        buttonLink: form.buttonLink,
        snowfallEnabled: form.snowfallEnabled,
      };
      if (form.editingId) {
        await updateCampaignAdmin(form.editingId, payload);
        showNotice('Campaign updated successfully.');
      } else {
        await createCampaignAdmin(payload, adminUid);
        showNotice('Campaign created and saved.');
      }
      await loadData();
      setView('campaigns');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save promotional campaign.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnable = async (campaign: PromotionalCampaign) => {
    const nextStatus: CampaignStatus =
      campaign.status === 'disabled' ? 'published' : 'disabled';
    setBusyId(campaign.campaignId);
    try {
      await setCampaignStatusAdmin(campaign.campaignId, nextStatus);
      await loadData();
      showNotice(
        nextStatus === 'published'
          ? `"${campaign.title}" enabled and published.`
          : `"${campaign.title}" disabled and hidden from storefront.`
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to update campaign status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCampaignAdmin(deleteTarget.campaignId);
      setDeleteTarget(null);
      await loadData();
      showNotice('Campaign deleted permanently.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to delete campaign.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCategoryError(null);
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (allCategoryNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setCategoryError('This category already exists.');
      return;
    }
    setCategoryBusy(true);
    try {
      const created = await createCampaignCategoryAdmin(trimmed, adminUid);
      setCustomCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewCategoryName('');
      showNotice(`Category "${created.name}" added.`);
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : 'Could not add category.');
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleDeleteCategory = async (cat: CampaignCategoryRecord) => {
    try {
      await deleteCampaignCategoryAdmin(cat.id);
      setCustomCategories((prev) => prev.filter((c) => c.id !== cat.id));
      showNotice(`Category "${cat.name}" removed.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const editorPreviewCampaign: PromotionalCampaign = {
    campaignId: form.editingId || 'preview',
    title: form.title.trim() || 'Your Campaign Heading',
    description:
      form.description.trim() ||
      'Enter your campaign description to see how customers will experience it on Premier Collection.',
    imageUrl: form.images[0],
    imageUrls: form.images.slice(1),
    category: form.category || 'Promotions',
    status: form.status,
    placement: form.placement,
    priority: form.priority,
    startDate: form.startDate || undefined,
    expiryDate: form.expiryDate || undefined,
    buttonText: form.buttonText.trim() || 'EXPLORE OUR COLLECTION',
    buttonLink: form.buttonLink.trim() || '/shop',
    snowfallEnabled: form.snowfallEnabled,
    createdBy: adminUid,
  };

  return (
    <div className="space-y-6 rounded-[28px] bg-[#0B0B0B] text-white border border-[#D8B66D]/20 p-5 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/10">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-[16px] bg-gradient-to-br from-[#D8B66D]/25 to-[#8C6E2E]/15 border border-[#D8B66D]/40 text-[#D8B66D] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" strokeWidth={1.7} />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D8B66D]">
              Premier Collection · Advertising Control Centre
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-0.5">
              Promotions &amp; Campaigns
            </h2>
            <p className="text-xs sm:text-sm text-[#B8B2A5] mt-1 max-w-2xl">
              Publish seasonal posters, festive greetings, banners, and promotional popups directly to the live storefront without changing source code.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openChristmasTemplate}
            className="px-4 py-2.5 rounded-full border border-[#D8B66D]/45 bg-[#1B160D] text-[#E8D39C] text-xs font-semibold uppercase tracking-[0.12em] hover:border-[#D8B66D] hover:bg-[#241D11] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Christmas Template</span>
          </button>
          <button
            type="button"
            onClick={openNewCampaign}
            className="px-5 py-2.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-[0_8px_22px_rgba(216,182,109,0.22)]"
          >
            <Plus className="w-4 h-4" />
            <span>New Campaign</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setView('campaigns')}
          className={`px-4 py-2 rounded-full text-xs font-semibold tracking-[0.1em] uppercase transition-colors inline-flex items-center gap-2 ${
            view === 'campaigns'
              ? 'bg-[#D8B66D] text-[#080808]'
              : 'bg-[#151515] border border-white/10 text-[#D4D0C7] hover:border-[#D8B66D]/50'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span>All Campaigns ({campaigns.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setView('categories')}
          className={`px-4 py-2 rounded-full text-xs font-semibold tracking-[0.1em] uppercase transition-colors inline-flex items-center gap-2 ${
            view === 'categories'
              ? 'bg-[#D8B66D] text-[#080808]'
              : 'bg-[#151515] border border-white/10 text-[#D4D0C7] hover:border-[#D8B66D]/50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Categories ({allCategoryNames.length})</span>
        </button>
        {view === 'editor' && (
          <span className="px-4 py-2 rounded-full text-xs font-semibold tracking-[0.1em] uppercase bg-[#1C170E] border border-[#D8B66D]/45 text-[#E8D39C]">
            {form.editingId ? 'Editing Campaign' : 'Creating Campaign'}
          </span>
        )}
      </div>

      {/* ================= VIEW 1: CAMPAIGNS LIST ================= */}
      {view === 'campaigns' && (
        <div className="space-y-6">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              { label: 'Total Campaigns', value: stats.total, tone: 'text-white' },
              { label: 'Active Live', value: stats.active, tone: 'text-[#6EE7B7]' },
              { label: 'Scheduled', value: stats.scheduled, tone: 'text-[#E8D39C]' },
              { label: 'Draft / Disabled / Expired', value: stats.inactive, tone: 'text-[#B8B2A5]' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-[20px] bg-[#131313] border border-white/10 p-4 sm:p-5"
              >
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#9E9789]">
                  {kpi.label}
                </p>
                <p className={`mt-2 font-editorial text-3xl tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9E9789] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search campaigns by title, description, or category..."
                className="w-full rounded-full bg-[#141414] border border-white/12 pl-11 pr-4 py-2.5 text-sm text-white placeholder:text-[#7E786C] focus:border-[#D8B66D] focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | CampaignEffectiveState)
              }
              aria-label="Filter by status"
              className="rounded-full bg-[#141414] border border-white/12 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Live</option>
              <option value="scheduled">Scheduled</option>
              <option value="draft">Draft</option>
              <option value="disabled">Disabled</option>
              <option value="expired">Expired</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-full bg-[#141414] border border-white/12 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {allCategoryNames.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {loadError && (
            <div
              role="alert"
              className="rounded-[16px] border border-[#7C2D2D] bg-[#2B1212] px-4 py-3 text-sm text-[#FCA5A5]"
            >
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="rounded-[22px] bg-[#131313] border border-white/10 p-10 text-center text-sm text-[#B8B2A5]">
              Loading promotional campaigns...
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="rounded-[24px] bg-[#121212] border border-dashed border-[#D8B66D]/35 px-6 py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#D8B66D]/12 border border-[#D8B66D]/30 text-[#D8B66D] flex items-center justify-center mx-auto mb-4">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-editorial text-2xl text-white">
                {campaigns.length === 0
                  ? 'No promotional campaigns published yet'
                  : 'No campaigns match your filters'}
              </h3>
              <p className="mt-2 text-sm text-[#B8B2A5] max-w-md mx-auto">
                {campaigns.length === 0
                  ? 'Create your first campaign or start with the official Premier Collection Christmas template and upload your poster.'
                  : 'Try clearing your search or status filter to view other campaigns.'}
              </p>
              {campaigns.length === 0 && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openChristmasTemplate}
                    className="px-6 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C]"
                  >
                    Load Christmas Campaign
                  </button>
                  <button
                    type="button"
                    onClick={openNewCampaign}
                    className="px-6 py-3 rounded-full border border-white/20 text-white text-xs font-semibold uppercase tracking-[0.14em] hover:border-[#D8B66D]"
                  >
                    Create Custom Campaign
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredCampaigns.map((c) => {
                const effState = getCampaignEffectiveState(c);
                const badge = STATE_BADGE_MAP[effState];
                const imgs = getCampaignImages(c);
                const isBusy = busyId === c.campaignId;

                return (
                  <article
                    key={c.campaignId}
                    className="rounded-[22px] bg-[#131313] border border-white/10 hover:border-[#D8B66D]/40 transition-colors p-5 flex flex-col sm:flex-row gap-5"
                  >
                    {/* Thumbnail preserving original aspect ratio */}
                    <div className="w-full sm:w-28 h-40 sm:h-36 shrink-0 rounded-[14px] bg-[#0A0A0A] border border-white/10 flex items-center justify-center overflow-hidden p-1.5">
                      {imgs[0] ? (
                        <img
                          src={imgs[0]}
                          alt={c.title}
                          loading="lazy"
                          className="max-h-full max-w-full w-auto h-auto object-contain rounded-[10px]"
                        />
                      ) : (
                        <ImagePlus className="w-6 h-6 text-[#6E685D]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-[0.12em] ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] uppercase tracking-[0.1em] text-[#E8D39C]">
                            {c.category}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-[10px] uppercase tracking-[0.1em] text-[#C8C3B8]">
                            {c.placement}
                          </span>
                          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#9E9789] tabular-nums">
                            Priority {c.priority}
                          </span>
                        </div>

                        <h3 className="font-editorial text-xl text-white leading-snug line-clamp-2">
                          {c.title}
                        </h3>
                        <p className="mt-1.5 text-xs text-[#C6C0B4] line-clamp-2 leading-relaxed">
                          {c.description}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#9E9789]">
                          <span>
                            Dates: {c.startDate || 'Immediate'} → {c.expiryDate || 'No expiry'}
                          </span>
                          {imgs.length > 1 && <span>{imgs.length} images</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget(c)}
                          className="px-3.5 py-1.5 rounded-full border border-white/15 text-[11px] font-medium text-white hover:border-[#D8B66D] hover:text-[#D8B66D] inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditCampaign(c)}
                          className="px-3.5 py-1.5 rounded-full border border-white/15 text-[11px] font-medium text-white hover:border-[#D8B66D] hover:text-[#D8B66D] inline-flex items-center gap-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleEnable(c)}
                          className={`px-3.5 py-1.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 ${
                            c.status === 'disabled'
                              ? 'border-[#1F6A43] text-[#6EE7B7] hover:bg-[#10301E]'
                              : 'border-[#7A5E22] text-[#E8D39C] hover:bg-[#2C2412]'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{c.status === 'disabled' ? 'Enable' : 'Disable'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          aria-label={`Delete ${c.title}`}
                          className="ml-auto p-1.5 rounded-full border border-white/10 text-[#FCA5A5] hover:bg-[#341616] hover:border-[#7C2D2D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= VIEW 2: CAMPAIGN EDITOR + LIVE PREVIEW ================= */}
      {view === 'editor' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveCampaign}
            className="rounded-[24px] bg-[#131313] border border-white/10 p-5 sm:p-7 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <h3 className="font-editorial text-2xl text-white">
                {form.editingId ? 'Edit Campaign' : 'Create Promotional Campaign'}
              </h3>
              <button
                type="button"
                onClick={() => setView('campaigns')}
                className="px-4 py-1.5 rounded-full border border-white/15 text-xs text-[#C8C3B8] hover:text-white inline-flex items-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-[14px] border border-[#7C2D2D] bg-[#2B1212] px-4 py-3 text-sm text-[#FCA5A5]"
              >
                {formError}
              </div>
            )}

            {/* Multi-image upload */}
            <div className="rounded-[20px] bg-[#0D0D0D] border border-white/10 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Promotional Posters &amp; Images ({form.images.length}/10)
                  </p>
                  <p className="text-xs text-[#A8A295] mt-0.5">
                    Upload from computer or mobile (JPG, PNG, WebP, max 8 MB each). Images are automatically optimized while preserving their exact aspect ratio.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadFiles}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading || form.images.length >= 10}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#E8D39C] disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Optimizing & Uploading...' : 'Upload Posters'}</span>
                  </button>
                </div>
              </div>

              {form.images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {form.images.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className={`rounded-[14px] border p-2 bg-[#141414] flex flex-col gap-2 ${
                        idx === 0 ? 'border-[#D8B66D]' : 'border-white/10'
                      }`}
                    >
                      <div className="h-28 flex items-center justify-center bg-[#080808] rounded-[10px] overflow-hidden p-1">
                        <img
                          src={url}
                          alt={`Poster ${idx + 1}`}
                          className="max-h-full max-w-full w-auto h-auto object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        {idx === 0 ? (
                          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#D8B66D] inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-[#D8B66D]" />
                            Primary
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMakePrimaryImage(idx)}
                            className="text-[10px] font-medium text-[#C8C3B8] hover:text-[#D8B66D]"
                          >
                            Set Primary
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Remove image ${idx + 1}`}
                          className="p-1 text-[#FCA5A5] hover:bg-[#341616] rounded-full"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={form.manualImageUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, manualImageUrl: e.target.value }))
                  }
                  placeholder="Or paste an image URL (https://... or /images/...)"
                  className="flex-1 rounded-[14px] bg-[#141414] border border-white/12 px-4 py-2.5 text-sm text-white placeholder:text-[#7E786C] focus:border-[#D8B66D] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddManualImageUrl}
                  className="px-4 py-2.5 rounded-[14px] border border-[#D8B66D]/45 text-[#E8D39C] text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#1E180F] whitespace-nowrap"
                >
                  Add URL
                </button>
              </div>
            </div>

            {/* Core Copy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#E8D39C]">
                    Campaign Title *
                  </label>
                  <span className="text-[11px] text-[#9E9789] tabular-nums">
                    {form.title.length}/140
                  </span>
                </div>
                <input
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Merry Christmas from Premier Collection."
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#E8D39C]">
                    Campaign Description *
                  </label>
                  <span className="text-[11px] text-[#9E9789] tabular-nums">
                    {form.description.length}/800
                  </span>
                </div>
                <textarea
                  required
                  rows={3}
                  maxLength={800}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe your promotion, seasonal greeting, or special offer..."
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Category *
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  {allCategoryNames.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Campaign Status *
                </label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, status: e.target.value as CampaignStatus }))
                  }
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  {(Object.keys(CAMPAIGN_STATUS_LABELS) as CampaignStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {CAMPAIGN_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Website Placement *
                </label>
                <select
                  value={form.placement}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      placement: e.target.value as CampaignPlacement,
                    }))
                  }
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                >
                  {(Object.keys(CAMPAIGN_PLACEMENT_LABELS) as CampaignPlacement[]).map(
                    (pl) => (
                      <option key={pl} value={pl}>
                        {CAMPAIGN_PLACEMENT_LABELS[pl]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Priority (1–1000, higher shows first)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={form.priority}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, priority: Number(e.target.value) || 50 }))
                  }
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {/* Schedule Dates */}
            <div className="rounded-[18px] bg-[#0D0D0D] border border-white/10 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Calendar className="w-4 h-4 text-[#D8B66D]" />
                  <span>Start &amp; Expiry Dates (Optional)</span>
                </div>
                {(form.startDate || form.expiryDate) && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, startDate: '', expiryDate: '' }))}
                    className="text-xs text-[#FCA5A5] hover:underline"
                  >
                    Clear dates
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs text-[#B8B2A5] mb-1.5">Start Date</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="w-full rounded-[14px] bg-[#141414] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B8B2A5] mb-1.5">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                  className="w-full rounded-[14px] bg-[#141414] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>
            </div>

            {/* Button & Festive Effect */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Button Text *
                </label>
                <input
                  required
                  maxLength={60}
                  value={form.buttonText}
                  onChange={(e) => setForm((p) => ({ ...p, buttonText: e.target.value }))}
                  placeholder="EXPLORE OUR COLLECTION"
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E8D39C] mb-1.5">
                  Button Link *
                </label>
                <input
                  required
                  maxLength={300}
                  value={form.buttonLink}
                  onChange={(e) => setForm((p) => ({ ...p, buttonLink: e.target.value }))}
                  placeholder="/shop"
                  className="w-full rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white focus:border-[#D8B66D] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CAMPAIGN_QUICK_LINKS.slice(0, 5).map((q) => (
                    <button
                      key={q.path}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, buttonLink: q.path }))}
                      className="px-2.5 py-1 rounded-full border border-white/12 text-[10px] text-[#C8C3B8] hover:border-[#D8B66D]/60 hover:text-[#E8D39C]"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {form.placement === 'section' && (
              <label className="flex items-center justify-between gap-4 rounded-[16px] bg-[#0D0D0D] border border-white/10 px-5 py-3.5 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Subtle Snowfall &amp; Festive Accent
                  </p>
                  <p className="text-xs text-[#A8A295]">
                    Recommended for Christmas and New Year campaigns (respects reduced motion).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.snowfallEnabled}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, snowfallEnabled: e.target.checked }))
                  }
                  className="w-5 h-5 accent-[#D8B66D]"
                />
              </label>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setView('campaigns')}
                className="px-6 py-3 rounded-full border border-white/20 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:border-white/40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-7 py-3 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : form.editingId
                    ? 'Save Changes'
                    : form.status === 'published'
                    ? 'Publish Campaign'
                    : 'Save Campaign'}
                </span>
              </button>
            </div>
          </form>

          {/* Live Preview Card */}
          <div className="rounded-[24px] bg-[#131313] border border-white/10 p-5 sm:p-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Eye className="w-4 h-4 text-[#D8B66D]" />
                <div>
                  <h4 className="text-sm font-semibold text-white">Live Storefront Preview</h4>
                  <p className="text-xs text-[#A8A295]">
                    Showing exact {CAMPAIGN_PLACEMENT_LABELS[form.placement]} layout before publishing.
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-full border border-white/12 p-1 bg-[#0B0B0B] self-start">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 ${
                    previewViewport === 'desktop'
                      ? 'bg-[#D8B66D] text-[#080808]'
                      : 'text-[#B8B2A5]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 ${
                    previewViewport === 'mobile'
                      ? 'bg-[#D8B66D] text-[#080808]'
                      : 'text-[#B8B2A5]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile
                </button>
              </div>
            </div>

            <div className="flex justify-center bg-[#050505] rounded-[20px] p-2 sm:p-4 overflow-hidden">
              <div
                className={`w-full transition-all duration-300 ${
                  previewViewport === 'mobile'
                    ? 'max-w-[390px] border border-white/15 rounded-[20px] overflow-hidden'
                    : ''
                }`}
              >
                {form.placement === 'banner' && (
                  <CampaignBannerDisplay
                    campaign={editorPreviewCampaign}
                    previewMode
                    onNavigate={() => undefined}
                  />
                )}
                {form.placement === 'section' && (
                  <CampaignSectionDisplay
                    campaign={editorPreviewCampaign}
                    previewMode
                    onNavigate={() => undefined}
                    onPreviewCta={() =>
                      showNotice(`Button navigates customers to: ${editorPreviewCampaign.buttonLink}`)
                    }
                  />
                )}
                {form.placement === 'popup' && (
                  <CampaignPopupModal
                    campaign={editorPreviewCampaign}
                    previewMode
                    onNavigate={() => undefined}
                    onPreviewClose={() => showNotice('Customers can close this popup at any time.')}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW 3: PROMOTION CATEGORIES ================= */}
      {view === 'categories' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-[22px] bg-[#131313] border border-white/10 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <FolderPlus className="w-4 h-4 text-[#D8B66D]" />
              <span>Add Custom Promotion Category</span>
            </div>
            {categoryError && (
              <p className="text-xs text-[#FCA5A5]">{categoryError}</p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                maxLength={60}
                placeholder="e.g. Eid Promotions, Father's Day, Flash Sale"
                className="flex-1 rounded-[14px] bg-[#0D0D0D] border border-white/14 px-4 py-2.5 text-sm text-white placeholder:text-[#7E786C] focus:border-[#D8B66D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={categoryBusy || newCategoryName.trim().length < 2}
                className="px-6 py-2.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] disabled:opacity-50 whitespace-nowrap"
              >
                {categoryBusy ? 'Adding...' : 'Add Category'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {DEFAULT_CAMPAIGN_CATEGORIES.map((name) => (
              <div
                key={name}
                className="rounded-[16px] bg-[#131313] border border-white/10 px-4 py-3.5 flex items-center justify-between gap-2"
              >
                <span className="text-sm font-medium text-white truncate">{name}</span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-[#D8B66D]/80 shrink-0">
                  Built-in
                </span>
              </div>
            ))}
            {customCategories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-[16px] bg-[#18140E] border border-[#D8B66D]/30 px-4 py-3.5 flex items-center justify-between gap-2"
              >
                <span className="text-sm font-medium text-[#E8D39C] truncate">
                  {cat.name}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat)}
                  aria-label={`Delete category ${cat.name}`}
                  className="p-1.5 rounded-full text-[#FCA5A5] hover:bg-[#341616]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= PREVIEW MODAL ================= */}
      {previewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Campaign preview"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewTarget(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-[24px] border border-[#D8B66D]/35 bg-[#0A0A0A] p-4 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D8B66D]">
                  Preview · {CAMPAIGN_PLACEMENT_LABELS[previewTarget.placement]}
                </p>
                <h4 className="font-editorial text-xl text-white">
                  {previewTarget.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                aria-label="Close preview"
                className="p-2 rounded-full border border-white/15 text-white hover:border-[#D8B66D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewTarget.placement === 'banner' && (
              <CampaignBannerDisplay
                campaign={previewTarget}
                previewMode
                onNavigate={() => undefined}
              />
            )}
            {previewTarget.placement === 'section' && (
              <CampaignSectionDisplay
                campaign={previewTarget}
                previewMode
                onNavigate={() => undefined}
              />
            )}
            {previewTarget.placement === 'popup' && (
              <CampaignPopupModal
                campaign={previewTarget}
                previewMode
                onNavigate={() => undefined}
                onPreviewClose={() => setPreviewTarget(null)}
              />
            )}
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm campaign deletion"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] border border-[#7C2D2D] bg-[#121010] p-6 space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-editorial text-2xl">Delete campaign?</h4>
            <p className="text-sm text-[#C6C0B4] leading-relaxed">
              This will permanently remove <strong className="text-white">{deleteTarget.title}</strong> from Firestore. Customers will immediately stop seeing it.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-5 py-2.5 rounded-full border border-white/20 text-xs font-semibold uppercase tracking-[0.12em]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-5 py-2.5 rounded-full bg-[#B91C1C] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#DC2626] disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
