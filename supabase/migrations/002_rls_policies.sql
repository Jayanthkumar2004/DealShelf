-- ============================================================================
-- DealShelf Affiliate Marketing Platform
-- Migration 002: Strict Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.affiliate_stores enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.affiliate_links enable row level security;
alter table public.campaigns enable row level security;
alter table public.deals enable row level security;
alter table public.deal_products enable row level security;
alter table public.banners enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.wishlist enable row level security;
alter table public.recently_viewed enable row level security;
alter table public.coupons enable row level security;
alter table public.product_price_history enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.website_settings enable row level security;
alter table public.admin_activity_logs enable row level security;
alter table public.click_events enable row level security;
alter table public.traffic_events enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Admin can manage profiles" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- user_roles (strictly admin-only writes; prevent privilege escalation)
-- ----------------------------------------------------------------------------
create policy "Users can read own role" on public.user_roles
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Only admins manage roles" on public.user_roles
  for insert with check (public.is_admin());

create policy "Only admins update roles" on public.user_roles
  for update using (public.is_admin()) with check (public.is_admin());

create policy "Only admins delete roles" on public.user_roles
  for delete using (public.is_admin());

-- ----------------------------------------------------------------------------
-- Catalog tables: Public read published/active, staff/admin write
-- ----------------------------------------------------------------------------
create policy "Public read active categories" on public.categories
  for select using (is_active = true or public.is_staff());

create policy "Staff manage categories" on public.categories
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active brands" on public.brands
  for select using (is_active = true or public.is_staff());

create policy "Staff manage brands" on public.brands
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active affiliate stores" on public.affiliate_stores
  for select using (is_active = true or public.is_staff());

create policy "Staff manage affiliate stores" on public.affiliate_stores
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read published products" on public.products
  for select using (
    (status = 'published' and (scheduled_at is null or scheduled_at <= now()))
    or public.is_staff()
  );

create policy "Staff manage products" on public.products
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read product images" on public.product_images
  for select using (
    exists (
      select 1 from public.products p
      where p.id = product_id and (p.status = 'published' or public.is_staff())
    )
  );

create policy "Staff manage product images" on public.product_images
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active affiliate links" on public.affiliate_links
  for select using (
    (is_active = true and exists (
      select 1 from public.products p where p.id = product_id and p.status = 'published'
    ))
    or public.is_staff()
  );

create policy "Staff manage affiliate links" on public.affiliate_links
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active campaigns" on public.campaigns
  for select using (is_active = true or public.is_staff());

create policy "Staff manage campaigns" on public.campaigns
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read published deals" on public.deals
  for select using (
    (status = 'published' and (expiry_date is null or expiry_date >= now()))
    or public.is_staff()
  );

create policy "Staff manage deals" on public.deals
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read deal products" on public.deal_products
  for select using (
    exists (
      select 1 from public.deals d
      where d.id = deal_id and (d.status = 'published' or public.is_staff())
    )
  );

create policy "Staff manage deal products" on public.deal_products
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active banners" on public.banners
  for select using (
    (is_active = true
      and (start_date is null or start_date <= now())
      and (end_date is null or end_date >= now()))
    or public.is_staff()
  );

create policy "Staff manage banners" on public.banners
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read visible homepage sections" on public.homepage_sections
  for select using (is_visible = true or public.is_staff());

create policy "Staff manage homepage sections" on public.homepage_sections
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active coupons" on public.coupons
  for select using (
    (is_active = true and (expiry_date is null or expiry_date >= now()))
    or public.is_staff()
  );

create policy "Staff manage coupons" on public.coupons
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read verified price history" on public.product_price_history
  for select using (is_verified = true or public.is_staff());

create policy "Staff manage price history" on public.product_price_history
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read active notifications" on public.notifications
  for select using (
    (is_active = true
      and (starts_at is null or starts_at <= now())
      and (expires_at is null or expires_at >= now()))
    or public.is_staff()
  );

create policy "Staff manage notifications" on public.notifications
  for all using (public.is_staff()) with check (public.is_staff());

create policy "Public read website settings" on public.website_settings
  for select using (true);

create policy "Only admins update website settings" on public.website_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- User-owned tables: wishlist, recently_viewed, reviews
-- ----------------------------------------------------------------------------
create policy "Users manage own wishlist" on public.wishlist
  for select using (auth.uid() = user_id or public.is_staff());

create policy "Users insert own wishlist" on public.wishlist
  for insert with check (auth.uid() = user_id);

create policy "Users delete own wishlist" on public.wishlist
  for delete using (auth.uid() = user_id);

create policy "Users manage own recently viewed" on public.recently_viewed
  for select using (auth.uid() = user_id);

create policy "Users insert own recently viewed" on public.recently_viewed
  for insert with check (auth.uid() = user_id);

create policy "Users update own recently viewed" on public.recently_viewed
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users delete own recently viewed" on public.recently_viewed
  for delete using (auth.uid() = user_id);

create policy "Public read approved reviews" on public.reviews
  for select using (status = 'approved' or auth.uid() = user_id or public.is_staff());

create policy "Authenticated users submit pending reviews" on public.reviews
  for insert with check (auth.uid() = user_id and status = 'pending');

create policy "Users update own pending reviews" on public.reviews
  for update using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'pending');

create policy "Staff moderate reviews" on public.reviews
  for all using (public.is_staff()) with check (public.is_staff());

-- ----------------------------------------------------------------------------
-- Logs & Analytics tables
-- ----------------------------------------------------------------------------
create policy "Staff read admin activity logs" on public.admin_activity_logs
  for select using (public.is_staff());

create policy "Staff insert admin activity logs" on public.admin_activity_logs
  for insert with check (public.is_staff() and admin_id = auth.uid());

-- Click events are written via SECURITY DEFINER RPC or Edge Function (service role)
create policy "Staff read click events" on public.click_events
  for select using (public.is_staff());

-- Traffic events allow anonymous insert with strict payload validation (no PII)
create policy "Anyone can record anonymous traffic event" on public.traffic_events
  for insert with check (
    char_length(session_hash) between 8 and 128
    and char_length(path) between 1 and 256
  );

create policy "Staff read traffic events" on public.traffic_events
  for select using (public.is_staff());
