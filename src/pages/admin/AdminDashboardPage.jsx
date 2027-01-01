import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { supabase } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { formatRelativeTime } from '../../lib/utils';

const RANGES = [
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
];

export default function AdminDashboardPage() {
  const { formatPrice } = useSettings();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const end = new Date();
        const start = new Date(end.getTime() - days * 86400_000);
        const [statsRes, logsRes] = await Promise.all([
          supabase.rpc('get_admin_dashboard_stats', {
            p_start_date: start.toISOString(),
            p_end_date: end.toISOString(),
          }),
          supabase
            .from('admin_activity_logs')
            .select('id, action, entity_type, entity_label, created_at')
            .order('created_at', { ascending: false })
            .limit(8),
        ]);
        if (statsRes.error) throw statsRes.error;
        if (!mounted) return;
        setStats(statsRes.data);
        setLogs(logsRes.data || []);
      } catch (err) {
        if (mounted) setError(err.message || 'Could not load dashboard metrics.');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [days]);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Dashboard Overview</h1>
          <p>Live metrics computed directly from Supabase PostgreSQL.</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              className={`btn btn-sm ${days === r.days ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setDays(r.days)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}>{error}</div>}

      {loading || !stats ? (
        <div className="page-loader"><div className="spinner" /> Loading statistics...</div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Total Products</div>
              <div className="kpi-value">{stats.total_products ?? 0}</div>
              <div className="kpi-sub">
                {stats.active_products ?? 0} active · {stats.draft_products ?? 0} draft
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Categories / Stores</div>
              <div className="kpi-value">
                {stats.total_categories ?? 0} / {stats.total_stores ?? 0}
              </div>
              <div className="kpi-sub">Catalog taxonomy</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Total Valid Clicks</div>
              <div className="kpi-value">{stats.total_clicks ?? 0}</div>
              <div className="kpi-sub">Excludes bots & staff</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Clicks (Today / Wk / Mo)</div>
              <div className="kpi-value" style={{ fontSize: '1.18rem', paddingTop: 4 }}>
                {stats.clicks_today ?? 0} / {stats.clicks_week ?? 0} / {stats.clicks_month ?? 0}
              </div>
              <div className="kpi-sub">{stats.range_clicks ?? 0} in last {days}d</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Est. Unique Visitors</div>
              <div className="kpi-value">{stats.unique_visitors_range ?? 0}</div>
              <div className="kpi-sub">Anonymous sessions ({days}d)</div>
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-card">
              <div className="admin-card-header">
                <h2>Daily Click Trend ({days}d)</h2>
                <Link to="/admin/click-analytics" className="section-view-all">Full report</Link>
              </div>
              <div className="admin-card-body" style={{ height: 260 }}>
                {(stats.daily_clicks || []).length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', paddingTop: 80, textAlign: 'center' }}>
                    No click events recorded in this date range yet.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.daily_clicks}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="day" fontSize={11} stroke="#6b7280" />
                      <YAxis fontSize={11} stroke="#6b7280" allowDecimals={false} />
                      <Tooltip />
                      <Area type="monotone" dataKey="clicks" stroke="#0f4c81" fill="#eef4fa" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h2>Best-Performing Stores ({days}d)</h2>
              </div>
              <div className="admin-card-body" style={{ height: 260 }}>
                {(stats.top_stores || []).length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', paddingTop: 80, textAlign: 'center' }}>
                    No store clicks recorded yet.
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.top_stores}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="name" fontSize={11} stroke="#6b7280" />
                      <YAxis fontSize={11} stroke="#6b7280" allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="clicks" fill="#0f4c81" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-card">
              <div className="admin-card-header">
                <h2>Most Clicked Products</h2>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Price</th>
                      <th>Clicks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats.top_products || []).length === 0 ? (
                      <tr><td colSpan={3} style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No data yet</td></tr>
                    ) : (
                      stats.top_products.map((p) => (
                        <tr key={p.id}>
                          <td><Link to={`/product/${p.slug}`} style={{ color: 'var(--brand-primary)' }}>{p.title}</Link></td>
                          <td className="tabular">{formatPrice(p.current_price)}</td>
                          <td className="tabular"><strong>{p.clicks}</strong></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="admin-card">
              <div className="admin-card-header">
                <h2>Recent Admin Activity</h2>
                <Link to="/admin/logs" className="section-view-all">View all</Link>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Target</th>
                      <th>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr><td colSpan={3} style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No admin logs yet</td></tr>
                    ) : (
                      logs.map((l) => (
                        <tr key={l.id}>
                          <td><span className="badge badge-neutral">{l.action}</span></td>
                          <td>{l.entity_label || l.entity_type}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{formatRelativeTime(l.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Note: Click counts represent outbound affiliate link redirects only and do not represent confirmed sales or commissions.
          </p>
        </>
      )}
    </div>
  );
}
