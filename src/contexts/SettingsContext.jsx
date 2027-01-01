import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { formatCurrency } from '../lib/utils';

export const DEFAULT_SETTINGS = {
  id: 1,
  site_name: 'DealShelf',
  site_tagline: 'Curated Products & Deals Discovery',
  site_description: 'Discover curated products, price comparisons, and active coupons across retail categories.',
  logo_url: '',
  favicon_url: '',
  contact_email: 'support@dealshelf.example.com',
  social_links: { twitter: '', instagram: '', youtube: '', telegram: '' },
  footer_text: '© 2026 DealShelf. Independent product discovery platform.',
  currency_code: 'INR',
  currency_symbol: '₹',
  primary_color: '#0F4C81',
  maintenance_mode: false,
  maintenance_message: 'We are performing scheduled updates. Please check back shortly.',
  affiliate_disclosure:
    'DealShelf may earn a commission when you purchase through links on our site, at no extra cost to you. Prices and availability can change at the retailer store and are marked verified only when recently confirmed.',
  about_content:
    'DealShelf is a product discovery platform designed to help shoppers browse curated listings, compare available store links, and find active coupons.',
  privacy_policy:
    'We collect minimal information needed for account features like saved wishlists and anonymous aggregate click analytics. We do not sell personal data.',
  terms_conditions:
    'Product listings and affiliate links redirect to third-party retail websites. Orders, delivery, returns, and warranties are managed by the respective retailer.',
  default_meta_title: 'DealShelf — Smart Product & Deal Discovery',
  default_meta_description:
    'Browse curated electronics, fashion, home essentials, and active coupons with transparent affiliate disclosures.',
  default_og_image: '',
  canonical_base_url: '',
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const applyBranding = useCallback((cfg) => {
    if (!cfg) return;
    if (cfg.primary_color && /^#[0-9a-fA-F]{6}$/.test(cfg.primary_color)) {
      document.documentElement.style.setProperty('--brand-primary', cfg.primary_color);
    }
    if (cfg.favicon_url) {
      let icon = document.querySelector('link[rel="icon"]');
      if (!icon) {
        icon = document.createElement('link');
        icon.rel = 'icon';
        document.head.appendChild(icon);
      }
      icon.href = cfg.favicon_url;
    }
    if (cfg.default_meta_title) {
      document.title = cfg.default_meta_title;
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    try {
      const [settingsRes, categoriesRes, notifRes] = await Promise.all([
        supabase.from('website_settings').select('*').eq('id', 1).maybeSingle(),
        supabase
          .from('categories')
          .select('id, name, slug, icon_name, image_url, is_featured, display_order')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('notifications')
          .select('id, title, message, type, link_url')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(3),
      ]);

      if (settingsRes.data) {
        const merged = { ...DEFAULT_SETTINGS, ...settingsRes.data };
        setSettings(merged);
        applyBranding(merged);
      }
      if (categoriesRes.data) setCategories(categoriesRes.data);
      if (notifRes.data) setNotifications(notifRes.data);
    } catch {
      // Keep defaults on transient fetch error
    } finally {
      setLoading(false);
    }
  }, [applyBranding]);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const formatPrice = useCallback(
    (amount, overrideCurrency) =>
      formatCurrency(amount, settings.currency_symbol || '₹', overrideCurrency || settings.currency_code || 'INR'),
    [settings.currency_symbol, settings.currency_code]
  );

  return (
    <SettingsContext.Provider value={{ settings, categories, notifications, loading, refreshSettings, formatPrice }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
