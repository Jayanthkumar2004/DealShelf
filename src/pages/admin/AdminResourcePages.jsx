import ResourceCrudPage from '../../components/admin/ResourceCrudPage';
import { formatDate } from '../../lib/utils';

export function AdminBrandsPage() {
  return (
    <ResourceCrudPage
      title="Brands"
      subtitle="Manage product brands displayed in filters and product cards."
      table="brands"
      entityType="brand"
      orderBy="name"
      orderAsc
      searchKey="name"
      defaultValues={{ name: '', slug: '', logo_url: '', website_url: '', description: '', is_featured: false, is_active: true }}
      fields={[
        { name: 'name', label: 'Brand Name', required: true },
        { name: 'slug', label: 'Slug', required: true, autoSlugFrom: 'name' },
        { name: 'logo_url', label: 'Logo', type: 'image', bucket: 'brands', allowSvg: true },
        { name: 'website_url', label: 'Website URL', type: 'url', placeholder: 'https://...' },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'is_featured', label: 'Featured Brand', type: 'checkbox' },
        { name: 'is_active', label: 'Active', type: 'checkbox' },
      ]}
      columns={[
        { key: 'name', label: 'Brand', render: (r) => <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{r.logo_url && <img src={r.logo_url} alt="" className="table-thumb" />}<strong>{r.name}</strong></div> },
        { key: 'slug', label: 'Slug' },
        { key: 'is_featured', label: 'Featured', render: (r) => r.is_featured ? <span className="badge badge-brand">Featured</span> : '—' },
        { key: 'is_active', label: 'Status', render: (r) => <span className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}>{r.is_active ? 'Active' : 'Inactive'}</span> },
      ]}
    />
  );
}

export function AdminBannersPage() {
  return (
    <ResourceCrudPage
      title="Banners"
      subtitle="Control hero carousel and promotional banners without editing code."
      table="banners"
      entityType="banner"
      orderBy="display_order"
      orderAsc
      searchKey="title"
      defaultValues={{ title: '', subtitle: '', image_url: '', cta_text: 'Explore Deals', cta_url: '/products', placement: 'hero', display_order: 1, start_date: '', end_date: '', is_active: true }}
      fields={[
        { name: 'title', label: 'Headline', required: true },
        { name: 'subtitle', label: 'Subtitle' },
        { name: 'image_url', label: 'Banner Image', type: 'image', bucket: 'banners', required: true },
        { name: 'cta_text', label: 'Button Label' },
        { name: 'cta_url', label: 'Destination Path / URL', required: true },
        { name: 'placement', label: 'Placement', type: 'select', options: [{ value: 'hero', label: 'Hero Carousel' }, { value: 'mid', label: 'Mid Page' }, { value: 'strip', label: 'Strip' }, { value: 'sidebar', label: 'Sidebar' }] },
        { name: 'display_order', label: 'Display Order', type: 'number' },
        { name: 'start_date', label: 'Start Date', type: 'datetime' },
        { name: 'end_date', label: 'End Date', type: 'datetime' },
        { name: 'is_active', label: 'Active', type: 'checkbox' },
      ]}
      columns={[
        { key: 'title', label: 'Banner', render: (r) => <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><img src={r.image_url} alt="" className="table-thumb" style={{ width: 64 }} /><strong>{r.title}</strong></div> },
        { key: 'placement', label: 'Placement', render: (r) => <span className="badge badge-neutral">{r.placement}</span> },
        { key: 'display_order', label: 'Order' },
        { key: 'is_active', label: 'Status', render: (r) => <span className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}>{r.is_active ? 'Active' : 'Hidden'}</span> },
      ]}
    />
  );
}

export function AdminCouponsPage() {
  return (
    <ResourceCrudPage
      title="Coupons"
      subtitle="Manage store coupon codes, verification flags, and copy counts."
      table="coupons"
      entityType="coupon"
      select="*, affiliate_stores(name)"
      searchKey="code"
      defaultValues={{ code: '', title: '', store_id: '', discount_label: '', description: '', terms: '', expiry_date: '', is_verified: false, is_active: true }}
      fields={[
        { name: 'code', label: 'Coupon Code', required: true, placeholder: 'SAVE20' },
        { name: 'title', label: 'Offer Title', required: true },
        { name: 'store_id', label: 'Store', type: 'lookup', lookupTable: 'affiliate_stores' },
        { name: 'discount_label', label: 'Discount Label', placeholder: '20% Off' },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'terms', label: 'Terms', type: 'textarea' },
        { name: 'expiry_date', label: 'Expiry Date', type: 'datetime' },
        { name: 'is_verified', label: 'Verified Coupon', type: 'checkbox' },
        { name: 'is_active', label: 'Active', type: 'checkbox' },
      ]}
      columns={[
        { key: 'code', label: 'Code', render: (r) => <span className="coupon-code">{r.code}</span> },
        { key: 'title', label: 'Title' },
        { key: 'store', label: 'Store', render: (r) => r.affiliate_stores?.name || 'All Stores' },
        { key: 'expiry_date', label: 'Expires', render: (r) => formatDate(r.expiry_date) },
        { key: 'copy_count', label: 'Copies', render: (r) => <span className="tabular">{r.copy_count || 0}</span> },
        { key: 'is_active', label: 'Status', render: (r) => <span className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}>{r.is_active ? 'Active' : 'Inactive'}</span> },
      ]}
    />
  );
}

export function AdminNotificationsPage() {
  return (
    <ResourceCrudPage
      title="Notifications & Announcements"
      subtitle="Publish deal alerts and site-wide announcement banners."
      table="notifications"
      entityType="notification"
      searchKey="title"
      defaultValues={{ title: '', message: '', type: 'announcement', link_url: '', starts_at: '', expires_at: '', is_active: true }}
      fields={[
        { name: 'title', label: 'Title', required: true },
        { name: 'message', label: 'Message', type: 'textarea', required: true },
        { name: 'type', label: 'Type', type: 'select', options: [{ value: 'announcement', label: 'Announcement' }, { value: 'deal', label: 'Deal Alert' }, { value: 'info', label: 'Info' }, { value: 'warning', label: 'Warning' }] },
        { name: 'link_url', label: 'Link URL (optional)', placeholder: '/deals' },
        { name: 'starts_at', label: 'Starts At', type: 'datetime' },
        { name: 'expires_at', label: 'Expires At', type: 'datetime' },
        { name: 'is_active', label: 'Active', type: 'checkbox' },
      ]}
      columns={[
        { key: 'title', label: 'Title', render: (r) => <strong>{r.title}</strong> },
        { key: 'type', label: 'Type', render: (r) => <span className="badge badge-brand">{r.type}</span> },
        { key: 'message', label: 'Message', render: (r) => <span style={{ color: 'var(--text-secondary)' }}>{r.message.slice(0, 64)}{r.message.length > 64 ? '…' : ''}</span> },
        { key: 'is_active', label: 'Status', render: (r) => <span className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}>{r.is_active ? 'Live' : 'Hidden'}</span> },
      ]}
    />
  );
}
