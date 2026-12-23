import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { formatDateTime, toMillis } from '../../lib/exportUtils';
import {
  approveStaffApplication,
  buildMailtoShareUrl,
  buildWhatsAppShareUrl,
  createRecruitmentInvitation,
  deactivateStaffMember,
  fetchAllStaffApplications,
  getEffectiveInvitationStatus,
  markInvitationSent,
  reactivateStaffMember,
  rejectStaffApplication,
  revokeRecruitmentInvitation,
  saveApplicationReviewNotes,
} from '../../lib/recruitmentService';
import {
  setAccountStatus,
  updateStaffMetadataAdmin,
  updateStaffPermissions,
} from '../../lib/storeService';
import {
  STAFF_APPLICATION_STATUS_LABELS,
  STAFF_INVITATION_STATUS_LABELS,
  STAFF_PERMISSION_LABELS,
  type AccountAuditLog,
  type PageRoute,
  type StaffApplicationRecord,
  type StaffInvitation,
  type StaffPermission,
  type StaffProfile,
} from '../../types/store';

type SectionTab =
  | 'active'
  | 'pending_apps'
  | 'invitations'
  | 'expired'
  | 'rejected'
  | 'deactivated'
  | 'audit';

const ALL_PERMS: StaffPermission[] = [
  'orders_view',
  'orders_process',
  'inventory_view',
  'inventory_edit',
  'customer_support',
  'pos_sell',
  'sales_view_all',
  'stock_receive',
  'stock_requests_submit',
  'notifications_view',
  'finance_view',
];

interface StaffManagementPanelProps {
  adminUid: string;
  adminName: string;
  staff: StaffProfile[];
  invitations: StaffInvitation[];
  auditLogs: AccountAuditLog[];
  onRefresh: () => Promise<void>;
  onNavigate: (route: PageRoute) => void;
  showNotice: (msg: string, isError?: boolean) => void;
}

