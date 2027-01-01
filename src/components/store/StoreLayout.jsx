import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { recordPageView } from '../../lib/tracking';

export default function StoreLayout() {
  const { settings } = useSettings();
  const { isStaff } = useAuth();
  const location = useLocation();

  useEffect(() => {
    recordPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);

  if (settings.maintenance_mode && !isStaff) {
    return (
      <div className="container" style={{ padding: '72px 16px', maxWidth: 540, textAlign: 'center' }}>
        <div className="empty-state">
          <div className="empty-state-icon">
            <Wrench size={24} />
          </div>
          <h3>{settings.site_name} is under maintenance</h3>
          <p>{settings.maintenance_message}</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Header />
      <main className="store-main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
