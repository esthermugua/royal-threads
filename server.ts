import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Capture raw body for optional webhook HMAC signature verification
app.use(
  express.json({
    limit: '256kb',
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  return digits;
}

function buildStatusMessage(payload: {
  orderNumber: string;
  customerName?: string;
  itemsSummary?: string;
  totalAmount?: number;
  currency?: string;
  deliveryLocation?: string;
  status: string;
}): string {
  const statusLabelMap: Record<string, string> = {
    received: 'Received',
    confirmed: 'Confirmed',
    processing: 'Processing',
    ready_for_delivery: 'Ready for Delivery',
    dispatched: 'Dispatched',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  const label = statusLabelMap[payload.status] || payload.status;
  const currency = (payload.currency || 'KES').toUpperCase();
  const totalStr =
    typeof payload.totalAmount === 'number'
      ? `${currency} ${payload.totalAmount.toLocaleString('en-KE')}`
      : '';

  if (payload.status === 'received') {
    return [
      'ROYAL THREADS',
      '',
      `Dear ${payload.customerName || 'Customer'},`,
      '',
      'Thank you for shopping with ROYAL THREADS!',
      'Your order has been successfully received.',
      '',
      'ORDER DETAILS',
      `Order number: ${payload.orderNumber}`,
      payload.itemsSummary ? `Items: ${payload.itemsSummary}` : '',
      totalStr ? `Total: ${totalStr}` : '',
      payload.deliveryLocation ? `Delivery location: ${payload.deliveryLocation}` : '',
      `Order status: ${label}.`,
      '',
      'Our team will review your order and keep you updated.',
      '',
      'Thank you for choosing ROYAL THREADS.',
      'Wear Confidence. Wear Royalty.',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  return [
    'ROYAL THREADS — ORDER UPDATE',
    '',
    `Dear ${payload.customerName || 'Customer'},`,
    `Your order ${payload.orderNumber} status has been updated to: ${label}.`,
    totalStr ? `Order total: ${totalStr}` : '',
    payload.deliveryLocation ? `Delivery location: ${payload.deliveryLocation}` : '',
    '',
    'Thank you for choosing ROYAL THREADS.',
    'Wear Confidence. Wear Royalty.',
  ]
    .filter(Boolean)
    .join('\n');
}

// Health & honest configuration status (never leaks credentials)
app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
  const configured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  res.json({
    configured,
    webhookConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
  });
});

// Send order notification via Meta WhatsApp Business Cloud API
app.post('/api/whatsapp/notify', async (req: Request, res: Response) => {
  const body = req.body as {
    orderNumber?: unknown;
    customerPhone?: unknown;
    customerName?: unknown;
    itemsSummary?: unknown;
    totalAmount?: unknown;
    currency?: unknown;
    deliveryLocation?: unknown;
    status?: unknown;
  };

  if (
    typeof body.orderNumber !== 'string' ||
    typeof body.customerPhone !== 'string' ||
    typeof body.status !== 'string'
  ) {
    res.status(400).json({
      status: 'failed',
      error: 'Missing required notification fields (orderNumber, customerPhone, status).',
    });
    return;
  }

  const allowedStatuses = new Set([
    'received',
    'confirmed',
    'processing',
    'ready_for_delivery',
    'dispatched',
    'delivered',
    'cancelled',
  ]);
  if (!allowedStatuses.has(body.status)) {
    res.status(400).json({ status: 'failed', error: 'Invalid order status.' });
    return;
  }

  const toPhone = normalizeWhatsAppPhone(body.customerPhone);
  if (toPhone.length < 9 || toPhone.length > 15) {
    res.status(400).json({
      status: 'failed',
      error: 'Invalid WhatsApp phone number format.',
    });
    return;
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    res.status(200).json({
      status: 'not_configured',
      error:
        'WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
    });
    return;
  }

  const text = buildStatusMessage({
    orderNumber: body.orderNumber.slice(0, 64),
    customerName:
      typeof body.customerName === 'string' ? body.customerName.slice(0, 120) : undefined,
    itemsSummary:
      typeof body.itemsSummary === 'string' ? body.itemsSummary.slice(0, 500) : undefined,
    totalAmount:
      typeof body.totalAmount === 'number' && Number.isFinite(body.totalAmount)
        ? body.totalAmount
        : undefined,
    currency:
      typeof body.currency === 'string' ? body.currency.slice(0, 3) : 'KES',
    deliveryLocation:
      typeof body.deliveryLocation === 'string'
        ? body.deliveryLocation.slice(0, 200)
        : undefined,
    status: body.status,
  });

  try {
    const graphRes = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'text',
          text: { body: text },
        }),
      }
    );

    const json = (await graphRes.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };

    if (!graphRes.ok) {
      res.status(200).json({
        status: 'failed',
        error: json.error?.message || `WhatsApp provider returned HTTP ${graphRes.status}.`,
      });
      return;
    }

    res.json({
      status: 'sent',
      providerMessageId: json.messages?.[0]?.id || '',
    });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error: err instanceof Error ? err.message : 'Network error calling WhatsApp API.',
    });
  }
});

