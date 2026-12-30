import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useMarkdownDoc, rememberEdit } from '../../hooks/useMarkdownDoc.js';
import { enhanceContent } from '../../lib/markdown/enhanceContent.js';
import { renderMermaidDiagrams } from '../../lib/markdown/mermaidRender.js';
import { rewriteLinks } from '../../lib/markdown/rewriteLinks.js';
import { completeNav } from '../../lib/markdown/lectureNext.js';
import { routeUrl } from '../../lib/curriculum/moduleUrl.js';
import { topicOf } from '../../lib/curriculum/pageTitle.js';
import { isPlaceholder, reportUrl } from '../../lib/curriculum/contribute.js';
import { inlineTitleHtml, readTimeStats, slugify, splitTitle } from '../../lib/markdown/markdown.js';
import { handleCopyClick, handleRunClick, handleVideoClick } from '../../lib/markdown/contentClicks.js';
import { ancestorsOf, buildPositions, ordinalOf, placeName, siblingStats } from '../../lib/curriculum/curriculumPosition.js';
import { getPosition, savePosition, clearPosition, describeWhen } from '../../lib/curriculum/readingPosition.js';
import { enhanceSelfCheck, handleSelfCheckClick } from '../../lib/markdown/selfCheck.js';
import { watchCodeOverflow } from '../../lib/markdown/codeOverflowLazy.js';
import { enhancePlays } from '../../lib/play/index.js';
import { STORAGE, CONTENT } from '../../config/index.js';
import { PATH_COPY } from '../../config/paths.js';
import { FOCUS } from '../../config/focus.js';
import { RELATED } from '../../config/related.js';
import { useFocusMode } from '../../hooks/useFocusMode.js';
import { TRUST } from '../../config/trust.js';
import { readStored, writeStored } from '../../lib/storage.js';
import { commentIdFromAnchor } from '../../lib/comments.js';
import { ClockIcon, FocusIcon, StarIcon, ArrowRightIcon } from '../common/icons.jsx';
import LoadError from '../common/LoadError.jsx';
import { LOAD_WHAT } from '../../config/messages.js';
import PathStrip from './PathStrip.jsx';
import LectureVideos from './LectureVideos.jsx';
import SignpostSummary from './SignpostSummary.jsx';
import { DataStackArt, updateModuleRows } from './DataTrack.jsx';
import { DATA_TRACK, dataLessonLabel } from '../../config/dataTrack.js';
import { enhanceDataLesson, LessonNotebook } from './DataLesson.jsx';
import ProgressBar from '../common/ProgressBar.jsx';
// The discussion is below the lesson, so it loads after it: the first page does not carry it.
const lessonWorkshops = {
  'genai/22-model-compression-and-on-device-inference/03-pruning-and-sparsity/README.md': lazy(() => import('./workshops/PruningWorkshop.jsx')),
  'genai/22-model-compression-and-on-device-inference/04-distillation-for-smaller-serving-models/README.md': lazy(() => import('./workshops/DistillationWorkshop.jsx')),
  'genai/22-model-compression-and-on-device-inference/01-weight-quantisation-in-depth/README.md': lazy(() => import('./workshops/QuantizationWorkshop.jsx')),
  'genai/03-landmark-models-bert-gpt-and-moe/17-mixture-of-experts-explained/README.md': lazy(() => import('./workshops/MoeWorkshop.jsx')),
  'genai/13-model-context-protocol-mcp/18-build-your-own-mcp-server/README.md': lazy(() => import('./workshops/McpWorkshop.jsx')),
  'genai/10-ai-agents/18-build-an-ai-agent-from-scratch/README.md': lazy(() => import('./workshops/AgentWorkshop.jsx')),
  'genai/04-training-fine-tuning-and-alignment/12-lora-low-rank-adaptation/README.md': lazy(() => import('./workshops/lora.js')),
  'neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy/README.md': lazy(() => import('./workshops/neural.js')),
  'neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation/README.md': lazy(() => import('./workshops/backprop.js'))
};

