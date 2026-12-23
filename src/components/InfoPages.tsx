import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Mail, MapPin, Phone } from 'lucide-react';
import { DEPARTMENTS } from '../lib/assets';
import { submitContactInquiry } from '../lib/storeService';
import {
  buildWhatsAppChatUrl,
  DEFAULT_WHATSAPP_SUPPORT_MESSAGE,
  formatWhatsAppDisplay,
  isValidEmailFormat,
  resolveSupportWhatsAppNumber,
} from '../lib/validation';
import { WhatsAppIcon } from './WhatsAppSupport';
import type { PageRoute, StoreSettings } from '../types/store';

export function CategoriesPage({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  return (
    <main className="bg-[#101010] text-white py-20 lg:py-24">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
        <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D8B66D] mb-3">
          Departments
        </p>
        <h1 className="font-editorial text-[42px] sm:text-[56px] font-medium mb-12">
          All Categories
        </h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept.slug}
              type="button"
              onClick={() => onNavigate({ page: 'shop', category: dept.slug })}
              className="group relative rounded-[20px] border border-white/10 bg-[#141414] hover:border-[#D8B66D]/60 transition-all duration-300 hover:-translate-y-0.5 overflow-hidden text-left min-h-[280px] flex flex-col justify-end p-8"
            >
              {dept.imageUrl && (
                <>
                  <img
                    src={dept.imageUrl}
                    alt={dept.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-top opacity-65 group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/95 via-[#080808]/50 to-transparent" />
                </>
              )}
              <div className="relative z-10">
                <h2 className="font-editorial text-3xl text-white group-hover:text-[#D8B66D] transition-colors">
                  {dept.title}
                </h2>
                <p className="mt-2 text-xs text-[#C8C8C8]">{dept.subtitle}</p>
                <span className="mt-4 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#D8B66D]">
                  <span>Browse</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  return (
    <main className="bg-[#F6F5F2] text-[#101010]">
      <section className="bg-[#080808] text-white py-20 lg:py-28">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <p className="text-[11px] font-medium tracking-[0.26em] uppercase text-[#D8B66D] mb-4">
            Men&apos;s Fashion Store
          </p>
          <h1 className="font-editorial text-[44px] sm:text-[60px] font-medium leading-tight">
            About Premier Collection
          </h1>
          <p className="mt-6 text-base text-[#CCCCCC] leading-relaxed">
            Style. Quality. Confidence. Premier Collection is a complete men&apos;s
            fashion store bringing everyday essentials, footwear, accessories, and
            formal wear together in one dependable online store.
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-20 space-y-10 text-[15px] text-[#444444] leading-relaxed">
        <p>
          From t-shirts, polo shirts, casual and formal shirts, jeans, trousers,
          hoodies, sweaters, jackets, and coats to sneakers, formal and casual
          shoes, sandals, watches, belts, wallets, bags, caps, socks, and
          underwear, every department at Premier Collection is organized to help
          men dress well for work, weekends, and special occasions.
        </p>
        <p>
          Our storefront displays verified published inventory, real pricing, and
          genuine approved customer feedback. If you need sizing guidance or order
          assistance, our customer support team is ready to help through our Contact
          Us page or official WhatsApp support.
        </p>
        <div className="pt-4">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'shop', filter: 'all' })}
            className="px-8 py-4 rounded-full bg-[#101010] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#D8B66D] hover:text-[#080808] transition-colors"
          >
            Explore the Catalogue
          </button>
        </div>
      </section>
    </main>
  );
}

