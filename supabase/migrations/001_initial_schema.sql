-- ============================================================================
-- DealShelf Affiliate Marketing Platform
-- Migration 001: Core Schema, Constraints, Indexes, Triggers & RPCs
-- Run in Supabase SQL Editor or via `supabase db push`
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ----------------------------------------------------------------------------
-- Helper: updated_at trigger function
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. user_roles (protected role assignment table)
-- ----------------------------------------------------------------------------
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'editor', 'admin')),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_roles_role on public.user_roles(role);

create trigger trg_user_roles_updated_at
  before update on public.user_roles
  for each row execute function public.handle_updated_at();

-- Auto-create profile and default 'user' role on auth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Security-definer helper for RLS checks (avoids recursive policies)
create or replace function public.is_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = coalesce(check_user_id, auth.uid())
      and role = 'admin'
  );
$$;

create or replace function public.is_staff(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = coalesce(check_user_id, auth.uid())
      and role in ('admin', 'editor')
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. categories
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  icon_name text,
  display_order integer not null default 0,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  meta_title text,
  meta_description text,
  og_image_url text,
  canonical_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_active_order on public.categories(is_active, display_order);
create index if not exists idx_categories_parent on public.categories(parent_id);

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. brands
-- ----------------------------------------------------------------------------
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  logo_url text,
  website_url text,
  description text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  meta_title text,
  meta_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_brands_slug on public.brands(slug);
create index if not exists idx_brands_active on public.brands(is_active, is_featured);

create trigger trg_brands_updated_at
  before update on public.brands
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. affiliate_stores
-- ----------------------------------------------------------------------------
create table if not exists public.affiliate_stores (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  logo_url text,
  website_url text not null,
  allowed_domains text[] not null default '{}',
  tracking_param_template text,
  description text,
  partnership_status text not null default 'unverified'
    check (partnership_status in ('unverified', 'pending', 'active', 'inactive')),
  is_featured boolean not null default false,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stores_slug on public.affiliate_stores(slug);
create index if not exists idx_stores_active_order on public.affiliate_stores(is_active, display_order);

create trigger trg_stores_updated_at
  before update on public.affiliate_stores
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 6. products
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  short_description text,
  description text,
  category_id uuid references public.categories(id) on delete restrict,
  brand_id uuid references public.brands(id) on delete set null,
  primary_store_id uuid references public.affiliate_stores(id) on delete set null,
  affiliate_url text not null,
  current_price numeric(12, 2) not null check (current_price >= 0),
  original_price numeric(12, 2) check (original_price is null or original_price >= 0),
  discount_percent numeric(5, 2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  currency text not null default 'INR',
  availability text not null default 'in_stock'
    check (availability in ('in_stock', 'out_of_stock', 'limited', 'unknown')),
  price_verified boolean not null default false,
  last_price_verified_at timestamptz,
  specifications jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  badge_text text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'scheduled', 'archived')),
  scheduled_at timestamptz,
  is_featured boolean not null default false,
  is_trending boolean not null default false,
  is_best_deal boolean not null default false,
  click_count integer not null default 0,
  view_count integer not null default 0,
  rating_avg numeric(3, 2) not null default 0,
  review_count integer not null default 0,
  meta_title text,
  meta_description text,
  og_image_url text,
  canonical_url text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_slug on public.products(slug);
create index if not exists idx_products_status_created on public.products(status, created_at desc);
create index if not exists idx_products_category on public.products(category_id, status);
create index if not exists idx_products_brand on public.products(brand_id, status);
create index if not exists idx_products_store on public.products(primary_store_id, status);
create index if not exists idx_products_price on public.products(current_price);
create index if not exists idx_products_discount on public.products(discount_percent desc);
create index if not exists idx_products_popularity on public.products(click_count desc, view_count desc);
create index if not exists idx_products_flags on public.products(status, is_featured, is_trending, is_best_deal);
create index if not exists idx_products_tags on public.products using gin(tags);
create index if not exists idx_products_title_trgm on public.products using gin(title gin_trgm_ops);

-- Automatically calculate discount_percent when prices change
create or replace function public.handle_product_discount()
returns trigger
language plpgsql
as $$
begin
  if new.original_price is not null and new.original_price > new.current_price and new.original_price > 0 then
    new.discount_percent = round(((new.original_price - new.current_price) / new.original_price) * 100, 2);
  else
    new.discount_percent = 0;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_products_discount_and_updated
  before insert or update on public.products
  for each row execute function public.handle_product_discount();

-- Log verified price changes into product_price_history automatically
create or replace function public.handle_product_price_history()
returns trigger
language plpgsql
as $$
begin
  if (tg_op = 'INSERT' and new.price_verified = true)
     or (tg_op = 'UPDATE' and new.price_verified = true and (
           old.current_price is distinct from new.current_price
           or old.original_price is distinct from new.original_price
           or old.price_verified is distinct from new.price_verified
         )) then
    insert into public.product_price_history (
      product_id, store_id, price, original_price, currency, is_verified, source
    )
    values (
      new.id, new.primary_store_id, new.current_price, new.original_price, new.currency, true, 'admin_update'
    );
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. product_images
-- ----------------------------------------------------------------------------
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  alt_text text,
  display_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product on public.product_images(product_id, display_order);

-- ----------------------------------------------------------------------------
-- 8. affiliate_links (multi-store offers & verified price comparison)
-- ----------------------------------------------------------------------------
create table if not exists public.affiliate_links (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  store_id uuid not null references public.affiliate_stores(id) on delete cascade,
  affiliate_url text not null,
  price numeric(12, 2) not null check (price >= 0),
  original_price numeric(12, 2) check (original_price is null or original_price >= 0),
  currency text not null default 'INR',
  availability text not null default 'in_stock'
    check (availability in ('in_stock', 'out_of_stock', 'limited', 'unknown')),
  price_verified boolean not null default false,
  last_checked_at timestamptz,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, store_id)
);

