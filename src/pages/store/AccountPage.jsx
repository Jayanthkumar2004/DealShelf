import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getLocalRecentlyViewedIds } from '../../lib/tracking';
import ProductCard from '../../components/store/ProductCard';

export default function AccountPage() {
  const { user, profile, role, isStaff, signOut, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [recentProducts, setRecentProducts] = useState([]);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
  }, [profile]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    async function loadRecent() {
      let ids = getLocalRecentlyViewedIds();
      if (user) {
        const { data } = await supabase
          .from('recently_viewed')
          .select('product_id')
          .eq('user_id', user.id)
          .order('viewed_at', { ascending: false })
          .limit(8);
        if (data?.length) ids = data.map((r) => r.product_id);
      }
      if (!ids.length) return;
      const { data: prods } = await supabase
        .from('products')
        .select(`
          id, title, slug, current_price, original_price, discount_percent, currency,
          availability, price_verified, badge_text, is_featured, is_trending, is_best_deal,
          click_count, primary_store_id,
          product_images(image_url, is_primary, display_order),
          affiliate_stores(name, slug),
          brands(name, slug)
        `)
        .in('id', ids.slice(0, 8))
        .eq('status', 'published');
      setRecentProducts(prods || []);
    }
    loadRecent();
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!supabase || !user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim(), phone: phone.trim() || null })
        .eq('id', user.id);
      if (error) throw error;
      await refreshProfile();
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container" style={{ paddingTop: 24 }}>
      <div className="admin-page-header">
        <div>
          <h1>My Account</h1>
          <p>{user?.email}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isStaff && (
            <Link to="/admin" className="btn btn-primary btn-sm">
              <ShieldCheck size={15} /> Admin Panel
            </Link>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>

      <div className="admin-grid-2">
        <div className="admin-card">
          <div className="admin-card-header">
            <h2>Profile Information</h2>
            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>Role: {role}</span>
          </div>
          <form className="admin-card-body form-grid" onSubmit={handleSave}>
            <div className="field">
              <label htmlFor="acc-name">Full Name</label>
              <input id="acc-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="acc-phone">Phone (optional)</label>
              <input id="acc-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>

        <div className="admin-card">
          <div className="admin-card-header">
            <h2>Quick Links</h2>
          </div>
          <div className="admin-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Link to="/wishlist" className="btn btn-secondary">View Saved Wishlist</Link>
            <Link to="/deals" className="btn btn-secondary">Browse Today's Deals</Link>
            <Link to="/coupons" className="btn btn-secondary">Active Coupons</Link>
          </div>
        </div>
      </div>

      {recentProducts.length > 0 && (
        <section className="store-section">
          <div className="section-header">
            <h2 className="section-title">Recently Viewed</h2>
          </div>
          <div className="product-grid">
            {recentProducts.map((p) => (
              <ProductCard key={p.id} product={p} sourcePage="/account:recent" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
