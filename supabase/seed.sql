-- Mighty Product — Safe Initial Seed Data
-- Run after supabase/migrations/001_initial_schema.sql.
-- Safe to re-run: uses ON CONFLICT DO NOTHING so existing production data is never overwritten.
-- Contains NO admin passwords or secrets (configure ADMIN_EMAIL and ADMIN_PASSCODE in Netlify env vars).

-- 1. Store settings
INSERT INTO public.store_settings (id, data, next_order_seq)
VALUES (
  'default',
  '{
    "brandName": "Mighty Product",
    "tagline": "Quality. Without Compromise.",
    "logoUrl": "/assets/aistudio/WhatsApp_Image_2026-12-19_at_9.00.34_PM_c9642ad5.jpeg",
    "announcementText": "Complimentary nationwide shipping on orders over PKR 5,000",
    "announcementHighlight": "Cash on Delivery & JazzCash accepted",
    "announcementEnabled": true,
    "heroEyebrow": "Curated Luxury Essentials",
    "heroTitle": "Crafted Rituals for",
    "heroTitleAccent": "Timeless Living",
    "heroDescription": "Discover small-batch skincare, signature oud & floral fragrances, and refined everyday essentials delivered across Pakistan with Cash on Delivery and JazzCash.",
    "heroImage": "/assets/aistudio/Gold_Ring_and_Amber_Vase_Still_Life_2305c995.png",
    "storyEyebrow": "Our Philosophy",
    "storyTitle": "Honest Craft, Enduring Elegance",
    "storyDescription": "Every Mighty Product piece is selected and formulated with careful attention to texture, longevity, and presentation—bringing boutique-grade essentials directly to your doorstep.",
    "storySecondary": "From protective packaging to responsive WhatsApp care, we treat every parcel like a personal gift.",
    "supportEmail": "support@mightyproduct.pk",
    "phone": "03124183183",
    "whatsapp": "03124183183",
    "businessAddress": "Main Boulevard, Gulberg III, Lahore, Pakistan",
    "currency": "PKR",
    "shippingCharge": 250,
    "freeShippingThreshold": 5000,
    "deliveryEstimate": "2–4 working days across Pakistan",
    "privacyPolicy": "We collect only the contact and delivery information required to confirm, dispatch, and support your order. Customer records are never sold or shared with unauthorized third parties.",
    "termsConditions": "Orders placed with Cash on Delivery are confirmed prior to dispatch. JazzCash orders are processed after transaction verification. Prices and promotional discounts may be updated by store management at any time.",
    "returnPolicy": "Damaged, defective, or incorrect items may be exchanged or refunded within 7 days of delivery by contacting our WhatsApp support with your order number and unboxing photos.",
    "specialDealsEnabled": true,
    "specialDealsTitle": "Special Deals & Savings",
    "popularPicksEnabled": true,
    "popularPicksTitle": "Popular Picks"
  }'::jsonb,
  1041
)
ON CONFLICT (id) DO NOTHING;

