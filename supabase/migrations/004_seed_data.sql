-- ============================================================================
-- DealShelf Affiliate Marketing Platform
-- Migration 004: Initial Starter Data (Editable from Admin Panel)
-- Note: Store partnership_status is set to 'unverified' until you obtain
-- official affiliate program approval and enter your real affiliate URLs.
-- Prices are starter examples marked price_verified = false.
-- ============================================================================

-- Singleton Website Settings
insert into public.website_settings (id, site_name, site_tagline, currency_code, currency_symbol)
values (1, 'DealShelf', 'Curated Products & Deals Discovery', 'INR', '₹')
on conflict (id) do nothing;

-- Default Homepage Sections (100% manageable from Admin Panel)
insert into public.homepage_sections (section_key, title, subtitle, section_type, display_order, item_limit, is_visible)
values
  ('hero', 'Hero Banners', null, 'hero', 1, 5, true),
  ('popular_categories', 'Popular Categories', 'Browse curated product departments', 'categories', 2, 12, true),
  ('todays_best_deals', 'Today''s Best Deals', 'Top discounts curated across stores', 'best_deals', 3, 8, true),
  ('trending_deals', 'Trending Deals', 'Products shoppers are viewing most', 'trending', 4, 8, true),
  ('featured_products', 'Featured Products', 'Editor-picked listings worth checking', 'featured', 5, 8, true),
  ('featured_stores', 'Featured Stores', 'Browse listings by retail destination', 'stores', 6, 6, true),
  ('latest_products', 'Latest Products', 'Newly listed items in the catalog', 'latest', 7, 8, true),
  ('recommended_products', 'Recommended For You', 'Popular picks based on community interest', 'recommended', 8, 8, true),
  ('active_coupons', 'Active Coupons', 'Copy verified promotional codes before checkout', 'coupons', 9, 6, true),
  ('recently_added', 'Recently Added', 'Fresh updates from the catalog', 'recently_added', 10, 4, true)
on conflict (section_key) do nothing;

-- Starter Categories
insert into public.categories (name, slug, description, icon_name, display_order, is_featured, is_active)
values
  ('Electronics', 'electronics', 'Audio, TVs, cameras, and everyday tech.', 'Cpu', 1, true, true),
  ('Mobiles', 'mobiles', 'Smartphones, chargers, and mobile essentials.', 'Smartphone', 2, true, true),
  ('Laptops', 'laptops', 'Work, student, and creator laptops.', 'Laptop', 3, true, true),
  ('Fashion', 'fashion', 'Apparel, seasonal edits, and essentials.', 'Shirt', 4, true, true),
  ('Men''s Fashion', 'mens-fashion', 'Everyday menswear, shirts, and denim.', 'User', 5, true, true),
  ('Women''s Fashion', 'womens-fashion', 'Ethnic, western, and casual styles.', 'Sparkles', 6, true, true),
  ('Home & Kitchen', 'home-kitchen', 'Appliances, cookware, and home utility.', 'Home', 7, true, true),
  ('Beauty', 'beauty', 'Skincare, grooming, and personal care.', 'Droplets', 8, true, true),
  ('Accessories', 'accessories', 'Watches, bags, wallets, and eyewear.', 'Watch', 9, true, true),
  ('Shoes', 'shoes', 'Running shoes, sneakers, and formals.', 'Footprints', 10, true, true),
  ('Smart Gadgets', 'smart-gadgets', 'Wearables, smart home, and compact tech.', 'Zap', 11, true, true),
  ('Other', 'other', 'Miscellaneous curated discoveries.', 'LayoutGrid', 12, false, true)
on conflict (slug) do nothing;

-- Starter Brands
insert into public.brands (name, slug, website_url, is_featured, is_active)
values
  ('Sony', 'sony', 'https://www.sony.co.in', true, true),
  ('Apple', 'apple', 'https://www.apple.com/in', true, true),
  ('Samsung', 'samsung', 'https://www.samsung.com/in', true, true),
  ('Dell', 'dell', 'https://www.dell.com/en-in', true, true),
  ('HP', 'hp', 'https://www.hp.com/in-en', true, true),
  ('Nike', 'nike', 'https://www.nike.com/in', true, true),
  ('Adidas', 'adidas', 'https://www.adidas.co.in', true, true),
  ('Philips', 'philips', 'https://www.philips.co.in', true, true),
  ('boAt', 'boat', 'https://www.boat-lifestyle.com', true, true),
  ('Logitech', 'logitech', 'https://www.logitech.com/en-in', true, true)
on conflict (slug) do nothing;

-- Starter Affiliate Stores (unverified until you connect official programs)
insert into public.affiliate_stores (name, slug, website_url, allowed_domains, description, partnership_status, is_featured, is_active, display_order)
values
  ('Amazon', 'amazon', 'https://www.amazon.in', array['amazon.in', 'amzn.to', 'amazon.com'], 'Wide catalog across electronics, home, and daily essentials.', 'unverified', true, true, 1),
  ('Flipkart', 'flipkart', 'https://www.flipkart.com', array['flipkart.com', 'fkrt.it'], 'Major Indian marketplace for mobiles, appliances, and fashion.', 'unverified', true, true, 2),
  ('Myntra', 'myntra', 'https://www.myntra.com', array['myntra.com'], 'Curated fashion, footwear, and beauty storefront.', 'unverified', true, true, 3),
  ('Ajio', 'ajio', 'https://www.ajio.com', array['ajio.com'], 'Contemporary fashion and seasonal collections.', 'unverified', true, true, 4),
  ('Croma', 'croma', 'https://www.croma.com', array['croma.com'], 'Consumer electronics, laptops, and large appliances.', 'unverified', true, true, 5)
on conflict (slug) do nothing;

-- Starter Banner
insert into public.banners (title, subtitle, image_url, cta_text, cta_url, placement, display_order, is_active)
values
  (
    'Smart Shopping Starts With Better Comparison',
    'Browse curated electronics, fashion, and home essentials across trusted stores.',
    'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80',
    'Explore Deals',
    '/deals',
    'hero',
    1,
    true
  );

-- Starter Notification
insert into public.notifications (title, message, type, link_url, is_active)
values
  (
    'Transparent Pricing Notice',
    'Prices can change on retailer websites. Listings display a verified badge only when recently confirmed.',
    'announcement',
    '/affiliate-disclosure',
    true
  );
