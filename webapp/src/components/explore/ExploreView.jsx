import { useMemo, useState } from 'react';
import { groupTags } from '../../lib/curriculum/tagDomains.js';
import PathExplorer from '../paths/PathExplorer.jsx';
import { AreaSwitch } from '../layout/AreaSwitch.jsx';
import { groupTracks } from '../../lib/curriculum/areas.js';
import { routeUrl } from '../../lib/curriculum/moduleUrl.js';
import { ordinalOf, stripOrdinal } from '../../lib/curriculum/curriculumPosition.js';
import { AREA_COPY } from '../../config/areas.js';
import { TOPICS, TOPIC_COPY } from '../../config/topics.js';
import { TOPIC_ROUTE, pageUrl } from '../../lib/appPages.js';
import '../../styles/explore.css';
import '../../styles/topics.css';

// Every lesson under a node, in order (a track can hold folders of lessons).
function lessonsOf(node, out = []) {
  for (const child of node.children || []) {
    if (child.children && child.children.length) lessonsOf(child, out);
    else if (child.file) out.push(child);
  }
  return out;
}

// A track that is one long lesson (a file, no folders of lessons) is a single row that opens it, never a card that says "0 lessons".
function SingleLesson({ track, statusMap, onOpenFile }) {
  const done = statusMap[track.file] === 'done';
  return (
    <a
      className="xa-track xa-track--single"
      href={routeUrl(track.file)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onOpenFile(track.file);
      }}
    >
      <span className="xa-track__name">{stripOrdinal(track.title || track.name) || track.name}</span>
      <span className="xa-track__count">{done ? 'Read ✓' : 'One lesson'}</span>
    </a>
  );
}

// Lessons under an area, a single-lesson track counting as one.
const countLessons = (area) => area.children.reduce((n, t) => n + (lessonsOf(t).length || (t.file ? 1 : 0)), 0);