// Meta WhatsApp Webhook Verification (GET)
app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
  const mode = String(req.query['hub.mode'] || '');
  const verifyToken = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || '';

  if (mode === 'subscribe' && expected && verifyToken === expected) {
    res.status(200).send(challenge);
    return;
  }
  res.sendStatus(403);
});

// Meta WhatsApp Webhook Delivery Events (POST)
app.post(
  '/api/whatsapp/webhook',
  (req: Request & { rawBody?: Buffer }, res: Response) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (appSecret) {
      const signature = String(req.headers['x-hub-signature-256'] || '');
      const raw = req.rawBody || Buffer.from('');
      const expected =
        'sha256=' +
        crypto.createHmac('sha256', appSecret).update(raw).digest('hex');

      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.sendStatus(401);
        return;
      }
    }
    res.sendStatus(200);
  }
);

// Staff Recruitment Notification Status (honest configuration check)
app.get('/api/staff-recruitment/status', (_req: Request, res: Response) => {
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  res.json({
    whatsappConfigured,
  });
});

// Dispatch optional WhatsApp notification for recruitment lifecycle events
app.post('/api/staff-recruitment/notify', async (req: Request, res: Response) => {
  const body = req.body as {
    event?: unknown;
    recipientPhone?: unknown;
    recipientName?: unknown;
    referenceCode?: unknown;
    department?: unknown;
    message?: unknown;
  };

  const allowedEvents = new Set([
    'application_submitted',
    'application_approved',
    'application_rejected',
    'staff_deactivated',
  ]);
  if (typeof body.event !== 'string' || !allowedEvents.has(body.event)) {
    res.status(400).json({ status: 'failed', error: 'Invalid recruitment event type.' });
    return;
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    res.status(200).json({
      status: 'not_configured',
      error: 'Automated messaging credentials are not configured on the server.',
    });
    return;
  }

  const targetRaw =
    typeof body.recipientPhone === 'string' && body.recipientPhone.trim()
      ? body.recipientPhone
      : process.env.ADMIN_ALERT_PHONE || '';
  const toPhone = normalizeWhatsAppPhone(targetRaw);
  if (toPhone.length < 9 || toPhone.length > 15) {
    res.status(200).json({
      status: 'not_configured',
      error: 'No valid recipient phone number provided for alert.',
    });
    return;
  }

  const name =
    typeof body.recipientName === 'string' ? body.recipientName.slice(0, 120) : 'Applicant';
  const ref =
    typeof body.referenceCode === 'string' ? body.referenceCode.slice(0, 40) : '';
  const dept =
    typeof body.department === 'string' ? body.department.slice(0, 80) : 'Boutique';
  const customMsg =
    typeof body.message === 'string' ? body.message.slice(0, 600) : '';

  const textMap: Record<string, string> = {
    application_submitted: `ROYAL THREADS ADMIN ALERT\nNew staff application ${ref} received from ${name} for ${dept}. Please review it in the Administrator Workplace.`,
    application_approved:
      customMsg ||
      `ROYAL THREADS\nHello ${name}, your staff application (${ref}) for ${dept} has been approved. Check your email or contact the administrator for your activation link.`,
    application_rejected:
      customMsg ||
      `ROYAL THREADS\nHello ${name}, thank you for applying (${ref}). At this time we are unable to proceed with your application.`,
    staff_deactivated: `ROYAL THREADS\nHello ${name}, your staff workspace access has been deactivated by the administrator. Historical business records remain preserved.`,
  };

  try {
    const graphRes = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toPhone,
          type: 'text',
          text: { body: textMap[body.event] },
        }),
      }
    );

    if (!graphRes.ok) {
      res.status(200).json({
        status: 'failed',
        error: `WhatsApp provider returned HTTP ${graphRes.status}.`,
      });
      return;
    }
    res.json({ status: 'sent' });
  } catch (err) {
    res.status(200).json({
      status: 'failed',
      error: err instanceof Error ? err.message : 'Network error sending alert.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Royal Threads server running on port ${PORT}`);
  });
}

void startServer();
