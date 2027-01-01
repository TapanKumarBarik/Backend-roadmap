import { Suspense, lazy, useState } from 'react';
import { ArrowRightIcon, SearchIcon, YoutubeIcon } from '../common/icons.jsx';
import SignInButton from '../account/SignInButton.jsx';
import SiteFooter from '../common/SiteFooter.jsx';
import VideoCard from '../videos/VideoCard.jsx';
import { routeUrl } from '../../lib/curriculum/moduleUrl.js';
import { followInApp } from '../../lib/linkClick.js';
import { totals } from '../../lib/curriculum/videos.js';
import { YOUTUBE, DEVELOPER_EMAIL_LINK } from '../../config/index.js';
import { SITE_LINKS } from '../../config/siteLinks.js';
import { TRUST } from '../../config/trust.js';
import { PATH_ROUTE, pathUrl, pageUrl } from '../../lib/appPages.js';
import { FALLBACK_START_FILE, HERO, FIRST_STEPS, PICK, LIBRARY, TOPICS_LINE, VIDEO, ACCOUNT, OPEN_SOURCE } from '../../config/landing.js';
import { TOPIC_ROUTE } from '../../lib/appPages.js';
import '../../styles/areas.css';
import '../../styles/landing.css';

// Its own chunk: the front door does not wait for the practice catalog or the page-view ranking.
const PracticeStrip = lazy(() => import('./PracticeStrip.jsx'));
const PopularLessons = lazy(() => import('./PopularLessons.jsx'));
// The drawings on the area cards: their own chunk, so the front door's first load stays small. Each card's picture box has a fixed height, so nothing moves when they arrive.
const AreaArt = lazy(() => import('./AreaArt.jsx'));