create index if not exists idx_affiliate_links_product on public.affiliate_links(product_id, is_active);
create index if not exists idx_affiliate_links_store on public.affiliate_links(store_id);

create trigger trg_affiliate_links_updated_at
  before update on public.affiliate_links
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 9. campaigns
-- ----------------------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  description text,
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 10. deals & deal_products
-- ----------------------------------------------------------------------------
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  discount_label text,
  discount_percent numeric(5, 2) check (discount_percent is null or (discount_percent >= 0 and discount_percent <= 100)),
  store_id uuid references public.affiliate_stores(id) on delete set null,
  banner_url text,
  start_date timestamptz not null default now(),
  expiry_date timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'expired', 'archived')),
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_deals_status_dates on public.deals(status, start_date, expiry_date);

create trigger trg_deals_updated_at
  before update on public.deals
  for each row execute function public.handle_updated_at();

create table if not exists public.deal_products (
  deal_id uuid not null references public.deals(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  deal_price numeric(12, 2) check (deal_price is null or deal_price >= 0),
  display_order integer not null default 0,
  primary key (deal_id, product_id)
);

-- ----------------------------------------------------------------------------
-- 11. banners
-- ----------------------------------------------------------------------------
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text not null,
  mobile_image_url text,
  cta_text text default 'Shop Deal',
  cta_url text not null default '/products',
  placement text not null default 'hero'
    check (placement in ('hero', 'mid', 'sidebar', 'strip')),
  display_order integer not null default 0,
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_banners_active_placement on public.banners(is_active, placement, display_order);

create trigger trg_banners_updated_at
  before update on public.banners
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 12. homepage_sections
-- ----------------------------------------------------------------------------
create table if not exists public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  section_key text not null unique,
  title text not null,
  subtitle text,
  section_type text not null
    check (section_type in ('hero', 'categories', 'featured', 'trending', 'best_deals', 'latest', 'recommended', 'stores', 'recently_added', 'coupons', 'promo_banner')),
  display_order integer not null default 0,
  item_limit integer not null default 8 check (item_limit between 1 and 40),
  is_visible boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_homepage_sections_order on public.homepage_sections(is_visible, display_order);

create trigger trg_homepage_sections_updated_at
  before update on public.homepage_sections
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 13. wishlist
-- ----------------------------------------------------------------------------
create table if not exists public.wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index if not exists idx_wishlist_user on public.wishlist(user_id, created_at desc);
create index if not exists idx_wishlist_product on public.wishlist(product_id);

-- ----------------------------------------------------------------------------
-- 14. recently_viewed
-- ----------------------------------------------------------------------------
create table if not exists public.recently_viewed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index if not exists idx_recently_viewed_user on public.recently_viewed(user_id, viewed_at desc);

-- ----------------------------------------------------------------------------
-- 15. coupons
-- ----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  store_id uuid references public.affiliate_stores(id) on delete cascade,
  title text not null,
  description text,
  discount_label text,
  minimum_order numeric(12, 2),
  terms text,
  expiry_date timestamptz,
  is_verified boolean not null default false,
  is_active boolean not null default true,
  copy_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coupons_active_store on public.coupons(is_active, store_id, expiry_date);

create trigger trg_coupons_updated_at
  before update on public.coupons
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 16. product_price_history
-- ----------------------------------------------------------------------------
create table if not exists public.product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  store_id uuid references public.affiliate_stores(id) on delete set null,
  price numeric(12, 2) not null check (price >= 0),
  original_price numeric(12, 2) check (original_price is null or original_price >= 0),
  currency text not null default 'INR',
  is_verified boolean not null default true,
  source text not null default 'admin_update',
  recorded_at timestamptz not null default now()
);