-- 2. Payment methods
INSERT INTO public.payment_methods (
  id, kind, name, subtitle, enabled, extra_fee, min_order_amount, max_order_amount,
  bank_name, account_title, account_number, iban, merchant_id, qr_code_url,
  require_transaction_id, require_payment_proof, instructions, display_order
) VALUES
  (
    'pm-cod', 'cod', 'Cash on Delivery', 'Pay cash at your doorstep when your parcel arrives',
    TRUE, 0, 0, 50000, '', '', '', '', '', '', FALSE, FALSE,
    'Please keep the exact cash amount ready at delivery. Our team may send a quick confirmation call or WhatsApp message before dispatch.', 1
  ),
  (
    'pm-jazzcash', 'jazzcash', 'JazzCash', 'Fast mobile wallet transfer with quick verification',
    TRUE, 0, 0, 250000, '', 'Mighty Product', '03124183183', '', '', '', TRUE, FALSE,
    'Send the exact order total to our official JazzCash account and enter your Transaction ID (TID) below so we can verify and dispatch promptly.', 2
  ),
  (
    'pm-easypaisa', 'easypaisa', 'EasyPaisa', 'Send securely via EasyPaisa mobile wallet',
    TRUE, 0, 0, 250000, '', 'Mighty Product', '03124183183', '', '', '', TRUE, FALSE,
    'Transfer the exact order total to our EasyPaisa account and enter the Transaction ID (TID) below for quick verification.', 3
  ),
  (
    'pm-sadapay', 'sadapay', 'SadaPay', 'Instant zero-fee wallet transfer via SadaPay',
    TRUE, 0, 0, 250000, '', 'Mighty Product', '03124183183', '', '', '', TRUE, FALSE,
    'Send the exact order total to our SadaPay account and enter your Reference / Transaction ID below.', 4
  ),
  (
    'pm-bank', 'bank', 'Bank Transfer', 'Direct bank / IBFT / Raast transfer',
    FALSE, 0, 0, 500000, '', 'Mighty Product', '', '', '', '', TRUE, FALSE,
    'Transfer the exact order total via online banking or Raast to the bank account below and provide the transaction reference ID.', 5
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Social links
INSERT INTO public.social_links (
  id, platform, name, display_name, handle, url, icon_url, active, display_order
) VALUES
  ('soc-ig', 'instagram', 'Instagram', 'Instagram', '@mightyproduct.pk', 'https://instagram.com/', '', TRUE, 1),
  ('soc-fb', 'facebook', 'Facebook', 'Facebook', 'Mighty Product', 'https://facebook.com/', '', TRUE, 2),
  ('soc-wa', 'whatsapp', 'WhatsApp', 'WhatsApp', '03124183183', 'https://wa.me/923124183183', '', TRUE, 3),
  ('soc-tt', 'tiktok', 'TikTok', 'TikTok', '@mightyproduct.pk', 'https://tiktok.com/', '', TRUE, 4)
ON CONFLICT (id) DO NOTHING;

-- 4. Categories
INSERT INTO public.categories (
  id, name, slug, description, image_url, accent_tone, active, display_order
) VALUES
  ('cat-skincare', 'Skincare', 'skincare', 'Targeted serums, creams, and botanical mists crafted for radiant daily skin.', '', 'amber', TRUE, 1),
  ('cat-fragrance', 'Fragrance', 'fragrance', 'Long-lasting oud, amber, and soft floral extrais inspired by classic perfumery.', '', 'burgundy', TRUE, 2),
  ('cat-home-rituals', 'Home Rituals', 'home-rituals', 'Warm apothecary candles and room mists that elevate calm interiors.', '', 'emerald', TRUE, 3),
  ('cat-gift-sets', 'Gift Sets', 'gift-sets', 'Ribbon-tied signature coffrets curated for celebrations and thoughtful gifting.', '', 'rose', TRUE, 4)
ON CONFLICT (id) DO NOTHING;

-- 5. Catalogs
INSERT INTO public.catalogs (
  id, title, edition, description, category, published_on, page_count,
  cover_url, cover_tone, file_url, highlights, featured, active, display_order
) VALUES
  (
    'catlog-signature-2026', 'Signature Collection Lookbook', '2026 Edition',
    'Explore our bestselling serums, signature fragrances, and curated gifting boxes in one editorial guide.',
    'Skincare & Fragrance', '2026-01-15', 24,
    '/assets/aistudio/Gold_Ring_and_Amber_Vase_Still_Life_2305c995.png', 'burgundy', '',
    '["Complete skincare layering routines","Fragrance note pyramids & longevity guide","Seasonal bundle pricing across Pakistan"]'::jsonb,
    TRUE, TRUE, 1
  ),
  (
    'catlog-gifting-edit', 'Celebration & Gifting Edit', 'Festive Guide',
    'Thoughtfully paired coffrets designed for weddings, anniversaries, and Eid gifting.',
    'Gift Sets', '2026-03-01', 16, '', 'amber', '',
    '["Customizable ribbon & gift card options","Bulk corporate gifting tiers","Nationwide express delivery availability"]'::jsonb,
    FALSE, TRUE, 2
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Products
INSERT INTO public.products (
  id, handle, title, subtitle, product_type, category_slug, description,
  highlights, specs, tags, images, videos, artwork_style, artwork_tone,
  featured, special_deal, deal_discount_percent, popular_pick, active, source, created_at
) VALUES
  (
    'prod-saffron-radiance-serum', 'saffron-radiance-elixir-serum',
    'Saffron Radiance Elixir Serum', 'Brightening & Deep Hydration', 'Facial Serum', 'skincare',
    'A lightweight botanical dropper serum infused with Kashmiri saffron extract, niacinamide, and hyaluronic acid to restore natural luminosity without heaviness.',
    '["Visibly evens tone and supports morning radiance","Fast-absorbing non-sticky finish for humid climates","Suitable for normal, dry, and combination skin"]'::jsonb,
    '[{"label":"Volume","value":"30 ml / 50 ml"},{"label":"Key Notes","value":"Saffron, Niacinamide, Hyaluronic Acid"},{"label":"Origin","value":"Small-Batch Crafted"}]'::jsonb,
    '["skincare","serum","bestseller","deal"]'::jsonb,
    '["/assets/aistudio/Gold_Ring_and_Amber_Vase_Still_Life_2305c995.png"]'::jsonb,
    '[]'::jsonb, 'serum', 'amber', TRUE, TRUE, 20, TRUE, TRUE, 'local', '2026-01-10T09:00:00.000Z'
  ),
  (
    'prod-velvet-oud-extrait', 'velvet-oud-extrait-de-parfum',
    'Velvet Oud Extrait de Parfum', 'Warm Amber, Smoked Wood & Rose', 'Signature Perfume', 'fragrance',
    'An opulent evening fragrance balancing velvet damask rose with resinous oud wood and warm vanilla amber for remarkable all-day projection.',
    '["Extrait concentration for 10+ hour skin longevity","Balanced unisex woody-amber signature","Heavy glass flacon with satin-gold collar"]'::jsonb,
    '[{"label":"Concentration","value":"Extrait de Parfum (28%)"},{"label":"Size","value":"50 ml / 100 ml"},{"label":"Sillage","value":"Moderate to Strong"}]'::jsonb,
    '["fragrance","oud","bestseller","deal"]'::jsonb,
    '[]'::jsonb, '[]'::jsonb, 'perfume', 'burgundy', TRUE, TRUE, 15, TRUE, TRUE, 'local', '2026-01-12T10:00:00.000Z'
  ),
  (
    'prod-damask-rose-mist', 'damask-rose-hydrosol-mist',
    'Damask Rose Hydrosol Mist', 'Cooling Toner & Refreshing Veil', 'Botanical Mist', 'skincare',
    'Pure steam-distilled damask rose mist that calms stressed skin, refines texture, and adds an effortless dewy refresh before serums or makeup.',
    '["Fine atomizer delivers a whisper-light cloud","Alcohol-free, gentle botanical hydration","Doubles as a midday calming facial spritz"]'::jsonb,
    '[{"label":"Volume","value":"100 ml"},{"label":"Skin Type","value":"All Skin Types"},{"label":"Packaging","value":"UV-Protective Glass"}]'::jsonb,
    '["skincare","mist","popular"]'::jsonb,
    '[]'::jsonb, '[]'::jsonb, 'mist', 'rose', TRUE, FALSE, NULL, TRUE, TRUE, 'local', '2026-01-18T11:30:00.000Z'
  ),
  (
    'prod-neroli-barrier-cream', 'neroli-silk-barrier-cream',
    'Neroli Silk Barrier Cream', 'Ceramide Nourishment & Velvet Finish', 'Moisturizing Cream', 'skincare',
    'A whipped ceramide and shea barrier cream scented delicately with neroli blossom to seal in moisture overnight and leave skin supple.',
    '["Supports resilient skin barrier overnight","Plush, cushioned texture without greasy shine","Pairs seamlessly with Vitamin C or saffron serums"]'::jsonb,
    '[{"label":"Net Weight","value":"50 g"},{"label":"Key Actives","value":"Ceramides, Squalane, Neroli"},{"label":"Finish","value":"Soft Satin"}]'::jsonb,
    '["skincare","cream","popular"]'::jsonb,
    '[]'::jsonb, '[]'::jsonb, 'cream', 'travertine', TRUE, FALSE, NULL, TRUE, TRUE, 'local', '2026-01-24T12:00:00.000Z'
  ),
  (
    'prod-cedar-amber-candle', 'cedar-amber-apothecary-candle',
    'Cedar & Amber Apothecary Candle', 'Slow-Burn Soy Wax Sanctuary', 'Home Fragrance', 'home-rituals',
    'Hand-poured botanical soy candle uniting warm cedarwood, crushed cardamom, and soft golden amber for up to 50 hours of tranquil ambiance.',
    '["Clean-burning natural cotton wick","Even scent throw tailored for lounges and bedrooms","Reusable matte amber glass vessel"]'::jsonb,
    '[{"label":"Burn Time","value":"45–50 Hours"},{"label":"Weight","value":"220 g"},{"label":"Wax","value":"100% Soy Blend"}]'::jsonb,
    '["home","candle","popular"]'::jsonb,
    '[]'::jsonb, '[]'::jsonb, 'candle', 'emerald', FALSE, FALSE, NULL, TRUE, TRUE, 'local', '2026-02-02T14:15:00.000Z'
  ),
  (
    'prod-royal-ritual-coffret', 'royal-ritual-gift-coffret',
    'Royal Ritual Gift Coffret', 'Saffron Serum + Velvet Oud + Rose Mist', 'Gift Box', 'gift-sets',
    'Our signature three-piece presentation box dressed in burgundy ribbon and gold foil—ready for weddings, anniversaries, and refined gifting.',
    '["Includes three full-size signature favorites","Complimentary handwritten note card available","Protected inside custom rigid keepsake packaging"]'::jsonb,
    '[{"label":"Contents","value":"3 Full-Size Icons"},{"label":"Packaging","value":"Ribbon Keepsake Box"},{"label":"Savings","value":"25% Off Bundle Value"}]'::jsonb,
    '["gift-sets","bundle","deal","popular"]'::jsonb,
    '[]'::jsonb, '[]'::jsonb, 'box', 'burgundy', TRUE, TRUE, 25, TRUE, TRUE, 'local', '2026-02-10T16:00:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Product variants
INSERT INTO public.product_variants (
  id, product_id, title, sku, price, compare_at_price, stock, available_for_sale, swatch_color, sort_order
) VALUES
  ('v-saffron-30', 'prod-saffron-radiance-serum', '30 ml', 'MP-SR-030', 2240, 2800, 34, TRUE, NULL, 0),
  ('v-saffron-50', 'prod-saffron-radiance-serum', '50 ml', 'MP-SR-050', 3120, 3900, 18, TRUE, NULL, 1),
  ('v-oud-50', 'prod-velvet-oud-extrait', '50 ml', 'MP-VO-050', 3400, 4000, 22, TRUE, NULL, 0),
  ('v-oud-100', 'prod-velvet-oud-extrait', '100 ml', 'MP-VO-100', 5525, 6500, 14, TRUE, NULL, 1),
  ('v-rose-100', 'prod-damask-rose-mist', '100 ml', 'MP-RM-100', 1650, NULL, 42, TRUE, NULL, 0),
  ('v-neroli-50', 'prod-neroli-barrier-cream', '50 g Jar', 'MP-NC-050', 2650, NULL, 27, TRUE, NULL, 0),
  ('v-candle-220', 'prod-cedar-amber-candle', '220 g Vessel', 'MP-CA-220', 2400, NULL, 20, TRUE, NULL, 0),
  ('v-coffret-std', 'prod-royal-ritual-coffret', '3-Piece Coffret', 'MP-RC-003', 5850, 7800, 15, TRUE, NULL, 0)
ON CONFLICT (id) DO NOTHING;

-- 8. Seed product reviews
INSERT INTO public.product_reviews (
  id, product_handle, author_name, city, rating, title, comment, verified_purchase, created_at
) VALUES
  (
    'rev-seed-1', 'saffron-radiance-elixir-serum', 'Ayesha K.', 'Lahore', 5,
    'Gentle glow from the first week',
    'Absorbs smoothly even in warm weather and arrived neatly wrapped with Cash on Delivery right on time.',
    TRUE, '2026-02-12T10:30:00.000Z'
  ),
  (
    'rev-seed-2', 'velvet-oud-extrait-de-parfum', 'Hamza R.', 'Karachi', 5,
    'Impressive longevity',
    'Subtle rose opening that settles into a rich, warm wood all evening. Easily worth every rupee.',
    TRUE, '2026-02-18T14:20:00.000Z'
  ),
  (
    'rev-seed-3', 'royal-ritual-gift-coffret', 'Sana M.', 'Islamabad', 5,
    'Beautiful presentation for gifting',
    'Ordered via JazzCash as an anniversary gift—packaging felt truly boutique and dispatch was super quick.',
    TRUE, '2026-02-24T09:45:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;

-- 9. Initial activity log
INSERT INTO public.activity_logs (id, action, section, item, created_at)
VALUES (
  'log-seed-1', 'Updated', 'Settings', 'Initialized Mighty Product storefront catalog', '2026-02-25T08:00:00.000Z'
)
ON CONFLICT (id) DO NOTHING;
