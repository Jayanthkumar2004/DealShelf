import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TicketPercent, Copy, Check, Clock } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, setPageSeo } from '../../lib/utils';
import EmptyState from '../../components/common/EmptyState';

export default function CouponsPage() {
  const { settings } = useSettings();
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    setPageSeo({
      title: `Coupons & Promo Codes — ${settings.site_name}`,
      description: 'Copy active promotional codes before checking out at partner retailers.',
    });
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    supabase
      .from('coupons')
      .select('*, affiliate_stores(name, slug)')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        const now = Date.now();
        setCoupons((data || []).filter((c) => !c.expiry_date || new Date(c.expiry_date).getTime() >= now));
        setLoading(false);
      });
  }, [settings.site_name]);

  const handleCopy = async (coupon) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      showToast(`Copied coupon code: ${coupon.code}`, 'success', 2200);
      setTimeout(() => setCopiedId(null), 2000);
      if (supabase) await supabase.rpc('increment_coupon_copy', { p_coupon_id: coupon.id });
    } catch {
      showToast('Unable to copy code.', 'error');
    }
  };

  return (
    <div className="container">
      <nav className="breadcrumbs">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>Coupons</span>
      </nav>

      <div className="section-header" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Active Coupons & Promo Codes</h1>
          <p className="section-subtitle">Click Copy to save a code to your clipboard.</p>
        </div>
      </div>

      {loading ? (
        <div className="page-loader"><div className="spinner" /> Loading coupons...</div>
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={TicketPercent}
          title="No active coupons listed"
          description="Coupons added and published from the Admin Panel will appear here."
        />
      ) : (
        <div className="coupon-grid">
          {coupons.map((c) => (
            <div key={c.id} className="coupon-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-neutral">{c.affiliate_stores?.name || 'All Stores'}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {c.is_verified && <span className="badge badge-success">Verified</span>}
                  {c.discount_label && <span className="badge badge-brand">{c.discount_label}</span>}
                </div>
              </div>
              <strong style={{ fontSize: '0.96rem' }}>{c.title}</strong>
              {c.description && <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{c.description}</p>}
              {c.expiry_date && (
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} /> Expires {formatDate(c.expiry_date)}
                </span>
              )}
              <div className="coupon-code-box">
                <span className="coupon-code">{c.code}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleCopy(c)}>
                  {copiedId === c.id ? <Check size={13} /> : <Copy size={13} />}
                  {copiedId === c.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
