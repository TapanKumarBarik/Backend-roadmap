import { watchPath, watchTitle } from './lib/curriculum/watch.js';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { MAIN_NAV } from './config/nav.js';
import { useDocsIndex } from './hooks/useDocsIndex.js';
import { useHashRoute } from './hooks/useHashRoute.js';
import { useTheme } from './hooks/useTheme.js';
import { useAuth } from './hooks/useAuth.js';
import { useProgressStore } from './hooks/useProgressStore.js';
import { useOpenDirs } from './hooks/useOpenDirs.js';
import { useActivePath } from './hooks/useActivePath.js';
import { useSidebarResize } from './hooks/useSidebarResize.js';
import { useSidebarCollapse } from './hooks/useSidebarCollapse.js';
import { useRightRailCollapse } from './hooks/useRightRailCollapse.js';
import { useReview } from './hooks/useReview.js';
import { SITE_LINKS } from './config/siteLinks.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { useMediaQuery } from './hooks/useMediaQuery.js';
import { useToast } from './components/ui/Toast.jsx';
import { useBookmarks } from './hooks/useBookmarks.js';
import { useStreak } from './hooks/useStreak.js';
import { useSiteStats } from './hooks/useSiteStats.js';
import { useVideos } from './hooks/useVideos.js';
import { STORAGE, SITE, AREAS } from './config/index.js';
import { LEARNING_PATHS, LISTING_COPY, PATH_COPY } from './config/paths.js';
import { COMMUNITY, COMMUNITY_HOME, communityTab, tabRoute } from './config/community.js';
import { readStored, writeStored } from './lib/storage.js';
import { useLanding } from './hooks/useLanding.js';
import { useCommentActivity } from './hooks/useCommentActivity.js';
import { useCommunityActivity } from './hooks/useCommunityActivity.js';
import { computeTreeVisibility } from './lib/curriculum/treeFilter.js';
import { buildPageTitles } from './lib/curriculum/pageTitle.js';
import { withSeoTitles } from './lib/siteContent/seo.js';
import { globalCounts } from './lib/curriculum/progressStats.js';
import { dirsOnPath } from './lib/curriculum/treePath.js';
import { areaOf, areaList, effectiveArea } from './lib/curriculum/areas.js';
import { trackPageView, trackConversion, deleteAccount } from './lib/api.js';
import { fetchPracticeCatalog } from './lib/practiceApi.js';
import { useLoader } from './hooks/useLoader.js';
import { BLOG_ROUTE, AUTHOR_ROUTE, WRITE_ROUTE, PATH_ROUTE, TOPIC_ROUTE, VIDEOS_ROUTE, PRACTICE_ROUTE, ME_ROUTE, PROFILE_ROUTE, CERT_ROUTE, pageUrl } from './lib/appPages.js';
import { routeUrl } from './lib/curriculum/moduleUrl.js';
import { activityTarget } from './lib/comments.js';
import { pickContinue, neighbourModules } from './lib/curriculum/curriculumPosition.js';
import { resolvePaths, pathProgress, pathNeighbours, pickPathNext, placeOnPath } from './lib/curriculum/learningPaths.js';

import TopBar from './components/layout/TopBar.jsx';
import Sidebar from './components/layout/Sidebar.jsx';
import DestinationRail from './components/layout/DestinationRail.jsx';
import CommunityHub from './components/community/CommunityHub.jsx';
import AnnouncementBar from './components/common/AnnouncementBar.jsx';
import { CaretIcon } from './components/common/icons.jsx';
import MainColumn from './components/layout/MainColumn.jsx';
import RightRail from './components/layout/RightRail.jsx';
const CommandPalette = lazy(() => import('./components/palette/CommandPalette.jsx'));
import ScreenBoundary from './components/common/ScreenBoundary.jsx';
import { useConfirm } from './components/ui/Dialog.jsx';
import { Skeleton } from './components/ui/Skeleton.jsx';

// Lazy: everything that is not a module page. Someone who arrives on a module (which is how nearly everyone
// arrives: from a search result or a video) never needs the feed, the community tabs, the saved list or the
// admin screens, so none of them is in the first download. The GitHub-commit content editor and its admin-only
// siblings are the extreme case: dead weight for everyone but the site admin.
//
// The small ones (a few KB each) are fetched once the page has settled, so by the time anyone opens one it is already
// here and still opens if the connection drops; the two heavy ones (the admin screens, the workspace editor) are
// fetched only when opened.
const smallScreens = {
  saved: () => import('./components/saved/SavedView.jsx'),
  explore: () => import('./components/explore/ExploreView.jsx'),
  community: () => import('./components/community/CommunityView.jsx'),
  feed: () => import('./components/feed/FeedView.jsx'),
  post: () => import('./components/feed/PostDetailView.jsx'),
  books: () => import('./components/community/BooksView.jsx'),
  suggestions: () => import('./components/community/SuggestionsView.jsx'),
  blogs: () => import('./components/blog/BlogsView.jsx'),
  article: () => import('./components/blog/PostView.jsx'),
  author: () => import('./components/blog/AuthorView.jsx'),
  videos: () => import('./components/videos/VideosView.jsx'),
  practice: () => import('./components/practice/PracticeView.jsx'),
  me: () => import('./components/me/MyLearningView.jsx'),
  path: () => import('./components/paths/PathView.jsx'),
  topics: () => import('./components/topics/TopicsView.jsx'),
  message: () => import('./components/account/MessageOwnerModal.jsx')
};
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard.jsx'));
const SavedView = lazy(smallScreens.saved);
const ExploreView = lazy(smallScreens.explore);
const CommunityView = lazy(smallScreens.community);
const FeedView = lazy(smallScreens.feed);
const PostDetailView = lazy(smallScreens.post);
const BooksView = lazy(smallScreens.books);
const SuggestionsView = lazy(smallScreens.suggestions);
const BlogsView = lazy(smallScreens.blogs);
const PostView = lazy(smallScreens.article);
const AuthorView = lazy(smallScreens.author);
// The studio is a heavier screen (an editor), opened on purpose and by few, so it is fetched only when opened.
const StudioView = lazy(() => import('./components/studio/StudioView.jsx'));
const VideosView = lazy(smallScreens.videos);
const PracticeView = lazy(smallScreens.practice);
const MyLearningView = lazy(smallScreens.me);
const PathView = lazy(smallScreens.path);
const TopicsView = lazy(smallScreens.topics);
const DesignView = lazy(() => import('./components/design/DesignView.jsx'));
const MessageOwnerModal = lazy(smallScreens.message);
const DailyIncidentModal = lazy(() => import('./components/incident/DailyIncidentModal.jsx'));
// What to do now, from what is due and where the reader left off: read when it is opened (components/layout/TodayDialog.jsx).
const TodayDialog = lazy(() => import('./components/layout/TodayDialog.jsx'));
// Lazy: Tiptap/ProseMirror alone added ~600KB to the main bundle for a
// feature only a signed-in user who opens Workspace ever touches — same
// reasoning as AdminDashboard above, just for a much heavier dependency.
const WorkspaceView = lazy(() => import('./components/workspace/WorkspaceView.jsx'));
// A public profile (/#__profile@<handle>) is opened from a link someone shared, so the first page does not carry it.
const ProfileView = lazy(() => import('./components/game/ProfileView.jsx'));
const CertificateView = lazy(() => import('./components/paths/CertificateView.jsx'));