export function ContactPage({ settings }: { settings: StoreSettings | null }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (name.trim().length < 2) return setErrorMsg('Please enter your name.');
    if (!isValidEmailFormat(email)) return setErrorMsg('Please enter a valid email address.');
    if (subject.trim().length < 2) return setErrorMsg('Please enter a subject.');
    if (message.trim().length < 10) return setErrorMsg('Please enter a message of at least 10 characters.');

    setStatus('sending');
    try {
      await submitContactInquiry({ name, email, subject, message });
      setStatus('sent');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch {
      setStatus('error');
      setErrorMsg('Unable to submit your inquiry right now. Please try again.');
    }
  };

  return (
    <main className="bg-[#F6F5F2] text-[#101010]">
      <section className="bg-[#080808] text-white py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D8B66D] mb-3">
            Client Service
          </p>
          <h1 className="font-editorial text-[42px] sm:text-[54px] font-medium">
            Contact Us
          </h1>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-6 lg:px-12 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-6">
          <h2 className="font-editorial text-3xl text-[#101010]">
            Direct Store Assistance
          </h2>
          <p className="text-sm text-[#555555] leading-relaxed">
            Reach out with questions about clothing, footwear, accessories, sizing, orders, or general
            inquiries. Messages are delivered directly to our support inbox.
          </p>
          <div className="space-y-4 pt-2 text-sm text-[#333333]">
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[#9E7D38]" />
              <span>{settings?.supportEmail || 'concierge@royalthreads.com'}</span>
            </div>
            {settings?.supportPhone && (
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[#9E7D38]" />
                <span>{settings.supportPhone}</span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-[#9E7D38]" />
              <span>Online Men&apos;s Fashion Store</span>
            </div>
          </div>

          {(() => {
            const waNumber = resolveSupportWhatsAppNumber(settings?.whatsappNumber);
            const waDisplay = formatWhatsAppDisplay(waNumber);
            return (
              <div className="rounded-[22px] bg-white border border-[#25D366]/35 p-6 shadow-[0_10px_28px_rgba(37,211,102,0.08)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366] text-white shrink-0">
                      <WhatsAppIcon className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#1A8A45]">
                        Official
                      </p>
                      <p className="text-sm font-semibold text-[#101010]">
                        WhatsApp Customer Support
                      </p>
                    </div>
                  </div>
                </div>
                <p className="font-editorial text-2xl text-[#101010] tabular-nums">
                  {waDisplay}
                </p>
                <p className="text-xs text-[#555555] leading-relaxed">
                  Primary support line for products, sizes, colours, availability, orders,
                  deliveries, and payments. Opens WhatsApp app on mobile or WhatsApp Web on desktop.
                </p>
                <a
                  href={buildWhatsAppChatUrl(waNumber, DEFAULT_WHATSAPP_SUPPORT_MESSAGE)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white px-6 py-3 text-xs font-semibold tracking-[0.06em] transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0" />
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            );
          })()}
        </div>

        <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 rounded-[24px] bg-white border border-[#101010]/8 shadow-[0_12px_32px_rgba(0,0,0,0.04)] p-8 lg:p-10 space-y-5">
          {errorMsg && (
            <div className="rounded-[18px] border border-[#A84444]/30 bg-[#FBF4F4] px-4 py-3 text-xs text-[#7F2C2C]">
              {errorMsg}
            </div>
          )}
          {status === 'sent' && (
            <div className="rounded-[18px] border border-[#6D8B5E]/35 bg-[#F4F8F2] px-4 py-3 text-xs text-[#2F5327] flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>Your message has been received. Our team will respond shortly.</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="c-name" className="block text-xs font-semibold uppercase tracking-[0.08em] mb-2">Name</label>
              <input id="c-name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]" />
            </div>
            <div>
              <label htmlFor="c-email" className="block text-xs font-semibold uppercase tracking-[0.08em] mb-2">Email</label>
              <input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]" />
            </div>
          </div>
          <div>
            <label htmlFor="c-subject" className="block text-xs font-semibold uppercase tracking-[0.08em] mb-2">Subject</label>
            <input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]" />
          </div>
          <div>
            <label htmlFor="c-msg" className="block text-xs font-semibold uppercase tracking-[0.08em] mb-2">Message</label>
            <textarea id="c-msg" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-[15px] border border-[#D4D0C7] px-4 py-3 text-sm focus:outline-none focus:border-[#D8B66D]" />
          </div>
          <button type="submit" disabled={status === 'sending'} className="px-8 py-3.5 rounded-full bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E8D39C] disabled:opacity-60 transition-colors">
            {status === 'sending' ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </main>
  );
}

export function PolicyPage({
  title,
  paragraphs,
}: {
  title: string;
  paragraphs: string[];
}) {
  return (
    <main className="bg-[#F6F5F2] text-[#101010] py-16 lg:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#9A7A35] mb-3">
          Premier Collection Policy
        </p>
        <h1 className="font-editorial text-[40px] sm:text-[50px] font-medium mb-8">
          {title}
        </h1>
        <div className="rounded-[24px] bg-white border border-[#101010]/8 shadow-[0_12px_32px_rgba(0,0,0,0.04)] p-8 sm:p-10 space-y-5 text-sm text-[#444444] leading-relaxed">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </div>
    </main>
  );
}
