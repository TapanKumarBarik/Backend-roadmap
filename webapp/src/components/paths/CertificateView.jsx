import { useState } from 'react';
import { fetchCertificate } from '../../lib/certificatesApi.js';
import { certUrl, pathUrl } from '../../lib/appPages.js';
import { useLoader } from '../../hooks/useLoader.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import Loading from '../common/Loading.jsx';
import LoadError from '../common/LoadError.jsx';

function linkedInUrl(cert, pageHref) {
  const d = new Date(cert.issuedAt);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `${cert.pathTitle} (Modules Completed)`,
    organizationName: 'Backend Roadmap',
    issueYear: String(d.getUTCFullYear()),
    issueMonth: String(d.getUTCMonth() + 1),
    certUrl: pageHref,
    certId: cert.id
  });
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

export default function CertificateView({ id, onBack, onOpenPath }) {
  const { data, error, reload } = useLoader(() => fetchCertificate(id), [id]);
  const [copied, setCopied] = useState(false);
  const cert = data && data.certificate;
  usePageTitle(cert ? `${cert.holderName} — ${cert.pathTitle}` : 'Completion record');

  if (!cert && !error) return <div id="empty" className="pr-screen"><Loading /></div>;
  if (error) return <div id="empty" className="pr-screen"><button type="button" className="back-link" onClick={onBack}>← Back</button><LoadError error={error} what="certificate" onRetry={reload} /></div>;

  const dateText = new Date(cert.issuedAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
  const shareHref = typeof window !== 'undefined' ? `${window.location.origin}${certUrl(cert.id)}` : certUrl(cert.id);
  const imageSrc = `/api/certificates/${encodeURIComponent(cert.id)}/image.svg`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareHref);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };

  return (
    <div id="empty" className="pr-screen">
      <button type="button" className="back-link" onClick={onBack}>← Back</button>

      <Card style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
        <p className="pr-card__meta">
          <span className="pr-badge">Completion record</span>
          <span>ID: {cert.id}</span>
        </p>
        <h2 style={{ marginTop: 'var(--space-2)' }}>{cert.holderName}</h2>
        <p className="pr-lead">
          Completed all <strong>{cert.moduleCount} modules</strong> ({cert.hoursText}) of{' '}
          <a href={pathUrl(cert.pathId)} onClick={(e) => { e.preventDefault(); onOpenPath(cert.pathId); }}>
            {cert.pathTitle}
          </a>{' '}
          on {dateText}.
        </p>
        {cert.projectUrl && (
          <p className="pr-note">
            Milestone project:{' '}
            <a href={cert.projectUrl} target="_blank" rel="noopener noreferrer">{cert.projectUrl}</a>
          </p>
        )}

        <div className="pr-actions" style={{ marginTop: 'var(--space-4)' }}>
          <a
            className="ui-btn ui-btn--primary"
            href={linkedInUrl(cert, shareHref)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Add to LinkedIn
          </a>
          <Button variant="secondary" onClick={copyLink}>
            {copied ? 'Link copied' : 'Copy share link'}
          </Button>
        </div>
      </Card>

      <img
        src={imageSrc}
        alt={`${cert.holderName} completed ${cert.pathTitle}: ${cert.moduleCount} modules, ${cert.hoursText}`}
        width={1200}
        height={630}
        style={{ width: '100%', maxWidth: '720px', height: 'auto', borderRadius: 'var(--r-lg)', border: '1px solid var(--border)' }}
      />
    </div>
  );
}