const ADMIN_ROUTE = '__admin';
// Bookmarks and notes merged into one "Saved" destination with two tabs.
// The old routes still resolve — they're in people's history and in the
// links the app itself wrote to localStorage — they just pick a tab.
const BOOKMARKS_ROUTE = '__bookmarks';
const NOTES_ROUTE = '__notes';
const SAVED_ROUTE = '__saved';
const EXPLORE_ROUTE = '__explore';
// The community is one destination with four tabs, and each tab keeps the address it always had (config/community.js).
// The Posts tab's address doubles the hash's heading slot as a post id — '#__feed' is the list, '#__feed@id' is that
// post's own page, with its comment thread, which is not a tab.
const FEED_ROUTE = tabRoute('posts');
const WORKSPACE_ROUTE = '__workspace';
// The living style guide: every token and shared component, drawn. Not in the rail; open /#__design.
const DESIGN_ROUTE = '__design';

function collectDirPaths(nodes) {
  const paths = [];
  (function walk(list) {
    list.forEach((n) => {
      if (n.children && n.children.length) { paths.push(n.path); walk(n.children); }
    });
  })(nodes);
  return paths;
}

// What a screen shows while its code or the sign-in state is on the way.
function ScreenLoading() {
  return (
    <div id="empty" role="status" aria-label="Loading">
      <Skeleton lines={5} />
    </div>
  );
}

