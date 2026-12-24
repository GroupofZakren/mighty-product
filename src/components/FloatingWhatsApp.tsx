import { MessageCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { getWhatsAppUrl } from '@/lib/shopify';

export function FloatingWhatsApp() {
  const { state } = useStore();
  const location = useLocation();

  if (location.pathname.startsWith('/admin')) return null;
  if (!state.settings.whatsapp) return null;

  const href = getWhatsAppUrl(
    state.settings.whatsapp,
    `Assalam-o-Alaikum! I have a question about ${state.settings.brandName}.`,
  );

  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="no-print fixed bottom-[72px] right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-[#c89b5b]/40 bg-[#256948] text-white shadow-lg transition-transform duration-200 hover:scale-105 hover:bg-[#1e553b] md:bottom-5 md:right-5 md:h-12 md:w-12"
    >
      <MessageCircle size={21} />
    </a>
  );
}
