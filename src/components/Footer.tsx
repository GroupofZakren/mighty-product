import { Link } from 'react-router-dom';
import { Lock, Mail, MapPin, Phone } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { getWhatsAppUrl } from '@/lib/shopify';
import { LogoMark, SocialIcon } from '@/components/BrandVisuals';

export function Footer() {
  const { state, activeSocialLinks, enabledPaymentMethods } = useStore();
  const { settings } = state;

  return (
    <footer className="no-print bg-[#2d0711] text-[#f4ebe2]">
      <div className="mx-auto max-w-[1380px] px-5 py-12 sm:py-14 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <LogoMark src={settings.logoUrl} size={46} alt={settings.brandName} />
              <div className="min-w-0">
                <p className="font-display text-2xl font-semibold tracking-[0.08em] text-[#f7eee5] uppercase">
                  {settings.brandName}
                </p>
                <p className="text-[11px] tracking-[0.14em] text-[#dcb092]">{settings.tagline}</p>
              </div>
            </Link>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[#e5d6cb]/75">
              Thoughtfully curated cosmetics, fragrance, and everyday rituals delivered nationwide
              with trusted service.
            </p>
            {enabledPaymentMethods.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-2 text-[11px] text-[#dcb092]">
                <span className="text-[#e5d6cb]/60">Payments:</span>
                {enabledPaymentMethods.map((method, idx) => (
                  <span key={method.id}>
                    {idx > 0 && <span className="mr-2 text-[#e5d6cb]/35">·</span>}
                    {method.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Shop & Catalogs */}
          <div className="lg:col-span-2">
            <h4 className="font-display text-lg font-semibold text-[#e2be84]">Explore</h4>
            <ul className="mt-4 space-y-2.5 text-[13px] text-[#e5d6cb]/80">
              <li>
                <Link to="/shop" className="transition-colors hover:text-white">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/catalogs" className="transition-colors hover:text-white">
                  Digital Catalogs
                </Link>
              </li>
              <li>
                <Link to="/categories" className="transition-colors hover:text-white">
                  Collections
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="transition-colors hover:text-white">
                  Track Order
                </Link>
              </li>
            </ul>
          </div>

          {/* Policies & Support */}
          <div className="lg:col-span-2">
            <h4 className="font-display text-lg font-semibold text-[#e2be84]">Customer Care</h4>
            <ul className="mt-4 space-y-2.5 text-[13px] text-[#e5d6cb]/80">
              <li>
                <Link to="/policies?tab=privacy" className="transition-colors hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/policies?tab=returns" className="transition-colors hover:text-white">
                  Returns &amp; Exchange
                </Link>
              </li>
              <li>
                <Link to="/policies?tab=terms" className="transition-colors hover:text-white">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 text-[#dcb092] transition-colors hover:text-white"
                >
                  <Lock size={12} /> Admin Panel
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div className="lg:col-span-2">
            <h4 className="font-display text-lg font-semibold text-[#e2be84]">Contact</h4>
            <ul className="mt-4 space-y-3 text-[13px] text-[#e5d6cb]/80">
              {(settings.whatsapp || settings.phone) && (
                <li className="flex items-start gap-2.5">
                  <Phone size={14} className="mt-0.5 shrink-0 text-[#c89b5b]" />
                  <a
                    href={
                      getWhatsAppUrl(
                        settings.whatsapp || settings.phone,
                        `Assalam-o-Alaikum! I have a question about ${settings.brandName}.`,
                      ) || `tel:${settings.phone}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-words transition-colors hover:text-white"
                  >
                    {settings.whatsapp || settings.phone}
                  </a>
                </li>
              )}
              {settings.supportEmail && (
                <li className="flex items-start gap-2.5">
                  <Mail size={14} className="mt-0.5 shrink-0 text-[#c89b5b]" />
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="break-all transition-colors hover:text-white"
                  >
                    {settings.supportEmail}
                  </a>
                </li>
              )}
              {settings.businessAddress && (
                <li className="flex items-start gap-2.5">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-[#c89b5b]" />
                  <span>{settings.businessAddress}</span>
                </li>
              )}
            </ul>
          </div>

          {/* Admin-Managed Social Media Links */}
          <div className="lg:col-span-2">
            <h4 className="font-display text-lg font-semibold text-[#e2be84]">Follow Us</h4>
            {activeSocialLinks.length === 0 ? (
              <p className="mt-4 text-xs text-[#e5d6cb]/60">Social links coming soon.</p>
            ) : (
              <ul className="mt-4 space-y-2.5 text-[13px] text-[#e5d6cb]/80">
                {activeSocialLinks.map((social) => (
                  <li key={social.id}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <SocialIcon
                        platform={social.platform}
                        iconUrl={social.iconUrl}
                        size={15}
                        className="text-[#dcb092]"
                      />
                      <span>{social.displayName || social.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#e2be84]/15 pt-6 text-[12px] text-[#e5d6cb]/60 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {settings.brandName}. All rights reserved.
          </p>
          <p>Nationwide shipping · {settings.deliveryEstimate}</p>
        </div>
      </div>
    </footer>
  );
}