create index if not exists idx_price_history_product on public.product_price_history(product_id, recorded_at desc);

create trigger trg_products_price_history
  after insert or update on public.products
  for each row execute function public.handle_product_price_history();

-- ----------------------------------------------------------------------------
-- 17. reviews
-- ----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  reviewer_name text not null default 'Customer',
  rating integer not null check (rating between 1 and 5),
  title text,
  comment text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_verified_purchase boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_product_status on public.reviews(product_id, status, created_at desc);

create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.handle_updated_at();

-- Recompute product rating_avg & review_count on approved reviews
create or replace function public.handle_review_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_product_id uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
  set
    rating_avg = coalesce((
      select round(avg(r.rating)::numeric, 2)
      from public.reviews r
      where r.product_id = target_product_id and r.status = 'approved'
    ), 0),
    review_count = (
      select count(*)
      from public.reviews r
      where r.product_id = target_product_id and r.status = 'approved'
    )
  where p.id = target_product_id;
  return null;
end;
$$;

create trigger trg_reviews_stats
  after insert or update or delete on public.reviews
  for each row execute function public.handle_review_stats();

-- ----------------------------------------------------------------------------
-- 18. notifications
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text not null default 'announcement'
    check (type in ('info', 'deal', 'announcement', 'warning')),
  link_url text,
  is_active boolean not null default true,
  starts_at timestamptz default now(),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notifications_active on public.notifications(is_active, starts_at, expires_at);

