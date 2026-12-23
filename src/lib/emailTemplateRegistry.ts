import type {
  EmailAccountType,
  EmailBrandingSettings,
  EmailCategory,
  EmailTemplateOverride,
} from '../types/store';
import { OFFICIAL_LOGO_URL, OFFICIAL_PRODUCTION_URL } from './brand';

export interface EmailTemplateDefinition {
  key: string;
  accountType: EmailAccountType;
  category: EmailCategory;
  name: string;
  description: string;
  greeting: 'Dear Client' | 'Dear Staff Member' | 'Dear Administrator';
  defaultSubject: string;
  defaultHeading: string;
  defaultBody: string;
  defaultCtaLabel: string;
  defaultCtaPath: string;
  defaultEnabled: boolean;
  variables: string[];
  sampleVars: Record<string, string>;
  /** Whether unauthenticated public lifecycle triggers may invoke this template (recipient still strictly guarded server-side). */
  allowPublicTrigger?: boolean;
  /** Whether server enforces recipient strictly equals AUTHORIZED_ADMIN_EMAIL. */
  adminOnlyRecipient?: boolean;
}

export const DEFAULT_EMAIL_BRANDING: Omit<EmailBrandingSettings, 'updatedAt'> = {
  brandName: 'PREMIER COLLECTION',
  slogan: 'Style. Quality. Confidence.',
  accentColor: '#D8B66D',
  fromDisplayName: 'PREMIER COLLECTION',
  replyToEmail: 'concierge@royalthreads.com',
  supportEmail: 'concierge@royalthreads.com',
  footerNote: 'Automated official communication from PREMIER COLLECTION Men’s Fashion Store.',
  dailyQuotaLimit: 500,
};

export const EMAIL_CATEGORY_LABELS: Record<EmailCategory, string> = {
  verification: 'Verification',
  onboarding: 'Onboarding',
  recovery: 'Password Recovery',
  security: 'Security',
  orders: 'Orders',
  payments: 'Payments',
  recruitment: 'Recruitment',
  operations: 'Operations',
  inventory: 'Inventory',
  system: 'System',
};

export const EMAIL_ACCOUNT_TYPE_LABELS: Record<EmailAccountType, string> = {
  customer: 'Customer',
  staff: 'Staff',
  admin: 'Administrator',
};

