import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, ExternalLink } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { setPageSeo } from '../../lib/utils';
import EmptyState from '../../components/common/EmptyState';

export default function StoresPage() {
  const { settings } = useSettings();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    setPageSeo({
      title: `Affiliate Stores — ${settings.site_name}`,
      description: 'Browse curated products organized by retail destination.',
    });
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    supabase
      .from('affiliate_stores')
      .select('*')
      .eq('is_active', true)
      .order('display_order')
      .then(({ data }) => {
        setStores(data || []);
        setLoading(false);
      });
  }, [settings.site_name]);

  return (
    <div className="container">
      <nav className="breadcrumbs">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Stores</span>
      </nav>

      <div className="section-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Stores Directory</h1>
          <p className="section-subtitle">
            Browse product listings by retailer. Partnership badges reflect actual approval status.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="page-loader"><div className="spinner" /> Loading stores...</div>
      ) : stores.length === 0 ? (
        <EmptyState icon={Store} title="No stores configured" description="Add affiliate stores from the Admin Panel." />
      ) : (
        <div className="coupon-grid">
          {stores.map((st) => (
            <div key={st.id} className="coupon-card" style={{ gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div className="store-logo-box" style={{ justifyContent: 'flex-start' }}>
                  {st.logo_url ? <img src={st.logo_url} alt={st.name} loading="lazy" /> : st.name}
                </div>
                <span
                  className={`badge ${
                    st.partnership_status === 'active'
                      ? 'badge-success'
                      : st.partnership_status === 'pending'
                      ? 'badge-warning'
                      : 'badge-neutral'
                  }`}
                >
                  {st.partnership_status === 'active'
                    ? 'Partner Active'
                    : st.partnership_status === 'pending'
                    ? 'Approval Pending'
                    : 'Listing Only'}
                </span>
              </div>
              {st.description && <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{st.description}</p>}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <Link to={`/store/${st.slug}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Browse Products
                </Link>
                {st.website_url && (
                  <a
                    href={st.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Visit ${st.name}`}
                  >
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
