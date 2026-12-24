import { useState } from 'react';
import {
  Globe,
  Instagram,
  Facebook,
  Youtube,
  MessageCircle,
  Twitter,
  Linkedin,
  Share2,
  Camera,
} from 'lucide-react';
import type { ProductArtworkStyle, SocialPlatform } from '@/types/store';
import { BRAND_LOGO_URL } from '@/data/defaults';

export function LogoMark({
  src,
  size = 44,
  alt = 'Mighty Product logo',
}: {
  src?: string;
  size?: number;
  alt?: string;
}) {
  const [failed, setFailed] = useState(false);
  const logoSrc = src && !failed ? src : BRAND_LOGO_URL;

  return (
    <div
      style={{ width: size, height: size }}
      className="relative shrink-0 overflow-hidden rounded-full border border-[#c89b5b]/50 bg-[#3b0a16]"
    >
      {!failed ? (
        <img
          src={logoSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-display text-sm font-semibold tracking-wider text-[#dcb092]">
          MP
        </div>
      )}
    </div>
  );
}

const TONE_MAP = {
  burgundy: {
    bg: 'from-[#420c1a] via-[#310813] to-[#23050d]',
    accent: '#dcb092',
    accentSoft: '#c89b5b',
    label: '#faf7f3',
    sub: '#dcb092',
    pedestal: '#571525',
  },
  amber: {
    bg: 'from-[#f6efe4] via-[#ede2d2] to-[#e2d2bc]',
    accent: '#a96e2c',
    accentSoft: '#c89b5b',
    label: '#3b0a16',
    sub: '#765836',
    pedestal: '#dfd0bc',
  },
  emerald: {
    bg: 'from-[#eef2ec] via-[#e2e9df] to-[#d2dfd0]',
    accent: '#3e5e38',
    accentSoft: '#6a8761',
    label: '#22331f',
    sub: '#546b4e',
    pedestal: '#ccd8c9',
  },
  rose: {
    bg: 'from-[#f7eee9] via-[#efe0d9] to-[#e5cfc5]',
    accent: '#9f6556',
    accentSoft: '#c89b88',
    label: '#3b0a16',
    sub: '#795248',
    pedestal: '#dfc9be',
  },
  travertine: {
    bg: 'from-[#f5f0e9] via-[#ebe3d8] to-[#ded3c5]',
    accent: '#8a6b48',
    accentSoft: '#c89b5b',
    label: '#2c171b',
    sub: '#6f5e5b',
    pedestal: '#d7cab9',
  },
};

function splitEditorialLabel(title: string): { line1: string; line2: string } {
  const cleaned = title
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+(De\s+Parfum|Elixir\s+Serum|Hydrosol\s+Mist|Apothecary\s+Candle|Barrier\s+Cream|Gift\s+Coffret)$/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { line1: words[0] || 'Signature', line2: '' };
  if (words.length === 2) return { line1: words[0]!, line2: words[1]! };
  const mid = Math.ceil(words.length / 2);
  return {
    line1: words.slice(0, mid).join(' '),
    line2: words.slice(mid).join(' '),
  };
}

function getVesselMeta(style: ProductArtworkStyle, title: string): { caption: string; volume: string } {
  const lower = title.toLowerCase();
  if (style === 'serum') return { caption: 'BOTANICAL SERUM', volume: lower.includes('50') ? '50 ML' : '30 ML' };
  if (style === 'perfume') return { caption: 'EXTRAIT DE PARFUM', volume: lower.includes('100') ? '100 ML' : '50 ML' };
  if (style === 'mist') return { caption: 'HYDROSOL MIST', volume: '100 ML' };
  if (style === 'cream') return { caption: 'BARRIER CREAM', volume: '50 G' };
  if (style === 'candle') return { caption: 'SOY WAX CANDLE', volume: '220 G' };
  return { caption: 'CURATED COFFRET', volume: 'EDITION' };
}

export function ProductArtwork({
  imageUrl,
  title,
  subtitle,
  style = 'serum',
  tone = 'amber',
  className = '',
}: {
  imageUrl?: string;
  title: string;
  subtitle?: string;
  style?: ProductArtworkStyle;
  tone?: keyof typeof TONE_MAP;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  const palette = TONE_MAP[tone] ?? TONE_MAP.travertine;
  const { line1, line2 } = splitEditorialLabel(title);
  const { caption, volume } = getVesselMeta(style, title);
  const gradId = `mp-${style}-${tone}`;
  const isDarkBg = tone === 'burgundy';

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br ${palette.bg} ${className}`}
      role="img"
      aria-label={title}
    >
      {/* Subtle luxury halo ring & studio pedestal */}
      <div
        className="pointer-events-none absolute h-[76%] w-[76%] rounded-full border opacity-20"
        style={{ borderColor: palette.accentSoft }}
      />
      <div
        className="pointer-events-none absolute h-[58%] w-[58%] rounded-full border opacity-15"
        style={{ borderColor: palette.accentSoft }}
      />
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-[21%] border-t opacity-75"
        style={{
          backgroundColor: palette.pedestal,
          borderColor: isDarkBg ? 'rgba(220,176,146,0.18)' : 'rgba(200,155,91,0.28)',
        }}
      />

      <svg
        viewBox="0 0 220 264"
        className="relative z-10 h-[82%] w-[82%] drop-shadow-[0_20px_30px_rgba(25,10,14,0.24)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${gradId}-gold`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9d703b" />
            <stop offset="32%" stopColor="#e5c58e" />
            <stop offset="68%" stopColor="#c89b5b" />
            <stop offset="100%" stopColor="#8b6232" />
          </linearGradient>
          <linearGradient id={`${gradId}-body`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.accent} stopOpacity="0.96" />
            <stop offset="28%" stopColor={palette.accent} stopOpacity="0.82" />
            <stop offset="62%" stopColor={palette.accent} stopOpacity="0.98" />
            <stop offset="100%" stopColor="#1b0b10" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={`${gradId}-paper`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fdfbf8" />
            <stop offset="100%" stopColor="#f3ece2" />
          </linearGradient>
          <radialGradient id={`${gradId}-shadow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1a090d" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#1a090d" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Grounded contact shadow */}
        <ellipse cx="110" cy="219" rx="64" ry="8" fill={`url(#${gradId}-shadow)`} />

        {style === 'serum' && (
          <g>
            <rect x="97" y="24" width="26" height="28" rx="13" fill="#1e1215" />
            <rect x="91" y="48" width="38" height="17" rx="2.5" fill={`url(#${gradId}-gold)`} />
            <path
              d="M93 65 h34 l19 23 v118 a13 13 0 0 1 -13 13 h-46 a13 13 0 0 1 -13 -13 v-118 z"
              fill={`url(#${gradId}-body)`}
            />
            <rect x="81" y="92" width="8" height="114" rx="4" fill="#ffffff" opacity="0.22" />
            <rect x="134" y="96" width="3.5" height="104" rx="1.7" fill="#ffffff" opacity="0.1" />
            <rect x="74" y="109" width="72" height="84" rx="1.5" fill={`url(#${gradId}-paper)`} />
            <rect x="78.5" y="113.5" width="63" height="75" fill="none" stroke="#c89b5b" strokeWidth="0.7" />
            <text x="110" y="128" textAnchor="middle" fill="#8a6b48" fontSize="5" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.8">
              MIGHTY PRODUCT
            </text>
            <line x1="94" y1="133.5" x2="126" y2="133.5" stroke="#c89b5b" strokeWidth="0.6" opacity="0.8" />
            <text x="110" y="149" textAnchor="middle" fill="#3b0a16" fontSize="11" fontFamily="Cormorant Garamond, serif" fontWeight="600" letterSpacing="0.4">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="160.5" textAnchor="middle" fill="#3b0a16" fontSize="9.5" fontFamily="Cormorant Garamond, serif" fontWeight="500" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="174.5" textAnchor="middle" fill="#6f5e5b" fontSize="4.6" fontFamily="DM Sans, sans-serif" letterSpacing="1.3">
              {caption}
            </text>
            <text x="110" y="182.5" textAnchor="middle" fill="#8a6b48" fontSize="4.6" fontFamily="DM Sans, sans-serif" fontWeight="500" letterSpacing="1">
              {volume}
            </text>
          </g>
        )}

        {style === 'perfume' && (
          <g>
            <rect x="86" y="30" width="48" height="36" rx="2" fill={`url(#${gradId}-gold)`} />
            <rect x="92" y="36" width="9" height="24" fill="#ffffff" opacity="0.28" />
            <rect x="102" y="66" width="16" height="12" fill="#1e1215" />
            <rect x="56" y="78" width="108" height="138" rx="6" fill={`url(#${gradId}-body)`} />
            <rect x="65" y="87" width="90" height="120" rx="3" fill={isDarkBg ? '#1e040b' : '#ffffff'} opacity={isDarkBg ? 0.35 : 0.16} />
            <rect x="68" y="92" width="6" height="110" rx="3" fill="#ffffff" opacity="0.2" />
            <rect x="70" y="112" width="80" height="74" rx="1.5" fill={`url(#${gradId}-paper)`} />
            <rect x="74.5" y="116.5" width="71" height="65" fill="none" stroke="#c89b5b" strokeWidth="0.75" />
            <text x="110" y="130" textAnchor="middle" fill="#8a6b48" fontSize="4.9" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.9">
              MIGHTY PRODUCT
            </text>
            <line x1="92" y1="135" x2="128" y2="135" stroke="#c89b5b" strokeWidth="0.6" />
            <text x="110" y="151" textAnchor="middle" fill="#3b0a16" fontSize="12.5" fontFamily="Cormorant Garamond, serif" fontWeight="600" letterSpacing="0.8">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="162" textAnchor="middle" fill="#3b0a16" fontSize="9.5" fontFamily="Cormorant Garamond, serif" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="174.5" textAnchor="middle" fill="#6f5e5b" fontSize="4.6" fontFamily="DM Sans, sans-serif" letterSpacing="1.3">
              {caption} · {volume}
            </text>
          </g>
        )}

        {style === 'mist' && (
          <g>
            <rect x="96" y="25" width="28" height="30" rx="3" fill={`url(#${gradId}-gold)`} />
            <rect x="90" y="53" width="40" height="12" rx="2" fill="#1e1215" />
            <rect x="74" y="65" width="72" height="151" rx="14" fill={`url(#${gradId}-body)`} />
            <rect x="82" y="75" width="8.5" height="131" rx="4.2" fill="#ffffff" opacity="0.22" />
            <rect x="74" y="106" width="72" height="78" fill={`url(#${gradId}-paper)`} />
            <line x1="74" y1="111" x2="146" y2="111" stroke="#c89b5b" strokeWidth="0.6" opacity="0.7" />
            <line x1="74" y1="179" x2="146" y2="179" stroke="#c89b5b" strokeWidth="0.6" opacity="0.7" />
            <text x="110" y="126" textAnchor="middle" fill="#8a6b48" fontSize="4.8" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.8">
              MIGHTY PRODUCT
            </text>
            <text x="110" y="143" textAnchor="middle" fill="#3b0a16" fontSize="11" fontFamily="Cormorant Garamond, serif" fontWeight="600">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="154.5" textAnchor="middle" fill="#3b0a16" fontSize="9.5" fontFamily="Cormorant Garamond, serif" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="167.5" textAnchor="middle" fill="#6f5e5b" fontSize="4.6" fontFamily="DM Sans, sans-serif" letterSpacing="1.3">
              {caption}
            </text>
            <text x="110" y="175" textAnchor="middle" fill="#8a6b48" fontSize="4.5" fontFamily="DM Sans, sans-serif" fontWeight="500" letterSpacing="1">
              {volume}
            </text>
          </g>
        )}

        {style === 'cream' && (
          <g>
            <rect x="49" y="94" width="122" height="28" rx="4" fill={`url(#${gradId}-gold)`} />
            <rect x="57" y="99" width="22" height="18" rx="2" fill="#ffffff" opacity="0.2" />
            <rect x="49" y="118" width="122" height="6" fill="#231518" opacity="0.22" />
            <rect x="53" y="124" width="114" height="88" rx="14" fill={`url(#${gradId}-paper)`} stroke={palette.accent} strokeWidth="1" />
            <rect x="65" y="137" width="90" height="62" rx="1.5" fill="none" stroke="#c89b5b" strokeWidth="0.7" />
            <text x="110" y="151" textAnchor="middle" fill="#8a6b48" fontSize="4.9" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.9">
              MIGHTY PRODUCT
            </text>
            <text x="110" y="167" textAnchor="middle" fill="#3b0a16" fontSize="11.5" fontFamily="Cormorant Garamond, serif" fontWeight="600">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="178" textAnchor="middle" fill="#3b0a16" fontSize="9.2" fontFamily="Cormorant Garamond, serif" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="191" textAnchor="middle" fill="#6f5e5b" fontSize="4.6" fontFamily="DM Sans, sans-serif" letterSpacing="1.2">
              {caption} · {volume}
            </text>
          </g>
        )}

        {style === 'candle' && (
          <g>
            <ellipse cx="110" cy="64" rx="22" ry="22" fill="#e2be84" opacity="0.26" />
            <path d="M110 49 c6.5 9 6.5 17 0 21.5 c-6.5 -4.5 -6.5 -12.5 0 -21.5 z" fill="#f0c376" />
            <path d="M110 57 c3 4.5 3 8.5 0 11 c-3 -2.5 -3 -6.5 0 -11 z" fill="#fff5d6" />
            <line x1="110" y1="70" x2="110" y2="85" stroke="#231518" strokeWidth="1.8" />
            <rect x="54" y="85" width="112" height="129" rx="7" fill={`url(#${gradId}-body)`} />
            <rect x="54" y="85" width="112" height="13" rx="4" fill="#faf7f3" opacity="0.2" />
            <rect x="65" y="102" width="7" height="100" rx="3.5" fill="#ffffff" opacity="0.14" />
            <rect x="70" y="116" width="80" height="72" rx="1.5" fill={`url(#${gradId}-paper)`} />
            <rect x="74.5" y="120.5" width="71" height="63" fill="none" stroke="#c89b5b" strokeWidth="0.7" />
            <text x="110" y="134" textAnchor="middle" fill="#8a6b48" fontSize="4.9" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.8">
              MIGHTY PRODUCT
            </text>
            <line x1="92" y1="139" x2="128" y2="139" stroke="#c89b5b" strokeWidth="0.6" />
            <text x="110" y="155" textAnchor="middle" fill="#3b0a16" fontSize="11.2" fontFamily="Cormorant Garamond, serif" fontWeight="600">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="166" textAnchor="middle" fill="#3b0a16" fontSize="9.2" fontFamily="Cormorant Garamond, serif" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="178" textAnchor="middle" fill="#6f5e5b" fontSize="4.6" fontFamily="DM Sans, sans-serif" letterSpacing="1.2">
              {caption} · {volume}
            </text>
          </g>
        )}

        {(style === 'box' || style === 'elixir' || style === 'balm') && (
          <g>
            <path d="M110 83 c-26 -28 -42 -6 -15 0 z" fill={`url(#${gradId}-gold)`} />
            <path d="M110 83 c26 -28 42 -6 15 0 z" fill={`url(#${gradId}-gold)`} />
            <rect x="34" y="83" width="152" height="32" rx="2.5" fill="#4f1021" />
            <rect x="40" y="115" width="140" height="101" rx="2" fill="#320712" />
            <rect x="103" y="83" width="14" height="133" fill={`url(#${gradId}-gold)`} />
            <rect x="66" y="135" width="88" height="58" rx="1.5" fill={`url(#${gradId}-paper)`} />
            <rect x="70.5" y="139.5" width="79" height="49" fill="none" stroke="#c89b5b" strokeWidth="0.75" />
            <text x="110" y="152" textAnchor="middle" fill="#8a6b48" fontSize="4.9" fontFamily="DM Sans, sans-serif" fontWeight="600" letterSpacing="1.9">
              MIGHTY PRODUCT
            </text>
            <text x="110" y="167" textAnchor="middle" fill="#3b0a16" fontSize="11.2" fontFamily="Cormorant Garamond, serif" fontWeight="600">
              {line1}
            </text>
            {line2 && (
              <text x="110" y="177.5" textAnchor="middle" fill="#3b0a16" fontSize="8.8" fontFamily="Cormorant Garamond, serif" fontStyle="italic">
                {line2}
              </text>
            )}
            <text x="110" y="185.5" textAnchor="middle" fill="#6f5e5b" fontSize="4.3" fontFamily="DM Sans, sans-serif" letterSpacing="1.3">
              {caption}
            </text>
          </g>
        )}
      </svg>

      {subtitle && (
        <span
          className="absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap border px-2 py-0.5 text-[8.5px] font-medium uppercase tracking-[0.16em] sm:bottom-3 sm:px-2.5 sm:text-[9px]"
          style={{
            color: isDarkBg ? '#f4e3d0' : '#4d2b24',
            borderColor: isDarkBg ? 'rgba(220,176,146,0.32)' : 'rgba(138,107,72,0.28)',
            backgroundColor: isDarkBg ? 'rgba(35,5,13,0.45)' : 'rgba(250,247,243,0.72)',
          }}
        >
          {subtitle.slice(0, 22)}
        </span>
      )}
    </div>
  );
}

export function SocialIcon({
  platform,
  iconUrl,
  size = 16,
  className = '',
}: {
  platform: SocialPlatform;
  iconUrl?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (iconUrl && !failed) {
    return (
      <img
        src={iconUrl}
        alt={platform}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`rounded-sm object-cover ${className}`}
      />
    );
  }

  switch (platform) {
    case 'instagram':
      return <Instagram size={size} className={className} />;
    case 'facebook':
      return <Facebook size={size} className={className} />;
    case 'youtube':
      return <Youtube size={size} className={className} />;
    case 'whatsapp':
      return <MessageCircle size={size} className={className} />;
    case 'twitter':
      return <Twitter size={size} className={className} />;
    case 'linkedin':
      return <Linkedin size={size} className={className} />;
    case 'tiktok':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
        </svg>
      );
    case 'snapchat':
      return <Camera size={size} className={className} />;
    case 'pinterest':
      return <Share2 size={size} className={className} />;
    default:
      return <Globe size={size} className={className} />;
  }
}

export function StarRating({
  rating,
  size = 13,
}: {
  rating: number;
  size?: number;
}) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5 text-[#c89b5b]" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={star <= rounded ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </span>
  );
}
