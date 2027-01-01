import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { supabase } from '../../lib/supabase';
import { exportToCsv, formatDate } from '../../lib/utils';

export function AdminClickAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      const end = new Date();
      const start = new Date(end.getTime() - days * 86400_000);
      const [statsRes, eventsRes] = await Promise.all([
        supabase.rpc('get_admin_dashboard_stats', { p_start_date: start.toISOString(), p_end_date: end.toISOString() }),
        supabase
          .from('click_events')
          .select('event_id, clicked_at, source_page, device_type, referrer, is_bot, is_internal, products(title), affiliate_stores(name), campaigns(name)')
          .gte('clicked_at', start.toISOString())
          .order('clicked_at', { ascending: false })
          .limit(300),
      ]);
      if (!mounted) return;
      setStats(statsRes.data);
      setEvents(eventsRes.data || []);
      setLoading(false);
    }
    load();
    return () => { mounted = false; };
  }, [days]);

  const handleExport = () => {
    exportToCsv(`click-analytics-${days}d.csv`, events, [
      { label: 'Event ID', key: 'event_id' },
      { label: 'Timestamp', key: 'clicked_at' },
      { label: 'Product', value: (r) => r.products?.title || '' },
      { label: 'Store', value: (r) => r.affiliate_stores?.name || '' },
      { label: 'Campaign', value: (r) => r.campaigns?.name || '' },
      { label: 'Source Page', key: 'source_page' },
      { label: 'Device', key: 'device_type' },
      { label: 'Bot', key: 'is_bot' },
      { label: 'Internal Staff', key: 'is_internal' },
    ]);
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Click Analytics</h1>
          <p>Tracks raw outbound affiliate redirects separately from estimated unique sessions. Does not claim confirmed sales.</p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" className={`btn btn-sm ${days === d ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setDays(d)}>
              {d}d
            </button>
          ))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport} disabled={!events.length}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {loading || !stats ? (
        <div className="page-loader"><div className="spinner" /> Loading click analytics...</div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card"><div className="kpi-label">Total Valid Clicks</div><div className="kpi-value">{stats.total_clicks ?? 0}</div></div>
            <div className="kpi-card"><div className="kpi-label">Selected Range ({days}d)</div><div className="kpi-value">{stats.range_clicks ?? 0}</div></div>
            <div className="kpi-card"><div className="kpi-label">Today</div><div className="kpi-value">{stats.clicks_today ?? 0}</div></div>
            <div className="kpi-card"><div className="kpi-label">This Week</div><div className="kpi-value">{stats.clicks_week ?? 0}</div></div>
            <div className="kpi-card"><div className="kpi-label">This Month</div><div className="kpi-value">{stats.clicks_month ?? 0}</div></div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-card">
              <div className="admin-card-header"><h2>Daily Clicks vs Unique Sessions</h2></div>
              <div className="admin-card-body" style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.daily_clicks || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="day" fontSize={11} stroke="#6b7280" />
                    <YAxis fontSize={11} stroke="#6b7280" allowDecimals={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="clicks" name="Raw Clicks" stroke="#0f4c81" fill="#eef4fa" strokeWidth={2} />
                    <Area type="monotone" dataKey="unique_sessions" name="Est. Unique Sessions" stroke="#15803d" fill="#f0fdf4" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="admin-card">
              <div className="admin-card-header"><h2>Top Categories by Clicks</h2></div>
              <div className="admin-card-body" style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.top_categories || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" fontSize={11} stroke="#6b7280" />
                    <YAxis fontSize={11} stroke="#6b7280" allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="clicks" fill="#0f4c81" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card-header"><h2>Recent Click History ({events.length})</h2></div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Product</th>
                    <th>Store</th>
                    <th>Source Page</th>
                    <th>Device</th>
                    <th>Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {events.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No click events recorded.</td></tr>
                  ) : (
                    events.slice(0, 60).map((ev) => (
                      <tr key={ev.event_id}>
                        <td style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{formatDate(ev.clicked_at, true)}</td>
                        <td>{ev.products?.title || '—'}</td>
                        <td>{ev.affiliate_stores?.name || '—'}</td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{ev.source_page || '—'}</td>
                        <td style={{ textTransform: 'capitalize' }}>{ev.device_type || 'unknown'}</td>
                        <td>
                          {ev.is_bot ? <span className="badge badge-danger">Bot</span> : ev.is_internal ? <span className="badge badge-warning">Internal</span> : <span className="badge badge-success">Valid</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminTrafficAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const start = new Date(Date.now() - days * 86400_000).toISOString();
    supabase
      .from('traffic_events')
      .select('session_hash, path, device_type, created_at')
      .gte('created_at', start)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        setRows(data || []);
        setLoading(false);
      });
  }, [days]);

  const uniqueSessions = new Set(rows.map((r) => r.session_hash)).size;
  const topPaths = Object.entries(
    rows.reduce((acc, r) => {
      acc[r.path] = (acc[r.path] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([path, views]) => ({ path, views }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 12);

  const devices = Object.entries(
    rows.reduce((acc, r) => {
      const d = r.device_type || 'unknown';
      acc[d] = (acc[d] || 0) + 1;
      return acc;
    }, {})
  ).map(([device, views]) => ({ device, views }));

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>Traffic Analytics</h1>
          <p>Privacy-safe aggregate page views using anonymous local session IDs (no raw IP or PII stored).</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" className={`btn btn-sm ${days === d ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setDays(d)}>
              {d}d
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="page-loader"><div className="spinner" /> Loading traffic data...</div>
      ) : (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            <div className="kpi-card"><div className="kpi-label">Page Views ({days}d)</div><div className="kpi-value">{rows.length}</div></div>
            <div className="kpi-card"><div className="kpi-label">Est. Unique Visitors</div><div className="kpi-value">{uniqueSessions}</div></div>
            <div className="kpi-card"><div className="kpi-label">Tracked Routes</div><div className="kpi-value">{topPaths.length}</div></div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-card">
              <div className="admin-card-header"><h2>Most Viewed Pages</h2></div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Path</th><th>Views</th></tr></thead>
                  <tbody>
                    {topPaths.length === 0 ? (
                      <tr><td colSpan={2} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>No traffic events yet.</td></tr>
                    ) : (
                      topPaths.map((p) => (
                        <tr key={p.path}><td><code>{p.path}</code></td><td className="tabular"><strong>{p.views}</strong></td></tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="admin-card">
              <div className="admin-card-header"><h2>Device Breakdown</h2></div>
              <div className="admin-card-body" style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={devices}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="device" fontSize={12} stroke="#6b7280" />
                    <YAxis fontSize={12} stroke="#6b7280" allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="views" fill="#0f4c81" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