create trigger trg_notifications_updated_at
  before update on public.notifications
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 19. website_settings (singleton config row id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.website_settings (
  id integer primary key default 1 check (id = 1),
  site_name text not null default 'DealShelf',
  site_tagline text not null default 'Curated Products & Verified Deals',
  site_description text not null default 'Discover curated deals, price comparisons, and active coupons across trusted retail categories.',
  logo_url text,
  favicon_url text,
  contact_email text not null default 'support@dealshelf.example.com',
  social_links jsonb not null default '{"twitter":"","instagram":"","youtube":"","telegram":""}'::jsonb,
  footer_text text not null default '© 2026 DealShelf. Independent product discovery platform.',
  currency_code text not null default 'INR',
  currency_symbol text not null default '₹',
  primary_color text not null default '#0F4C81',
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'We are performing scheduled updates. Please check back shortly.',
  affiliate_disclosure text not null default 'DealShelf may earn a commission when you purchase through links on our site, at no extra cost to you. Prices and availability can change at the retailer store and are only marked verified when recently confirmed.',
  about_content text not null default 'DealShelf is a product discovery and deal curation platform built to help shoppers compare listings, discover active coupons, and track price drops across online retailers.',
  privacy_policy text not null default 'We collect minimal information required to provide account features such as saved wishlists and anonymous aggregate click analytics. We do not sell personal data to third parties.',
  terms_conditions text not null default 'Product listings and affiliate links redirect to third-party retail websites. Purchases, shipping, returns, and warranties are handled solely by the respective retailer.',
  default_meta_title text not null default 'DealShelf — Smart Product & Deal Discovery',
  default_meta_description text not null default 'Browse curated electronics, fashion, home essentials, and active coupons with transparent affiliate disclosures.',
  default_og_image text,
  canonical_base_url text,
  updated_at timestamptz not null default now()
);

create trigger trg_website_settings_updated_at
  before update on public.website_settings
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 20. admin_activity_logs
-- ----------------------------------------------------------------------------
create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  entity_label text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_logs_created on public.admin_activity_logs(created_at desc);
create index if not exists idx_admin_logs_entity on public.admin_activity_logs(entity_type, created_at desc);

-- ----------------------------------------------------------------------------
-- 21. click_events (privacy-safe affiliate click tracking)
-- ----------------------------------------------------------------------------
create table if not exists public.click_events (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  store_id uuid references public.affiliate_stores(id) on delete set null,
  affiliate_link_id uuid references public.affiliate_links(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  session_hash text,
  source_page text,
  referrer text,
  device_type text check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  is_bot boolean not null default false,
  is_internal boolean not null default false,
  clicked_at timestamptz not null default now()
);

create index if not exists idx_click_events_clicked_at on public.click_events(clicked_at desc);
create index if not exists idx_click_events_product on public.click_events(product_id, clicked_at desc);
create index if not exists idx_click_events_store on public.click_events(store_id, clicked_at desc);
create index if not exists idx_click_events_campaign on public.click_events(campaign_id, clicked_at desc);
create index if not exists idx_click_events_valid on public.click_events(is_bot, is_internal, clicked_at desc);

-- ----------------------------------------------------------------------------
-- 22. traffic_events (privacy-safe page view analytics, no raw IP/PII)
-- ----------------------------------------------------------------------------
create table if not exists public.traffic_events (
  id uuid primary key default gen_random_uuid(),
  session_hash text not null,
  path text not null,
  referrer text,
  device_type text check (device_type in ('mobile', 'tablet', 'desktop', 'unknown')),
  campaign_id uuid references public.campaigns(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_traffic_events_created on public.traffic_events(created_at desc);
create index if not exists idx_traffic_events_path on public.traffic_events(path, created_at desc);
create index if not exists idx_traffic_events_session on public.traffic_events(session_hash, created_at desc);

-- ----------------------------------------------------------------------------
-- RPC Functions (Secure & Indexed)
-- ----------------------------------------------------------------------------

-- Automatically mark expired deals
create or replace function public.expire_deals()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer;
begin
  update public.deals
  set status = 'expired', updated_at = now()
  where status = 'published'
    and expiry_date is not null
    and expiry_date < now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- Increment coupon copy count safely
create or replace function public.increment_coupon_copy(p_coupon_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.coupons
  set copy_count = copy_count + 1
  where id = p_coupon_id and is_active = true;
end;
$$;

-- Increment product view count safely
create or replace function public.increment_product_view(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.products
  set view_count = view_count + 1
  where id = p_product_id and status = 'published';
end;
$$;

-- Record non-admin click event safely via RPC (fallback when Edge Function URL not used)
create or replace function public.record_product_click(
  p_product_id uuid,
  p_store_id uuid default null,
  p_affiliate_link_id uuid default null,
  p_campaign_id uuid default null,
  p_session_hash text default null,
  p_source_page text default null,
  p_referrer text default null,
  p_device_type text default 'unknown'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid := gen_random_uuid();
  v_dest_url text;
  v_store_id uuid;
  v_allowed_domains text[];
  v_host text;
  v_is_admin boolean := public.is_staff(auth.uid());
  v_domain_ok boolean := false;
begin
  if p_affiliate_link_id is not null then
    select al.affiliate_url, al.store_id, s.allowed_domains
    into v_dest_url, v_store_id, v_allowed_domains
    from public.affiliate_links al
    join public.affiliate_stores s on s.id = al.store_id
    where al.id = p_affiliate_link_id
      and al.product_id = p_product_id
      and al.is_active = true
      and s.is_active = true;
  else
    select p.affiliate_url, coalesce(p_store_id, p.primary_store_id), s.allowed_domains
    into v_dest_url, v_store_id, v_allowed_domains
    from public.products p
    left join public.affiliate_stores s on s.id = coalesce(p_store_id, p.primary_store_id)
    where p.id = p_product_id
      and p.status = 'published';
  end if;

  if v_dest_url is null or v_dest_url !~* '^https://' then
    return jsonb_build_object('ok', false, 'error', 'Invalid or unavailable affiliate destination');
  end if;

  -- Extract hostname and verify against store allowed_domains if configured
  v_host := lower(split_part(split_part(regexp_replace(v_dest_url, '^https?://', ''), '/', 1), ':', 1));
  if v_allowed_domains is not null and array_length(v_allowed_domains, 1) > 0 then
    select exists (
      select 1 from unnest(v_allowed_domains) d
      where v_host = lower(d) or v_host like '%.' || lower(d)
    ) into v_domain_ok;
    if not v_domain_ok then
      return jsonb_build_object('ok', false, 'error', 'Destination domain is not approved for this store');
    end if;
  end if;

  insert into public.click_events (
    event_id, product_id, store_id, affiliate_link_id, campaign_id,
    user_id, session_hash, source_page, referrer, device_type,
    is_bot, is_internal
  )
  values (
    v_event_id, p_product_id, v_store_id, p_affiliate_link_id, p_campaign_id,
    auth.uid(), left(p_session_hash, 128), left(p_source_page, 256), left(p_referrer, 512),
    case when p_device_type in ('mobile', 'tablet', 'desktop') then p_device_type else 'unknown' end,
    false, v_is_admin
  );

  if not v_is_admin then
    update public.products
    set click_count = click_count + 1
    where id = p_product_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'event_id', v_event_id,
    'redirect_url', v_dest_url,
    'store_id', v_store_id,
    'is_internal', v_is_admin
  );
end;
$$;

-- Admin Dashboard Statistics RPC (real database numbers only)
create or replace function public.get_admin_dashboard_stats(
  p_start_date timestamptz default (now() - interval '30 days'),
  p_end_date timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Unauthorized: staff access required';
  end if;

  select jsonb_build_object(
    'total_products', (select count(*) from public.products),
    'active_products', (select count(*) from public.products where status = 'published'),
    'draft_products', (select count(*) from public.products where status = 'draft'),
    'scheduled_products', (select count(*) from public.products where status = 'scheduled'),
    'total_categories', (select count(*) from public.categories),
    'total_stores', (select count(*) from public.affiliate_stores),
    'total_clicks', (
      select count(*) from public.click_events
      where is_bot = false and is_internal = false
    ),
    'range_clicks', (
      select count(*) from public.click_events
      where is_bot = false and is_internal = false
        and clicked_at between p_start_date and p_end_date
    ),
    'unique_visitors_range', (
      select count(distinct session_hash) from public.traffic_events
      where created_at between p_start_date and p_end_date
    ),
    'clicks_today', (
      select count(*) from public.click_events
      where is_bot = false and is_internal = false
        and clicked_at >= date_trunc('day', now())
    ),
    'clicks_week', (
      select count(*) from public.click_events
      where is_bot = false and is_internal = false
        and clicked_at >= date_trunc('week', now())
    ),
    'clicks_month', (
      select count(*) from public.click_events
      where is_bot = false and is_internal = false
        and clicked_at >= date_trunc('month', now())
    ),
    'daily_clicks', coalesce((
      select jsonb_agg(row_to_json(d) order by d.day)
      from (
        select
          to_char(date_trunc('day', ce.clicked_at), 'YYYY-MM-DD') as day,
          count(*) as clicks,
          count(distinct ce.session_hash) as unique_sessions
        from public.click_events ce
        where ce.is_bot = false and ce.is_internal = false
          and ce.clicked_at between p_start_date and p_end_date
        group by 1
      ) d
    ), '[]'::jsonb),
    'top_products', coalesce((
      select jsonb_agg(row_to_json(tp))
      from (
        select p.id, p.title, p.slug, p.current_price, count(ce.id) as clicks
        from public.click_events ce
        join public.products p on p.id = ce.product_id
        where ce.is_bot = false and ce.is_internal = false
          and ce.clicked_at between p_start_date and p_end_date
        group by p.id, p.title, p.slug, p.current_price
        order by clicks desc
        limit 10
      ) tp
    ), '[]'::jsonb),
    'top_stores', coalesce((
      select jsonb_agg(row_to_json(ts))
      from (
        select s.id, s.name, count(ce.id) as clicks
        from public.click_events ce
        join public.affiliate_stores s on s.id = ce.store_id
        where ce.is_bot = false and ce.is_internal = false
          and ce.clicked_at between p_start_date and p_end_date
        group by s.id, s.name
        order by clicks desc
        limit 10
      ) ts
    ), '[]'::jsonb),
    'top_categories', coalesce((
      select jsonb_agg(row_to_json(tc))
      from (
        select c.id, c.name, count(ce.id) as clicks
        from public.click_events ce
        join public.products p on p.id = ce.product_id
        join public.categories c on c.id = p.category_id
        where ce.is_bot = false and ce.is_internal = false
          and ce.clicked_at between p_start_date and p_end_date
        group by c.id, c.name
        order by clicks desc
        limit 10
      ) tc
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;
