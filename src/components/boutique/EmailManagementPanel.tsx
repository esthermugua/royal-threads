import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Eye,
  FileCode2,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  XCircle,
} from 'lucide-react';
import { GmailPanel } from '../GmailPanel';
import {
  DEFAULT_EMAIL_BRANDING,
  EMAIL_ACCOUNT_TYPE_LABELS,
  EMAIL_CATEGORY_LABELS,
  EMAIL_TEMPLATES,
  renderRoyalThreadsEmail,
  type EmailTemplateDefinition,
} from '../../lib/emailTemplateRegistry';
import {
  dispatchCentralEmail,
  fetchEmailBrandingSettings,
  fetchEmailLogsAdmin,
  fetchEmailProviderStatus,
  fetchEmailTemplateOverrides,
  retryEmailLogEntry,
  saveEmailBrandingSettings,
  saveEmailTemplateOverride,
  syncEmailWebhookStatuses,
} from '../../lib/emailService';
import type { ResolvedAccount } from '../../lib/authService';
import type {
  EmailAccountType,
  EmailBrandingSettings,
  EmailCategory,
  EmailDeliveryStatus,
  EmailLogRecord,
  EmailProviderStatus,
  EmailTemplateOverride,
} from '../../types/store';

type SubTab = 'overview' | 'templates' | 'logs' | 'branding' | 'gmail';

const STATUS_BADGE_CLASSES: Record<EmailDeliveryStatus, string> = {
  queued: 'border-sky-300 bg-sky-50 text-sky-900',
  accepted: 'border-amber-300 bg-amber-50 text-amber-900',
  delivered: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  bounced: 'border-rose-300 bg-rose-50 text-rose-900',
  failed: 'border-red-300 bg-red-50 text-red-900',
  not_configured: 'border-neutral-300 bg-neutral-100 text-neutral-700',
  skipped: 'border-stone-300 bg-stone-50 text-stone-700',
};

