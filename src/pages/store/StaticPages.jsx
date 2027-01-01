import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../contexts/SettingsContext';
import { setPageSeo } from '../../lib/utils';

function PolicyShell({ title, content, children }) {
  const { settings } = useSettings();
  useEffect(() => {
    setPageSeo({ title: `${title} — ${settings.site_name}` });
  }, [title, settings.site_name]);

  return (
    <div className="container">
      <nav className="breadcrumbs">
        <Link to="/">Home</Link>
        <span>/</span>
        <span>{title}</span>
      </nav>
      <article className="prose-page">
        <h1>{title}</h1>
        {content &&
          content.split('\n\n').map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        {children}
      </article>
    </div>
  );
}

export function AboutPage() {
  const { settings } = useSettings();
  return <PolicyShell title={`About ${settings.site_name}`} content={settings.about_content} />;
}

export function AffiliateDisclosurePage() {
  const { settings } = useSettings();
  return (
    <PolicyShell title="Affiliate Disclosure" content={settings.affiliate_disclosure}>
      <h2>How Tracking Works</h2>
      <p>
        When you click a "View Deal" link, we record an anonymous click event (product, store, timestamp, and referrer)
        before redirecting you securely to the retailer's approved domain. We do not claim confirmed sales or
        commissions based solely on clicks.
      </p>
      <h2>Price Verification</h2>
      <p>
        Retailer prices and stock can change without notice. Only listings recently checked by our team display a
        verified price badge. Always confirm the final checkout price on the retailer website.
      </p>
    </PolicyShell>
  );
}

export function PrivacyPolicyPage() {
  const { settings } = useSettings();
  return <PolicyShell title="Privacy Policy" content={settings.privacy_policy} />;
}

export function TermsPage() {
  const { settings } = useSettings();
  return <PolicyShell title="Terms & Conditions" content={settings.terms_conditions} />;
}

export function ContactPage() {
  const { settings } = useSettings();
  return (
    <PolicyShell
      title="Contact Us"
      content="For listing corrections, broken affiliate links, or partnership inquiries, reach out to our team directly."
    >
      <div className="alert alert-info" style={{ marginTop: 12 }}>
        <div>
          <strong>Email:</strong>{' '}
          <a href={`mailto:${settings.contact_email}`} style={{ textDecoration: 'underline' }}>
            {settings.contact_email}
          </a>
        </div>
      </div>
    </PolicyShell>
  );
}
