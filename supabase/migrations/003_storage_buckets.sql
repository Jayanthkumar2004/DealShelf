-- ============================================================================
-- DealShelf Affiliate Marketing Platform
-- Migration 003: Supabase Storage Buckets & Security Policies
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('products', 'products', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('categories', 'categories', true, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('brands', 'brands', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('stores', 'stores', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('banners', 'banners', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('site-assets', 'site-assets', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/x-icon'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public read access for catalog assets
drop policy if exists "Public read catalog storage" on storage.objects;
create policy "Public read catalog storage" on storage.objects
  for select using (
    bucket_id in ('products', 'categories', 'brands', 'stores', 'banners', 'site-assets')
  );

-- Staff/Admin only upload
drop policy if exists "Staff upload catalog storage" on storage.objects;
create policy "Staff upload catalog storage" on storage.objects
  for insert with check (
    bucket_id in ('products', 'categories', 'brands', 'stores', 'banners', 'site-assets')
    and public.is_staff()
  );

-- Staff/Admin only update
drop policy if exists "Staff update catalog storage" on storage.objects;
create policy "Staff update catalog storage" on storage.objects
  for update using (
    bucket_id in ('products', 'categories', 'brands', 'stores', 'banners', 'site-assets')
    and public.is_staff()
  );

-- Staff/Admin only delete
drop policy if exists "Staff delete catalog storage" on storage.objects;
create policy "Staff delete catalog storage" on storage.objects
  for delete using (
    bucket_id in ('products', 'categories', 'brands', 'stores', 'banners', 'site-assets')
    and public.is_staff()
  );