export function EmailManagementPanel({
  account,
  prefillTo = '',
  prefillSubject = '',
  prefillBody = '',
  prefillCtaUrl = '',
  showNotice,
}: {
  account: ResolvedAccount;
  prefillTo?: string;
  prefillSubject?: string;
  prefillBody?: string;
  prefillCtaUrl?: string;
  showNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>(prefillTo ? 'gmail' : 'overview');
  const [loading, setLoading] = useState(true);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatus | null>(null);
  const [overrides, setOverrides] = useState<Record<string, EmailTemplateOverride>>({});
  const [branding, setBranding] = useState<EmailBrandingSettings>({
    ...DEFAULT_EMAIL_BRANDING,
  });
  const [logs, setLogs] = useState<EmailLogRecord[]>([]);

  // Template editing & preview
  const [tplSearch, setTplSearch] = useState('');
  const [tplRoleFilter, setTplRoleFilter] = useState<EmailAccountType | 'all'>('all');
  const [tplCategoryFilter, setTplCategoryFilter] = useState<EmailCategory | 'all'>('all');
  const [selectedTpl, setSelectedTpl] = useState<EmailTemplateDefinition>(EMAIL_TEMPLATES[0]);
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [draftSubject, setDraftSubject] = useState('');
  const [draftHeading, setDraftHeading] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftCta, setDraftCta] = useState('');
  const [draftFooter, setDraftFooter] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  // Logs filters & retry
  const [logSearch, setLogSearch] = useState('');
  const [logRoleFilter, setLogRoleFilter] = useState<EmailAccountType | 'all'>('all');
  const [logCatFilter, setLogCatFilter] = useState<EmailCategory | 'all'>('all');
  const [logStatusFilter, setLogStatusFilter] = useState<EmailDeliveryStatus | 'all'>('all');
  const [logDateFrom, setLogDateFrom] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [syncingWebhooks, setSyncingWebhooks] = useState(false);

  // Branding & Test Send
  const [savingBranding, setSavingBranding] = useState(false);
  const [testRecipient, setTestRecipient] = useState(account.email);
  const [testTemplateKey, setTestTemplateKey] = useState('admin_account_activated');
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ status: string; message: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, ovrRes, brdRes, logRes] = await Promise.all([
        fetchEmailProviderStatus().catch(() => null),
        fetchEmailTemplateOverrides().catch(() => ({})),
        fetchEmailBrandingSettings().catch(() => ({ ...DEFAULT_EMAIL_BRANDING })),
        fetchEmailLogsAdmin(250).catch(() => []),
      ]);
      setProviderStatus(statusRes);
      setOverrides(ovrRes);
      setBranding(brdRes);
      setLogs(logRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (prefillTo) setSubTab('gmail');
  }, [prefillTo]);

  useEffect(() => {
    const ovr = overrides[selectedTpl.key];
    setDraftEnabled(ovr ? ovr.enabled : selectedTpl.defaultEnabled);
    setDraftSubject(ovr?.subject || selectedTpl.defaultSubject);
    setDraftHeading(ovr?.heading || selectedTpl.defaultHeading);
    setDraftBody(ovr?.body || selectedTpl.defaultBody);
    setDraftCta(ovr?.ctaLabel || selectedTpl.defaultCtaLabel);
    setDraftFooter(ovr?.footerNote || '');
  }, [selectedTpl, overrides]);

  // Real zero-fake-data metrics derived strictly from Firestore email_logs
  const metrics = useMemo(() => {
    const total = logs.length;
    const queued = logs.filter((l) => l.status === 'queued').length;
    const accepted = logs.filter((l) => l.status === 'accepted').length;
    const delivered = logs.filter((l) => l.status === 'delivered').length;
    const failed = logs.filter((l) => l.status === 'failed').length;
    const bounced = logs.filter((l) => l.status === 'bounced').length;
    const notConfigured = logs.filter((l) => l.status === 'not_configured').length;
    const verification = logs.filter((l) => l.category === 'verification').length;
    const recovery = logs.filter((l) => l.category === 'recovery').length;
    const customer = logs.filter((l) => l.accountType === 'customer').length;
    const staff = logs.filter((l) => l.accountType === 'staff').length;
    const admin = logs.filter((l) => l.accountType === 'admin').length;
    return {
      total,
      queued,
      accepted,
      delivered,
      failed,
      bounced,
      notConfigured,
      verification,
      recovery,
      customer,
      staff,
      admin,
    };
  }, [logs]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    return EMAIL_TEMPLATES.filter((t) => {
      if (tplRoleFilter !== 'all' && t.accountType !== tplRoleFilter) return false;
      if (tplCategoryFilter !== 'all' && t.category !== tplCategoryFilter) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.key.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tplSearch, tplRoleFilter, tplCategoryFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    const fromMs = logDateFrom ? new Date(`${logDateFrom}T00:00:00`).getTime() : 0;
    return logs.filter((l) => {
      if (logRoleFilter !== 'all' && l.accountType !== logRoleFilter) return false;
      if (logCatFilter !== 'all' && l.category !== logCatFilter) return false;
      if (logStatusFilter !== 'all' && l.status !== logStatusFilter) return false;
      if (fromMs && l.createdAt && l.createdAt.toMillis() < fromMs) return false;
      if (
        q &&
        !l.recipientEmail.toLowerCase().includes(q) &&
        !l.subject.toLowerCase().includes(q) &&
        !l.templateKey.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, logSearch, logRoleFilter, logCatFilter, logStatusFilter, logDateFrom]);

  const previewHtml = useMemo(() => {
    return renderRoyalThreadsEmail({
      template: selectedTpl,
      override: {
        subject: draftSubject,
        heading: draftHeading,
        body: draftBody,
        ctaLabel: draftCta,
        footerNote: draftFooter,
      },
      branding,
      variables: selectedTpl.sampleVars,
      appOrigin: window.location.origin,
    }).html;
  }, [selectedTpl, draftSubject, draftHeading, draftBody, draftCta, draftFooter, branding]);

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      await saveEmailTemplateOverride(account.uid, {
        templateKey: selectedTpl.key,
        enabled: draftEnabled,
        subject: draftSubject,
        heading: draftHeading,
        body: draftBody,
        ctaLabel: draftCta,
        footerNote: draftFooter,
      });
      await loadAll();
      showNotice(`Template "${selectedTpl.name}" saved.`);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleResetTemplateDraft = () => {
    setDraftEnabled(selectedTpl.defaultEnabled);
    setDraftSubject(selectedTpl.defaultSubject);
    setDraftHeading(selectedTpl.defaultHeading);
    setDraftBody(selectedTpl.defaultBody);
    setDraftCta(selectedTpl.defaultCtaLabel);
    setDraftFooter('');
  };

  const handleRetryLog = async (log: EmailLogRecord) => {
    setRetryingId(log.id);
    try {
      const res = await retryEmailLogEntry(log, overrides[log.templateKey], branding);
      await loadAll();
      showNotice(`Retry status for ${log.recipientEmail}: ${res.status}.`);
    } finally {
      setRetryingId(null);
    }
  };

  const handleSyncWebhooks = async () => {
    setSyncingWebhooks(true);
    try {
      const count = await syncEmailWebhookStatuses(logs);
      await loadAll();
      showNotice(
        count > 0
          ? `Synced ${count} delivery status update(s) from provider webhooks.`
          : 'No new webhook delivery updates available.'
      );
    } finally {
      setSyncingWebhooks(false);
    }
  };

  const handleSaveBranding = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBranding(true);
    try {
      await saveEmailBrandingSettings({
        brandName: branding.brandName,
        slogan: branding.slogan,
        accentColor: branding.accentColor,
        fromDisplayName: branding.fromDisplayName,
        replyToEmail: branding.replyToEmail,
        supportEmail: branding.supportEmail,
        footerNote: branding.footerNote,
        dailyQuotaLimit: branding.dailyQuotaLimit,
      });
      await loadAll();
      showNotice('Email branding and quota settings saved.');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleSendTestEmail = async (e: FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const def = EMAIL_TEMPLATES.find((t) => t.key === testTemplateKey) || EMAIL_TEMPLATES[0];
      const res = await dispatchCentralEmail({
        templateKey: def.key,
        recipientEmail: testRecipient,
        recipientName: account.fullName,
        variables: {
          ...def.sampleVars,
          actionUrl: `${window.location.origin}${def.defaultCtaPath}`,
        },
        relatedRef: `test_${Date.now()}`,
        override: overrides[def.key],
        branding,
      });
      await loadAll();
      setTestFeedback({
        status: res.status,
        message:
          res.status === 'accepted'
            ? `Provider (${res.provider}) accepted the message (ID: ${res.providerMessageId || 'n/a'}). Status remains "accepted" until a delivery webhook confirms "delivered".`
            : res.errorMessage || `Result status: ${res.status}`,
      });
    } finally {
      setSendingTest(false);
    }
  };

  const webhookUrl = `${window.location.origin}/api/email/webhook`;
  const quotaPct = providerStatus
    ? Math.min(100, Math.round((providerStatus.sentLast24h / Math.max(1, providerStatus.dailyQuotaLimit)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#101010]/10 pb-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'templates', label: `Templates (${EMAIL_TEMPLATES.length})`, icon: FileCode2 },
              { id: 'logs', label: `Delivery Logs (${logs.length})`, icon: Mail },
              { id: 'branding', label: 'Branding & Config', icon: Settings },
              { id: 'gmail', label: 'Direct Gmail Compose', icon: Send },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] border transition-colors ${
                  active
                    ? 'bg-[#080808] text-[#D8B66D] border-[#080808]'
                    : 'bg-white border-[#101010]/15 text-[#444444] hover:border-[#D8B66D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#101010]/15 bg-white px-4 py-2 text-xs hover:border-[#D8B66D] transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Provider Configuration Honesty Banner */}
      {providerStatus && (
        <div
          className={`rounded-[18px] border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            providerStatus.providerConfigured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {providerStatus.providerConfigured ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold uppercase tracking-[0.12em]">
                {providerStatus.providerConfigured
                  ? `Central Provider Active: ${providerStatus.providerName.toUpperCase()} (${providerStatus.fromAddress})`
                  : 'Central Email Provider Not Configured Yet'}
              </p>
              <p className="mt-1 leading-relaxed">
                {providerStatus.providerConfigured
                  ? `Webhook verification: ${providerStatus.webhookConfigured ? 'configured' : 'not set'}. Firebase Admin SDK (for custom verification token updates): ${providerStatus.firebaseAdminConfigured ? 'configured' : 'not set'}. Messages accepted by the provider are never marked "delivered" until confirmed by webhook.`
                  : `Missing server secrets: ${providerStatus.missingRequirements.join(' · ')}. Until configured, attempts record honestly as "not_configured" and Direct Gmail Compose remains available.`}
              </p>
            </div>
          </div>

          <div className="shrink-0 sm:text-right min-w-[160px]">
            <p className="text-[11px] uppercase tracking-[0.1em] opacity-75">
              24h Quota ({providerStatus.sentLast24h} / {providerStatus.dailyQuotaLimit})
            </p>
            <div className="mt-1.5 h-2 w-full rounded-full bg-black/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#D8B66D]"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== OVERVIEW ==================== */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {[
              { label: 'Total Attempts', value: metrics.total },
              { label: 'Queued', value: metrics.queued },
              { label: 'Accepted', value: metrics.accepted },
              { label: 'Delivered (Confirmed)', value: metrics.delivered },
              { label: 'Failed', value: metrics.failed },
              { label: 'Bounced', value: metrics.bounced },
              { label: 'Not Configured', value: metrics.notConfigured },
              { label: 'Verification Emails', value: metrics.verification },
              { label: 'Password Recovery', value: metrics.recovery },
              { label: 'Customer Emails', value: metrics.customer },
              { label: 'Staff Emails', value: metrics.staff },
              { label: 'Admin Alerts', value: metrics.admin },
            ].map((k) => (
              <div key={k.label} className="rounded-[20px] bg-white border border-[#101010]/10 p-4 shadow-sm">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#777777]">
                  {k.label}
                </p>
                <p className="mt-2 font-editorial text-3xl tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  role: 'customer' as const,
                  title: 'Customer Emails',
                  greeting: 'Dear Client',
                  count: EMAIL_TEMPLATES.filter((t) => t.accountType === 'customer').length,
                  note: 'Verification, welcome, recovery, orders, payments, refunds & security.',
                },
                {
                  role: 'staff' as const,
                  title: 'Staff Emails',
                  greeting: 'Dear Staff Member',
                  count: EMAIL_TEMPLATES.filter((t) => t.accountType === 'staff').length,
                  note: 'Invitations, application decisions, activation, deactivation & assignments.',
                },
                {
                  role: 'admin' as const,
                  title: 'Administrator Alerts',
                  greeting: 'Dear Administrator',
                  count: EMAIL_TEMPLATES.filter((t) => t.accountType === 'admin').length,
                  note: 'New orders, M-Pesa checks, stock alerts, security & failed deliveries.',
                },
              ] as const
            ).map((card) => (
              <button
                key={card.role}
                type="button"
                onClick={() => {
                  setTplRoleFilter(card.role);
                  setSubTab('templates');
                }}
                className="rounded-[20px] bg-[#0D0D0D] text-white border border-transparent hover:border-[#D8B66D] p-6 text-left transition-colors"
              >
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#D8B66D]">
                  Greeting: &ldquo;{card.greeting}&rdquo;
                </p>
                <h3 className="mt-2 font-editorial text-2xl">
                  {card.title} ({card.count})
                </h3>
                <p className="mt-2 text-xs text-white/65 leading-relaxed">{card.note}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TEMPLATES ==================== */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Template list */}
          <div className="xl:col-span-4 rounded-[20px] bg-white border border-[#101010]/10 p-4 space-y-3 shadow-sm">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="Search 42 templates..."
                className="w-full rounded-full border border-[#D4D0C7] pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tplRoleFilter}
                onChange={(e) => setTplRoleFilter(e.target.value as EmailAccountType | 'all')}
                className="rounded-[15px] border border-[#D4D0C7] px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Account Types</option>
                <option value="customer">Customer (Dear Client)</option>
                <option value="staff">Staff (Dear Staff Member)</option>
                <option value="admin">Admin (Dear Administrator)</option>
              </select>
              <select
                value={tplCategoryFilter}
                onChange={(e) => setTplCategoryFilter(e.target.value as EmailCategory | 'all')}
                className="rounded-[15px] border border-[#D4D0C7] px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Categories</option>
                {(Object.keys(EMAIL_CATEGORY_LABELS) as EmailCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {EMAIL_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <ul className="max-h-[580px] overflow-y-auto divide-y divide-[#101010]/8">
              {filteredTemplates.map((t) => {
                const enabled = overrides[t.key] ? overrides[t.key].enabled : t.defaultEnabled;
                const active = selectedTpl.key === t.key;
                return (
                  <li key={t.key}>
                    <button
                      type="button"
                      onClick={() => setSelectedTpl(t)}
                      className={`w-full rounded-[15px] text-left px-3 py-3 transition-colors ${
                        active ? 'bg-[#080808] text-white' : 'hover:bg-[#F6F5F2]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] uppercase tracking-[0.14em] text-[#D8B66D]">
                          {EMAIL_ACCOUNT_TYPE_LABELS[t.accountType]} · {EMAIL_CATEGORY_LABELS[t.category]}
                        </span>
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            enabled ? 'text-emerald-600' : 'text-red-500'
                          }`}
                        >
                          {enabled ? 'On' : 'Off'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium">{t.name}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Editor + Live Preview */}
          <div className="xl:col-span-8 space-y-6">
            <form
              onSubmit={handleSaveTemplate}
              className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7A35]">
                    {selectedTpl.greeting} · {selectedTpl.key}
                  </p>
                  <h3 className="font-editorial text-2xl">{selectedTpl.name}</h3>
                  <p className="text-xs text-[#666666] mt-0.5">{selectedTpl.description}</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer rounded-full border border-[#101010]/15 px-3.5 py-1.5">
                  <input
                    type="checkbox"
                    checked={draftEnabled}
                    onChange={(e) => setDraftEnabled(e.target.checked)}
                    className="accent-[#080808]"
                  />
                  <span>{draftEnabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] mb-1">
                    Subject
                  </label>
                  <input
                    required
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] mb-1">
                    Heading
                  </label>
                  <input
                    required
                    value={draftHeading}
                    onChange={(e) => setDraftHeading(e.target.value)}
                    className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] mb-1">
                  Body Content
                </label>
                <textarea
                  required
                  rows={4}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-[#777777]">
                  Available variables:{' '}
                  {selectedTpl.variables.map((v) => `{{${v}}}`).join(', ')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] mb-1">
                    Button Label (CTA)
                  </label>
                  <input
                    required
                    value={draftCta}
                    onChange={(e) => setDraftCta(e.target.value)}
                    className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] mb-1">
                    Optional Footer Override
                  </label>
                  <input
                    value={draftFooter}
                    onChange={(e) => setDraftFooter(e.target.value)}
                    placeholder="Uses global footer if blank"
                    className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={savingTpl}
                  className="inline-flex items-center gap-2 rounded-full bg-[#D8B66D] text-[#080808] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-60 hover:bg-[#E8D39C] transition-colors"
                >
                  {savingTpl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Save Template
                </button>
                <button
                  type="button"
                  onClick={handleResetTemplateDraft}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#101010]/20 px-4 py-2.5 text-xs hover:border-[#D8B66D] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Default
                </button>
              </div>
            </form>

            {/* Live Luxury HTML Preview */}
            <div className="rounded-[20px] bg-white border border-[#101010]/10 p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#9A7A35]" />
                  Live Branded Preview
                </p>
                <div className="flex gap-1.5">
                  {(['desktop', 'mobile'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`rounded-full px-3.5 py-1 text-[10px] uppercase tracking-[0.12em] border transition-colors ${
                        previewMode === m
                          ? 'bg-[#080808] text-[#D8B66D] border-[#080808]'
                          : 'border-[#101010]/15 text-[#555555]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-center rounded-[16px] bg-[#181818] p-4 overflow-x-auto">
                <iframe
                  title="Email template preview"
                  sandbox=""
                  srcDoc={previewHtml}
                  className={`rounded-[12px] bg-[#080808] border border-white/10 transition-all ${
                    previewMode === 'mobile' ? 'w-[375px] h-[580px]' : 'w-full max-w-[660px] h-[560px]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== LOGS & RETRY ==================== */}
      {subTab === 'logs' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-editorial text-2xl">
              Email Delivery History ({filteredLogs.length})
            </h2>
            <button
              type="button"
              disabled={syncingWebhooks}
              onClick={() => void handleSyncWebhooks()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#101010]/20 px-4 py-2 text-xs hover:border-[#D8B66D] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingWebhooks ? 'animate-spin' : ''}`} />
              Sync Webhook Statuses
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Search recipient, subject..."
              className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
            />
            <select
              value={logRoleFilter}
              onChange={(e) => setLogRoleFilter(e.target.value as EmailAccountType | 'all')}
              className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
            >
              <option value="all">All Account Types</option>
              <option value="customer">Customer</option>
              <option value="staff">Staff</option>
              <option value="admin">Administrator</option>
            </select>
            <select
              value={logCatFilter}
              onChange={(e) => setLogCatFilter(e.target.value as EmailCategory | 'all')}
              className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
            >
              <option value="all">All Categories</option>
              {(Object.keys(EMAIL_CATEGORY_LABELS) as EmailCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {EMAIL_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              value={logStatusFilter}
              onChange={(e) => setLogStatusFilter(e.target.value as EmailDeliveryStatus | 'all')}
              className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="accepted">Accepted (Unconfirmed)</option>
              <option value="delivered">Delivered (Webhook)</option>
              <option value="bounced">Bounced</option>
              <option value="failed">Failed</option>
              <option value="not_configured">Not Configured</option>
              <option value="skipped">Skipped</option>
            </select>
            <input
              type="date"
              value={logDateFrom}
              onChange={(e) => setLogDateFrom(e.target.value)}
              className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
            />
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center rounded-[20px] border border-dashed border-[#D4D0C7] bg-[#FBF9F4]">
              <Mail className="w-6 h-6 mx-auto text-[#9A7A35] mb-2" />
              <p className="text-sm font-medium">No email delivery records match your filters.</p>
              <p className="text-xs text-[#666666] mt-1">
                No fake sample records are generated. Real attempts appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-black/10 text-left uppercase text-[#777777]">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Recipient</th>
                    <th className="py-2.5 pr-3">Role / Category</th>
                    <th className="py-2.5 pr-3">Subject</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Tries</th>
                    <th className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {filteredLogs.map((log) => {
                    const retryable =
                      log.status === 'failed' || log.status === 'not_configured';
                    return (
                      <tr key={log.id}>
                        <td className="py-3 pr-3 whitespace-nowrap tabular-nums text-[#666666]">
                          {log.createdAt ? log.createdAt.toDate().toLocaleString() : '—'}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium">{log.recipientEmail}</p>
                          {log.errorMessage && (
                            <p className="text-[11px] text-red-700 mt-0.5 max-w-xs truncate">
                              {log.errorMessage}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {EMAIL_ACCOUNT_TYPE_LABELS[log.accountType]} ·{' '}
                          {EMAIL_CATEGORY_LABELS[log.category]}
                        </td>
                        <td className="py-3 pr-3 max-w-xs truncate">{log.subject}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${STATUS_BADGE_CLASSES[log.status]}`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-3 pr-3 tabular-nums">{log.attemptCount}</td>
                        <td className="py-3 whitespace-nowrap">
                          {retryable ? (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => void handleRetryLog(log)}
                              className="rounded-full border border-black/20 px-3 py-1 hover:border-[#D8B66D] disabled:opacity-50 transition-colors"
                            >
                              {retryingId === log.id ? 'Retrying...' : 'Retry'}
                            </button>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== BRANDING & CONFIG ==================== */}
      {subTab === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveBranding}
            className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm"
          >
            <h2 className="font-editorial text-2xl">Permitted Brand Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                required
                value={branding.brandName}
                onChange={(e) => setBranding((b) => ({ ...b, brandName: e.target.value }))}
                placeholder="Brand Name"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
              <input
                required
                value={branding.slogan}
                onChange={(e) => setBranding((b) => ({ ...b, slogan: e.target.value }))}
                placeholder="Slogan"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
              <input
                required
                value={branding.fromDisplayName}
                onChange={(e) => setBranding((b) => ({ ...b, fromDisplayName: e.target.value }))}
                placeholder="From Display Name"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
              <input
                required
                value={branding.accentColor}
                onChange={(e) => setBranding((b) => ({ ...b, accentColor: e.target.value }))}
                placeholder="#D8B66D"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm font-mono"
              />
              <input
                required
                type="email"
                value={branding.replyToEmail}
                onChange={(e) => setBranding((b) => ({ ...b, replyToEmail: e.target.value }))}
                placeholder="Reply-To Email"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
              <input
                required
                type="email"
                value={branding.supportEmail}
                onChange={(e) => setBranding((b) => ({ ...b, supportEmail: e.target.value }))}
                placeholder="Support Email"
                className="rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <input
              type="number"
              min={1}
              max={100000}
              value={branding.dailyQuotaLimit}
              onChange={(e) =>
                setBranding((b) => ({ ...b, dailyQuotaLimit: Number(e.target.value) || 500 }))
              }
              placeholder="Daily Quota Limit"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={branding.footerNote}
              onChange={(e) => setBranding((b) => ({ ...b, footerNote: e.target.value }))}
              placeholder="Global email footer notice"
              className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={savingBranding}
              className="rounded-full bg-[#D8B66D] text-[#080808] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
            >
              {savingBranding ? 'Saving...' : 'Save Branding Settings'}
            </button>
          </form>

          <div className="space-y-6">
            <form
              onSubmit={handleSendTestEmail}
              className="rounded-[20px] bg-white border border-[#101010]/10 p-6 space-y-4 shadow-sm"
            >
              <h2 className="font-editorial text-2xl">Send Test Email</h2>
              <p className="text-xs text-[#666666]">
                Tests actual server-side dispatch through the configured provider. Never
                claims delivery unless confirmed by webhook.
              </p>
              <input
                required
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="Recipient email"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
              <select
                value={testTemplateKey}
                onChange={(e) => setTestTemplateKey(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              >
                {EMAIL_TEMPLATES.map((t) => (
                  <option key={t.key} value={t.key}>
                    [{EMAIL_ACCOUNT_TYPE_LABELS[t.accountType]}] {t.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={sendingTest}
                className="rounded-full bg-[#080808] text-[#D8B66D] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:bg-[#191919] transition-colors"
              >
                {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {sendingTest ? 'Dispatching...' : 'Dispatch Test Email'}
              </button>
              {testFeedback && (
                <div
                  className={`rounded-[18px] border p-3 text-xs leading-relaxed ${
                    testFeedback.status === 'accepted'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {testFeedback.status === 'accepted' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <strong className="uppercase mr-1">{testFeedback.status}:</strong>
                      {testFeedback.message}
                    </div>
                  </div>
                </div>
              )}
            </form>

            <div className="rounded-[20px] bg-[#0D0D0D] text-white border border-[#D8B66D]/30 p-6 space-y-2 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D8B66D]">
                Delivery Webhook Endpoint
              </p>
              <p className="break-all font-mono text-white/90 rounded-[12px] bg-[#080808] border border-white/10 p-3">
                {webhookUrl}
              </p>
              <p className="text-white/65 leading-relaxed">
                Point your Resend or SendGrid webhook here and set{' '}
                <code>EMAIL_WEBHOOK_SECRET</code> in server Secrets to verify HMAC
                signatures and record genuine <em>delivered</em> / <em>bounced</em> events.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PRESERVED GMAIL OAUTH ==================== */}
      {subTab === 'gmail' && (
        <GmailPanel
          prefillTo={prefillTo}
          prefillSubject={prefillSubject}
          prefillBody={prefillBody}
          prefillCtaUrl={prefillCtaUrl}
        />
      )}
    </div>
  );
}