const CommentsSection = lazy(() => import('./CommentsSection.jsx'));
// The focus bar only exists in focus mode, so it is not in the first download either.
const FocusBar = lazy(() => import('./FocusBar.jsx'));
// An admin's copy-and-edit controls: nobody else downloads them.
const AdminBar = lazy(() => import('./AdminBar.jsx'));
const LessonEditor = lazy(() => import('./LessonEditor.jsx'));
import RelatedPractice from './RelatedPractice.jsx';
import FinishCheck from './FinishCheck.jsx';
import ReadingOptions from './ReadingOptions.jsx';
import ReviseButton from './ReviseButton.jsx';
import NotesPanel from './NotesPanel.jsx';
import ReactionsBar from './ReactionsBar.jsx';
import '../../styles/video.css';
// A "Published <date>" pill used to render here from the site's build time.
// It read as a per-page fact and wasn't one — every module claimed the same
// date, which was really just "when the site last deployed". Removed rather
// than kept with a disclaimer nobody hovers; a real per-file date needs git
// history per path, computed at index-build time like docs-index.json.

function activateTab(group, lang) {
  group.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
  group.querySelectorAll('.tab-pane').forEach((p) => { p.style.display = p.dataset.lang === lang ? 'block' : 'none'; });
}

function applyTabPreference(root) {
  const pref = readStored(STORAGE.languagePreference);
  if (!pref) return;
  root.querySelectorAll('.tabs').forEach((g) => {
    if (g.querySelector(`.tab-btn[data-lang="${CSS.escape(pref)}"]`)) activateTab(g, pref);
  });
}

