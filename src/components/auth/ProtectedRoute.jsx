import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { isSupabaseConfigured } from '../../lib/supabase';

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-loader">
        <div className="spinner" /> Checking session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return children;
}

export function RequireAdmin({ children }) {
  const { user, isStaff, loading } = useAuth();
  const location = useLocation();

  if (!isSupabaseConfigured) {
    return (
      <div className="container" style={{ padding: '48px 16px', maxWidth: 680 }}>
        <div className="alert alert-warning">
          <div>
            <strong>Supabase connection required for Admin Panel</strong>
            <p style={{ marginTop: 6 }}>
              Copy <code>.env.example</code> to <code>.env</code>, add your <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code>, run the SQL migrations in <code>supabase/migrations/</code>, and
              assign your user the <code>admin</code> role in <code>public.user_roles</code>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-loader">
        <div className="spinner" /> Verifying admin access...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  if (!isStaff) {
    return (
      <div className="container" style={{ padding: '48px 16px', maxWidth: 560 }}>
        <div className="empty-state">
          <h3>Access Denied</h3>
          <p>
            Your account does not have administrator permissions. Admin roles are enforced at the database level via
            Supabase Row Level Security.
          </p>
          <a href="/" className="btn btn-primary btn-sm">
            Return to Storefront
          </a>
        </div>
      </div>
    );
  }

  return children;
}
