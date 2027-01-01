import { useEffect, useState } from 'react';
import { Save, Upload } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';

export default function AdminSettingsPage() {
  const { user, isAdmin } = useAuth();
  const { settings, refreshSettings } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleAssetUpload = async (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageAsset('site-assets', file, field, true);
      setForm((prev) => ({ ...prev, [field]: url }));
      showToast('Asset uploaded.', 'success', 2000);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isAdmin) return showToast('Only admins can update website settings.', 'error');
    setSaving(true);
    try {
      const payload = {
        site_name: form.site_name,
        site_tagline: form.site_tagline,
        site_description: form.site_description,
        logo_url: form.logo_url || null,
        favicon_url: form.favicon_url || null,
        contact_email: form.contact_email,
        social_links: form.social_links || {},
        footer_text: form.footer_text,
        currency_code: form.currency_code,
        currency_symbol: form.currency_symbol,
        primary_color: form.primary_color,
        maintenance_mode: Boolean(form.maintenance_mode),
        maintenance_message: form.maintenance_message,
        affiliate_disclosure: form.affiliate_disclosure,
        about_content: form.about_content,
        privacy_policy: form.privacy_policy,
        terms_conditions: form.terms_conditions,
        default_meta_title: form.default_meta_title,
        default_meta_description: form.default_meta_description,
        default_og_image: form.default_og_image || null,
        canonical_base_url: form.canonical_base_url || null,
      };
      const { error } = await supabase.from('website_settings').upsert({ id: 1, ...payload });
      if (error) throw error;
      await logAdminActivity({ adminId: user?.id, action: 'settings.updated', entityType: 'website_settings', entityLabel: payload.site_name });
      await refreshSettings();
      showToast('Website settings saved and applied.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateSocial = (key, val) => {
    setForm((prev) => ({ ...prev, social_links: { ...(prev.social_links || {}), [key]: val } }));
  };

  return (
    <form onSubmit={handleSave}>
      <div className="admin-page-header">
        <div>
          <h1>Website Settings</h1>
          <p>Update branding, currency, SEO defaults, policies, and maintenance mode without touching code.</p>
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !isAdmin}>
          <Save size={14} /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {!isAdmin && (
        <div className="alert alert-warning" style={{ marginBottom: 16 }}>
          Only accounts with the <code>admin</code> role can modify website settings.
        </div>
      )}

      <div className="admin-card">
        <div className="admin-card-header"><h2>Branding & Appearance</h2></div>
        <div className="admin-card-body form-grid form-grid-2">
          <div className="field"><label>Website Name</label><input className="input" value={form.site_name || ''} onChange={(e) => setForm({ ...form, site_name: e.target.value })} /></div>
          <div className="field"><label>Tagline</label><input className="input" value={form.site_tagline || ''} onChange={(e) => setForm({ ...form, site_tagline: e.target.value })} /></div>
          <div className="field">
            <label>Logo URL</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={form.logo_url || ''} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} />
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Upload size={14} /> Upload<input type="file" accept="image/*" hidden onChange={(e) => handleAssetUpload('logo_url', e)} /></label>
            </div>
          </div>
          <div className="field">
            <label>Favicon URL</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={form.favicon_url || ''} onChange={(e) => setForm({ ...form, favicon_url: e.target.value })} />
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}><Upload size={14} /> Upload<input type="file" accept="image/*" hidden onChange={(e) => handleAssetUpload('favicon_url', e)} /></label>
            </div>
          </div>
          <div className="field"><label>Primary Brand Color</label><input className="input" type="color" value={form.primary_color || '#0F4C81'} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} style={{ height: 38, padding: 4 }} /></div>
          <div className="form-grid form-grid-2">
            <div className="field"><label>Currency Code</label><input className="input" value={form.currency_code || 'INR'} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} /></div>
            <div className="field"><label>Symbol</label><input className="input" value={form.currency_symbol || '₹'} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} /></div>
          </div>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card-header"><h2>Contact, Social & Footer</h2></div>
        <div className="admin-card-body form-grid form-grid-2">
          <div className="field"><label>Contact Email</label><input className="input" type="email" value={form.contact_email || ''} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} /></div>
          <div className="field"><label>Footer Text</label><input className="input" value={form.footer_text || ''} onChange={(e) => setForm({ ...form, footer_text: e.target.value })} /></div>
          <div className="field"><label>Twitter / X URL</label><input className="input" value={form.social_links?.twitter || ''} onChange={(e) => updateSocial('twitter', e.target.value)} /></div>
          <div className="field"><label>Instagram URL</label><input className="input" value={form.social_links?.instagram || ''} onChange={(e) => updateSocial('instagram', e.target.value)} /></div>
          <div className="field"><label>YouTube URL</label><input className="input" value={form.social_links?.youtube || ''} onChange={(e) => updateSocial('youtube', e.target.value)} /></div>
          <div className="field"><label>Telegram URL</label><input className="input" value={form.social_links?.telegram || ''} onChange={(e) => updateSocial('telegram', e.target.value)} /></div>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card-header"><h2>Default SEO Settings</h2></div>
        <div className="admin-card-body form-grid form-grid-2">
          <div className="field"><label>Default Meta Title</label><input className="input" value={form.default_meta_title || ''} onChange={(e) => setForm({ ...form, default_meta_title: e.target.value })} /></div>
          <div className="field"><label>Canonical Base URL</label><input className="input" placeholder="https://yourdomain.com" value={form.canonical_base_url || ''} onChange={(e) => setForm({ ...form, canonical_base_url: e.target.value })} /></div>
          <div className="field" style={{ gridColumn: '1 / -1' }}><label>Default Meta Description</label><textarea className="textarea" value={form.default_meta_description || ''} onChange={(e) => setForm({ ...form, default_meta_description: e.target.value })} /></div>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card-header"><h2>Disclosures & Legal Pages</h2></div>
        <div className="admin-card-body form-grid">
          <div className="field"><label>Affiliate Disclosure</label><textarea className="textarea" value={form.affiliate_disclosure || ''} onChange={(e) => setForm({ ...form, affiliate_disclosure: e.target.value })} /></div>
          <div className="field"><label>About Page Content</label><textarea className="textarea" value={form.about_content || ''} onChange={(e) => setForm({ ...form, about_content: e.target.value })} /></div>
          <div className="field"><label>Privacy Policy</label><textarea className="textarea" value={form.privacy_policy || ''} onChange={(e) => setForm({ ...form, privacy_policy: e.target.value })} /></div>
          <div className="field"><label>Terms & Conditions</label><textarea className="textarea" value={form.terms_conditions || ''} onChange={(e) => setForm({ ...form, terms_conditions: e.target.value })} /></div>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card-header"><h2>Maintenance Mode</h2></div>
        <div className="admin-card-body form-grid">
          <label className="checkbox-row">
            <input type="checkbox" checked={Boolean(form.maintenance_mode)} onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })} />
            <span>Enable maintenance mode (staff/admins can still browse)</span>
          </label>
          <div className="field"><label>Maintenance Message</label><input className="input" value={form.maintenance_message || ''} onChange={(e) => setForm({ ...form, maintenance_message: e.target.value })} /></div>
        </div>
      </div>
    </form>
  );
}