export default function ArticleView({
  path, node, statusMap, neighbours, pathPlace, pathOffer, onPickPath, onFinishPath, nodeByFile, dirIndex, fileSet, allTags, treeData,
  onOpenFile, onSetStatus, onOpenPalette, headingTarget, onToast,
  onTocChange, onActiveHeadingChange, mainRef, user, onLogin,
  isBookmarked, onToggleBookmark, showNotesInArticle, videos, playlists, allVideos, practice
}) {
  const { html, rawText, loading, error, reload: reloadDoc } = useMarkdownDoc(path);
  const contentRef = useRef(null);
  const observerRef = useRef(null);
  const dataTrack = node?.path === DATA_TRACK;
  const dataLesson = !!dataLessonLabel(path);

  // An admin can edit the page where it is (the editor takes the place of the text). Reading is the default on every page.
  const isAdmin = !!user?.isAdmin;
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); }, [path]);

  // Where you'd got to last time, offered rather than applied: silently
  // scrolling someone into the middle of a page they just opened is
  // disorienting, and wrong whenever they came back deliberately to re-read
  // from the top.
  const [resume, setResume] = useState(null);
  const activeHeadingRef = useRef(null);

  // DOM-mutation pass (heading anchors, code blocks, link rewriting, tab
  // preference) + TOC extraction/scrollspy + scroll-to-heading, run once
  // per rendered doc — mirrors the vanilla openFile()'s post-render steps.
  useEffect(() => {
    const root = contentRef.current;
    if (html == null) return;
    // No body to read (a planned module shows only its "write this" panel): the previous page's outline must go.
    if (!root) { onTocChange([]); return; }

    enhanceContent(root, { runnable: true });
    const stopWatchingCode = watchCodeOverflow(root);
    rewriteLinks(root, path, fileSet, dirIndex);
    // the cards a lesson ends with get the neighbours its author did not name, and the titles the curriculum gives the lessons they lead to
    const around = neighbours(path);
    const neighbour = (file) => (file ? { path: file, href: routeUrl(file), title: nodeByFile[file]?.title || nodeByFile[file]?.name || '' } : null);
    completeNav(root, { prev: neighbour(around.prev), next: neighbour(around.next) }, (file) => nodeByFile[file]?.title);
    applyTabPreference(root);
    enhanceSelfCheck(root, path);
    // Fire-and-forget: async (lazy-loads the mermaid library on first use),
    // but every mutation inside checks the target node is still attached
    // before touching it, so a fast navigation away can't corrupt content
    // that's already moved on to a different module.
    renderMermaidDiagrams(root);
    const stopPlays = enhancePlays(root); // the interactive pieces of a lecture, each loaded when it is about to be seen

    const heads = [...root.querySelectorAll('h2, h3')];
    const headingList = heads.map((h) => ({ id: h.id, level: h.tagName, text: h.textContent.replace(/^#/, '').trim() }));
    if (dataLesson) enhanceDataLesson(root, headingList);
    onTocChange(headingList.length >= 2 ? headingList : []);

    if (observerRef.current) observerRef.current.disconnect();
    if (headingList.length >= 2 && mainRef.current) {
      const obs = new IntersectionObserver(
        (entries) => entries.forEach((en) => {
          if (!en.isIntersecting) return;
          // Doubles as the anchor the resume chip returns to, so it stays in
          // step with the TOC highlight rather than tracking separately.
          activeHeadingRef.current = en.target.id;
          onActiveHeadingChange(en.target.id);
        }),
        { root: mainRef.current, rootMargin: '0px 0px -72% 0px', threshold: 0 }
      );
      heads.forEach((h) => obs.observe(h));
      observerRef.current = obs;
    }

    if (headingTarget) {
      const el = document.getElementById(headingTarget) || document.getElementById(slugify(headingTarget));
      if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 30);
    }

    return () => {
      stopWatchingCode();
      stopPlays();
      if (observerRef.current) observerRef.current.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, path, editing]); // closing the editor puts the text back into a fresh element, which has to be enhanced again

  // The links have been resolved by rewriteLinks. Only the progress labels need updating as the reader works.
  useEffect(() => {
    if (dataTrack && contentRef.current && html) updateModuleRows(contentRef.current, node, nodeByFile, statusMap);
  }, [dataTrack, html, editing, node, nodeByFile, statusMap]);

  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [path, mainRef]);

  // Read the stored position once per module, before any scrolling can
  // overwrite it. An explicit #path@heading link is a destination the reader
  // chose, so it wins and no chip is offered.
  useEffect(() => {
    activeHeadingRef.current = null;
    setResume(headingTarget ? null : getPosition(path));
  }, [path, headingTarget]);

  // Record position while reading. Throttled to at most one write per second:
  // this fires on every scroll frame otherwise, and localStorage writes are
  // synchronous.
  useEffect(() => {
    const el = mainRef.current;
    if (!el || html == null) return undefined;
    let timer = null;
    const onScroll = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const max = el.scrollHeight - el.clientHeight;
        savePosition(path, activeHeadingRef.current, max > 0 ? el.scrollTop / max : 0);
      }, 1000);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [path, html, mainRef]);

  function goToResume() {
    const el = mainRef.current;
    if (!el || !resume) return;
    const target = resume.heading && document.getElementById(resume.heading);
    if (target) target.scrollIntoView({ block: 'start' });
    else el.scrollTop = resume.ratio * (el.scrollHeight - el.clientHeight);
    setResume(null);
  }

  function handleContentClick(e) {
    if (handleSelfCheckClick(e, path)) return;
    const tabBtn = e.target.closest('.tab-btn');
    if (tabBtn) {
      const group = tabBtn.closest('.tabs');
      activateTab(group, tabBtn.dataset.lang);
      writeStored(STORAGE.languagePreference, tabBtn.dataset.lang);
      contentRef.current.querySelectorAll('.tabs').forEach((g) => {
        if (g !== group && g.querySelector(`.tab-btn[data-lang="${CSS.escape(tabBtn.dataset.lang)}"]`)) {
          activateTab(g, tabBtn.dataset.lang);
        }
      });
      return;
    }
    const anchor = e.target.closest('[data-heading-anchor]');
    if (anchor) {
      if (dataLesson && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      const id = anchor.dataset.headingAnchor;
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
      history.replaceState(null, '', routeUrl(path, id));
      return;
    }
    if (handleCopyClick(e, () => onToast('Copy failed — select manually'))) return;
    if (handleRunClick(e, () => onToast('Could not start the example. Check your connection and try again.'))) return;
    if (handleVideoClick(e)) return;
    const link = e.target.closest('[data-internal-link]');
    if (link) {
      if ((dataTrack || dataLesson) && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      onOpenFile(link.dataset.path, link.dataset.heading || undefined);
    }
  }

  const status = statusMap[path] || 'todo';
  const { prev: prevFile, next: nextFile } = neighbours(path);
  const nodeTags = (node && node.tags) || [];
  const placeholder = isPlaceholder(rawText);
  // A track's or curriculum's own page is a signpost: it has no length worth quoting.
  const signpost = !!(node && node.children && node.children.length);
  const readTime = rawText && !placeholder && !signpost ? readTimeStats(rawText, CONTENT.wordsPerMinute) : null;
  const focus = useFocusMode();
  const { title: liftedTitle, body: bodyHtml } = useMemo(() => splitTitle(html), [html]);
  // Lift only a plain introductory paragraph. Rich text stays in the normal link and code handling pipeline.
  const intro = dataTrack && bodyHtml?.match(/^<p>([^<]+)<\/p>\s*/);
  // The module's videos from the channel's registry, except one the module's own text already embeds.
  const LessonWorkshop = lessonWorkshops[path];
  const lectureVideos = useMemo(
    () => (videos || []).filter((v) => !(html && html.includes(`data-video="${v.id}"`))),
    [videos, html]
  );
  // The heading is drawn from the index rather than from the module's own text: it is then on screen before the
  // module has arrived, and the header does not move down when it does.
  const titleHtml = useMemo(() => (node && node.title ? inlineTitleHtml(node.title) : liftedTitle), [node, liftedTitle]);

  // Walks the whole tree, so keep it off the per-render path — it only
  // changes when docs-index.json does.
  const positions = useMemo(() => buildPositions(treeData || []), [treeData]);
  const position = positions[path];
  const trackStats = siblingStats(position?.parentNode, statusMap);
  const ancestors = ancestorsOf(path, dirIndex, nodeByFile);
  // One "n of N" in the header at a time: on the reader's path the strip below says where they are on it, which is
  // the count that matters to them (and for a one-track curriculum the same number again).
  const showPosition = !!position && !!position.curriculumPath && position.total > 1 && !pathPlace;

  // Show a handful of tags. The rest are one click away in search.
  const tags = nodeTags.length > 0 && (
    <div id="tagRow">
      {nodeTags.slice(0, 6).map((t) => (
        <button key={t} className="tag" title={`${allTags[t] || 0} modules tagged ${t}`}
          onClick={() => onOpenPalette('#' + t)}>
          <span className="hash">#</span>{t}
        </button>
      ))}
      {nodeTags.length > 6 && (
        <button
          className="tag tag-more"
          title={`All tags: ${nodeTags.join(', ')}`}
          onClick={() => onOpenPalette('#')}
        >
          +{nodeTags.length - 6}
        </button>
      )}
    </div>
  );
  return (
    <article id="article" className={dataLesson ? 'data-lesson' : dataTrack ? 'data-track' : signpost ? 'article-signpost' : undefined}>
      {focus.on && <Suspense fallback={null}><FocusBar minutes={readTime ? readTime.minutes : 0} text={html} onExit={focus.toggle} onSetStatus={onSetStatus} onToast={onToast} /></Suspense>}
      {isAdmin && (
        <Suspense fallback={null}>
          <AdminBar
            path={path} rawText={rawText} editing={editing} onEdit={() => setEditing(true)} onToast={onToast}
            onShowStaged={(text) => { if (text.replace(/\r\n/g, '\n') !== rawText) { rememberEdit(path, text); reloadDoc(); } }}
          />
        </Suspense>
      )}
      <header id="docHead">
        {dataTrack && <DataStackArt />}
        {/* The folders above this page, by their titles (the folder names are the content repo's business), with the
            page's place among its siblings alongside. The page's own title is the heading right below, so it is not
            repeated here. */}
        {(ancestors.length > 0 || showPosition) && (
          <div id="crumb">
            <nav className="crumb-trail" aria-label="Breadcrumb">
              {ancestors.map((a, i) => (
                <Fragment key={a.file}>
                  {i > 0 && <span className="sep" aria-hidden="true">/</span>}
                  <a href={routeUrl(a.file)} onClick={(e) => { e.preventDefault(); onOpenFile(a.file); }}>{a.title}</a>
                </Fragment>
              ))}
              {dataTrack && <><span className="sep" aria-hidden="true">/</span> Track {ordinalOf(node)}</>}
            </nav>
            {showPosition && !dataTrack && (
              <span className="crumb-pos" title={trackStats ? `${trackStats.done} of ${trackStats.total} done in ${placeName(position)}` : undefined}>
                {dataLesson && trackStats ? `${trackStats.done} of ${trackStats.total} complete` : `${position.index} of ${position.total}`}
                {trackStats && trackStats.total > 1 && <ProgressBar done={trackStats.done} wip={trackStats.wip} total={trackStats.total} />}
              </span>
            )}
          </div>
        )}
        {!placeholder && (!dataLesson || pathPlace) && <PathStrip place={pathPlace} offer={pathOffer} onPick={onPickPath} />}
        {/* The title normally comes from the module's own text, which a planned module does not have. */}
        {placeholder
          ? <h1 className="planned-title">{node?.title || node?.name}</h1>
          : dataLesson && node ? (
            <div className="lesson-title">
              <div>
                <span className="lesson-number">Module {ordinalOf(node)}</span>
                <h1 className="doc-title">{topicOf(node)}</h1>
              </div>
              <LessonNotebook number={ordinalOf(node)} />
            </div>
          )
          : dataTrack ? <h1 className="doc-title">{topicOf(node)}</h1>
          : titleHtml && <h1 className="doc-title" dangerouslySetInnerHTML={{ __html: titleHtml }} />}
        {intro && <p className="track-intro" dangerouslySetInnerHTML={{ __html: intro[1] }} />}
        {/* Status used to be set here, at the top — but you decide you're finished at the bottom, so setting it moved
            to the end of the article, and the header only reports it. Nothing to time, finish or save on a module
            that does not exist yet, nor on a track's own page, which is a signpost. */}
        {signpost && !placeholder && <SignpostSummary node={node} statusMap={statusMap} nodeByFile={nodeByFile} onOpenFile={onOpenFile} detailed={dataTrack} />}
        {!placeholder && !signpost && <div id="metaRow">
          {status !== 'todo' && (
            <span className={'status-pill ' + status}>
              {status === 'done' ? 'Completed' : 'In progress'}
            </span>
          )}
          {readTime && (
            <span className="meta-pill" id="readTime">
              <ClockIcon /><span>{readTime.minutes} min read · {readTime.words.toLocaleString()} words</span>
            </span>
          )}
          <button
            className={'icon-btn bookmark-btn' + (isBookmarked ? ' on' : '')}
            title={user ? (isBookmarked ? 'Remove bookmark' : 'Bookmark this module') : 'Sign in to bookmark this module'}
            aria-label={user ? (isBookmarked ? 'Remove bookmark' : 'Bookmark this module') : 'Sign in to bookmark this module'}
            aria-pressed={isBookmarked}
            onClick={() => (user ? onToggleBookmark(path) : onLogin())}
          >
            <StarIcon />
          </button>
          <ReviseButton path={path} title={node ? topicOf(node) : path} user={user} onLogin={onLogin} onToast={onToast} />
          <ReadingOptions />
          <button type="button" className={'icon-btn' + (focus.on ? ' on' : '')} title={`${focus.on ? FOCUS.buttonOn : FOCUS.button} (${FOCUS.shortcut})`} aria-label={focus.on ? FOCUS.buttonOn : FOCUS.button} aria-pressed={focus.on} onClick={focus.toggle}><FocusIcon width="16" height="16" /></button>
        </div>}
        {dataLesson && (nodeTags.length > 0 || pathOffer) ? (
          <details className="lesson-more" key={path}>
            <summary>{pathOffer ? 'Learning path and tags' : 'Lesson tags'}</summary>
            {!pathPlace && <PathStrip offer={pathOffer} onPick={onPickPath} />}
            {tags}
          </details>
        ) : tags}
      </header>

      {/* Keyed by the module so a video that is playing is gone when the reader moves on. */}
      {lectureVideos.length > 0 && <LectureVideos key={path} videos={lectureVideos} playlists={playlists || []} allVideos={allVideos} onOpenFile={onOpenFile} />}
      {LessonWorkshop && <Suspense fallback={<p role="status">Loading exercises…</p>}>
        <LessonWorkshop key={path} />
      </Suspense>}

      {resume && !loading && !error && html != null && (
        <div className="resume">
          <button className="resume-go" onClick={goToResume}>
            Pick up where you left off
            <span className="resume-at">
              {Math.round(resume.ratio * 100)}% in
              {resume.at && ` · ${describeWhen(resume.at)}`}
            </span>
          </button>
          <button
            className="resume-x"
            aria-label="Start from the top instead"
            title="Start from the top instead"
            onClick={() => { clearPosition(path); setResume(null); }}
          >
            ×
          </button>
        </div>
      )}

      {/* An admin who is editing sees the editor where the text would be; the text, and everything that belongs to it, is back when it closes. */}
      {editing && (
        <Suspense fallback={null}>
          <LessonEditor path={path} onClose={() => setEditing(false)} onSaved={(text) => { rememberEdit(path, text); reloadDoc(); }} />
        </Suspense>
      )}
      {!editing && <>
      {placeholder && (
        <aside className="help-write" aria-label="This module is coming soon">
          <div className="help-write-h">This module is coming soon</div>
          <p>
            The written lesson is on its way. If it has a video, it plays above; the notes follow.
          </p>
        </aside>
      )}

      {/* Holds the space the module will fill, so what sits below it (the pager, the discussion) is not on screen
          yet and cannot be pushed down when the text arrives. */}
      {loading && (
        <div id="content" className="content-skeleton" role="status">
          <span className="sr-only">Loading…</span>
          <i /><i /><i /><i /><i /><i />
        </div>
      )}
      {error && <LoadError error={error} what={LOAD_WHAT.module} onRetry={reloadDoc} devHint={false} />}
      {/* A planned module's file is a stub of build notes for the author, so only the panel above is shown. */}
      {!loading && !error && html != null && !placeholder && (
        <div id="content" ref={contentRef} onClick={handleContentClick} dangerouslySetInnerHTML={{ __html: intro ? bodyHtml.slice(intro[0].length) : bodyHtml }} />
      )}

      {/* Everything below belongs to the content, so it appears only once the content has loaded. When the
          module failed to load, "Mark complete" would let someone finish a module they never saw, and the
          discussion would add a second error to the first. A module nobody has written yet has nothing to
          finish or discuss either. The pager further down stays, so you can move on. */}
      {!loading && !error && html != null && !placeholder && (
        <>
        {/* The end of the module is where you decide you're done with it, so
            that's where recording it belongs — one action that marks this
            complete and moves you on, instead of scrolling back to the top
            for a segmented control and then back down for the pager. */}
        {!dataTrack && <div className={'finish' + (status === 'done' ? ' is-done' : '')}>
          <div className="finish-main">
            <div className="finish-h">
              {status === 'done' ? 'You’ve completed this module' : 'Reached the end?'}
            </div>
            {pathPlace?.completesPath
              ? <div className="finish-sub">The last module of {pathPlace.title}</div>
              : nextFile && (
                <div className="finish-sub">
                  Next: {nodeByFile[nextFile]?.title || nodeByFile[nextFile]?.name}{nodeByFile[nextFile]?.min > 0 && RELATED.nextMeta(nodeByFile[nextFile].min)}
                </div>
              )}
          </div>
          <div className="finish-acts">
            <FinishCheck path={path} practice={practice} />
            {status !== 'done' && (
              <button
                className="btn-ghost"
                onClick={() => onSetStatus(path, status === 'wip' ? 'todo' : 'wip')}
                aria-pressed={status === 'wip'}
              >
                {status === 'wip' ? 'In progress' : 'Still working'}
              </button>
            )}
            <button
              className={'btn-primary' + (status === 'done' ? ' undo' : '')}
              onClick={() => {
                if (status === 'done') { onSetStatus(path, 'todo'); return; }
                onSetStatus(path, 'done');
                // The last module of a path ends at the dashboard, where the path's send-off is.
                if (pathPlace?.completesPath) { onToast(PATH_COPY.pathDone); onFinishPath(); return; }
                onToast(nextFile ? 'Marked complete — on to the next' : 'Marked complete');
                if (nextFile) onOpenFile(nextFile);
              }}
            >
              {status === 'done'
                ? 'Mark not complete'
                : pathPlace?.completesPath
                  ? <>{PATH_COPY.finishPath} <ArrowRightIcon /></>
                  : <>Mark complete{nextFile && <> &amp; continue</>} <ArrowRightIcon /></>}
            </button>
          </div>
        </div>}

        <RelatedPractice path={path} practice={practice} />
        <ReactionsBar path={path} user={user} onLogin={onLogin} />
        {/* Notes normally live in the right rail; below 1180px that rail is
            hidden, so they fall back into the article rather than vanishing. */}
        {showNotesInArticle && <NotesPanel path={path} user={user} onLogin={onLogin} />}
        <Suspense fallback={null}>
          <CommentsSection path={path} user={user} onLogin={onLogin} focusId={commentIdFromAnchor(headingTarget)} />
        </Suspense>
        </>
      )}
      </>}

      {/* The same two cards as the end of a lesson's own text (lib/markdown/lectureNext.js, styles/lecture-next.css), so every page of the site says where
          to go next in one way. A page whose text already ends with them does not show this one (the CSS hides it; the text's cards are completed from
          the curriculum's order below, so they have both neighbours). The very first and very last module have a single neighbour: its card keeps its side. */}
      {!loading && (
        <nav id="pager" className="lec-next" aria-label="Previous and next">
          {prevFile && (
            <a className="lec-next__card lec-next__card--prev" rel="prev" href={routeUrl(prevFile)}
              onClick={(e) => { e.preventDefault(); onOpenFile(prevFile); }}>
              <span className="lec-next__dir"><span className="lec-next__arrow" aria-hidden="true">←</span> Previous</span>
              <span className="lec-next__title">{nodeByFile[prevFile]?.title || nodeByFile[prevFile]?.name}</span>
            </a>
          )}
          {nextFile && (
            <a className="lec-next__card lec-next__card--next" rel="next" href={routeUrl(nextFile)}
              onClick={(e) => { e.preventDefault(); onOpenFile(nextFile); }}>
              <span className="lec-next__dir">Next <span className="lec-next__arrow" aria-hidden="true">→</span></span>
              <span className="lec-next__title">{nodeByFile[nextFile]?.title || nodeByFile[nextFile]?.name}</span>
            </a>
          )}
        </nav>
      )}

      {!placeholder && html != null && (
        <p className="edit-on-github">
          Found a mistake, or know a better way to explain this?{' '}
          <a href={reportUrl(path)}>Tell me</a>
          {' · '}
          <a href={TRUST.corrections.url}>{TRUST.corrections.lessonLabel}</a>
        </p>
      )}
    </article>
  );
}