export const EMAIL_TEMPLATES: EmailTemplateDefinition[] = [
  // ========================
  // A. CUSTOMER EMAILS (14)
  // ========================
  {
    key: 'customer_email_verification',
    accountType: 'customer',
    category: 'verification',
    name: 'Account Registration Verification',
    description: 'Single-use link sent to newly registered customers to verify their email.',
    greeting: 'Dear Client',
    defaultSubject: 'Verify Your PREMIER COLLECTION Email Address',
    defaultHeading: 'Verify Your Email Address',
    defaultBody:
      'Thank you for joining PREMIER COLLECTION. Please confirm your email address ({{email}}) using the button below to activate full access to your client account.',
    defaultCtaLabel: 'VERIFY MY EMAIL ADDRESS',
    defaultCtaPath: '/verify-email',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Client', email: 'client@example.com', actionUrl: 'https://premier-collection.vercel.app/verify-email' },
  },
  {
    key: 'customer_welcome',
    accountType: 'customer',
    category: 'onboarding',
    name: 'Welcome to PREMIER COLLECTION',
    description: 'Welcome email after customer account registration.',
    greeting: 'Dear Client',
    defaultSubject: 'Welcome to PREMIER COLLECTION',
    defaultHeading: 'Welcome to the House',
    defaultBody:
      'Your PREMIER COLLECTION account is now ready. Explore tailored menswear, formal shirts, suits, footwear, and seasonal collections curated for lasting presence.',
    defaultCtaLabel: 'EXPLORE COLLECTION',
    defaultCtaPath: '/shop',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Daniel', email: 'client@example.com', actionUrl: 'https://premier-collection.vercel.app/shop' },
  },
  {
    key: 'customer_password_reset',
    accountType: 'customer',
    category: 'recovery',
    name: 'Customer Password Reset',
    description: 'Secure time-limited password recovery link.',
    greeting: 'Dear Client',
    defaultSubject: 'Reset Your PREMIER COLLECTION Password',
    defaultHeading: 'Password Recovery Request',
    defaultBody:
      'We received a request to reset the password for your account ({{email}}). Use the secure link below to choose a new password. If you did not make this request, safely ignore this email.',
    defaultCtaLabel: 'RESET MY PASSWORD',
    defaultCtaPath: '/forgot-password',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Client', email: 'client@example.com', actionUrl: 'https://premier-collection.vercel.app/reset-password' },
  },
  {
    key: 'customer_password_changed',
    accountType: 'customer',
    category: 'security',
    name: 'Password Changed Successfully',
    description: 'Confirmation sent after a customer updates their password.',
    greeting: 'Dear Client',
    defaultSubject: 'Your PREMIER COLLECTION Password Was Updated',
    defaultHeading: 'Password Changed Successfully',
    defaultBody:
      'The password on your PREMIER COLLECTION account ({{email}}) was changed on {{timestamp}}. If you did not authorise this change, please reset your password immediately and contact support.',
    defaultCtaLabel: 'REVIEW ACCOUNT SECURITY',
    defaultCtaPath: '/customer/settings',
    defaultEnabled: true,
    variables: ['name', 'email', 'timestamp', 'actionUrl'],
    sampleVars: { name: 'Client', email: 'client@example.com', timestamp: 'Today', actionUrl: 'https://premier-collection.vercel.app/customer/settings' },
  },
  {
    key: 'customer_email_changed',
    accountType: 'customer',
    category: 'security',
    name: 'Email Address Changed',
    description: 'Alert sent when a customer account email address is updated.',
    greeting: 'Dear Client',
    defaultSubject: 'Email Address Updated — PREMIER COLLECTION',
    defaultHeading: 'Account Email Changed',
    defaultBody:
      'Your PREMIER COLLECTION account email has been updated to {{email}}. If you did not approve this update, please contact our client concierge immediately.',
    defaultCtaLabel: 'SECURE MY ACCOUNT',
    defaultCtaPath: '/contact',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Client', email: 'updated@example.com', actionUrl: 'https://premier-collection.vercel.app/contact' },
  },
  {
    key: 'customer_security_alert',
    accountType: 'customer',
    category: 'security',
    name: 'Customer Account Security Alert',
    description: 'Important security activity notification for customer accounts.',
    greeting: 'Dear Client',
    defaultSubject: 'Security Alert — PREMIER COLLECTION Account',
    defaultHeading: 'Account Security Notice',
    defaultBody:
      'We noticed notable security activity on your account: {{details}}. If this was not you, please update your password right away.',
    defaultCtaLabel: 'CHECK ACCOUNT ACTIVITY',
    defaultCtaPath: '/customer/settings',
    defaultEnabled: true,
    variables: ['name', 'details', 'actionUrl'],
    sampleVars: { name: 'Client', details: 'New sign-in detected.', actionUrl: 'https://premier-collection.vercel.app/customer/settings' },
  },
  {
    key: 'customer_order_placed',
    accountType: 'customer',
    category: 'orders',
    name: 'Order Placed Successfully',
    description: 'Order confirmation immediately after checkout.',
    greeting: 'Dear Client',
    defaultSubject: 'Order Received: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Thank You for Your Order',
    defaultBody:
      'We have received your order {{orderNumber}} totaling {{totalAmount}}. Items: {{itemsSummary}}. Delivery location: {{deliveryLocation}}. We will notify you as your order progresses.',
    defaultCtaLabel: 'VIEW MY ORDER',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'totalAmount', 'itemsSummary', 'deliveryLocation', 'actionUrl'],
    sampleVars: {
      name: 'Client',
      orderNumber: 'RT-2026-000101',
      totalAmount: 'KES 14,500',
      itemsSummary: 'Royal Tailored Shirt (L, White) x1',
      deliveryLocation: 'Westlands, Nairobi',
      actionUrl: 'https://premier-collection.vercel.app/track-order?order=RT-2026-000101',
    },
    allowPublicTrigger: true,
  },
  {
    key: 'customer_payment_confirmed',
    accountType: 'customer',
    category: 'payments',
    name: 'Order Payment Confirmation',
    description: 'Sent once payment for an order is verified as paid.',
    greeting: 'Dear Client',
    defaultSubject: 'Payment Confirmed: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Payment Confirmed',
    defaultBody:
      'Payment of {{totalAmount}} for order {{orderNumber}} has been confirmed. Our tailoring and dispatch team is preparing your garments.',
    defaultCtaLabel: 'VIEW ORDER RECEIPT',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'totalAmount', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', totalAmount: 'KES 14,500', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_order_processing',
    accountType: 'customer',
    category: 'orders',
    name: 'Order Processing',
    description: 'Sent when an order moves into preparation/processing.',
    greeting: 'Dear Client',
    defaultSubject: 'Your Order {{orderNumber}} Is Being Prepared',
    defaultHeading: 'Order In Preparation',
    defaultBody:
      'Your order {{orderNumber}} is now being inspected, pressed, and packaged with care at the PREMIER COLLECTION boutique.',
    defaultCtaLabel: 'TRACK MY ORDER',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_order_dispatched',
    accountType: 'customer',
    category: 'orders',
    name: 'Order Dispatched',
    description: 'Sent when an order leaves the boutique for delivery.',
    greeting: 'Dear Client',
    defaultSubject: 'Your Order {{orderNumber}} Has Been Dispatched',
    defaultHeading: 'On Its Way to You',
    defaultBody:
      'Your order {{orderNumber}} has been dispatched to {{deliveryLocation}}. Delivery reference: {{deliveryReference}}.',
    defaultCtaLabel: 'TRACK DELIVERY',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'deliveryLocation', 'deliveryReference', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', deliveryLocation: 'Nairobi', deliveryReference: 'COUR-8812', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_order_delivered',
    accountType: 'customer',
    category: 'orders',
    name: 'Order Delivered',
    description: 'Sent once an order is marked delivered.',
    greeting: 'Dear Client',
    defaultSubject: 'Order Delivered: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Delivered With Care',
    defaultBody:
      'Your order {{orderNumber}} has been marked as delivered. We hope you wear every piece with confidence. Thank you for choosing PREMIER COLLECTION.',
    defaultCtaLabel: 'VIEW ORDER DETAILS',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_order_cancelled',
    accountType: 'customer',
    category: 'orders',
    name: 'Order Cancellation',
    description: 'Sent when an order is cancelled.',
    greeting: 'Dear Client',
    defaultSubject: 'Order Cancelled: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Order Cancelled',
    defaultBody:
      'Your order {{orderNumber}} has been cancelled. {{details}} If you have questions or wish to reorder, please contact our team.',
    defaultCtaLabel: 'VIEW ORDER STATUS',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'details', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', details: 'Reserved stock has been released.', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_refund_status',
    accountType: 'customer',
    category: 'payments',
    name: 'Refund Status Update',
    description: 'Sent when an order payment is refunded or under refund review.',
    greeting: 'Dear Client',
    defaultSubject: 'Refund Update: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Refund Status Update',
    defaultBody:
      'The payment status for order {{orderNumber}} ({{totalAmount}}) has been updated to refunded. {{details}}',
    defaultCtaLabel: 'VIEW REFUND DETAILS',
    defaultCtaPath: '/track-order',
    defaultEnabled: true,
    variables: ['name', 'orderNumber', 'totalAmount', 'details', 'actionUrl'],
    sampleVars: { name: 'Client', orderNumber: 'RT-2026-000101', totalAmount: 'KES 14,500', details: 'Please allow 3–5 business days for processing.', actionUrl: 'https://premier-collection.vercel.app/track-order' },
  },
  {
    key: 'customer_account_notification',
    accountType: 'customer',
    category: 'operations',
    name: 'Important Account Notification',
    description: 'General important account message from PREMIER COLLECTION.',
    greeting: 'Dear Client',
    defaultSubject: 'Account Update — PREMIER COLLECTION',
    defaultHeading: 'Important Account Notice',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'OPEN MY ACCOUNT',
    defaultCtaPath: '/customer/dashboard',
    defaultEnabled: true,
    variables: ['name', 'details', 'actionUrl'],
    sampleVars: { name: 'Client', details: 'An update regarding your Premier Collection profile is available.', actionUrl: 'https://premier-collection.vercel.app/customer/dashboard' },
  },

  // ========================
  // B. STAFF EMAILS (12)
  // ========================
  {
    key: 'staff_invitation',
    accountType: 'staff',
    category: 'recruitment',
    name: 'Staff Invitation',
    description: 'Sent with a unique expiring invitation link to prospective staff.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'You Are Invited to Apply — PREMIER COLLECTION',
    defaultHeading: 'Official Staff Invitation',
    defaultBody:
      'You have been invited by the PREMIER COLLECTION administrator to submit an employment application for the {{department}} department. This secure link is single-use and time-limited.',
    defaultCtaLabel: 'ACCEPT STAFF INVITATION',
    defaultCtaPath: '/apply',
    defaultEnabled: true,
    variables: ['name', 'department', 'actionUrl', 'referenceCode'],
    sampleVars: { name: 'Applicant', department: 'Boutique Sales', referenceCode: 'INV-2026-01', actionUrl: 'https://premier-collection.vercel.app/apply' },
  },
  {
    key: 'staff_application_received',
    accountType: 'staff',
    category: 'recruitment',
    name: 'Staff Application Received',
    description: 'Acknowledgment sent after an invited applicant submits their form.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Application Received ({{referenceCode}}) — PREMIER COLLECTION',
    defaultHeading: 'Application Received',
    defaultBody:
      'Thank you for submitting your employment application ({{referenceCode}}) for the {{department}} department. Our administrator will review your details and notify you of the decision.',
    defaultCtaLabel: 'VIEW APPLICATION STATUS',
    defaultCtaPath: '/apply',
    defaultEnabled: true,
    variables: ['name', 'referenceCode', 'department', 'actionUrl'],
    sampleVars: { name: 'Applicant', referenceCode: 'APP-2026-004', department: 'Boutique Sales', actionUrl: 'https://premier-collection.vercel.app/apply' },
    allowPublicTrigger: true,
  },
  {
    key: 'staff_application_approved',
    accountType: 'staff',
    category: 'recruitment',
    name: 'Staff Application Approved',
    description: 'Sent when administrator approves an application with a one-time activation link.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Application Approved — Activate Your PREMIER COLLECTION Staff Account',
    defaultHeading: 'Welcome to the Team',
    defaultBody:
      'Congratulations. Your staff application ({{referenceCode}}) for {{department}} has been approved. Use the secure one-time link below to create your password and activate your Staff Workplace.',
    defaultCtaLabel: 'ACTIVATE STAFF ACCOUNT',
    defaultCtaPath: '/invite',
    defaultEnabled: true,
    variables: ['name', 'referenceCode', 'department', 'actionUrl'],
    sampleVars: { name: 'Staff Member', referenceCode: 'APP-2026-004', department: 'Boutique Sales', actionUrl: 'https://premier-collection.vercel.app/invite' },
  },
  {
    key: 'staff_application_rejected',
    accountType: 'staff',
    category: 'recruitment',
    name: 'Staff Application Rejected',
    description: 'Professional decision email sent if an application is declined.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Application Update ({{referenceCode}}) — PREMIER COLLECTION',
    defaultHeading: 'Application Decision',
    defaultBody:
      'Thank you for your interest in joining PREMIER COLLECTION ({{referenceCode}}). After careful review, we are unable to proceed with your application at this time. {{details}}',
    defaultCtaLabel: 'RETURN TO PREMIER COLLECTION',
    defaultCtaPath: '/',
    defaultEnabled: true,
    variables: ['name', 'referenceCode', 'details', 'actionUrl'],
    sampleVars: { name: 'Applicant', referenceCode: 'APP-2026-004', details: 'We appreciate your time and wish you well.', actionUrl: 'https://premier-collection.vercel.app' },
  },
  {
    key: 'staff_account_activated',
    accountType: 'staff',
    category: 'onboarding',
    name: 'Staff Account Activation Confirmation',
    description: 'Confirms staff workplace activation after onboarding.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Your PREMIER COLLECTION Staff Workplace Is Active',
    defaultHeading: 'Staff Account Activated',
    defaultBody:
      'Your PREMIER COLLECTION Staff Workplace account for the {{department}} department is now active. Sign in via the central portal to access your assigned tools and responsibilities.',
    defaultCtaLabel: 'OPEN STAFF WORKPLACE',
    defaultCtaPath: '/staff/dashboard',
    defaultEnabled: true,
    variables: ['name', 'department', 'actionUrl'],
    sampleVars: { name: 'Staff Member', department: 'Operations', actionUrl: 'https://premier-collection.vercel.app/staff/dashboard' },
  },
  {
    key: 'staff_email_verification',
    accountType: 'staff',
    category: 'verification',
    name: 'Staff Email Verification',
    description: 'Verification email for newly activated staff accounts.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Verify Your Staff Email — PREMIER COLLECTION',
    defaultHeading: 'Verify Your Email Address',
    defaultBody:
      'Please verify your staff email address ({{email}}) to unlock full access to your PREMIER COLLECTION Staff Workplace.',
    defaultCtaLabel: 'VERIFY MY EMAIL ADDRESS',
    defaultCtaPath: '/verify-email',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Staff Member', email: 'staff@royalthreads.com', actionUrl: 'https://premier-collection.vercel.app/verify-email' },
  },
  {
    key: 'staff_password_reset',
    accountType: 'staff',
    category: 'recovery',
    name: 'Staff Password Reset',
    description: 'Secure password recovery link for staff accounts.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Reset Your Staff Password — PREMIER COLLECTION',
    defaultHeading: 'Staff Password Recovery',
    defaultBody:
      'We received a password reset request for your staff account ({{email}}). Follow the secure link below to establish a new password.',
    defaultCtaLabel: 'RESET MY PASSWORD',
    defaultCtaPath: '/forgot-password',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'Staff Member', email: 'staff@royalthreads.com', actionUrl: 'https://premier-collection.vercel.app/reset-password' },
  },
  {
    key: 'staff_password_changed',
    accountType: 'staff',
    category: 'security',
    name: 'Staff Password Changed',
    description: 'Confirmation after a staff member updates their password.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Your Staff Password Was Changed — PREMIER COLLECTION',
    defaultHeading: 'Password Updated',
    defaultBody:
      'Your PREMIER COLLECTION staff account password was updated on {{timestamp}}. If you did not perform this action, contact the administrator immediately.',
    defaultCtaLabel: 'OPEN STAFF WORKPLACE',
    defaultCtaPath: '/staff/settings',
    defaultEnabled: true,
    variables: ['name', 'timestamp', 'actionUrl'],
    sampleVars: { name: 'Staff Member', timestamp: 'Today', actionUrl: 'https://premier-collection.vercel.app/staff/settings' },
  },
  {
    key: 'staff_security_alert',
    accountType: 'staff',
    category: 'security',
    name: 'Staff Security Alert',
    description: 'Security activity warning for authorised staff accounts.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Security Alert — PREMIER COLLECTION Staff Account',
    defaultHeading: 'Account Security Notice',
    defaultBody: '{{details}} Please report any unexpected activity to the administrator immediately.',
    defaultCtaLabel: 'REVIEW SECURITY',
    defaultCtaPath: '/staff/settings',
    defaultEnabled: true,
    variables: ['name', 'details', 'actionUrl'],
    sampleVars: { name: 'Staff Member', details: 'Role permissions were modified.', actionUrl: 'https://premier-collection.vercel.app/staff/settings' },
  },
  {
    key: 'staff_account_deactivated',
    accountType: 'staff',
    category: 'security',
    name: 'Staff Account Deactivation Notification',
    description: 'Sent when an administrator revokes or deactivates a staff account.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'Staff Access Deactivated — PREMIER COLLECTION',
    defaultHeading: 'Workplace Access Updated',
    defaultBody:
      'Your PREMIER COLLECTION Staff Workplace access has been deactivated by the administrator. {{details}} All historical boutique sales and operational records remain preserved.',
    defaultCtaLabel: 'CONTACT ADMINISTRATOR',
    defaultCtaPath: '/contact',
    defaultEnabled: true,
    variables: ['name', 'details', 'actionUrl'],
    sampleVars: { name: 'Staff Member', details: 'Reason: End of contract.', actionUrl: 'https://premier-collection.vercel.app/contact' },
  },
  {
    key: 'staff_workplace_announcement',
    accountType: 'staff',
    category: 'operations',
    name: 'Workplace Announcement',
    description: 'Internal announcement sent to authorised staff.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'PREMIER COLLECTION Team Announcement',
    defaultHeading: 'Workplace Announcement',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'OPEN STAFF WORKPLACE',
    defaultCtaPath: '/staff/notifications',
    defaultEnabled: true,
    variables: ['name', 'details', 'actionUrl'],
    sampleVars: { name: 'Staff Member', details: 'Please review the updated boutique opening hours.', actionUrl: 'https://premier-collection.vercel.app/staff/notifications' },
  },
  {
    key: 'staff_assignment_notice',
    accountType: 'staff',
    category: 'operations',
    name: 'Assigned Responsibility Notification',
    description: 'Sent when an online order or operational task is assigned to a staff member.',
    greeting: 'Dear Staff Member',
    defaultSubject: 'New Assignment ({{referenceCode}}) — PREMIER COLLECTION',
    defaultHeading: 'Responsibility Assigned',
    defaultBody:
      'You have been assigned to {{referenceCode}}. {{details}} Please sign in to your Staff Workplace to take action.',
    defaultCtaLabel: 'VIEW ASSIGNED WORK',
    defaultCtaPath: '/staff/orders',
    defaultEnabled: true,
    variables: ['name', 'referenceCode', 'details', 'actionUrl'],
    sampleVars: { name: 'Staff Member', referenceCode: 'RT-2026-000101', details: 'Order ready for packing and dispatch.', actionUrl: 'https://premier-collection.vercel.app/staff/orders' },
  },

  // ========================
  // C. ADMINISTRATOR EMAILS (16)
  // ========================
  {
    key: 'admin_account_verification',
    accountType: 'admin',
    category: 'verification',
    name: 'Administrator Account Verification',
    description: 'Email verification notice for the exclusive Super Administrator.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Verify Administrator Email — PREMIER COLLECTION',
    defaultHeading: 'Administrator Email Verification',
    defaultBody:
      'Please verify your authorised administrator email address ({{email}}) to enable full Control Centre access.',
    defaultCtaLabel: 'VERIFY ADMINISTRATOR EMAIL',
    defaultCtaPath: '/verify-email',
    defaultEnabled: true,
    variables: ['email', 'actionUrl'],
    sampleVars: { email: 'esthernjokimbugua052@gmail.com', actionUrl: 'https://premier-collection.vercel.app/verify-email' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_account_activated',
    accountType: 'admin',
    category: 'onboarding',
    name: 'Administrator Account Activation',
    description: 'Confirms activation of the Super Administrator Control Centre profile.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Administrator Control Centre Activated — PREMIER COLLECTION',
    defaultHeading: 'Super Administrator Ready',
    defaultBody:
      'Your exclusive PREMIER COLLECTION Administrator Control Centre account ({{email}}) is active and protected by server-side verification and Firestore security rules.',
    defaultCtaLabel: 'OPEN CONTROL CENTRE',
    defaultCtaPath: '/control-centre',
    defaultEnabled: true,
    variables: ['email', 'actionUrl'],
    sampleVars: { email: 'esthernjokimbugua052@gmail.com', actionUrl: 'https://premier-collection.vercel.app/control-centre' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_password_reset',
    accountType: 'admin',
    category: 'recovery',
    name: 'Administrator Password Reset',
    description: 'High-priority password recovery notice for the official administrator.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Administrator Password Reset — PREMIER COLLECTION',
    defaultHeading: 'Administrator Recovery Link',
    defaultBody:
      'A password reset request was initiated for the official PREMIER COLLECTION administrator account ({{email}}). Use the secure link below to establish a new password. If unrecognised, review Security & Audit immediately.',
    defaultCtaLabel: 'RESET MY PASSWORD',
    defaultCtaPath: '/forgot-password',
    defaultEnabled: true,
    variables: ['email', 'actionUrl'],
    sampleVars: { email: 'esthernjokimbugua052@gmail.com', actionUrl: 'https://premier-collection.vercel.app/reset-password' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_password_changed',
    accountType: 'admin',
    category: 'security',
    name: 'Administrator Password Changed',
    description: 'Immediate security alert confirming administrator password update.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Security Notice: Administrator Password Updated',
    defaultHeading: 'Password Changed Successfully',
    defaultBody:
      'The password on your PREMIER COLLECTION administrator account was updated on {{timestamp}}. If you did not perform this change, secure the account immediately.',
    defaultCtaLabel: 'OPEN SECURITY & AUDIT',
    defaultCtaPath: '/admin/security',
    defaultEnabled: true,
    variables: ['timestamp', 'actionUrl'],
    sampleVars: { timestamp: 'Today', actionUrl: 'https://premier-collection.vercel.app/admin/security' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_new_customer_alert',
    accountType: 'admin',
    category: 'onboarding',
    name: 'New Customer Registration Alert',
    description: 'Alerts administrator when a new customer creates an account.',
    greeting: 'Dear Administrator',
    defaultSubject: 'New Customer Registered — PREMIER COLLECTION',
    defaultHeading: 'New Client Account',
    defaultBody:
      'A new customer account has been registered: {{name}} ({{email}}). View customer records inside the Control Centre.',
    defaultCtaLabel: 'VIEW CUSTOMERS',
    defaultCtaPath: '/admin/customers',
    defaultEnabled: true,
    variables: ['name', 'email', 'actionUrl'],
    sampleVars: { name: 'John Mwangi', email: 'john@example.com', actionUrl: 'https://premier-collection.vercel.app/admin/customers' },
    allowPublicTrigger: true,
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_new_staff_application',
    accountType: 'admin',
    category: 'recruitment',
    name: 'New Staff Application Alert',
    description: 'Alerts administrator immediately when an invited applicant applies.',
    greeting: 'Dear Administrator',
    defaultSubject: 'New Staff Application ({{referenceCode}}) — PREMIER COLLECTION',
    defaultHeading: 'Staff Application Pending Review',
    defaultBody:
      'Applicant {{name}} submitted an employment application ({{referenceCode}}) for the {{department}} department. Please review and approve or reject in Staff Management.',
    defaultCtaLabel: 'REVIEW APPLICATION',
    defaultCtaPath: '/admin/staff',
    defaultEnabled: true,
    variables: ['name', 'referenceCode', 'department', 'actionUrl'],
    sampleVars: { name: 'Grace Wanjiku', referenceCode: 'APP-2026-004', department: 'Boutique Sales', actionUrl: 'https://premier-collection.vercel.app/admin/staff' },
    allowPublicTrigger: true,
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_staff_invitation_activity',
    accountType: 'admin',
    category: 'recruitment',
    name: 'Staff Invitation Activity Alert',
    description: 'Logs creation, revocation, or activation of staff invitation links.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Staff Invitation Activity — PREMIER COLLECTION',
    defaultHeading: 'Recruitment Activity Update',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'VIEW STAFF & INVITES',
    defaultCtaPath: '/admin/staff',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Invitation link INV-2026-02 was activated by an approved staff member.', actionUrl: 'https://premier-collection.vercel.app/admin/staff' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_new_order_alert',
    accountType: 'admin',
    category: 'orders',
    name: 'New Online Order Alert',
    description: 'Alerts administrator when a customer places a new online order.',
    greeting: 'Dear Administrator',
    defaultSubject: 'New Online Order: {{orderNumber}} ({{totalAmount}})',
    defaultHeading: 'New Boutique Order',
    defaultBody:
      'Order {{orderNumber}} was placed by {{name}} totaling {{totalAmount}}. Items: {{itemsSummary}}. Delivery: {{deliveryLocation}}.',
    defaultCtaLabel: 'MANAGE ORDER',
    defaultCtaPath: '/admin/orders',
    defaultEnabled: true,
    variables: ['orderNumber', 'name', 'totalAmount', 'itemsSummary', 'deliveryLocation', 'actionUrl'],
    sampleVars: {
      orderNumber: 'RT-2026-000101',
      name: 'Client',
      totalAmount: 'KES 14,500',
      itemsSummary: 'Royal Suit x1',
      deliveryLocation: 'Westlands, Nairobi',
      actionUrl: 'https://premier-collection.vercel.app/admin/orders',
    },
    allowPublicTrigger: true,
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_payment_notification',
    accountType: 'admin',
    category: 'payments',
    name: 'Important Payment Notification',
    description: 'Alerts administrator of major payment confirmations or refunds.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Payment Alert: {{orderNumber}} — PREMIER COLLECTION',
    defaultHeading: 'Payment Status Update',
    defaultBody: '{{details}} Total amount: {{totalAmount}}.',
    defaultCtaLabel: 'VIEW PAYMENT SUMMARY',
    defaultCtaPath: '/admin/finance',
    defaultEnabled: true,
    variables: ['orderNumber', 'totalAmount', 'details', 'actionUrl'],
    sampleVars: { orderNumber: 'RT-2026-000101', totalAmount: 'KES 14,500', details: 'Payment marked paid.', actionUrl: 'https://premier-collection.vercel.app/admin/finance' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_mpesa_verification_alert',
    accountType: 'admin',
    category: 'payments',
    name: 'M-Pesa Verification Alert',
    description: 'Alerts administrator when a walk-in M-Pesa sale requires verification.',
    greeting: 'Dear Administrator',
    defaultSubject: 'M-Pesa Verification Required ({{referenceCode}}) — PREMIER COLLECTION',
    defaultHeading: 'Pending M-Pesa Check',
    defaultBody:
      'A walk-in sale ({{referenceCode}}) totaling {{totalAmount}} was submitted with M-Pesa confirmation and awaits administrator verification.',
    defaultCtaLabel: 'VERIFY M-PESA PAYMENT',
    defaultCtaPath: '/admin/walk-in-sales',
    defaultEnabled: true,
    variables: ['referenceCode', 'totalAmount', 'details', 'actionUrl'],
    sampleVars: { referenceCode: 'POS-2026-000019', totalAmount: 'KES 8,500', details: 'Recorded by boutique staff.', actionUrl: 'https://premier-collection.vercel.app/admin/walk-in-sales' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_stock_alert',
    accountType: 'admin',
    category: 'inventory',
    name: 'Low Stock Alert',
    description: 'Alerts administrator when product or variant stock hits reorder threshold.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Low Stock Alert — PREMIER COLLECTION Inventory',
    defaultHeading: 'Inventory Running Low',
    defaultBody: '{{details}} Please review restocking requirements with your suppliers.',
    defaultCtaLabel: 'REVIEW LOW STOCK',
    defaultCtaPath: '/admin/stock',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Oxford Shirt (M, White) has only 2 units remaining.', actionUrl: 'https://premier-collection.vercel.app/admin/stock' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_inventory_change_alert',
    accountType: 'admin',
    category: 'inventory',
    name: 'Important Inventory Change Alert',
    description: 'Notifies administrator of significant stock adjustments, damage, or losses.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Inventory Adjustment Notice — PREMIER COLLECTION',
    defaultHeading: 'Inventory Movement Logged',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'VIEW INVENTORY',
    defaultCtaPath: '/admin/inventory',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Stock adjustment recorded by Operations staff.', actionUrl: 'https://premier-collection.vercel.app/admin/inventory' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_security_alert',
    accountType: 'admin',
    category: 'security',
    name: 'Administrator Security Alert',
    description: 'Unauthorised access attempts or critical role/security events.',
    greeting: 'Dear Administrator',
    defaultSubject: 'CRITICAL Security Alert — PREMIER COLLECTION',
    defaultHeading: 'Security Event Detected',
    defaultBody: '{{details}} Review the Security & Audit panel immediately.',
    defaultCtaLabel: 'OPEN SECURITY & AUDIT',
    defaultCtaPath: '/admin/security',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'An unauthorised account attempted to access /control-centre.', actionUrl: 'https://premier-collection.vercel.app/admin/security' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_failed_email_alert',
    accountType: 'admin',
    category: 'system',
    name: 'Failed Email Delivery Alert',
    description: 'Alerts administrator when critical email deliveries fail or bounce.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Email Delivery Failure Alert — PREMIER COLLECTION',
    defaultHeading: 'Failed Email Attempt',
    defaultBody: '{{details}} Visit Email Management to inspect the error and retry if eligible.',
    defaultCtaLabel: 'OPEN EMAIL MANAGEMENT',
    defaultCtaPath: '/admin/email',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Order confirmation failed to reach client@example.com.', actionUrl: 'https://premier-collection.vercel.app/admin/email' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_critical_error_alert',
    accountType: 'admin',
    category: 'system',
    name: 'Critical Application Error Alert',
    description: 'Alerts administrator of critical backend or integration failures.',
    greeting: 'Dear Administrator',
    defaultSubject: 'Critical System Error — PREMIER COLLECTION',
    defaultHeading: 'Critical Error Reported',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'OPEN CONTROL CENTRE',
    defaultCtaPath: '/control-centre',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Provider webhook verification returned an error.', actionUrl: 'https://premier-collection.vercel.app/control-centre' },
    adminOnlyRecipient: true,
  },
  {
    key: 'admin_system_activity_report',
    accountType: 'admin',
    category: 'system',
    name: 'System Activity Summary Report',
    description: 'Scheduled or on-demand business & operational activity summary.',
    greeting: 'Dear Administrator',
    defaultSubject: 'System Activity Report — PREMIER COLLECTION',
    defaultHeading: 'Boutique Activity Summary',
    defaultBody: '{{details}}',
    defaultCtaLabel: 'VIEW REPORTS',
    defaultCtaPath: '/admin/reports',
    defaultEnabled: true,
    variables: ['details', 'actionUrl'],
    sampleVars: { details: 'Daily summary of online orders, walk-in sales, and pending tasks.', actionUrl: 'https://premier-collection.vercel.app/admin/reports' },
    adminOnlyRecipient: true,
  },
];

export const EMAIL_TEMPLATE_MAP: Record<string, EmailTemplateDefinition> = Object.fromEntries(
  EMAIL_TEMPLATES.map((t) => [t.key, t])
);

export function getEmailTemplate(key: string): EmailTemplateDefinition | undefined {
  return EMAIL_TEMPLATE_MAP[key];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function interpolateTemplate(
  template: string,
  variables: Record<string, string | undefined>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return typeof val === 'string' && val.trim() ? val.trim() : '';
  });
}

function sanitizeSafeUrl(raw: string | undefined, fallbackOrigin: string): string {
  if (!raw || !raw.trim()) return fallbackOrigin;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    return `${fallbackOrigin.replace(/\/+$/, '')}${trimmed}`;
  }
  return fallbackOrigin;
}

export function renderRoyalThreadsEmail(input: {
  template: EmailTemplateDefinition;
  override?: Partial<EmailTemplateOverride> | null;
  branding?: Partial<EmailBrandingSettings> | null;
  variables?: Record<string, string | undefined>;
  appOrigin?: string;
}): { subject: string; html: string; text: string } {
  const { template, override, branding } = input;
  const origin = (input.appOrigin || 'https://premier-collection.vercel.app').replace(/\/+$/, '');

  const brandName = branding?.brandName?.trim() || DEFAULT_EMAIL_BRANDING.brandName;
  const slogan = branding?.slogan?.trim() || DEFAULT_EMAIL_BRANDING.slogan;
  const accent =
    branding?.accentColor && /^#[0-9A-Fa-f]{6}$/.test(branding.accentColor.trim())
      ? branding.accentColor.trim()
      : DEFAULT_EMAIL_BRANDING.accentColor;
  const footerNote =
    override?.footerNote?.trim() ||
    branding?.footerNote?.trim() ||
    DEFAULT_EMAIL_BRANDING.footerNote;

  const vars: Record<string, string | undefined> = {
    ...input.variables,
    actionUrl: sanitizeSafeUrl(
      input.variables?.actionUrl || template.defaultCtaPath,
      origin
    ),
  };

  const subject = interpolateTemplate(
    override?.subject?.trim() || template.defaultSubject,
    vars
  ).slice(0, 200);
  const heading = interpolateTemplate(
    override?.heading?.trim() || template.defaultHeading,
    vars
  ).slice(0, 140);
  const body = interpolateTemplate(
    override?.body?.trim() || template.defaultBody,
    vars
  ).slice(0, 2500);
  const ctaLabel = (override?.ctaLabel?.trim() || template.defaultCtaLabel).slice(0, 60);
  const ctaUrl = sanitizeSafeUrl(vars.actionUrl, origin);

  const greetingLine =
    template.accountType === 'customer' && vars.name
      ? `${template.greeting}, ${vars.name}`
      : template.greeting;

  const safeBrand = escapeHtml(brandName);
  const safeSlogan = escapeHtml(slogan);
  const safeCategory = escapeHtml(EMAIL_CATEGORY_LABELS[template.category]);
  const safeHeading = escapeHtml(heading);
  const safeGreeting = escapeHtml(greetingLine);
  const safeBodyHtml = escapeHtml(body).replace(/\n/g, '<br/>');
  const safeCta = escapeHtml(ctaLabel);
  const safeCtaUrl = escapeHtml(ctaUrl);
  const safeFooter = escapeHtml(footerNote);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#080808;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#080808;padding:36px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#121212;border:1px solid ${accent};border-radius:14px;overflow:hidden;">
            <tr>
              <td style="background-color:#080808;padding:30px 32px;text-align:center;border-bottom:1px solid ${accent};">
                ${
                  OFFICIAL_LOGO_URL
                    ? `<img src="${escapeHtml(
                        /^https?:\/\//i.test(OFFICIAL_LOGO_URL)
                          ? OFFICIAL_LOGO_URL
                          : `${OFFICIAL_PRODUCTION_URL}${OFFICIAL_LOGO_URL}`
                      )}" alt="${safeBrand}" style="height:44px;width:auto;margin:0 auto 12px;display:block;border:0;" />`
                    : ''
                }
                <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:6px;color:#FFFFFF;font-weight:normal;">
                  ${safeBrand}
                </p>
                <p style="margin:8px 0 0;font-size:10px;letter-spacing:3.5px;text-transform:uppercase;color:${accent};">
                  Men&rsquo;s Fashion Store &middot; ${safeCategory}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px 28px;background-color:#121212;">
                <p style="margin:0 0 14px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${accent};">
                  ${safeGreeting},
                </p>
                <h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;font-weight:normal;color:#FFFFFF;">
                  ${safeHeading}
                </h1>
                <p style="margin:0 0 26px;font-size:14px;line-height:1.75;color:#D6D6D6;">
                  ${safeBodyHtml}
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0;">
                  <tr>
                    <td align="center" bgcolor="${accent}" style="border-radius:8px;">
                      <a href="${safeCtaUrl}" style="display:inline-block;padding:14px 30px;font-size:12px;font-weight:bold;letter-spacing:1.8px;text-transform:uppercase;color:#080808;text-decoration:none;border-radius:8px;">
                        ${safeCta}
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:11px;line-height:1.5;word-break:break-all;color:#9A9A9A;">
                  Direct link: <a href="${safeCtaUrl}" style="color:${accent};text-decoration:underline;">${safeCtaUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#080808;padding:24px 32px;text-align:center;border-top:1px solid #262626;">
                <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:15px;color:${accent};">
                  ${safeSlogan}
                </p>
                <p style="margin:10px 0 0;font-size:11px;line-height:1.55;color:#7D7D7D;">
                  ${safeFooter}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    brandName,
    `${greetingLine},`,
    '',
    heading,
    '',
    body,
    '',
    `${ctaLabel}: ${ctaUrl}`,
    '',
    slogan,
    footerNote,
  ].join('\n');

  return { subject, html, text };
}