// The front door, shown to someone who has not started yet (see hooks/useLanding.js). It has one job: help a newcomer choose
// where to begin. So it is six short sections in the order a newcomer asks the questions: what is this and what do I do first
// (hero), which route (paths), what else is there (subjects), can I practise (practice), can I watch (videos), and the small
// print (account, mistakes). This component only lays things out: the words are in config/landing.js and the numbers come from
// build-time stats. If the stats are missing the page still reads correctly, it just says less.
export default function Landing({ stats, videoData, nodeByFile, user, onLogin, onOpenFile, onStartPath, onDismiss, onOpenPalette, onOpenVideos, practice }) {
  const link = (file) => ({
    href: routeUrl(file),
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let the browser open a new tab
      e.preventDefault();
      onOpenFile(file);
    }
  });

  // Starting a learning path picks it and opens its first module; the link still works in a new tab.
  const startLink = (p) => ({
    ...link(p.start),
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      onStartPath(p.id, p.start);
    }
  });

  const modules = stats?.modules;
  const startFile = stats?.curricula?.backend?.start || FALLBACK_START_FILE;
  const paths = stats?.paths || [];
  const topics = stats?.topics || [];
  const flagshipPaths = paths.filter((p) => p.flagship);
  const displayPaths = flagshipPaths.length > 0 ? flagshipPaths : paths.slice(0, 4);
  const heroPath = paths.find((p) => p.id === HERO.startPath) || displayPaths[0];

  // The newest videos, and what they add up to. Without them (they could not be loaded) the page says less.
  const videos = videoData?.videos || stats?.videoPreview?.videos || [];
  const newest = [...videos].sort((a, b) => (a.published < b.published ? 1 : -1)).slice(0, VIDEO.shown);
  const videoTotals = (videoData ? null : stats?.videoPreview?.totals) || totals(videos);

  return (
    <div className="lp-page">
    <div className="lp">
      <section className="lp-hero" aria-labelledby="lp-h1">
        <div className="lp-hero-main">
        <p className="lp-eyebrow">{HERO.eyebrow}</p>
        <h1 id="lp-h1">{HERO.headline}</h1>
        <p className="lp-lead">{HERO.lead}</p>
        <div className="lp-cta">
          {heroPath
            ? <a className="lp-btn lp-btn-primary" {...startLink(heroPath)}>{HERO.startLabel} <ArrowRightIcon /></a>
            : <a className="lp-btn lp-btn-primary" {...link(startFile)}>{HERO.startLabel} <ArrowRightIcon /></a>}
          <a className="lp-btn" href={pageUrl(PATH_ROUTE)} onClick={followInApp(practice.onOpenPaths)}>{HERO.exploreLabel}</a>
        </div>
        <button type="button" className="lp-search" onClick={onOpenPalette}>
          <SearchIcon />
          <span>{HERO.searchLabel(modules)}</span>
        </button>
        <p className="lp-facts">{HERO.facts(modules, videoTotals.count)}</p>
        </div>
        <nav className="lp-sequence" aria-labelledby="lp-steps">
          <h2 id="lp-steps">{FIRST_STEPS.heading}</h2>
          <ol>
            {FIRST_STEPS.items.map(({ href, title, detail }, i) => (
              <li key={href}><a href={href}>
                <span className="lp-step-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <span><strong>{title}</strong><small>{detail}</small></span>
                <ArrowRightIcon />
              </a></li>
            ))}
          </ol>
        </nav>
      </section>

      <div className="lp-quick-learning">{paths.length > 0 && (
        <section className="lp-sec" aria-labelledby="lp-pick">
          <h2 id="lp-pick">{PICK.heading}</h2>
          <p className="lp-sec-sub">{PICK.sub}</p>
          <div className="lp-paths">
            {displayPaths.map((p) => (
              <article key={p.id} className="lp-card">
                <div className="lp-topic">{p.topic}</div>
                <h3>{p.title}</h3>
                <p>{p.goal}</p>
                {p.milestone && <p className="lp-project">{PICK.projectLabel(p.milestone.title)}</p>}
                <div className="lp-meta">{PICK.meta(p)}</div>
                <div className="lp-card-acts">
                  <a className="lp-link" href={pathUrl(p.id)} aria-label={`View roadmap for ${p.title}`}>View roadmap</a>
                  <a className="lp-link lp-link-strong" {...startLink(p)}>{PICK.startLabel} <ArrowRightIcon /></a>
                </div>
              </article>
            ))}
          </div>
          <p className="lp-more">
            <a className="lp-link" href={pageUrl(PATH_ROUTE)} onClick={followInApp(practice.onOpenPaths)}>All {paths.length} learning paths <ArrowRightIcon /></a>
          </p>
          {topics.length > 0 && (
            <p className="lp-topics">
              <span>{TOPICS_LINE.lead}</span>
              {topics.map((t) => <a key={t.id} href={pageUrl(TOPIC_ROUTE, t.id)} onClick={followInApp(() => practice.onOpenTopic(t.id))}>{t.title}</a>)}
              <a className="lp-link" href={pageUrl(TOPIC_ROUTE)} onClick={followInApp(practice.onOpenTopics)}>{TOPICS_LINE.all} <ArrowRightIcon /></a>
            </p>
          )}
        </section>
      )}

      <CachePreview /></div>

      <section className="lp-sec" aria-labelledby="lp-areas">
        <p className="lp-eyebrow lp-eyebrow-quiet">{LIBRARY.eyebrow}</p>
        <h2 id="lp-areas">{LIBRARY.heading}</h2>
        <p className="lp-sec-sub">{LIBRARY.sub}</p>
        <ul className="lp-areas">
          {LIBRARY.items.map((p) => {
            const c = stats?.curricula?.[p.id];
            const target = c?.overview || c?.start;
            const body = (
              <>
                <span className="lp-area-art"><Suspense fallback={null}><AreaArt id={p.id} /></Suspense></span>
                <span className="lp-area-body">
                  <span className="lp-area-t">{p.title}</span>
                  <span className="lp-area-b">{p.blurb}</span>
                  {c && <span className="lp-area-m">{LIBRARY.meta(p.id, c)}</span>}
                  {target && <span className="lp-area-go">{LIBRARY.openLabel} <ArrowRightIcon /></span>}
                </span>
              </>
            );
            return (
              <li key={p.id}>
                {target
                  ? <a className="lp-area" data-area={p.id} {...link(target)}>{body}</a>
                  : <div className="lp-area" data-area={p.id}>{body}</div>}
              </li>
            );
          })}
        </ul>
        <p className="lp-more">
          <button type="button" className="lp-link lp-link-button" onClick={onDismiss}>{LIBRARY.treeLabel} <ArrowRightIcon /></button>
        </p>
      </section>

      <Suspense fallback={null}><PopularLessons nodeByFile={nodeByFile || {}} onOpenFile={onOpenFile} /></Suspense>


      {practice && <Suspense fallback={null}><PracticeStrip variant="landing" practice={practice} /></Suspense>}

      {newest.length > 0 && (
        <section className="lp-sec" aria-labelledby="lp-yt">
          <h2 id="lp-yt">{VIDEO.heading}</h2>
          <p className="lp-sec-sub">{VIDEO.sub(videoTotals.count, videoTotals.seconds)}</p>
          <ul className="lp-video-strip">
            {newest.map((v) => (
              <li key={v.id}><VideoCard video={v} node={v.file ? nodeByFile?.[v.file] : null} onOpenFile={onOpenFile} /></li>
            ))}
          </ul>
          <div className="lp-video-acts">
            <button type="button" className="lp-btn" onClick={onOpenVideos}>{VIDEO.all(videoTotals.count)} <ArrowRightIcon /></button>
            <a className="lp-btn" href={YOUTUBE.channel} target="_blank" rel="noopener noreferrer">
              <YoutubeIcon /> {VIDEO.label}
            </a>
          </div>
        </section>
      )}

      {/* The small print, quietly: an account is optional, and a mistake is welcome news. */}
      <section className="lp-end" aria-label="Your account and corrections">
        {!user && (
          <div className="lp-end-col">
            <h2 id="lp-acct">{ACCOUNT.heading}</h2>
            <p>{ACCOUNT.body}</p>
            <SignInButton onClick={onLogin} />
          </div>
        )}
        <div className="lp-end-col">
          <h2 id="lp-oss">{OPEN_SOURCE.heading}</h2>
          <p>{OPEN_SOURCE.body(modules)}</p>
          <p className="lp-end-links">
            <a className="lp-link" href={DEVELOPER_EMAIL_LINK}>{OPEN_SOURCE.primaryLabel}</a>
            <a className="lp-link" href={TRUST.corrections.url}>{TRUST.corrections.label}</a>
          </p>
        </div>
      </section>

    </div>
    <SiteFooter />
    </div>
  );
}