function AreaIcon({ id }) {
  const k = (id || '').toLowerCase();
  if (k.includes('lld') || k.includes('oop') || k.includes('pattern')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="7" height="6" rx="1" /><rect x="14" y="4" width="7" height="6" rx="1" /><rect x="8" y="14" width="8" height="6" rx="1" /><path d="M6.5 10v2h11v-2M12 12v2" />
      </svg>
    );
  }
  if (k.includes('ai') || k.includes('ml') || k.includes('neural') || k.includes('genai')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M10.5 7 6.5 15.5M13.5 7l4 8.5M7.5 18h9" />
      </svg>
    );
  }
  if (k.includes('cloud') || k.includes('azure') || k.includes('k8s') || k.includes('devops')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.5 19H9a5 5 0 0 1-.5-9.97A6 6 0 0 1 20 11a4 4 0 0 1-2.5 8Z" />
      </svg>
    );
  }
  if (k.includes('linux') || k.includes('ops') || k.includes('sre') || k.includes('found')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 10l3 2.5L7 15M13 15h4" />
      </svg>
    );
  }
  if (k.includes('data') || k.includes('sql') || k.includes('db')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

function TrackCard({ track, statusMap, onOpenFile, tone = 0 }) {
  const lessons = lessonsOf(track);
  if (!lessons.length && track.file) return <SingleLesson track={track} statusMap={statusMap} onOpenFile={onOpenFile} />;
  const done = lessons.filter((l) => statusMap[l.file] === 'done').length;
  return (
    <details className="xa-track" data-tone={tone} open>
      <summary>
        <span className="xa-track__title-wrap">
          <span className="xa-track__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
          </span>
          <span className="xa-track__name">{stripOrdinal(track.title || track.name) || track.name}</span>
        </span>
        <span className="xa-track__count">{done ? `${done}/${lessons.length}` : lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}</span>
      </summary>
      <ol className="xa-lessons">
        {lessons.map((l) => (
          <li key={l.file} className={l.planned ? 'planned' : undefined}>
            <a
              href={routeUrl(l.file)}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                onOpenFile(l.file);
              }}
            >
              <span className="xa-lessons__ord">{ordinalOf(l) || ''}</span>
              <span className="xa-lessons__ttl">{stripOrdinal(l.title || l.name) || l.title || l.name}</span>
              {l.planned && <span className="soon-tag">Soon</span>}
              {statusMap[l.file] === 'done' && <span className="xa-lessons__done" aria-label="done">✓</span>}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}

// Explore screen: pick an area (the same buttons as the module tree) and see its tracks with every lesson in them.
// Learning paths, topic guides and the tag index sit below, folded away.
export default function ExploreView({
  directory = false, allTags, onOpenPalette, paths = [], statusMap = {}, nodeByFile = {}, activeId, onOpenPath, onOpenTopic,
  areas = [], area = 'all', onPickArea, onOpenFile
}) {
  const [showAll, setShowAll] = useState(false);
  const groups = useMemo(() => groupTags(allTags), [allTags]);
  const total = Object.keys(allTags).length;
  if (directory) {
    return (
      <div id="empty" className="explore-screen">
        <header className="explore-hero">
          <h1>Roadmaps</h1>
          <p className="explore-hero-lead">Choose a learning path by goal, topic or difficulty. Open a path to see its prerequisites and lessons.</p>
        </header>
        <PathExplorer paths={paths} statusMap={statusMap} nodeByFile={nodeByFile} activeId={activeId} onOpenPath={onOpenPath} />
      </div>
    );
  }
  const picked = area !== 'all' ? areas.find((a) => a.id === area && a.node) : null;

  return (
    <div id="empty" className="explore-screen">
      <header className="explore-hero">
        <span className="explore-eyebrow">Curriculum Directory</span>
        <h1>Explore</h1>
        <p className="explore-hero-lead">Pick an area to see every track and lesson in it, or jump straight to offline PDFs and interactive simulators.</p>
        <div className="explore-quick-links">
          <a className="explore-quick-pill" href="/study-packs/">PDF Study Packs</a>
          <a className="explore-quick-pill" href="/tools/">Interactive Labs</a>
          <a className="explore-quick-pill" href="/tracker/">Prep Tracker</a>
        </div>
      </header>

      {areas.length > 0 && (
        <section className="xa" aria-label="Areas">
          <AreaSwitch areas={areas} area={picked ? area : 'all'} onPick={onPickArea} />
          {picked ? (
            <>
              <p className="xa-blurb">{picked.blurb}</p>
              {groupTracks(picked, picked.node.children, AREA_COPY.more, areas).map((s, i) => {
                // Tracks that are one lesson each are listed together as ONE card (Design patterns: five lessons), not five cards of one.
                const multi = s.nodes.filter((t) => lessonsOf(t).length);
                const singles = s.nodes.filter((t) => !lessonsOf(t).length && t.file);
                const title = s.label || 'Lessons';
                const only = !multi.length;
                const bundle = singles.length ? { path: `${picked.id}/${title}#lessons`, name: only ? title : `More in ${title}`, title: only ? title : `More in ${title}`, children: singles } : null;
                return (
                  <div key={s.label || i} className="xa-group">
                    {s.label && !only && <h2 className="xa-group__title">{s.label}</h2>}
                    <div className="xa-tracks">
                      {multi.map((track, tIdx) => <TrackCard key={track.path} track={track} tone={(i + tIdx) % 5} statusMap={statusMap} onOpenFile={onOpenFile} />)}
                      {bundle && <TrackCard track={bundle} tone={(i + multi.length) % 5} statusMap={statusMap} onOpenFile={onOpenFile} />}
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <ul className="xa-areas">
              {areas.filter((a) => a.node).map((a, idx) => (
                <li key={a.id}>
                  <button type="button" className="xa-area" data-tone={idx % 5} onClick={() => onPickArea(a.id)}>
                    <div className="xa-area__head">
                      <span className="xa-area__icon"><AreaIcon id={a.id} /></span>
                      <span className="xa-area__count">{a.node.children.length} tracks · {countLessons(a.node)} lessons</span>
                    </div>
                    <span className="xa-area__name">{a.label}</span>
                    <span className="xa-area__blurb">{a.blurb}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <details className="xa-more">
        <summary>Guided routes: learning paths, topic guides and tags</summary>

        {onOpenTopic && (
          <section className="explore-learn" aria-labelledby="explore-learn-title">
            <h2 id="explore-learn-title">{TOPIC_COPY.hubHeading}</h2>
            <p className="explore-topics-lead">{TOPIC_COPY.hubLead}</p>
            <ul className="tp-grid">
              {TOPICS.map((t, idx) => (
                <li key={t.id}>
                  <a className="tp-card" data-tone={idx % 5} href={pageUrl(TOPIC_ROUTE, t.id)} onClick={(e) => { e.preventDefault(); onOpenTopic(t.id); }}>
                    <div className="tp-card__head">
                      <span className="tp-card__icon" aria-hidden="true"><AreaIcon id={t.id} /></span>
                      <span className="tp-card__pill">Topic guide</span>
                    </div>
                    <span className="tp-card__title">{t.title}</span>
                    <span className="tp-card__text">{t.summary}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {paths.length > 0 && (
          <PathExplorer
            paths={paths}
            statusMap={statusMap}
            nodeByFile={nodeByFile}
            activeId={activeId}
            onOpenPath={onOpenPath}
          />
        )}

        <section className="explore-topics-section" aria-labelledby="explore-topics-title">
          <h2 id="explore-topics-title">Browse by Technical Topic</h2>
          <p className="explore-topics-lead">
            {total} curated tags across the entire curriculum. Select any topic to jump directly to related lessons.
          </p>

          {groups.map((g) => (
            <div key={g.name} className="explore-group-block">
              <h3 className="explore-group-title">{g.name}</h3>
              <div className="explore-tag-grid">
                {(g.rest && !showAll ? g.items.slice(0, 12) : g.items).map(({ tag, count }) => (
                  <button key={tag} className="explore-tag-card" type="button" onClick={() => onOpenPalette('#' + tag)}>
                    <span className="explore-tag-name">#{tag}</span>
                    <span className="explore-tag-count">{count} {count === 1 ? 'module' : 'modules'}</span>
                  </button>
                ))}
              </div>
              {g.rest && g.items.length > 12 && (
                <button type="button" className="path-toggle" style={{ marginTop: 14 }} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Show fewer topics' : `Show all ${g.items.length} topics`}
                </button>
              )}
            </div>
          ))}
        </section>
      </details>
    </div>
  );
}
