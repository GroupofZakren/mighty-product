import type { Product, ProductVariant } from '@/types/store';
import { apiRequest } from '@/lib/api';

// Public Storefront API credentials (optional, configured via VITE_ env vars — never hardcode secrets)
export const SHOPIFY_DOMAIN = (import.meta.env.VITE_SHOPIFY_STORE_DOMAIN ?? '').trim();
export const SHOPIFY_TOKEN = (import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN ?? '').trim();

interface ShopifyMoney {
  amount: string;
  currencyCode: string;
}

interface ShopifyProductNode {
  id: string;
  title: string;
  handle: string;
  description: string;
  productType: string;
  tags: string[];
  images: { nodes: { url: string; altText: string | null }[] };
  variants: {
    nodes: {
      id: string;
      title: string;
      availableForSale: boolean;
      price: ShopifyMoney;
      selectedOptions: { name: string; value: string }[];
    }[];
  };
  priceRange: { minVariantPrice: ShopifyMoney };
}

export function formatMoney(amount: number, currency = 'PKR'): string {
  const safeCurrency = currency || 'PKR';
  try {
    return new Intl.NumberFormat('en-PK', {
      style: 'currency',
      currency: safeCurrency,
      maximumFractionDigits: 0,
    }).format(Math.round(Number(amount) || 0));
  } catch {
    return `${safeCurrency} ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  if (/^data:application\/pdf;base64,/i.test(trimmed)) return trimmed;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '';
  return `https://${trimmed}`;
}

export function readFileAsCompressedDataUrl(file: File, maxWidth = 960, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'application/pdf') {
      if (file.size > 3 * 1024 * 1024) {
        reject(new Error('PDF files must be under 3 MB for direct upload, or paste a direct PDF URL.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read PDF file.'));
      reader.readAsDataURL(file);
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(file.type)) {
      reject(new Error('Only PNG, JPG, WebP, or GIF image files are supported.'));
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image file must be under 10 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          resolve(canvas.toDataURL('image/webp', quality));
        } catch {
          resolve(canvas.toDataURL('image/jpeg', quality));
        }
      };
      img.onerror = () => reject(new Error('Could not process image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mapShopifyNodes(nodes: ShopifyProductNode[]): Product[] {
  return nodes.map((node) => {
    const variants: ProductVariant[] = node.variants.nodes.map((v, idx) => ({
      id: v.id,
      title: v.title === 'Default Title' ? 'Standard' : v.title,
      sku: `SH-${node.handle.slice(0, 6).toUpperCase()}-${idx + 1}`,
      price: Number(v.price.amount) || 0,
      stock: v.availableForSale ? 25 : 0,
      availableForSale: v.availableForSale,
    }));

    return {
      id: node.id,
      handle: node.handle,
      title: node.title,
      subtitle: node.productType || 'Mighty Collection',
      productType: node.productType || 'Essentials',
      categorySlug: slugify(node.productType || 'essentials'),
      description: node.description || 'Thoughtfully selected product from Mighty Product.',
      highlights: [
        'Authentic Mighty Product quality guarantee',
        'Cash on Delivery & JazzCash accepted nationwide',
        'Inspected and carefully packaged before dispatch',
      ],
      specs: [
        { label: 'Collection', value: node.productType || 'Signature' },
        { label: 'Availability', value: variants.some((v) => v.availableForSale) ? 'In Stock' : 'Out of Stock' },
        { label: 'Source', value: 'Synced Store Catalog' },
      ],
      tags: node.tags ?? [],
      images: node.images.nodes.map((img) => img.url),
      artworkStyle: 'box',
      artworkTone: 'burgundy',
      variants,
      featured: true,
      active: true,
      source: 'shopify',
      createdAt: new Date().toISOString(),
    };
  });
}

export async function fetchShopifyProducts(): Promise<{
  products: Product[];
  connected: boolean;
  message: string;
}> {
  // Primary path: fetch via our server proxy (/api/shopify/products) so private tokens stay server-side
  const serverRes = await apiRequest<{
    products?: Product[];
    connected?: boolean;
    message?: string;
  }>('/api/shopify/products');

  if (serverRes.ok && serverRes.data) {
    return {
      products: Array.isArray(serverRes.data.products) ? serverRes.data.products : [],
      connected: Boolean(serverRes.data.connected),
      message: serverRes.data.message || 'Shopify catalog checked.',
    };
  }

  // Optional fallback: public Storefront API ONLY if public VITE_ env vars are explicitly configured
  if (!SHOPIFY_DOMAIN || !SHOPIFY_TOKEN) {
    return {
      products: [],
      connected: false,
      message: 'Showing Admin catalog (Shopify env credentials not configured).',
    };
  }

  const query = `
    query MightyStorefrontCatalog {
      products(first: 60, sortKey: CREATED_AT, reverse: true) {
        nodes {
          id
          title
          handle
          description
          productType
          tags
          images(first: 8) { nodes { url altText } }
          variants(first: 50) {
            nodes {
              id
              title
              availableForSale
              price { amount currencyCode }
              selectedOptions { name value }
            }
          }
          priceRange { minVariantPrice { amount currencyCode } }
        }
      }
    }
  `;

  try {
    const response = await fetch(`https://${SHOPIFY_DOMAIN}/api/2025-01/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': SHOPIFY_TOKEN,
      },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      return {
        products: [],
        connected: false,
        message: `Shopify store responded with HTTP ${response.status}.`,
      };
    }

    const payload = (await response.json()) as {
      data?: { products?: { nodes?: ShopifyProductNode[] } };
      errors?: { message: string }[];
    };

    if (payload.errors?.length) {
      return {
        products: [],
        connected: false,
        message: payload.errors.map((e) => e.message).join(', '),
      };
    }

    const mapped = mapShopifyNodes(payload.data?.products?.nodes ?? []);
    return {
      products: mapped,
      connected: true,
      message:
        mapped.length > 0
          ? `Connected to Shopify (${mapped.length} live products synced).`
          : 'Connected to Shopify (0 products published in Shopify yet — showing Admin catalog items).',
    };
  } catch {
    return {
      products: [],
      connected: false,
      message: 'Could not reach Shopify right now. Displaying local Admin catalog.',
    };
  }
}

export function getWhatsAppUrl(phoneOrNumber: string, message: string): string {
  const digits = phoneOrNumber.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export type ParsedVideo =
  | { type: 'embed'; embedUrl: string; provider: 'YouTube' | 'Vimeo' }
  | { type: 'direct'; src: string; provider: 'Uploaded Video' | 'Video Link' };

export function parseVideoEmbed(rawUrl: string): ParsedVideo | null {
  const url = rawUrl.trim();
  if (!url) return null;

  if (/^\/api\/uploads\/videos\/[a-zA-Z0-9_-]+\.(mp4|webm|mov)$/i.test(url)) {
    return { type: 'direct', src: url, provider: 'Uploaded Video' };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
      return {
        type: 'embed',
        embedUrl: `https://www.youtube.com/embed/${vParam}?rel=0`,
        provider: 'YouTube',
      };
    }
    const shortsMatch = parsed.pathname.match(/^\/(shorts|embed)\/([a-zA-Z0-9_-]{6,20})/);
    if (shortsMatch) {
      return {
        type: 'embed',
        embedUrl: `https://www.youtube.com/embed/${shortsMatch[2]}?rel=0`,
        provider: 'YouTube',
      };
    }
  }
  if (host === 'youtu.be') {
    const id = parsed.pathname.slice(1).split('/')[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        type: 'embed',
        embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
        provider: 'YouTube',
      };
    }
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
    if (match) {
      return {
        type: 'embed',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        provider: 'Vimeo',
      };
    }
  }

  return { type: 'direct', src: parsed.toString(), provider: 'Video Link' };
}
