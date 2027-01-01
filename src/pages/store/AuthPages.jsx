import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useSettings } from '../../contexts/SettingsContext';
import { isSupabaseConfigured } from '../../lib/supabase';

export function LoginPage({ adminMode = false }) {
  const { signIn } = useAuth();
  const { showToast } = useToast();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || (adminMode ? '/admin' : '/');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      showToast('Signed in successfully.', 'success', 2000);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        {adminMode && (
          <div style={{ marginBottom: 12 }}>
            <span className="badge badge-brand">
              <ShieldCheck size={12} /> Admin Portal
            </span>
          </div>
        )}
        <h1>{adminMode ? 'Admin Sign In' : `Sign in to ${settings.site_name}`}</h1>
        <p>{adminMode ? 'Authorized staff accounts only.' : 'Access your synced wishlist and account preferences.'}</p>

        {!isSupabaseConfigured && (
          <div className="alert alert-warning" style={{ marginBottom: 14 }}>
            Supabase environment variables are not configured yet.
          </div>
        )}
        {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading || !isSupabaseConfigured}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {!adminMode && (
          <p style={{ marginTop: 16, fontSize: '0.84rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            New here?{' '}
            <Link to="/register" style={{ color: 'var(--brand-primary)', fontWeight: 500 }}>
              Create an account
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { signUp } = useAuth();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const data = await signUp(email.trim(), password, fullName.trim());
      if (data?.session) {
        showToast('Account created successfully.', 'success', 2500);
        navigate('/account', { replace: true });
      } else {
        showToast('Account created. Turn off "Confirm email" in Supabase Auth settings to sign in immediately.', 'info', 4500);
        navigate('/login');
      }
    } catch (err) {
      setError(err.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1>Create an account</h1>
        <p>Join {settings.site_name} to save wishlists and submit product reviews.</p>

        {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              type="text"
              className="input"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              type="password"
              className="input"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading || !isSupabaseConfigured}>
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p style={{ marginTop: 16, fontSize: '0.84rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--brand-primary)', fontWeight: 500 }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
