import { useState } from 'react';
import { MAIN_NAV } from '../../config/nav.js';
import { TreeIcon, StarIcon, CompassIcon, CommunityIcon, WorkspaceIcon, GearIcon, YoutubeIcon, MenuDotsIcon, ArticleIcon, PracticeIcon, MyLearningIcon, TrackerIcon, LabIcon, BookIcon } from '../common/icons.jsx';
import { SITE_LINKS } from '../../config/siteLinks.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { COMMUNITY_HOME } from '../../config/community.js';
import { PATH_ROUTE, PRACTICE_ROUTE, ME_ROUTE } from '../../lib/appPages.js';
import { Dialog } from '../ui/Dialog.jsx';

// The permanent left edge: where you can go, not what's in the thing
// you're looking at. Splitting this out is what lets the curriculum tree
// stop being permanent — the tree is context for the curriculum, and has
// no business sitting beside the community feed or the admin dashboard.
//
// Every destination carries its name (an icon on its own said nothing to anyone who had not memorised it), in groups:
// learn, community, you. On a phone it is the bottom bar: the destinations that matter most, and a "More" sheet for
// the rest, because nine labels do not fit in 390px.
//
// The community is two places: the articles (Blogs) and Community, one destination whose tabs are the questions on the
// modules, the posts, the books and the ideas (CommunityHub). Each of those has an address of its own, and the rail marks
// Community as the place for all of them.
const GROUPS = [
  { id: 'learn', label: 'Learn' },
  { id: 'community', label: 'Community' },
  { id: 'you', label: 'You' },
  { id: 'admin', label: 'Admin' }
];