export default function App() {
  const {
    treeData, tags, seo, nodeByFile, flatFiles, learnFiles, fileSet, dirIndex, searchItems,
    loading: indexLoading, error: indexError, reload: reloadIndex
  } = useDocsIndex();
  // The reader's picked learning path (paths.json), if any. See lib/curriculum/learningPaths.js.
  const paths = useMemo(() => resolvePaths(LEARNING_PATHS, dirIndex, nodeByFile, treeData), [dirIndex, nodeByFile, treeData]);
  const { active: activePath, pick: pickPathId } = useActivePath(paths);
  const { path, heading, navigate, goHome } = useHashRoute();
  const { theme, cycleTheme } = useTheme();
  const { user, loading: authLoading, login, logout } = useAuth();
  const { statusMap, timeMap, setStatus: storeStatus, reset, importStatuses } = useProgressStore(user);
  const { bookmarks, toggle: toggleBookmark } = useBookmarks(user);
  const streak = useStreak(user);
  const activity = useCommentActivity(user);
  const communityActivity = useCommunityActivity(); // { posts, questions }: what is new in each tab
  const toast = useToast();
  const confirm = useConfirm();
  // Every mark goes through here, so that finishing something can pay out (XP, a level, a badge: lib/game, components/game). What it earns is worked
  // out in a chunk of its own, fetched the first time something is finished.
  const setStatus = useCallback((file, status) => {
    storeStatus(file, status);
    if (status !== 'done' || statusMap[file] === 'done') return;
    Promise.all([import('./lib/game/celebrate.js'), import('./components/game/Reward.jsx')])
      .then(([{ rewardFor }, { showReward }]) => {
        const reward = rewardFor({ path: file, status, statusMap, timeMap, treeData, paths, serverStreak: streak });
        if (reward) showReward(toast, reward);
      })
      .catch(() => { /* the reward is a nicety: a failed chunk must never get in the way of the mark */ });
    import('./lib/practice/lessonCardsQueue.js')
      .then(({ queueLessonCardsOnDone }) => queueLessonCardsOnDone(file))
      .catch(() => {});
  }, [storeStatus, statusMap, timeMap, treeData, paths, streak, toast]);
  useSidebarResize();
  // The right rail is display:none below 1180px, so notes have to fall back
  // into the article there. Deciding here — rather than rendering both and
  // hiding one — keeps it a single panel: two live instances would each
  // fetch the note and each autosave over the other.
  const railVisible = useMediaQuery('(min-width: 1181px)');
  const { collapsed: sidebarCollapsed, toggle: toggleSidebarCollapsed } = useSidebarCollapse();
  const { collapsed: rightRailCollapsed, toggle: toggleRightRailCollapsed } = useRightRailCollapse();

  // A picked path is the default view of the tree ("All" is the library); a choice the reader makes wins, until
  // the path it refers to is gone.
  const [filterChoice, setFilterChoice] = useState(null);
  // The module on which the reader pressed a filter button themselves: there "My path" stays "My path", with its note that the module is not on it.
  const [filterPinnedAt, setFilterPinnedAt] = useState(null);
  const pickedFilter = filterChoice && !(filterChoice === 'path' && !activePath) ? filterChoice : (activePath ? 'path' : 'all');
  const [choosingPath, setChoosingPath] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  // The quizzes, exercises and interview questions are searchable from the palette; the list is fetched when it is first opened.
  const { data: practiceCatalog } = useLoader(fetchPracticeCatalog, [], { enabled: paletteOpen });
  const [navOpen, setNavOpen] = useState(false);
  const [tocHeadings, setTocHeadings] = useState([]);
  const [activeHeadingId, setActiveHeadingId] = useState(null);
  const [messageOpen, setMessageOpen] = useState(false);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [todayOpen, setTodayOpen] = useState(false);
  const review = useReview(); // the count on the Today button

  const isAdminRoute = path === ADMIN_ROUTE;
  const isSavedRoute = path === SAVED_ROUTE || path === BOOKMARKS_ROUTE || path === NOTES_ROUTE;
  const isExploreRoute = path === EXPLORE_ROUTE;
  // The community's tabs, and a post's own page (the Posts address with a post id), which is not one of them.
  const isPostRoute = path === FEED_ROUTE && !!heading;
  const hubTab = isPostRoute ? null : communityTab(path);
  const isCommunityRoute = !!hubTab || isPostRoute;
  const isWorkspaceRoute = path === WORKSPACE_ROUTE;
  const isVideosRoute = path === VIDEOS_ROUTE;
  const isDesignRoute = path === DESIGN_ROUTE;
  const isPracticeRoute = path === PRACTICE_ROUTE;
  const isMeRoute = path === ME_ROUTE;
  const isProfileRoute = path === PROFILE_ROUTE && !!heading;
  const isCertRoute = path === CERT_ROUTE && !!heading;
  const isPathRoute = path === PATH_ROUTE;
  const isTopicRoute = path === TOPIC_ROUTE;
  // The community's articles have addresses of their own (/blog/<slug>, lib/appPages.js) and set their own page title.
  const isBlogRoute = path === BLOG_ROUTE;
  const isAuthorRoute = path === AUTHOR_ROUTE;
  const isWriteRoute = path === WRITE_ROUTE;
  const isPageRoute = isBlogRoute || isAuthorRoute || isWriteRoute;
  const isSpecialRoute = isAdminRoute || isSavedRoute || isExploreRoute || isCommunityRoute || isWorkspaceRoute || isVideosRoute || isDesignRoute || isPracticeRoute || isMeRoute || isProfileRoute || isCertRoute || isPathRoute || isTopicRoute || isPageRoute;
  const currentFile = !isSpecialRoute && path && fileSet.has(path) ? path : null;
  // Opening a module that is not on the picked path (from Explore, a search, a link) shows the library around it: the tree of the path would not
  // show where the reader is. Only a choice made on that very module keeps the path's tree (and then the note says the module is not on it).
  const outsidePath = !!currentFile && !!activePath && !activePath.fileSet.has(currentFile);
  const filter = pickedFilter === 'path' && outsidePath && filterPinnedAt !== currentFile ? 'all' : pickedFilter;
  const setFilter = useCallback((key) => { setFilterChoice(key); setFilterPinnedAt(currentFile); }, [currentFile]);
  // The paths and the videos have addresses of their own (/paths/<id>/, /videos/), each served with its own <title>; keep it right.
  const videoData = useVideos();
  const listingTitle = isPathRoute ? (heading ? paths.find((p) => p.id === heading)?.title : LISTING_COPY.pathsTitle) : isVideosRoute && !heading ? LISTING_COPY.videosTitle : null;

  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
  }, [navOpen]);

  // The area of the module being read (backend, system-design, lld ...), on the page body: the colour of the bar under the top bar, the section
  // rules, the callout headers and the selected row all come from it (styles/areas.css, styles/lesson-look.css). Off a module there is none.
  const lessonArea = currentFile && AREAS[currentFile.split('/')[0]] ? currentFile.split('/')[0] : null;
  useEffect(() => {
    if (lessonArea) document.body.dataset.area = lessonArea;
    else delete document.body.dataset.area;
    return () => { delete document.body.dataset.area; };
  }, [lessonArea]);

  // Once the page has settled, fetch the small screens (see smallScreens). A failure here is not an error: the
  // screen is simply fetched when someone opens it, and says so if that fails too (ScreenBoundary).
  useEffect(() => {
    const whenIdle = window.requestIdleCallback || ((run) => setTimeout(run, 2000));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = whenIdle(() => Object.values(smallScreens).forEach((load) => load().catch(() => {})));
    return () => cancel(handle);
  }, []);

  useEffect(() => {
    if (!currentFile) return;
    writeStored(STORAGE.lastFile, currentFile);
    trackPageView(currentFile);
  }, [currentFile]);

  // Each module page is served with its own <title> (scripts/build/prerender.mjs), built by the same function;
  // keep it right as the reader moves between modules without a page load.
  // While the docs index is still loading, leave whatever the page shipped with.
  const pageTitles = useMemo(() => withSeoTitles(buildPageTitles(treeData, SITE.name), seo), [treeData, seo]);
  useEffect(() => {
    const title = currentFile && pageTitles[currentFile];
    if (isVideosRoute && heading) {
      const video = videoData?.videos.find((v) => v.id === heading);
      if (video && watchPath(video)) document.title = watchTitle(video);
    } else if (title) document.title = title.full;
    else if (listingTitle) document.title = LISTING_COPY.title(listingTitle, SITE.name);
    else if (!path || (isSpecialRoute && !isPageRoute && !isPracticeRoute && !isTopicRoute)) document.title = SITE.title; // a topic page sets its own title (TopicsView)
  }, [currentFile, pageTitles, path, isSpecialRoute, isPageRoute, isPracticeRoute, isTopicRoute, listingTitle, isVideosRoute, heading, videoData]);

  const openFile = useCallback((filePath, headingId) => {
    navigate(filePath, headingId || null);
    setChoosingPath(false);
    if (window.innerWidth <= 860) setNavOpen(false);
  }, [navigate]);

  const openPalette = useCallback((prefill = '') => {
    setPaletteQuery(prefill);
    setPaletteOpen(true);
  }, []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  // The top bar of the pages that are not the app (tools/siteFrame.js) links here with the dialog it means: /?open=search, /?open=today, /?open=incident.
  useEffect(() => {
    const open = new URLSearchParams(location.search).get('open');
    if (!open) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (open === 'search') openPalette();
    else if (open === 'today') setTodayOpen(true);
    else if (open === 'incident') setIncidentOpen(true);
  }, [openPalette]);

  // Keep path membership available even when browsing All, so choosing
  // My path can leave an area with no matching tracks in one click.
  const pathVisibility = useMemo(
    () => activePath && computeTreeVisibility(treeData, {}, 'path', activePath.fileSet),
    [treeData, activePath]
  );
  const visibility = useMemo(
    () => filter === 'path' && pathVisibility ? pathVisibility : computeTreeVisibility(treeData, statusMap, filter, null),
    [treeData, statusMap, filter, pathVisibility]
  );

  // The tree opens by itself only around where you are (and, under a status filter, around the matches);
  // see hooks/useOpenDirs.js for why nothing else is open.
  // (Status filters open the branches that hold matches, to find them; "All" and "My path" open only the way to the module.)
  const matchDirs = filter === 'all' || filter === 'path' ? null : visibility.autoOpenDirs;
  const defaultOpenDirs = useMemo(() => {
    const open = new Set(matchDirs);
    dirsOnPath(currentFile && nodeByFile[currentFile]).forEach((dir) => open.add(dir));
    return open;
  }, [matchDirs, currentFile, nodeByFile]);
  const { openDirs, toggleDir, expandAll, collapseAll } = useOpenDirs(defaultOpenDirs, `${currentFile || ''}|${filter}`);

  // Which area of the library the tree shows. What the reader picked is remembered; with no pick it is the area being read. Opening a
  // lesson in another area (a search, a link) moves the tree there, so the lesson never vanishes from it.
  const [areaPick, setAreaPick] = useState(() => readStored(STORAGE.areaPick));
  const area = effectiveArea(areaPick, currentFile, AREAS);
  const areas = useMemo(() => areaList(AREAS, treeData), [treeData]);
  const pickArea = useCallback((id) => { setAreaPick(id); writeStored(STORAGE.areaPick, id); }, []);
  useEffect(() => {
    const reading = areaOf(currentFile, AREAS);
    if (reading) setAreaPick((pick) => (pick && pick !== 'all' && pick !== reading ? reading : pick));
  }, [currentFile]);

  // Over the modules you can study, not every page: overview READMEs and modules still waiting for an author are
  // not something to finish (see lib/curriculum/curriculumPosition.js isModule).
  const counts = useMemo(() => globalCounts(learnFiles, statusMap), [learnFiles, statusMap]);

  // The front door is only for the bare root URL. Keying on `path` rather than `currentFile` matters: on a
  // deep link currentFile is null until the module index has loaded, which would flash this page first.
  const siteStats = useSiteStats();
  const { showLanding, dismiss: dismissLanding } = useLanding({
    started: counts.done + counts.wip > 0,
    hasOpenFile: !!path,
    isSpecialRoute
  });

  // The tree belongs to a page you are reading or exploring. It stays visible on Explore so
  // learners can navigate the curriculum tree and roadmap paths side by side.
  const showSidebar = (!isSpecialRoute || isExploreRoute || isPathRoute || isTopicRoute) && !showLanding;

  const toggleStatus = useCallback((file, forceStatus) => {
    if (forceStatus) { setStatus(file, forceStatus); return; }
    const order = ['todo', 'wip', 'done'];
    const cur = statusMap[file] || 'todo';
    setStatus(file, order[(order.indexOf(cur) + 1) % order.length]);
  }, [statusMap, setStatus]);

  // Previous / next module: along the path while you are on it, otherwise along the library.
  const neighbours = useCallback((file) => (
    activePath && activePath.fileSet.has(file)
      ? pathNeighbours(activePath.files, file)
      : neighbourModules(flatFiles, nodeByFile, file)
  ), [activePath, flatFiles, nodeByFile]);

  const navigateRelative = useCallback((dir) => {
    if (!currentFile) return;
    const { prev, next } = neighbours(currentFile);
    const target = dir < 0 ? prev : next;
    if (target) openFile(target);
  }, [currentFile, neighbours, openFile]);

  const pathStats = useMemo(
    () => (activePath ? pathProgress(activePath.files, statusMap, nodeByFile) : null),
    [activePath, statusMap, nodeByFile]
  );
  const pathPlace = useMemo(() => placeOnPath(activePath, statusMap, currentFile), [activePath, statusMap, currentFile]);
  // A reader with no path, on a module that belongs to one, is offered it right there.
  const pathOffer = !activePath && currentFile ? paths.find((p) => p.fileSet.has(currentFile)) || null : null;

  const pickPath = useCallback((id) => {
    pickPathId(id);
    setChoosingPath(false);
    setFilterChoice(null);
    const picked = paths.find((p) => p.id === id);
    if (picked) toast.show(PATH_COPY.pathSet(picked.title));
  }, [pickPathId, paths, toast]);
  const finishPath = useCallback(() => { setChoosingPath(false); goHome(); }, [goHome]);
  // From the front door: pick the path and open its first module.
  const startPath = useCallback((id, file) => { pickPath(id); openFile(file); }, [pickPath, openFile]);

  const toggleDone = useCallback(() => {
    if (!currentFile) return;
    setStatus(currentFile, statusMap[currentFile] === 'done' ? 'todo' : 'done');
  }, [currentFile, statusMap, setStatus]);
  const toggleWip = useCallback(() => {
    if (!currentFile) return;
    setStatus(currentFile, statusMap[currentFile] === 'wip' ? 'todo' : 'wip');
  }, [currentFile, statusMap, setStatus]);

  useKeyboardShortcuts({
    onOpenPalette: () => openPalette(),
    onClosePalette: closePalette,
    onCycleTheme: cycleTheme,
    onToggleNav: (force) => setNavOpen((v) => (force === undefined ? !v : force)),
    onToggleSidebarCollapse: toggleSidebarCollapsed,
    onNavigateRelative: navigateRelative,
    onToggleDone: toggleDone,
    onToggleWip: toggleWip
  });

  const handleExport = useCallback(() => {
    const blob = new Blob(
      [JSON.stringify({ exported: new Date().toISOString(), status: statusMap }, null, 2)],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'curriculum-progress.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast.show('Progress exported');
  }, [statusMap, toast]);

  const handleImportFile = useCallback(async (file) => {
    try {
      const data = JSON.parse(await file.text());
      const incoming = data.status || data;
      const n = importStatuses(incoming);
      toast.show(`Imported progress for ${n} modules`);
    } catch {
      toast.show('Import failed — not a valid progress file');
    }
  }, [importStatuses, toast]);

  const handleReset = useCallback(async () => {
    const sure = await confirm({
      title: 'Reset all progress?',
      body: `This clears your progress on all ${learnFiles.length} modules. It cannot be undone.`,
      confirmLabel: 'Reset progress',
      tone: 'danger'
    });
    if (!sure) return;
    await reset();
    toast.show('All progress reset');
  }, [confirm, reset, learnFiles.length, toast]);

  const handleDeleteAccount = useCallback(async () => {
    const sure = await confirm({
      title: 'Delete your account and all your data?',
      body: 'This permanently removes your progress, notes, bookmarks, streak, and reactions, ' +
        'and anonymizes any comments you’ve posted. This cannot be undone.',
      confirmLabel: 'Delete my account',
      tone: 'danger'
    });
    if (!sure) return;
    try {
      await deleteAccount();
    } catch {
      toast.show('Could not delete your account — please try again');
      return;
    }
    await reset(); // clears local IndexedDB progress too
    logout(); // full-page redirect; also clears the (already-cleared) session cookie
  }, [confirm, reset, logout, toast]);

  const allDirPaths = useMemo(() => collectDirPaths(treeData), [treeData]);

  const handleGoHome = useCallback(() => {
    goHome();
    setChoosingPath(false);
    setNavOpen(false);
  }, [goHome]);

  const openAdmin = useCallback(() => navigate(ADMIN_ROUTE), [navigate]);
  const openSaved = useCallback(() => navigate(SAVED_ROUTE), [navigate]);
  const openExplore = useCallback(() => navigate(EXPLORE_ROUTE), [navigate]);
  const openCommunity = useCallback(() => navigate(COMMUNITY_HOME), [navigate]);
  const openCommunityTab = useCallback((id) => navigate(tabRoute(id)), [navigate]);
  const openFeedPost = useCallback((postId) => navigate(FEED_ROUTE, postId), [navigate]);
  const openWorkspace = useCallback(() => navigate(WORKSPACE_ROUTE), [navigate]);
  const openVideos = useCallback(() => navigate(VIDEOS_ROUTE), [navigate]);
  const openPractice = useCallback((item) => {
    if (typeof item === 'string') trackConversion('practice_started', `/practice/${item}`);
    navigate(PRACTICE_ROUTE, typeof item === 'string' ? item : null);
  }, [navigate]);
  const openMe = useCallback(() => navigate(ME_ROUTE), [navigate]);
  const openPathPage = useCallback((id) => {
    trackConversion('learning_path_opened', `/paths/${id}/`);
    navigate(PATH_ROUTE, id);
  }, [navigate]);
  const openPathsPage = useCallback(() => navigate(PATH_ROUTE), [navigate]);
  const openTopicPage = useCallback((id) => navigate(TOPIC_ROUTE, id), [navigate]);
  const openTopicsPage = useCallback(() => navigate(TOPIC_ROUTE), [navigate]);
  const choosePath = useCallback(() => { setChoosingPath(true); goHome(); }, [goHome]);
  const openBlogs = useCallback(() => navigate(BLOG_ROUTE), [navigate]);
  const openPost = useCallback((slug) => navigate(BLOG_ROUTE, slug), [navigate]);
  const openAuthor = useCallback((handle) => navigate(AUTHOR_ROUTE, handle), [navigate]);
  const openBlogTopic = useCallback((tag) => navigate(BLOG_ROUTE, null, { search: `?tag=${encodeURIComponent(tag)}` }), [navigate]);
  // /write is the list of your articles, /write/<id> the editor on one (a click handler's event is not an id).
  const openWrite = useCallback((id) => navigate(WRITE_ROUTE, typeof id === 'string' ? id : null), [navigate]);

  // Where the practice links on the landing page, the dashboard and a lesson go.
  const practiceNav = useMemo(() => ({ onOpenPractice: openPractice, onOpenPaths: openPathsPage, onOpenTopic: openTopicPage, onOpenTopics: openTopicsPage }), [openPractice, openPathsPage, openTopicPage, openTopicsPage]);

  // Where the community's links on the landing page and the dashboard go.
  const community = useMemo(() => ({ onOpenPost: openPost, onOpenAuthor: openAuthor, onOpenBlogs: openBlogs, onOpenWrite: openWrite }), [openPost, openAuthor, openBlogs, openWrite]);

  // A reply or a mention in the account menu leads to where it was said: the module (scrolled to the comment), the article, or the post.
  const openActivity = useCallback((item) => {
    const target = activityTarget(item);
    if (target.type === 'article') openPost(target.slug);
    else if (target.type === 'problem') openPractice(`code/${target.slug}`);
    else if (target.type === 'post') openFeedPost(target.id);
    else openFile(target.path, target.anchor);
  }, [openPost, openFeedPost, openFile, openPractice]);

  // Two of the three theme states render identically on any given OS, so a
  // press can legitimately change nothing on screen — say which mode it
  // landed on instead of leaving the button looking broken.
  const handleCycleTheme = useCallback(() => {
    const next = cycleTheme();
    toast.show(next === 'auto' ? 'Theme: match system' : `Theme: ${next}`);
  }, [cycleTheme, toast]);

  // Everything the app can do, searchable. Declared after the callbacks it
  // references: this useMemo runs during render, so hoisting it above them
  // left them in the temporal dead zone and blanked the whole app.
  //
  // The utility items are also still in the "..." menu — that menu is the
  // only way to find them without knowing the palette exists, and export and
  // reset work signed-out, where there is no account menu to move them into.
  const paletteActions = useMemo(() => {
    const continueFile = activePath ? pickPathNext(activePath.files, statusMap) : pickContinue(learnFiles, statusMap, readStored(STORAGE.lastFile));
    const list = [
      { label: 'Continue learning', keywords: 'resume next module', hint: 'where you left off', run: () => (continueFile ? openFile(continueFile) : goHome()) },
      { label: activePath ? 'Switch learning path' : 'Pick a learning path', keywords: 'path route goal roadmap track plan', run: () => { setChoosingPath(true); goHome(); } },
      { label: 'Explore paths and tags', keywords: 'tags browse subject paths roadmap', run: () => navigate(EXPLORE_ROUTE) },
      { label: 'Practice — quizzes, exercises, interview prep', keywords: 'quiz test exercise interview questions practise', run: () => navigate(PRACTICE_ROUTE) },
      { label: 'My Learning', keywords: 'progress dashboard attempts submissions activity', run: () => navigate(ME_ROUTE) },
      { label: 'Mock interview', keywords: 'practice mock interview timed scorecard backend genai sql algorithms', run: () => openPractice('mock') },
      { label: 'Find your level', keywords: 'practice level check test where to start placement', run: () => openPractice('level') },
      { label: 'Review what you missed', keywords: 'practice review spaced repetition missed questions revise', run: () => openPractice('review') },
      ...(videoData ? [{ label: 'Watch the videos', keywords: 'videos youtube lectures watch course channel', run: () => navigate(VIDEOS_ROUTE) }] : []),
      { label: 'Blogs', keywords: 'articles posts community writing read', run: () => navigate(BLOG_ROUTE) },
      ...COMMUNITY.tabs.map((tab) => ({ label: `${COMMUNITY.title} — ${tab.label.toLowerCase()}`, keywords: tab.words, run: () => navigate(tab.route) })),
      { label: 'Your curriculum', keywords: 'home progress paths', run: goHome },
      ...(practiceCatalog ? [
        ...(practiceCatalog.plans || []).map((p) => ({ label: `Study plan — ${p.title}`, keywords: `practice study plan schedule days roadmap ${p.topic}`, run: () => openPractice(`plan/${p.slug}`) })),
        ...practiceCatalog.quizzes.map((q) => ({ label: `Quiz — ${q.title}`, keywords: `practice test ${q.topic}`, run: () => openPractice(`quiz/${q.slug}`) })),
        ...practiceCatalog.exercises.map((e) => ({ label: `Exercise — ${e.title}`, keywords: `practice ${e.topic}`, run: () => openPractice(`exercise/${e.slug}`) })),
        ...(practiceCatalog.code || []).map((p) => ({ label: `${p.language === 'sql' ? 'SQL' : 'Code'} — ${p.title}`, keywords: `practice coding problem ${p.language === 'sql' ? 'sql query database' : 'python leetcode algorithms'} ${p.topic}`, run: () => openPractice(`code/${p.slug}`) })),
        ...practiceCatalog.interview.map((s) => ({ label: `Interview questions — ${s.title}`, keywords: `practice ${s.topic}`, run: () => openPractice(`interview/${s.slug}`) })),
        ...practiceCatalog.coding.map((s) => ({ label: `Coding questions — ${s.title}`, keywords: `practice coding interview leetcode algorithms ${s.topic}`, run: () => openPractice(`interview/${s.slug}`) }))
      ] : [])
    ];
    if (currentFile) {
      const done = statusMap[currentFile] === 'done';
      list.splice(1, 0, {
        label: done ? 'Mark this module not complete' : 'Mark this module complete',
        keywords: 'done finish complete progress',
        hint: 'D',
        run: () => setStatus(currentFile, done ? 'todo' : 'done')
      });
    }
    if (user) list.push({ label: 'Saved — bookmarks and notes', keywords: 'bookmark star note', run: () => navigate(SAVED_ROUTE) });
    if (user) list.push({ label: 'Write an article', keywords: 'blog post publish draft studio', run: () => navigate(WRITE_ROUTE) });
    if (user) list.push({ label: 'Workspace — your pages, to-dos, notes', keywords: 'notion pages todo table notes workspace', run: () => navigate(WORKSPACE_ROUTE) });
    if (user?.isAdmin) list.push({ label: 'Admin dashboard', keywords: 'manage moderate content', run: () => navigate(ADMIN_ROUTE) });
    list.push(
      { label: 'Change theme', keywords: 'dark light appearance', hint: 'T', run: handleCycleTheme },
      { label: 'Expand all in the tree', keywords: 'open sidebar', run: () => expandAll(allDirPaths) },
      { label: 'Collapse all in the tree', keywords: 'close sidebar', run: collapseAll },
      { label: `Open the ${SITE_LINKS.tracker.label}`, keywords: 'tracker checklist study items revise progress', run: () => { window.location.href = SITE_LINKS.tracker.url; } },
      { label: `Open the ${SITE_LINKS.tools.label}`, keywords: 'lab tools calculator subnet cidr latency network', run: () => { window.location.href = SITE_LINKS.tools.url; } },
      { label: `Open the ${SITE_LINKS.studyPacks.label}`, keywords: 'azure pdf books download labs workbook az-900 az-104 az-700 az-305 az-400 certification exam', run: () => { window.location.href = SITE_LINKS.studyPacks.url; } },
      { label: 'Today: what to do now', keywords: 'today due review next continue drill', run: () => setTodayOpen(true) },
      { label: 'Export progress (.json)', keywords: 'download backup save', run: handleExport },
      { label: 'Reset all progress', keywords: 'clear delete wipe', run: handleReset }
    );
    return list;
  }, [learnFiles, activePath, statusMap, currentFile, user, videoData, practiceCatalog, openPractice, openFile, goHome, navigate,
    setStatus, handleCycleTheme, expandAll, allDirPaths, collapseAll, handleExport, handleReset]);

  // Where you are, for the rail and the top bar: the place a screen belongs to, null for the curriculum.
  const activeDest = isSavedRoute ? SAVED_ROUTE : isPathRoute ? PATH_ROUTE : isTopicRoute ? EXPLORE_ROUTE : path === '__books' ? '__books' : isPracticeRoute && (heading === 'mock' || heading?.startsWith('mock/') || heading?.startsWith('interview/')) ? '__interview' : isCommunityRoute ? COMMUNITY_HOME : isPageRoute ? BLOG_ROUTE : (isSpecialRoute ? path : null);
  // The five main places (config/nav.js): links in the top bar on a wide screen, and the rail leaves them out there.
  const communityDot = communityActivity.questions.badgeVisible || communityActivity.posts.badgeVisible;
  const mainNav = useMemo(() => {
    const places = { learn: [null, '/', handleGoHome], roadmaps: [PATH_ROUTE, pageUrl(PATH_ROUTE), openPathsPage], practice: [PRACTICE_ROUTE, pageUrl(PRACTICE_ROUTE), () => openPractice(null)], community: [COMMUNITY_HOME, routeUrl(COMMUNITY_HOME), openCommunity], 'my-learning': [ME_ROUTE, routeUrl(ME_ROUTE), openMe] };
    return MAIN_NAV.items.map((item) => ({ key: places[item.id][0], label: item.label, href: places[item.id][1], go: places[item.id][2], badge: item.id === 'community' && communityDot }));
  }, [handleGoHome, openPathsPage, openPractice, openCommunity, openMe, communityDot]);
  const mainKeys = useMemo(() => new Set(mainNav.map((item) => item.key)), [mainNav]);

  const lastViewedFile = readStored(STORAGE.lastFile) || '';

  return (
    <>
      {/* Focuses the page instead of following "#main": in this app a hash is a route, and "#main" would leave the screen. */}
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <AnnouncementBar />
      <TopBar
        mainNav={mainNav}
        activeDest={activeDest}
        counts={counts}
        pathProgress={pathStats && { ...pathStats, title: activePath.title }}
        theme={theme}
        onCycleTheme={handleCycleTheme}
        user={user}
        onLogin={login}
        onLogout={logout}
        authLoading={authLoading}
        onOpenPalette={() => openPalette()}
        onGoHome={handleGoHome}
        onExport={handleExport}
        onImportFile={handleImportFile}
        onReset={handleReset}
        onExpandAll={() => expandAll(allDirPaths)}
        onCollapseAll={collapseAll}
        onMobileToggle={showSidebar ? () => setNavOpen((v) => !v) : null}
        onDeleteAccount={handleDeleteAccount}
        onOpenMessage={user ? () => setMessageOpen(true) : null}
        onToast={toast.show}
        streak={streak}
        onOpenIncident={() => setIncidentOpen(true)}
        onOpenToday={() => setTodayOpen(true)}
        todayDue={review.counts.due}
        activity={activity}
        onOpenActivity={openActivity}
        nodeByFile={nodeByFile}
      />
      <div id="shell">
        <DestinationRail
          activeDest={activeDest}
          mainKeys={mainKeys}
          user={user}
          isAdmin={!!user?.isAdmin}
          onOpenCurriculum={handleGoHome}
          onOpenExplore={openExplore}
          onOpenRoadmaps={openPathsPage}
          onOpenResources={() => openCommunityTab('resources')}
          onOpenSaved={openSaved}
          onOpenBlogs={openBlogs}
          onOpenCommunity={openCommunity}
          onOpenWorkspace={openWorkspace}
          onOpenVideos={openVideos}
          onOpenPractice={openPractice}
          onOpenMe={openMe}
          hasVideos={!!videoData}
          onOpenAdmin={openAdmin}
          communityBadge={communityActivity.questions.badgeVisible || communityActivity.posts.badgeVisible}
        />
        {/* The tree is context for the curriculum, so it renders only
            there. On a destination — feed, saved, notes, admin — it was
            340px of unrelated content permanently occupying the screen. */}
        {/* Collapsed, the panel is gone entirely — so there has to be a way
            back that isn't only a keyboard shortcut. A slim strip against
            the rail, in the place the panel would occupy. */}
        {showSidebar && sidebarCollapsed && (
          <button
            id="treePeek"
            title="Show the module tree (press B)"
            aria-label="Show the module tree"
            onClick={toggleSidebarCollapsed}
          >
            <CaretIcon />
          </button>
        )}
        {showSidebar && (
          <>
            <Sidebar
              onCollapse={toggleSidebarCollapsed}
              treeData={treeData}
              statusMap={statusMap}
              openDirs={openDirs}
              onToggleDir={toggleDir}
              filter={filter}
              onSetFilter={setFilter}
              counts={counts}
              pathCount={activePath ? activePath.files.length : null}
              offPath={filter === 'path' && outsidePath}
              pathVisibleFiles={pathVisibility?.visibleFiles}
              visibleFiles={visibility.visibleFiles}
              currentFile={currentFile}
              onOpenFile={openFile}
              onToggleStatus={toggleStatus}
              areas={areas}
              area={area}
              onSetArea={pickArea}
            />
            <div id="resizer" />
          </>
        )}
        <div id="scrim" style={navOpen ? { display: 'block' } : undefined} onClick={() => setNavOpen(false)} />
        {isSpecialRoute
          ? (
            <div id="mainCol">
              <main id="main" className="scroll screen-enter" tabIndex={-1} key={hubTab ? 'community' : isPracticeRoute ? path : `${path}@${heading || ''}`}>
                <ScreenBoundary>
                <Suspense fallback={<ScreenLoading />}>
                {authLoading || indexLoading ? <ScreenLoading /> : (<>
                {isAdminRoute && (
                  <AdminDashboard isAdmin={!!user?.isAdmin} lastViewedFile={lastViewedFile} onOpenFile={openFile} onOpenPost={openPost} currentUserEmail={user?.email} />
                )}
                {isSavedRoute && (
                  <SavedView
                    key={path}
                    bookmarks={bookmarks}
                    nodeByFile={nodeByFile}
                    onOpenFile={openFile}
                    onOpenPost={openPost}
                    onToggleBookmark={toggleBookmark}
                    user={user}
                    onLogin={login}
                    initialTab={path === NOTES_ROUTE ? 'notes' : 'bookmarks'}
                  />
                )}
                {(isExploreRoute || (isPathRoute && !heading)) && <ExploreView directory={isPathRoute} allTags={tags} onOpenPalette={openPalette} paths={paths} statusMap={statusMap} nodeByFile={nodeByFile} activeId={activePath?.id} onOpenPath={openPathPage} onOpenTopic={openTopicPage} areas={areas} area={area} onPickArea={pickArea} onOpenFile={openFile} />}
                {isTopicRoute && <TopicsView id={heading} nodeByFile={nodeByFile} statusMap={statusMap} onOpenTopic={openTopicPage} onBack={openTopicsPage} onOpenFile={openFile} onOpenPractice={openPractice} />}
                {isPathRoute && !!heading && (
                  <PathView
                    id={heading}
                    paths={paths}
                    statusMap={statusMap}
                    nodeByFile={nodeByFile}
                    activeId={activePath?.id}
                    user={user}
                    onLogin={login}
                    onBack={openPathsPage}
                    onOpenFile={openFile}
                    onStart={startPath}
                    onOpenQuiz={(slug) => openPractice(`quiz/${slug}`)}
                    onOpenPath={openPathPage}
                    onOpenCertificate={(id) => navigate(CERT_ROUTE, id)}
                  />
                )}
                {isPracticeRoute && <PracticeView item={heading} onOpenItem={openPractice} onOpenFile={openFile} onOpenPath={openPathPage} user={user} onLogin={login} onToast={toast.show} nodeByFile={nodeByFile} statusMap={statusMap} onMark={setStatus} />}
                {isProfileRoute && <Suspense fallback={null}><ProfileView handle={heading} onBack={handleGoHome} onGoHome={handleGoHome} /></Suspense>}
                {isCertRoute && <Suspense fallback={null}><CertificateView id={heading} onBack={openExplore} onOpenPath={openPathPage} /></Suspense>}
                {isMeRoute && (
                  <MyLearningView
                    user={user}
                    onLogin={login}
                    counts={counts}
                    statusMap={statusMap}
                    timeMap={timeMap}
                    activePath={activePath}
                    bookmarks={bookmarks}
                    nodeByFile={nodeByFile}
                    flatFiles={flatFiles}
                    activity={activity}
                    onOpenFile={openFile}
                    onOpenPath={openPathPage}
                    onOpenPractice={openPractice}
                    onOpenActivity={openActivity}
                    onOpenSaved={openSaved}
                    onOpenPaths={choosePath}
                    onOpenCertificate={(id) => navigate(CERT_ROUTE, id)}
                  />
                )}
                {hubTab && (
                  <CommunityHub active={hubTab.id} onOpen={openCommunityTab} activity={communityActivity}>
                    {{
                      questions: <CommunityView nodeByFile={nodeByFile} onOpenFile={openFile} />,
                      posts: <FeedView user={user} onLogin={login} onToast={toast.show} onOpenPost={openFeedPost} />,
                      resources: <BooksView user={user} onLogin={login} onToast={toast.show} />,
                      ideas: <SuggestionsView user={user} onLogin={login} onToast={toast.show} />
                    }[hubTab.id]}
                  </CommunityHub>
                )}
                {isPostRoute && (
                  <PostDetailView
                    postId={heading}
                    user={user}
                    onLogin={login}
                    onBack={() => openCommunityTab('posts')}
                    onToast={toast.show}
                  />
                )}
                {isBlogRoute && (
                  heading
                    ? <PostView slug={heading} user={user} onLogin={login} onToast={toast.show} onOpenPost={openPost} onOpenAuthor={openAuthor} onOpenList={openBlogs} onPickTag={openBlogTopic} />
                    : <BlogsView onOpenPost={openPost} onOpenAuthor={openAuthor} onOpenWrite={openWrite} />
                )}
                {isAuthorRoute && (
                  heading
                    ? <AuthorView handle={heading} onOpenPost={openPost} onOpenAuthor={openAuthor} onOpenList={openBlogs} onPickTag={openBlogTopic} />
                    : <BlogsView onOpenPost={openPost} onOpenAuthor={openAuthor} onOpenWrite={openWrite} />
                )}
                {isWriteRoute && (
                  <StudioView
                    user={user}
                    onLogin={login}
                    id={heading}
                    onToast={toast.show}
                    onOpenDashboard={openWrite}
                    onOpenEditor={openWrite}
                    onOpenPost={openPost}
                    onOpenAuthor={openAuthor}
                    onOpenList={openBlogs}
                  />
                )}
                {isWorkspaceRoute && <WorkspaceView user={user} onLogin={login} paths={paths} statusMap={statusMap} onSetStatus={setStatus} nodeByFile={nodeByFile} learnFiles={learnFiles} onOpenFile={openFile} onOpenWrite={openWrite} />}
                {isVideosRoute && <VideosView watchId={heading} videoData={videoData} nodeByFile={nodeByFile} onOpenFile={openFile} />}
                {isDesignRoute && <DesignView />}
                </>)}
                </Suspense>
                </ScreenBoundary>
              </main>
            </div>
          )
          : (
            <MainColumn
              community={community}
              practice={practiceNav}
              streak={streak}
              currentFile={currentFile}
              node={currentFile ? nodeByFile[currentFile] : null}
              statusMap={statusMap}
              timeMap={timeMap}
              flatFiles={flatFiles}
              neighbours={neighbours}
              paths={paths}
              activePath={activePath}
              onPickPath={pickPath}
              choosingPath={choosingPath}
              onChoosingPath={setChoosingPath}
              pathPlace={pathPlace}
              pathOffer={pathOffer}
              onFinishPath={finishPath}
              onStartPath={startPath}
              nodeByFile={nodeByFile}
              dirIndex={dirIndex}
              fileSet={fileSet}
              allTags={tags}
              onOpenFile={openFile}
              onSetStatus={setStatus}
              onOpenPalette={openPalette}
              headingTarget={heading}
              onToast={toast.show}
              onTocChange={setTocHeadings}
              onActiveHeadingChange={setActiveHeadingId}
              counts={counts}
              treeData={treeData}
              user={user}
              onLogin={login}
              isBookmarked={currentFile ? bookmarks.has(currentFile) : false}
              onToggleBookmark={toggleBookmark}
              bookmarks={bookmarks}
              showNotesInArticle={!railVisible}
              showLanding={showLanding}
              siteStats={siteStats}
              onDismissLanding={dismissLanding}
              indexLoading={indexLoading}
              indexError={indexError}
              onReloadIndex={reloadIndex}
              videoData={videoData}
              onOpenVideos={openVideos}
              onOpenIncident={() => setIncidentOpen(true)}
            />
          )}
        {!isSpecialRoute && rightRailCollapsed && railVisible && currentFile && (
          <button
            id="tocPeek"
            title="Show this panel"
            aria-label="Show this panel"
            onClick={toggleRightRailCollapsed}
          >
            <CaretIcon />
          </button>
        )}
        <RightRail
          headings={currentFile ? tocHeadings : []}
          activeId={activeHeadingId}
          path={currentFile}
          user={user}
          onLogin={login}
          showNotes={railVisible}
          onCollapse={toggleRightRailCollapsed}
        />
      </div>

      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            query={paletteQuery}
            onQueryChange={setPaletteQuery}
            onClose={closePalette}
            searchItems={searchItems}
            allTags={tags}
            statusMap={statusMap}
            onOpenFile={openFile}
            onOpenPost={openPost}
            actions={paletteActions}
          />
        </Suspense>
      )}
      {messageOpen && (
        <Suspense fallback={null}>
          <MessageOwnerModal onClose={() => setMessageOpen(false)} onToast={toast.show} />
        </Suspense>
      )}
      {todayOpen && (
        <Suspense fallback={null}>
          <TodayDialog open={todayOpen} onClose={() => setTodayOpen(false)} statusMap={statusMap} nodeByFile={nodeByFile} lastFile={lastViewedFile} onOpenFile={openFile} onOpenPractice={openPractice} />
        </Suspense>
      )}
      {incidentOpen && (
        <Suspense fallback={null}>
          <DailyIncidentModal
            open={incidentOpen}
            onClose={() => setIncidentOpen(false)}
            onOpenFile={openFile}
          />
        </Suspense>
      )}
    </>
  );
}
