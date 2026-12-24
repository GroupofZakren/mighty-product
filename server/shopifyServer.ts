import type { Product, ProductVariant } from '../src/types/store';

function getShopifyConfig() {
  const domain = (
    process.env.SHOPIFY_STORE_DOMAIN ||
    process.env.VITE_SHOPIFY_STORE_DOMAIN ||
    ''
  )
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const storefrontToken = (
    process.env.SHOPIFY_STOREFRONT_TOKEN ||
    process.env.VITE_SHOPIFY_STOREFRONT_TOKEN ||
    ''
  ).trim();
  const adminToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || '').trim();
  const apiVersion = (process.env.SHOPIFY_API_VERSION || '2025-07').trim();

  return { domain, storefrontToken, adminToken, apiVersion };
}

export function isShopifyConfigured(): boolean {
  const cfg = getShopifyConfig();
  return Boolean(cfg.domain && (cfg.storefrontToken || cfg.adminToken));
}

interface ShopifyProductNode {
  id: string;
  handle: string;
  title: string;
  description: string;
  productType: string;
  tags: string[];
  createdAt?: string;
  images: { edges: { node: { url: string } }[] };
  variants: {
    edges: {
      node: {
        id: string;
        title: string;
        sku?: string;
        availableForSale?: boolean;
        inventoryQuantity?: number;
        price: { amount: string; currencyCode: string } | string;
        compareAtPrice?: { amount: string } | string | null;
      };
    }[];
  };
}

function mapShopifyNode(node: ShopifyProductNode): Product {
  const variants: ProductVariant[] = (node.variants?.edges ?? []).map(({ node: v }) => {
    const rawPrice = typeof v.price === 'string' ? v.price : v.price?.amount ?? '0';
    const rawCompare =
      typeof v.compareAtPrice === 'string'
        ? v.compareAtPrice
        : v.compareAtPrice?.amount;
    const price = Math.max(0, Number(rawPrice) || 0);
    const compareAt = rawCompare ? Number(rawCompare) : undefined;
    const stock = typeof v.inventoryQuantity === 'number' ? Math.max(0, v.inventoryQuantity) : 20;
    const available =
      typeof v.availableForSale === 'boolean' ? v.availableForSale : stock > 0;

    return {
      id: v.id,
      title: v.title || 'Standard',
      sku: v.sku || 'SH-001',
      price,
      compareAtPrice: compareAt && compareAt > price ? compareAt : undefined,
      stock,
      availableForSale: available,
    };
  });

  const tags = Array.isArray(node.tags) ? node.tags : [];
  return {
    id: node.id,
    handle: node.handle,
    title: node.title,
    subtitle: node.productType || 'Curated Selection',
    productType: node.productType || 'Essentials',
    categorySlug: (tags[0] || node.productType || 'skincare').toLowerCase().replace(/\s+/g, '-'),
    description: node.description || '',
    highlights: [],
    specs: [],
    tags,
    images: (node.images?.edges ?? []).map((e) => e.node.url).filter(Boolean),
    videos: [],
    artworkStyle: 'serum',
    artworkTone: 'burgundy',
    variants,
    featured: tags.some((t) => t.toLowerCase() === 'featured'),
    active: true,
    source: 'shopify',
    createdAt: node.createdAt || new Date().toISOString(),
  };
}

export async function fetchShopifyProductsServer(): Promise<{
  connected: boolean;
  products: Product[];
  message: string;
}> {
  const { domain, storefrontToken, adminToken, apiVersion } = getShopifyConfig();
  if (!domain || (!storefrontToken && !adminToken)) {
    return {
      connected: false,
      products: [],
      message: 'Shopify is not configured on the server.',
    };
  }

  try {
    if (storefrontToken) {
      const query = `{
        products(first: 50) {
          edges {
            node {
              id handle title description productType tags createdAt
              images(first: 6) { edges { node { url } } }
              variants(first: 20) {
                edges {
                  node {
                    id title sku availableForSale
                    price { amount currencyCode }
                    compareAtPrice { amount }
                  }
                }
              }
            }
          }
        }
      }`;
      const res = await fetch(`https://${domain}/api/${apiVersion}/graphql.json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Storefront-Access-Token': storefrontToken,
        },
        body: JSON.stringify({ query }),
      });
      if (!res.ok) {
        return {
          connected: false,
          products: [],
          message: `Shopify Storefront API returned HTTP ${res.status}.`,
        };
      }
      const json = (await res.json()) as {
        data?: { products?: { edges?: { node: ShopifyProductNode }[] } };
        errors?: { message: string }[];
      };
      if (json.errors?.length) {
        return {
          connected: false,
          products: [],
          message: json.errors[0]!.message,
        };
      }
      const nodes = json.data?.products?.edges ?? [];
      return {
        connected: true,
        products: nodes.map((e) => mapShopifyNode(e.node)),
        message: `Synced ${nodes.length} Shopify products.`,
      };
    }

    // Admin GraphQL fallback (strictly server-side secret)
    const query = `{
      products(first: 50) {
        edges {
          node {
            id handle title description productType tags createdAt
            images(first: 6) { edges { node { url } } }
            variants(first: 20) {
              edges {
                node {
                  id title sku inventoryQuantity price compareAtPrice
                }
              }
            }
          }
        }
      }
    }`;
    const res = await fetch(`https://${domain}/admin/api/${apiVersion}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': adminToken,
      },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) {
      return {
        connected: false,
        products: [],
        message: `Shopify Admin API returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      data?: { products?: { edges?: { node: ShopifyProductNode }[] } };
      errors?: { message: string }[];
    };
    if (json.errors?.length) {
      return {
        connected: false,
        products: [],
        message: json.errors[0]!.message,
      };
    }
    const nodes = json.data?.products?.edges ?? [];
    return {
      connected: true,
      products: nodes.map((e) => mapShopifyNode(e.node)),
      message: `Synced ${nodes.length} Shopify products.`,
    };
  } catch (err) {
    console.error('Shopify server sync error:', err);
    return {
      connected: false,
      products: [],
      message: 'Could not reach Shopify API.',
    };
  }
}

export async function verifyShopifyVariantServer(
  productId: string,
  variantId: string,
): Promise<{
  productTitle: string;
  productHandle: string;
  variantTitle: string;
  price: number;
  availableForSale: boolean;
  imageUrl: string;
} | null> {
  const result = await fetchShopifyProductsServer();
  if (!result.connected) return null;
  const prod = result.products.find((p) => p.id === productId);
  if (!prod) return null;
  const variant = prod.variants.find((v) => v.id === variantId);
  if (!variant) return null;
  return {
    productTitle: prod.title,
    productHandle: prod.handle,
    variantTitle: variant.title,
    price: variant.price,
    availableForSale: variant.availableForSale,
    imageUrl: prod.images[0] || '',
  };
}