function CachePreview() {
  const [rate, setRate] = useState(80);
  const hits = rate * 10;
  return (
    <aside className="lp-panel" aria-label="Interactive cache experiment">
      <p className="lp-panel-label">Interactive Labs / Caching</p>
      <h2>How much traffic reaches the database?</h2>
      <p>Of 1,000 reads per second, each cache miss sends one query to the database.</p>
      <div>
        <label htmlFor="cache-rate">Cache hit rate <strong>{rate}%</strong></label>
        <input id="cache-rate" type="range" min="0" max="100" value={rate}
          aria-valuetext={rate + '%'} onChange={(event) => setRate(event.currentTarget.valueAsNumber)} />
      </div>
      <dl className="lp-panel-row" aria-live="polite" aria-atomic="true">
        <div><dt>Cache hits/s</dt><dd>{hits}</dd></div>
        <div><dt>DB queries/s</dt><dd>{1000 - hits}</dd></div>
      </dl>
      <div className="lp-card-acts">
        <a href="/tools/caching-strategies/">Try the caching lab <ArrowRightIcon /></a>
        <a href="/system-design/07-caching/01-why-cache-and-where/#can-a-healthy-cache-still-overload-the-database">Test a DB budget</a>
        <a href={SITE_LINKS.tools.url}>All labs</a>
      </div>
    </aside>
  );
}
