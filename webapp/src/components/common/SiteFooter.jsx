import { SITE, DEVELOPER, DEVELOPER_EMAIL_LINK, YOUTUBE, AREAS } from '../../config/index.js';
import { TRUST } from '../../config/trust.js';
import { SITE_LINKS } from '../../config/siteLinks.js';
import { routeUrl } from '../../lib/curriculum/moduleUrl.js';
import BrandMark from './BrandMark.jsx';
import { BUILD_TIME } from '../../lib/buildInfo.js';

// Shared by the landing page and the dashboard. A dark band that frames the page: who runs the site, the areas, the places to practise,
// and the small print. BUILD_TIME is the moment of the last deploy, which is when the content last changed (every deploy is a fresh
// build of the repository).
const DATE_FORMAT = { year: 'numeric', month: 'short', day: 'numeric' };
const external = { target: '_blank', rel: 'noopener noreferrer' };

export default function SiteFooter() {
  const updated = BUILD_TIME ? new Date(BUILD_TIME) : null;
  return (
    <footer className="site-footer">
      <div className="sf-inner">
        <div className="sf-cols">
          <div className="sf-col sf-about">
            <p className="sf-brand"><BrandMark size={26} /><strong>{SITE.name}</strong></p>
            <p className="sf-blurb">Free to read. A hands-on curriculum for backend engineering, system design, machine learning, GenAI and cloud.</p>
          </div>
          <nav className="sf-col" aria-label="Areas">
            <p className="sf-h">Learn</p>
            {Object.entries(AREAS).map(([id, area]) => <a key={id} href={routeUrl(`${id}/README.md`)}>{area.short}</a>)}
          </nav>
          <nav className="sf-col" aria-label="Practice and tools">
            <p className="sf-h">Practice</p>
            <a href={SITE_LINKS.tools.url}>{SITE_LINKS.tools.label}</a>
            <a href={SITE_LINKS.tracker.url}>{SITE_LINKS.tracker.label}</a>
            <a href={SITE_LINKS.studyPacks.url}>{SITE_LINKS.studyPacks.label}</a>
            <a href={YOUTUBE.channel} {...external}>YouTube</a>
          </nav>
          <nav className="sf-col" aria-label="About the site">
            <p className="sf-h">Site</p>
            <a href={TRUST.about.url}>{TRUST.about.label}</a>
            <a href={TRUST.contact.url}>{TRUST.contact.label}</a>
            <a href={TRUST.corrections.url}>{TRUST.corrections.label}</a>
            <a href="/privacy.html">Privacy</a>
            <a href="/terms.html">Terms</a>
          </nav>
        </div>
        <p className="sf-base">
          <span>© {new Date().getFullYear()} {DEVELOPER.name}. Open source: code MIT, lessons <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...external}>CC BY-SA 4.0</a>.</span>
          {updated && <span>Last updated <time dateTime={updated.toISOString()}>{updated.toLocaleDateString(undefined, DATE_FORMAT)}</time></span>}
          <span>Built and maintained by <strong>{DEVELOPER.name}</strong></span>
          <a href={DEVELOPER_EMAIL_LINK}>{DEVELOPER.email}</a>
          <a href={DEVELOPER.linkedin} {...external}>LinkedIn</a>
        </p>
      </div>
    </footer>
  );
}