export function StaffManagementPanel({
  adminUid,
  adminName,
  staff,
  invitations,
  auditLogs,
  onRefresh,
  onNavigate,
  showNotice,
}: StaffManagementPanelProps) {
  const [section, setSection] = useState<SectionTab>('active');
  const [applications, setApplications] = useState<StaffApplicationRecord[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Invite form state
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invDept, setInvDept] = useState('Boutique Sales');
  const [invJobTitle, setInvJobTitle] = useState('Sales Associate');
  const [invDays, setInvDays] = useState('7');
  const [invMaxUses, setInvMaxUses] = useState('1');
  const [invPrompt, setInvPrompt] = useState('');
  const [invReplacesUid, setInvReplacesUid] = useState('');
  const [invPerms, setInvPerms] = useState<StaffPermission[]>([
    'orders_view',
    'inventory_view',
    'pos_sell',
    'stock_requests_submit',
    'notifications_view',
  ]);
  const [invBusy, setInvBusy] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{
    url: string;
    tokenHash: string;
    referenceCode: string;
    name: string;
    email: string;
    phone: string;
    dept: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Application review state
  const [selectedApp, setSelectedApp] = useState<StaffApplicationRecord | null>(null);
  const [reviewNotesDraft, setReviewNotesDraft] = useState('');
  const [decisionMessageDraft, setDecisionMessageDraft] = useState('');
  const [activationDays, setActivationDays] = useState('7');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [issuedActivation, setIssuedActivation] = useState<{
    url: string;
    appRef: string;
    name: string;
    email: string;
    phone: string;
    dept: string;
    notificationStatus: string;
  } | null>(null);

  // Inline Staff ID / Title edit (no window.prompt)
  const [editingMetaUid, setEditingMetaUid] = useState<string | null>(null);
  const [metaStaffId, setMetaStaffId] = useState('');
  const [metaJobTitle, setMetaJobTitle] = useState('');

  // Inline Deactivation confirmation (no window.confirm)
  const [deactivatingStaff, setDeactivatingStaff] = useState<StaffProfile | null>(null);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [replacementUid, setReplacementUid] = useState('');
  const [deactivateBusy, setDeactivateBusy] = useState(false);

  const loadApplications = useCallback(async () => {
    setAppsLoading(true);
    try {
      const list = await fetchAllStaffApplications();
      setApplications(list);
    } catch {
      showNotice('Unable to load staff applications right now.', true);
    } finally {
      setAppsLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
  };

  const activeStaffList = useMemo(
    () => staff.filter((s) => s.accountStatus === 'active'),
    [staff]
  );
  const deactivatedStaffList = useMemo(
    () => staff.filter((s) => s.accountStatus !== 'active'),
    [staff]
  );
  const pendingApps = useMemo(
    () => applications.filter((a) => a.status === 'pending_review'),
    [applications]
  );
  const rejectedApps = useMemo(
    () => applications.filter((a) => a.status === 'rejected'),
    [applications]
  );
  const approvedApps = useMemo(
    () => applications.filter((a) => a.status === 'approved' || a.status === 'activated'),
    [applications]
  );
  const enrichedInvitations = useMemo(
    () =>
      invitations.map((inv) => ({
        ...inv,
        effectiveStatus: getEffectiveInvitationStatus(inv),
      })),
    [invitations]
  );
  const activeInvitations = useMemo(
    () => enrichedInvitations.filter((i) => i.effectiveStatus !== 'expired'),
    [enrichedInvitations]
  );
  const expiredInvitations = useMemo(
    () => enrichedInvitations.filter((i) => i.effectiveStatus === 'expired'),
    [enrichedInvitations]
  );
  const recruitmentAuditLogs = useMemo(
    () =>
      auditLogs.filter(
        (l) =>
          l.action.startsWith('staff_') || l.action === 'account_status_changed'
      ),
    [auditLogs]
  );

  const inDateRange = useCallback(
    (ms: number) => {
      if (!ms) return true;
      if (dateFrom) {
        const fromMs = new Date(`${dateFrom}T00:00:00`).getTime();
        if (ms < fromMs) return false;
      }
      if (dateTo) {
        const toMs = new Date(`${dateTo}T23:59:59`).getTime();
        if (ms > toMs) return false;
      }
      return true;
    },
    [dateFrom, dateTo]
  );

  const q = searchTerm.trim().toLowerCase();

  const filteredActiveStaff = useMemo(
    () =>
      activeStaffList.filter((s) => {
        if (
          q &&
          !s.fullName.toLowerCase().includes(q) &&
          !s.email.toLowerCase().includes(q) &&
          !(s.staffId || '').toLowerCase().includes(q) &&
          !s.department.toLowerCase().includes(q)
        ) {
          return false;
        }
        return inDateRange(toMillis(s.createdAt));
      }),
    [activeStaffList, q, inDateRange]
  );

  const filteredDeactivatedStaff = useMemo(
    () =>
      deactivatedStaffList.filter((s) => {
        if (statusFilter !== 'all' && s.accountStatus !== statusFilter) return false;
        if (
          q &&
          !s.fullName.toLowerCase().includes(q) &&
          !s.email.toLowerCase().includes(q) &&
          !(s.staffId || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return inDateRange(toMillis(s.deactivatedAt || s.updatedAt));
      }),
    [deactivatedStaffList, statusFilter, q, inDateRange]
  );

  const filteredPendingApps = useMemo(
    () =>
      [...pendingApps, ...approvedApps].filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (
          q &&
          !a.fullName.toLowerCase().includes(q) &&
          !a.email.toLowerCase().includes(q) &&
          !a.referenceCode.toLowerCase().includes(q) &&
          !a.department.toLowerCase().includes(q)
        ) {
          return false;
        }
        return inDateRange(toMillis(a.createdAt));
      }),
    [pendingApps, approvedApps, statusFilter, q, inDateRange]
  );

  const filteredRejectedApps = useMemo(
    () =>
      rejectedApps.filter((a) => {
        if (
          q &&
          !a.fullName.toLowerCase().includes(q) &&
          !a.email.toLowerCase().includes(q) &&
          !a.referenceCode.toLowerCase().includes(q)
        ) {
          return false;
        }
        return inDateRange(toMillis(a.reviewedAt || a.createdAt));
      }),
    [rejectedApps, q, inDateRange]
  );

  const filteredInvitations = useMemo(
    () =>
      (section === 'expired' ? expiredInvitations : activeInvitations).filter((inv) => {
        if (section !== 'expired' && statusFilter !== 'all' && inv.effectiveStatus !== statusFilter) {
          return false;
        }
        if (q) {
          const hay = [
            inv.intendedName,
            inv.fullName,
            inv.targetEmail,
            inv.email,
            inv.referenceCode,
            inv.department,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return inDateRange(toMillis(inv.createdAt));
      }),
    [section, activeInvitations, expiredInvitations, statusFilter, q, inDateRange]
  );

  const handleOpenReplace = (st: StaffProfile) => {
    setInvReplacesUid(st.uid);
    setInvDept(st.department);
    setInvJobTitle(st.jobTitle || 'Sales Associate');
    setInvPerms(st.permissions);
    setInvName('');
    setInvEmail('');
    setInvPhone('');
    setShowInviteForm(true);
    setCreatedInvite(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInvBusy(true);
    try {
      const replaced = staff.find((s) => s.uid === invReplacesUid);
      const result = await createRecruitmentInvitation({
        actorUid: adminUid,
        actorName: adminName,
        intendedName: invName,
        targetEmail: invEmail,
        intendedPhone: invPhone,
        department: invDept,
        jobTitle: invJobTitle,
        permissions: invPerms,
        expiryDays: Number(invDays) || 7,
        maxUses: Number(invMaxUses) || 1,
        requiredNotes: invPrompt,
        replacesStaffUid: replaced?.uid,
        replacesStaffName: replaced?.fullName,
      });
      setCreatedInvite({
        url: result.applyUrl,
        tokenHash: result.tokenHash,
        referenceCode: result.referenceCode,
        name: invName.trim(),
        email: invEmail.trim(),
        phone: invPhone.trim(),
        dept: invDept.trim(),
      });
      setInvName('');
      setInvEmail('');
      setInvPhone('');
      setInvPrompt('');
      setInvReplacesUid('');
      showNotice(`Invitation ${result.referenceCode} created. Share the link securely with the applicant.`);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error && err.message === 'INVALID_EMAIL'
        ? 'Please enter a valid target email address.'
        : 'Unable to create invitation. Please verify your inputs.';
      showNotice(msg, true);
    } finally {
      setInvBusy(false);
    }
  };

  const handleApproveApp = async () => {
    if (!selectedApp) return;
    setReviewBusy(true);
    try {
      const res = await approveStaffApplication({
        actorUid: adminUid,
        actorName: adminName,
        application: selectedApp,
        reviewNotes: reviewNotesDraft,
        decisionMessage: decisionMessageDraft,
        activationExpiryDays: Number(activationDays) || 7,
      });
      setIssuedActivation({
        url: res.activationUrl,
        appRef: selectedApp.referenceCode,
        name: selectedApp.fullName,
        email: selectedApp.email,
        phone: selectedApp.phoneNumber,
        dept: selectedApp.department,
        notificationStatus: res.notificationStatus,
      });
      showNotice(
        `Application ${selectedApp.referenceCode} approved. Share the one-time activation link with ${selectedApp.fullName}.`
      );
      setSelectedApp(null);
      await Promise.all([loadApplications(), onRefresh()]);
    } catch {
      showNotice('Unable to approve application right now.', true);
    } finally {
      setReviewBusy(false);
    }
  };

  const handleRejectApp = async () => {
    if (!selectedApp) return;
    setReviewBusy(true);
    try {
      const res = await rejectStaffApplication({
        actorUid: adminUid,
        actorName: adminName,
        application: selectedApp,
        reviewNotes: reviewNotesDraft,
        decisionMessage: decisionMessageDraft,
      });
      showNotice(
        `Application ${selectedApp.referenceCode} rejected${
          res.notificationStatus === 'whatsapp_sent'
            ? ' and applicant notified via WhatsApp.'
            : '. You can send the applicant notice via WhatsApp or Email.'
        }`
      );
      setSelectedApp(null);
      await Promise.all([loadApplications(), onRefresh()]);
    } catch {
      showNotice('Unable to reject application right now.', true);
    } finally {
      setReviewBusy(false);
    }
  };

  const handleConfirmDeactivate = async (e: FormEvent) => {
    e.preventDefault();
    if (!deactivatingStaff) return;
    setDeactivateBusy(true);
    try {
      const replacement = activeStaffList.find((s) => s.uid === replacementUid);
      await deactivateStaffMember({
        actorUid: adminUid,
        actorName: adminName,
        staffUid: deactivatingStaff.uid,
        staffName: deactivatingStaff.fullName,
        staffPhone: deactivatingStaff.phoneNumber,
        reason: deactivateReason,
        replacedByUid: replacement?.uid,
        replacedByName: replacement?.fullName,
      });
      showNotice(
        `${deactivatingStaff.fullName}'s access has been revoked immediately. All historical sales and records remain preserved.`
      );
      setDeactivatingStaff(null);
      setDeactivateReason('');
      setReplacementUid('');
      await onRefresh();
    } catch {
      showNotice('Unable to deactivate staff account right now.', true);
    } finally {
      setDeactivateBusy(false);
    }
  };

  const inviteShareText = createdInvite
    ? `Hello${createdInvite.name ? ` ${createdInvite.name}` : ''},\n\nYou have been invited to apply for a staff position with PREMIER COLLECTION (${createdInvite.dept}).\nReference: ${createdInvite.referenceCode}\n\nPlease complete your staff application using this private link:\n${createdInvite.url}\n\nNote: Staff access is granted only after administrator review and approval.\n\nPREMIER COLLECTION — Style. Quality. Confidence.`
    : '';

  const activationShareText = issuedActivation
    ? `Hello ${issuedActivation.name},\n\nCongratulations! Your PREMIER COLLECTION staff application (${issuedActivation.appRef}) for ${issuedActivation.dept} has been approved.\n\nPlease activate your Staff Workplace account using this one-time link:\n${issuedActivation.url}\n\nPREMIER COLLECTION — Style. Quality. Confidence.`
    : '';

  const kpiCards: { id: SectionTab; label: string; count: number; accent?: boolean }[] = [
    { id: 'active', label: 'Active Staff', count: activeStaffList.length },
    { id: 'pending_apps', label: 'Pending Applications', count: pendingApps.length, accent: pendingApps.length > 0 },
    { id: 'invitations', label: 'Invitations Sent', count: activeInvitations.length },
    { id: 'expired', label: 'Expired Invitations', count: expiredInvitations.length },
    { id: 'rejected', label: 'Rejected Applications', count: rejectedApps.length },
    { id: 'deactivated', label: 'Deactivated Staff', count: deactivatedStaffList.length },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpiCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => {
              setSection(card.id);
              setStatusFilter('all');
            }}
            className={`rounded-[20px] text-left border p-4 transition-colors ${
              section === card.id
                ? 'bg-[#101010] border-[#D8B66D] text-white'
                : 'bg-white border-[#101010]/10 hover:border-[#D8B66D]'
            }`}
          >
            <p
              className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${
                section === card.id ? 'text-[#D8B66D]' : 'text-[#666666]'
              }`}
            >
              {card.label}
            </p>
            <p
              className={`mt-2 text-2xl font-editorial tabular-nums ${
                card.accent && section !== card.id ? 'text-[#9A6E1C]' : ''
              }`}
            >
              {card.count}
            </p>
          </button>
        ))}
      </div>

      {/* Action Toolbar */}
      <div className="rounded-[20px] bg-white border border-[#101010]/10 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowInviteForm((s) => !s);
              if (!showInviteForm) setCreatedInvite(null);
            }}
            className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E8D39C] transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>{showInviteForm ? 'Close Invite Form' : 'Invite New Staff'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('audit');
              setStatusFilter('all');
            }}
            className={`rounded-full px-4 py-2.5 text-xs uppercase tracking-[0.12em] border transition-colors ${
              section === 'audit'
                ? 'bg-[#101010] text-white border-[#101010]'
                : 'border-[#101010]/20 text-[#333333] hover:border-[#101010]'
            }`}
          >
            Recruitment Audit Log
          </button>
        </div>

        <button
          type="button"
          onClick={() => void Promise.all([loadApplications(), onRefresh()])}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 border border-[#101010]/20 text-xs hover:border-[#101010] transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Issued Activation Link Banner (post-approval) */}
      {issuedActivation && (
        <div className="rounded-[20px] border-2 border-[#D8B66D] bg-[#FBF8F0] p-5 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C6A22]">
                Approved · One-Time Staff Activation Link Ready
              </p>
              <p className="text-sm font-medium text-[#101010] mt-1">
                {issuedActivation.name} ({issuedActivation.email}) — {issuedActivation.appRef}
              </p>
              <p className="text-xs text-[#666666] mt-0.5">
                {issuedActivation.notificationStatus === 'whatsapp_sent'
                  ? 'Automated WhatsApp approval alert was dispatched.'
                  : 'Share this one-time activation link directly via WhatsApp or Email so the approved staff member can complete sign-in.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedActivation(null)}
              className="text-[#666666] hover:text-[#101010]"
              aria-label="Dismiss activation link banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              value={issuedActivation.url}
              className="flex-1 min-w-[240px] rounded-[15px] bg-white border border-[#D4D0C7] px-3.5 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => handleCopy('activation', issuedActivation.url)}
              className="rounded-full px-4 py-2 bg-[#101010] text-white text-xs inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedId === 'activation' ? 'Copied' : 'Copy Link'}</span>
            </button>
            <a
              href={buildWhatsAppShareUrl(issuedActivation.phone, activationShareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full px-4 py-2 bg-[#25D366] text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <a
              href={buildMailtoShareUrl(
                issuedActivation.email,
                `PREMIER COLLECTION Staff Approval (${issuedActivation.appRef})`,
                activationShareText
              )}
              className="rounded-full px-4 py-2 bg-[#D8B66D] text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </a>
          </div>
        </div>
      )}

      {/* Invite New Staff Form */}
      {showInviteForm && (
        <form
          onSubmit={handleCreateInvite}
          className="rounded-[24px] bg-white border border-[#D8B66D]/60 p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl">Generate Staff Invitation Link</h2>
              <p className="text-xs text-[#666666] mt-1">
                Generates a cryptographically secure, expiring application link. Applicants
                must complete the form and be approved before receiving Staff Workplace access.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInviteForm(false)}
              className="text-[#666666] hover:text-[#101010]"
              aria-label="Close invite form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Intended Name (Optional)
              </label>
              <input
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="Candidate full name"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Target Email (Optional lock)
              </label>
              <input
                type="email"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="Locks invite to this email"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                WhatsApp Phone (Optional)
              </label>
              <input
                value={invPhone}
                onChange={(e) => setInvPhone(e.target.value)}
                placeholder="+254 7XX XXX XXX"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Department *
              </label>
              <input
                required
                value={invDept}
                onChange={(e) => setInvDept(e.target.value)}
                placeholder="e.g. Boutique Sales"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Proposed Job Title
              </label>
              <input
                value={invJobTitle}
                onChange={(e) => setInvJobTitle(e.target.value)}
                placeholder="e.g. Sales Associate"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Replacing Outgoing Staff? (Optional)
              </label>
              <select
                value={invReplacesUid}
                onChange={(e) => setInvReplacesUid(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm bg-white"
              >
                <option value="">New Position (Not a replacement)</option>
                {activeStaffList.map((st) => (
                  <option key={st.uid} value={st.uid}>
                    Replace: {st.fullName} ({st.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Expires In (Days)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={invDays}
                onChange={(e) => setInvDays(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Max Applications Allowed
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={invMaxUses}
                onChange={(e) => setInvMaxUses(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-1">
                Extra Question / Prompt (Optional)
              </label>
              <input
                value={invPrompt}
                onChange={(e) => setInvPrompt(e.target.value)}
                placeholder="e.g. Share preferred shift hours"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#666666] mb-2">
              Permissions Assigned Upon Approval (Applicant cannot alter)
            </p>
            <div className="flex flex-wrap gap-3">
              {ALL_PERMS.map((perm) => (
                <label key={perm} className="inline-flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={invPerms.includes(perm)}
                    onChange={(e) =>
                      setInvPerms((prev) =>
                        e.target.checked ? [...prev, perm] : prev.filter((x) => x !== perm)
                      )
                    }
                    className="accent-[#101010]"
                  />
                  <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={invBusy}
            className="rounded-full px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-60 hover:bg-[#E8D39C] transition-colors"
          >
            {invBusy ? 'Generating Secure Link...' : 'Generate Invitation Link'}
          </button>

          {createdInvite && (
            <div className="rounded-[18px] border border-[#D8B66D] bg-[#FBF9F4] p-4 space-y-3">
              <p className="text-xs font-semibold text-[#4A412A]">
                Invitation Ready · Ref: {createdInvite.referenceCode}
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  readOnly
                  value={createdInvite.url}
                  className="flex-1 min-w-[240px] rounded-[15px] bg-white border border-[#D4D0C7] px-3.5 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    handleCopy('invite', createdInvite.url);
                    await markInvitationSent(
                      adminUid,
                      createdInvite.tokenHash,
                      'link',
                      createdInvite.referenceCode
                    );
                    await onRefresh();
                  }}
                  className="rounded-full px-4 py-2 bg-[#101010] text-white text-xs inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === 'invite' ? 'Copied' : 'Copy Link'}</span>
                </button>
                <a
                  href={buildWhatsAppShareUrl(createdInvite.phone, inviteShareText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void markInvitationSent(
                      adminUid,
                      createdInvite.tokenHash,
                      'whatsapp',
                      createdInvite.referenceCode
                    ).then(onRefresh);
                  }}
                  className="rounded-full px-4 py-2 bg-[#25D366] text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Share WhatsApp</span>
                </a>
                <a
                  href={buildMailtoShareUrl(
                    createdInvite.email,
                    `PREMIER COLLECTION Staff Application Invitation (${createdInvite.referenceCode})`,
                    inviteShareText
                  )}
                  onClick={() => {
                    void markInvitationSent(
                      adminUid,
                      createdInvite.tokenHash,
                      'email',
                      createdInvite.referenceCode
                    ).then(onRefresh);
                  }}
                  className="rounded-full px-4 py-2 bg-[#D8B66D] text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Share Email</span>
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'admin', tab: 'email' })}
                  className="rounded-full px-4 py-2 border border-[#101010]/20 text-xs"
                >
                  Open Gmail
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="rounded-[20px] bg-white border border-[#101010]/10 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, email, ref..."
            className="w-full rounded-full border border-[#D4D0C7] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs bg-white"
        >
          <option value="all">All Statuses</option>
          {section === 'pending_apps' && (
            <>
              <option value="pending_review">Pending Review</option>
              <option value="approved">Approved (Awaiting Activation)</option>
              <option value="activated">Activated</option>
            </>
          )}
          {section === 'invitations' && (
            <>
              <option value="created">Created</option>
              <option value="sent">Sent</option>
              <option value="application_submitted">Application Submitted</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Revoked</option>
            </>
          )}
          {section === 'deactivated' && (
            <>
              <option value="suspended">Suspended</option>
              <option value="disabled">Deactivated</option>
            </>
          )}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Filter from date"
          className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Filter to date"
          className="rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
        />
      </div>

      {/* SECTION: ACTIVE STAFF */}
      {section === 'active' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            Active Staff ({filteredActiveStaff.length})
          </h2>
          {filteredActiveStaff.length === 0 ? (
            <p className="text-sm text-[#666666]">
              No active staff accounts match your filter. Use &ldquo;Invite New Staff&rdquo;
              to start a controlled recruitment process.
            </p>
          ) : (
            <ul className="divide-y divide-[#101010]/10">
              {filteredActiveStaff.map((st) => (
                <li key={st.uid} className="py-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="font-medium text-sm">
                        {st.fullName} · {st.jobTitle || 'Associate'} ({st.department})
                      </p>
                      <p className="text-xs text-[#666666] mt-0.5">
                        ID: {st.staffId || st.uid.slice(0, 8).toUpperCase()} · {st.email}
                        {st.phoneNumber ? ` · ${st.phoneNumber}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMetaUid(st.uid);
                          setMetaStaffId(st.staffId || '');
                          setMetaJobTitle(st.jobTitle || '');
                        }}
                        className="rounded-full px-3.5 py-1.5 border border-[#101010]/20 text-xs hover:border-[#101010]"
                      >
                        Edit ID / Title
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenReplace(st)}
                        className="rounded-full px-3.5 py-1.5 border border-[#D8B66D] text-xs text-[#73571A] hover:bg-[#FBF8F0]"
                      >
                        Invite Replacement
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await setAccountStatus(adminUid, st.uid, 'suspended', true);
                          showNotice(`Suspended ${st.fullName}.`);
                          await onRefresh();
                        }}
                        className="rounded-full px-3.5 py-1.5 border border-[#101010]/20 text-xs"
                      >
                        Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeactivatingStaff(st);
                          setDeactivateReason('');
                          setReplacementUid('');
                        }}
                        className="rounded-full px-3.5 py-1.5 border border-[#A84444]/40 text-xs text-[#7F2C2C] inline-flex items-center gap-1"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Deactivate</span>
                      </button>
                    </div>
                  </div>

                  {editingMetaUid === st.uid && (
                    <div className="rounded-[15px] bg-[#F6F5F2] border border-[#101010]/10 p-3 flex flex-wrap items-center gap-2">
                      <input
                        value={metaStaffId}
                        onChange={(e) => setMetaStaffId(e.target.value)}
                        placeholder="Staff ID / Code"
                        className="rounded-[15px] bg-white border border-[#D4D0C7] px-3 py-1.5 text-xs"
                      />
                      <input
                        value={metaJobTitle}
                        onChange={(e) => setMetaJobTitle(e.target.value)}
                        placeholder="Job Title"
                        className="rounded-[15px] bg-white border border-[#D4D0C7] px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaffMetadataAdmin(adminUid, st.uid, {
                            staffId: metaStaffId,
                            jobTitle: metaJobTitle,
                          });
                          setEditingMetaUid(null);
                          showNotice(`Updated staff profile details for ${st.fullName}.`);
                          await onRefresh();
                        }}
                        className="rounded-full px-4 py-1.5 bg-[#101010] text-white text-xs"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMetaUid(null)}
                        className="px-3 py-1.5 text-xs text-[#666666]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    {ALL_PERMS.map((perm) => (
                      <label
                        key={perm}
                        className="inline-flex items-center gap-1.5 text-xs text-[#444444]"
                      >
                        <input
                          type="checkbox"
                          checked={st.permissions.includes(perm)}
                          onChange={async (e) => {
                            const next = e.target.checked
                              ? [...st.permissions, perm]
                              : st.permissions.filter((x) => x !== perm);
                            await updateStaffPermissions(adminUid, st.uid, next);
                            await onRefresh();
                          }}
                          className="accent-[#101010]"
                        />
                        <span>{STAFF_PERMISSION_LABELS[perm]}</span>
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SECTION: PENDING & APPROVED APPLICATIONS */}
      {section === 'pending_apps' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            Staff Applications ({filteredPendingApps.length})
          </h2>
          {appsLoading ? (
            <p className="text-sm text-[#666666]">Loading applications...</p>
          ) : filteredPendingApps.length === 0 ? (
            <p className="text-sm text-[#666666]">
              No pending staff applications right now.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#101010]/15 text-[10px] uppercase tracking-[0.14em] text-[#666666]">
                  <tr>
                    <th className="py-3 pr-4">Applicant</th>
                    <th className="py-3 pr-4">Contact</th>
                    <th className="py-3 pr-4">Department</th>
                    <th className="py-3 pr-4">Invite Ref</th>
                    <th className="py-3 pr-4">Applied</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#101010]/10">
                  {filteredPendingApps.map((app) => (
                    <tr key={app.id}>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-sm">{app.fullName}</p>
                        <p className="text-[11px] text-[#666666]">{app.referenceCode}</p>
                        {app.replacesStaffName && (
                          <p className="text-[10px] text-[#8C6A22] mt-0.5">
                            Replaces: {app.replacesStaffName}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-[#444444]">
                        <p>{app.email}</p>
                        <p>{app.phoneNumber}</p>
                      </td>
                      <td className="py-3.5 pr-4">{app.department}</td>
                      <td className="py-3.5 pr-4 font-mono text-[11px]">
                        {app.invitationRef || app.invitationId.slice(0, 8)}
                      </td>
                      <td className="py-3.5 pr-4 text-[#666666]">
                        {formatDateTime(app.createdAt)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-[0.1em] border ${
                            app.status === 'pending_review'
                              ? 'border-[#D8B66D] bg-[#FBF8F0] text-[#7A5B16]'
                              : app.status === 'approved'
                                ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800'
                                : 'border-[#101010]/20 bg-[#F4F4F4] text-[#333333]'
                          }`}
                        >
                          {STAFF_APPLICATION_STATUS_LABELS[app.status]}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedApp(app);
                            setReviewNotesDraft(app.reviewNotes || '');
                            setDecisionMessageDraft(app.decisionMessage || '');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 bg-[#101010] text-white text-xs hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Review</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION: INVITATIONS & EXPIRED */}
      {(section === 'invitations' || section === 'expired') && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            {section === 'expired' ? 'Expired Invitations' : 'Invitations Sent'} (
            {filteredInvitations.length})
          </h2>
          {filteredInvitations.length === 0 ? (
            <p className="text-sm text-[#666666]">
              {section === 'expired'
                ? 'No expired invitations.'
                : 'No invitations match your filter yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#101010]/10">
              {filteredInvitations.map((inv) => {
                const label = inv.intendedName || inv.fullName || 'Open Invitation';
                const targetEmail = inv.targetEmail || inv.email || 'Any invited email';
                const uses = `${inv.usesCount ?? 0} / ${inv.maxUses ?? 1}`;
                const canRevoke =
                  inv.effectiveStatus === 'created' ||
                  inv.effectiveStatus === 'sent' ||
                  inv.effectiveStatus === 'pending' ||
                  inv.effectiveStatus === 'application_submitted';
                return (
                  <li
                    key={inv.id}
                    className="py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {label}{' '}
                        <span className="text-xs font-normal text-[#666666]">
                          ({targetEmail})
                        </span>
                      </p>
                      <p className="text-xs text-[#666666] mt-0.5">
                        {inv.referenceCode ? `${inv.referenceCode} · ` : ''}
                        {inv.department}
                        {inv.jobTitle ? ` · ${inv.jobTitle}` : ''} · Uses: {uses} · Expires:{' '}
                        {formatDateTime(inv.expiresAt)}
                      </p>
                      {inv.replacesStaffName && (
                        <p className="text-[11px] text-[#8C6A22] mt-0.5">
                          Replacement for: {inv.replacesStaffName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] border border-[#101010]/15 bg-[#F6F5F2]">
                        {STAFF_INVITATION_STATUS_LABELS[inv.effectiveStatus]}
                      </span>
                      {canRevoke && (
                        <button
                          type="button"
                          onClick={async () => {
                            await revokeRecruitmentInvitation(
                              adminUid,
                              inv.id,
                              'Revoked by administrator',
                              inv.referenceCode
                            );
                            showNotice('Invitation revoked.');
                            await onRefresh();
                          }}
                          className="rounded-full px-3.5 py-1 border border-[#A84444]/40 text-xs text-[#7F2C2C]"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* SECTION: REJECTED APPLICATIONS */}
      {section === 'rejected' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            Rejected Applications ({filteredRejectedApps.length})
          </h2>
          {filteredRejectedApps.length === 0 ? (
            <p className="text-sm text-[#666666]">No rejected applications recorded.</p>
          ) : (
            <ul className="divide-y divide-[#101010]/10">
              {filteredRejectedApps.map((app) => (
                <li
                  key={app.id}
                  className="py-4 flex flex-wrap items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {app.fullName}{' '}
                      <span className="text-xs font-normal text-[#666666]">
                        ({app.referenceCode})
                      </span>
                    </p>
                    <p className="text-xs text-[#666666]">
                      {app.email} · {app.phoneNumber} · {app.department} · Reviewed:{' '}
                      {formatDateTime(app.reviewedAt || app.updatedAt)}
                    </p>
                    {app.reviewNotes && (
                      <p className="text-xs text-[#7F2C2C] mt-1">
                        Internal note: {app.reviewNotes}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedApp(app);
                      setReviewNotesDraft(app.reviewNotes || '');
                      setDecisionMessageDraft(app.decisionMessage || '');
                    }}
                    className="rounded-full px-3.5 py-1.5 border border-[#101010]/20 text-xs"
                  >
                    View Record
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SECTION: DEACTIVATED STAFF */}
      {section === 'deactivated' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            Deactivated &amp; Suspended Staff ({filteredDeactivatedStaff.length})
          </h2>
          <p className="text-xs text-[#666666] mb-4">
            Former staff accounts cannot sign in or access the Staff Workplace. All
            previous walk-in sales, M-Pesa records, stock actions, and audit logs remain
            permanently preserved.
          </p>
          {filteredDeactivatedStaff.length === 0 ? (
            <p className="text-sm text-[#666666]">No deactivated staff accounts.</p>
          ) : (
            <ul className="divide-y divide-[#101010]/10">
              {filteredDeactivatedStaff.map((st) => (
                <li
                  key={st.uid}
                  className="py-4 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-sm">
                      {st.fullName} · {st.department}{' '}
                      <span className="rounded-full text-[10px] uppercase tracking-[0.12em] px-2.5 py-0.5 border border-[#A84444]/30 text-[#7F2C2C] ml-2">
                        {st.accountStatus}
                      </span>
                    </p>
                    <p className="text-xs text-[#666666]">{st.email}</p>
                    {st.deactivatedAt && (
                      <p className="text-xs text-[#555555]">
                        Deactivated {formatDateTime(st.deactivatedAt)} by{' '}
                        {st.deactivatedByName || 'Administrator'}
                        {st.deactivationReason ? ` — ${st.deactivationReason}` : ''}
                      </p>
                    )}
                    {st.replacedByName && (
                      <p className="text-xs text-[#8C6A22]">
                        Replaced by: {st.replacedByName}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await reactivateStaffMember({
                        actorUid: adminUid,
                        actorName: adminName,
                        staffUid: st.uid,
                        staffName: st.fullName,
                      });
                      showNotice(`Reactivated ${st.fullName}.`);
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 border border-emerald-700/30 text-xs text-emerald-800 hover:bg-emerald-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Reactivate</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SECTION: RECRUITMENT AUDIT LOG */}
      {section === 'audit' && (
        <div className="rounded-[20px] bg-white border border-[#101010]/10 p-6 shadow-sm">
          <h2 className="font-editorial text-2xl mb-4">
            Recruitment &amp; Access Audit Log ({recruitmentAuditLogs.length})
          </h2>
          {recruitmentAuditLogs.length === 0 ? (
            <p className="text-sm text-[#666666]">No recruitment events logged yet.</p>
          ) : (
            <ul className="divide-y divide-[#101010]/10 text-xs">
              {recruitmentAuditLogs.map((log) => (
                <li key={log.id} className="py-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold uppercase tracking-[0.08em] text-[#101010]">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <p className="text-[#555555] mt-0.5">{log.details}</p>
                  </div>
                  <span className="text-[#777777] whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* MODAL: REVIEW APPLICATION */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="rounded-[24px] bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#101010]/10 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8C6A22]">
                  Staff Application · {selectedApp.referenceCode}
                </p>
                <h3 className="font-editorial text-3xl mt-1">{selectedApp.fullName}</h3>
                <p className="text-xs text-[#666666]">
                  {selectedApp.department}
                  {selectedApp.jobTitle ? ` · ${selectedApp.jobTitle}` : ''} ·{' '}
                  {STAFF_APPLICATION_STATUS_LABELS[selectedApp.status]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="text-[#666666] hover:text-[#101010]"
                aria-label="Close application modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-[18px] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#F6F5F2] p-4 border border-[#101010]/10">
              <div>
                <p className="text-[#666666] uppercase tracking-[0.1em]">Email</p>
                <p className="font-medium mt-0.5">{selectedApp.email}</p>
              </div>
              <div>
                <p className="text-[#666666] uppercase tracking-[0.1em]">Phone</p>
                <p className="font-medium mt-0.5">{selectedApp.phoneNumber}</p>
              </div>
              <div>
                <p className="text-[#666666] uppercase tracking-[0.1em]">Residential Location</p>
                <p className="font-medium mt-0.5">{selectedApp.residentialLocation}</p>
              </div>
              <div>
                <p className="text-[#666666] uppercase tracking-[0.1em]">Availability</p>
                <p className="font-medium mt-0.5">{selectedApp.availability}</p>
              </div>
              {selectedApp.nationalIdRef && (
                <div>
                  <p className="text-[#666666] uppercase tracking-[0.1em]">ID / Reference</p>
                  <p className="font-medium mt-0.5">{selectedApp.nationalIdRef}</p>
                </div>
              )}
              {selectedApp.emergencyContact && (
                <div>
                  <p className="text-[#666666] uppercase tracking-[0.1em]">Emergency Contact</p>
                  <p className="font-medium mt-0.5">{selectedApp.emergencyContact}</p>
                </div>
              )}
              {selectedApp.replacesStaffName && (
                <div className="sm:col-span-2">
                  <p className="text-[#8C6A22] uppercase tracking-[0.1em]">Replacement Target</p>
                  <p className="font-medium mt-0.5">{selectedApp.replacesStaffName}</p>
                </div>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <p className="uppercase tracking-[0.12em] text-[#666666] mb-1">
                  Employment Experience &amp; Skills
                </p>
                <p className="rounded-[15px] whitespace-pre-line text-sm text-[#222222] bg-white border border-[#101010]/10 p-3">
                  {selectedApp.employmentHistory}
                </p>
              </div>
              {selectedApp.additionalDetails && (
                <div>
                  <p className="uppercase tracking-[0.12em] text-[#666666] mb-1">
                    Additional Details
                  </p>
                  <p className="rounded-[15px] whitespace-pre-line text-sm text-[#222222] bg-white border border-[#101010]/10 p-3">
                    {selectedApp.additionalDetails}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-[#101010]/10">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666666] mb-1">
                  Internal Review Notes (Admin Only)
                </label>
                <textarea
                  rows={2}
                  value={reviewNotesDraft}
                  onChange={(e) => setReviewNotesDraft(e.target.value)}
                  placeholder="Private interview impressions or verification notes..."
                  className="w-full rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={async () => {
                    await saveApplicationReviewNotes(
                      adminUid,
                      selectedApp.id,
                      reviewNotesDraft
                    );
                    showNotice('Review notes saved.');
                    await loadApplications();
                  }}
                  className="mt-1.5 text-[11px] text-[#8C6A22] underline"
                >
                  Save notes only
                </button>
              </div>

              {selectedApp.status === 'pending_review' && (
                <>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666666] mb-1">
                      Decision Message for Applicant (Optional)
                    </label>
                    <input
                      value={decisionMessageDraft}
                      onChange={(e) => setDecisionMessageDraft(e.target.value)}
                      placeholder="Included in approval/rejection notice..."
                      className="w-full rounded-[15px] border border-[#D4D0C7] px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <label className="text-[#666666]">Activation link valid for (days):</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={activationDays}
                      onChange={(e) => setActivationDays(e.target.value)}
                      className="w-20 border border-[#D4D0C7] px-2 py-1"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      disabled={reviewBusy}
                      onClick={() => void handleApproveApp()}
                      className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 bg-[#D8B66D] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-60 hover:bg-[#E8D39C] transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve Application</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewBusy}
                      onClick={() => void handleRejectApp()}
                      className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 border border-[#A84444] text-[#7F2C2C] text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-60"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject Application</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DEACTIVATE STAFF CONFIRMATION */}
      {deactivatingStaff && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDeactivate}
            className="rounded-[24px] bg-white w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-[#A84444] shrink-0" />
              <div>
                <h3 className="font-editorial text-2xl">Deactivate Staff Account</h3>
                <p className="text-xs text-[#666666] mt-1">
                  <strong>{deactivatingStaff.fullName}</strong> will immediately lose access
                  to the Staff Workplace. All sales, M-Pesa records, stock activity, and
                  audit history remain permanently preserved.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666666] mb-1">
                Reason for Deactivation *
              </label>
              <input
                required
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="e.g. Resigned / Role ended / Replaced"
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#666666] mb-1">
                Replacement Staff Member (Optional)
              </label>
              <select
                value={replacementUid}
                onChange={(e) => setReplacementUid(e.target.value)}
                className="w-full rounded-[15px] border border-[#D4D0C7] px-3.5 py-2 text-sm bg-white"
              >
                <option value="">No replacement linked yet</option>
                {activeStaffList
                  .filter((s) => s.uid !== deactivatingStaff.uid)
                  .map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.fullName} ({s.department})
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeactivatingStaff(null)}
                className="rounded-full px-4 py-2 border border-[#101010]/20 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deactivateBusy}
                className="rounded-full px-5 py-2 bg-[#A84444] text-white text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-60"
              >
                {deactivateBusy ? 'Revoking...' : 'Confirm Deactivation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