export default function DestinationRail({
  activeDest, user, isAdmin,
  onOpenCurriculum, onOpenRoadmaps, onOpenResources, onOpenExplore, onOpenVideos, onOpenPractice, onOpenMe, onOpenSaved, onOpenBlogs, onOpenCommunity, onOpenWorkspace, onOpenAdmin,
  hasVideos, communityBadge, mainKeys
}) {
  const phone = useMediaQuery('(max-width: 860px)');
  const topNav = useMediaQuery(`(min-width: ${MAIN_NAV.minWidth}px)`);
  const [moreOpen, setMoreOpen] = useState(false);

  // `primary` ones stay in the phone's bottom bar; the rest go behind "More".
  const items = [
    { key: null, label: 'Learn', Icon: TreeIcon, onClick: onOpenCurriculum, group: 'learn', primary: true },
    { key: PATH_ROUTE, label: 'Roadmaps', Icon: CompassIcon, onClick: onOpenRoadmaps, group: 'learn', primary: true },
    { key: '__explore', label: 'Explore', Icon: TreeIcon, onClick: onOpenExplore, group: 'learn' },
    // The channel's videos; shown once there are some (content/videos.json).
    { key: '__videos', label: 'Videos', Icon: YoutubeIcon, onClick: onOpenVideos, group: 'learn', show: !!hasVideos },
    { key: PRACTICE_ROUTE, label: 'Practice', Icon: PracticeIcon, onClick: () => onOpenPractice(null), group: 'learn', primary: true },
    { key: '__interview', label: 'Interview', Icon: TrackerIcon, onClick: () => onOpenPractice('mock'), group: 'learn' },
    { key: '__books', label: 'Resources', Icon: BookIcon, onClick: onOpenResources, group: 'learn' },
    // Small pages of their own (not screens of the app), so these are links: the Prep Tracker, the Network Lab with its calculators, and the Azure study packs (free PDF books).
    { key: '__tracker', label: SITE_LINKS.tracker.label, Icon: TrackerIcon, href: SITE_LINKS.tracker.url, group: 'learn' },
    { key: '__lab', label: SITE_LINKS.tools.label, Icon: LabIcon, href: SITE_LINKS.tools.url, short: SITE_LINKS.tools.short, group: 'learn', primary: true },
    { key: '__packs', label: SITE_LINKS.studyPacks.label, Icon: BookIcon, href: SITE_LINKS.studyPacks.url, short: SITE_LINKS.studyPacks.short, group: 'learn' },
    // The community's articles, and the community itself. Community carries the "something's new" dot — someone else's post,
    // or someone else's question, is something that happens without you (same pattern as the account menu's reply badge,
    // see useCommunityActivity). The other destinations are just views onto your own state; there's nothing there to be
    // notified of.
    { key: '__blog', label: 'Blogs', Icon: ArticleIcon, onClick: onOpenBlogs, group: 'community' },
    { key: COMMUNITY_HOME, label: 'Community', Icon: CommunityIcon, onClick: onOpenCommunity, group: 'community', badge: communityBadge },
    { key: ME_ROUTE, label: 'My Learning', Icon: MyLearningIcon, onClick: onOpenMe, group: 'you' },
    // Private to the signed-in user, like Saved — shown only once signed in,
    // unlike Blogs and Community, which are public to browse.
    { key: '__saved', label: 'Saved', Icon: StarIcon, onClick: onOpenSaved, group: 'you', show: !!user },
    { key: '__workspace', label: 'Workspace', Icon: WorkspaceIcon, onClick: onOpenWorkspace, group: 'you', show: !!user },
    { key: '__admin', label: 'Admin', Icon: GearIcon, onClick: onOpenAdmin, group: 'admin', show: isAdmin }
  ].filter((item) => item.show !== false && !(topNav && mainKeys && mainKeys.has(item.key)));

  const button = (item, { inSheet = false } = {}) => {
    const { key, label, Icon, onClick, badge, href, short } = item;
    const on = activeDest === key;
    if (href) {
      return (
        <a key={label} className="dest-btn" href={href} aria-label={short ? label : undefined} onClick={() => { if (inSheet) setMoreOpen(false); }}>
          <Icon />
          <span className="dest-label">{short || label}</span>
        </a>
      );
    }
    return (
      <button
        key={label}
        className={'dest-btn' + (on ? ' on' : '')}
        aria-current={on ? 'page' : undefined}
        aria-label={badge ? `${label} — new activity` : undefined}
        onClick={() => { if (inSheet) setMoreOpen(false); onClick(); }}
      >
        <Icon />
        {badge && <span className="activity-dot" aria-hidden="true" />}
        <span className="dest-label">{label}</span>
      </button>
    );
  };

  if (phone) {
    const bar = items.filter((item) => item.primary);
    const more = items.filter((item) => !item.primary);
    const moreActive = more.some((item) => item.key === activeDest);
    const moreBadge = more.some((item) => item.badge);
    return (
      <nav id="destRail" aria-label="Sections">
        {bar.map((item) => button(item))}
        {more.length > 0 && (
          <button
            className={'dest-btn' + (moreActive ? ' on' : '')}
            aria-haspopup="dialog"
            aria-label={moreBadge ? 'More — new activity' : undefined}
            onClick={() => setMoreOpen(true)}
          >
            <MenuDotsIcon />
            {moreBadge && <span className="activity-dot" aria-hidden="true" />}
            <span className="dest-label">More</span>
          </button>
        )}
        <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="More places" sheet size="sm">
          <div className="more-sheet">
            {GROUPS.map((group) => {
              const inGroup = more.filter((item) => item.group === group.id);
              if (!inGroup.length) return null;
              return (
                <section key={group.id} aria-label={group.label}>
                  <h3 className="more-sheet__group">{group.label}</h3>
                  <div className="more-sheet__grid">{inGroup.map((item) => button(item, { inSheet: true }))}</div>
                </section>
              );
            })}
          </div>
        </Dialog>
      </nav>
    );
  }

  return (
    <nav id="destRail" aria-label="Sections">
      {GROUPS.map((group) => {
        const inGroup = items.filter((item) => item.group === group.id);
        if (!inGroup.length) return null;
        return (
          <div key={group.id} className="dest-group" role="group" aria-label={group.label}>
            {inGroup.map((item) => button(item))}
          </div>
        );
      })}
    </nav>
  );
}
