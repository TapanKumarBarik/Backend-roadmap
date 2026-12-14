// The app's frame, on the pages that are not screens of the app (the Network Lab, the Prep Tracker, the study packs, /about/,
// /concept-map/ and the rest). Those pages are plain HTML built as their own entries, so they never had the app's frame, and a
// reader who opened one landed in a different-looking site: no top bar, and a left rail with other places in it. This draws the
// same frame as plain links: the top bar (the brand, the five main places, search, Today, Daily Incident, sign-in, the theme)
// and the left rail with the same places, in the same groups and order, as components/layout/DestinationRail.jsx (the original:
// tools/siteFrame.test.js fails if the two lists or the icons stop agreeing). On a wide screen the top bar carries the five main
// places and the rail leaves them out, exactly as in the app; on a phone the rail is the bottom bar with a "More" sheet.
//
// What it cannot do is what needs the app's own state: the progress bar and the streak. Search, Today and Daily Incident are links
// that open the app with that dialog already open (/?open=search, /?open=today, /?open=incident; App.jsx reads them).
import { SITE_LINKS } from '../config/siteLinks.js';
import { MAIN_NAV } from '../config/nav.js';
import { SITE, STORAGE } from '../config/index.js';
import { readStored, writeStored } from '../lib/storage.js';
import { FILLED } from './siteFrameIcons.js';

const fill = (path) => `<svg viewBox="0 0 16 16" fill="currentColor"><path d="${path}"/></svg>`;

const ICON = {
  curriculum: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><line x1="2.5" y1="3.5" x2="13.5" y2="3.5"/><line x1="6" y1="7.5" x2="13.5" y2="7.5"/><line x1="6" y1="11.5" x2="13.5" y2="11.5"/><path d="M3.2 4.6v6.9h2"/><path d="M3.2 7.5h2"/></svg>',
  explore: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><circle cx="8" cy="8" r="6.3"/><path d="M10.6 5.4 9.3 9.3 5.4 10.6 6.7 6.7Z" fill="currentColor" stroke="none"/></svg>',
  videos: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 3.5h11A1.5 1.5 0 0 1 15 5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 11V5a1.5 1.5 0 0 1 1.5-1.5ZM6.5 5.7v4.6L10.5 8 6.5 5.7Z"/></svg>',
  practice: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="m2.5 4.2 1.2 1.2 2-2.2"/><path d="m2.5 10.2 1.2 1.2 2-2.2"/><line x1="8" y1="4.5" x2="13.5" y2="4.5"/><line x1="8" y1="10.5" x2="13.5" y2="10.5"/></svg>',
  tracker: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M2 3a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5ZM2 8a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5ZM2 13a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5Z"/></svg>',
  lab: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M2 2h5v5H2V2Zm7 0h5v5H9V2ZM2 9h5v5H2V9Zm7 0h5v5H9V9Z"/></svg>',
  packs: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M0 1.75A.75.75 0 0 1 .75 1h4.253c1.227 0 2.317.59 3 1.501A3.743 3.743 0 0 1 11.006 1h4.245a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75h-4.507a2.25 2.25 0 0 0-1.591.659l-.622.621a.75.75 0 0 1-1.06 0l-.622-.621A2.25 2.25 0 0 0 5.258 13H.75a.75.75 0 0 1-.75-.75Zm7.251 10.324.004-5.073-.002-2.253A2.25 2.25 0 0 0 5.003 2.5H1.5v9h3.757a3.75 3.75 0 0 1 1.994.574ZM8.755 4.75l-.004 7.322a3.752 3.752 0 0 1 1.992-.572H14.5v-9h-3.495a2.25 2.25 0 0 0-2.25 2.25Z"/></svg>',
  blogs: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="2.5" y="2" width="11" height="12" rx="1.6"/><path d="M5.2 5.6h5.6M5.2 8h5.6M5.2 10.4h3" stroke-linecap="round"/></svg>',
  community: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.6" cy="5.3" r="2.2"/><path d="M1.6 13.2c.25-2.3 1.9-3.7 4-3.7s3.75 1.4 4 3.7"/><circle cx="11.5" cy="6" r="1.8"/><path d="M10.7 9.7c2 .05 3.4 1.2 3.7 3.3"/></svg>',
  me: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="4.8" r="2.4"/><path d="M3.4 10.2c.9-.9 2.7-1.3 4.6-1.3s3.7.4 4.6 1.3"/><line x1="2.5" y1="13.5" x2="13.5" y2="13.5"/><line x1="2.5" y1="13.5" x2="9" y2="13.5" stroke-width="2.2"/></svg>',
  workspace: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="2.5" y="1.5" width="9" height="11" rx="1"/><path d="M5 4.5h4M5 7h4M5 9.5h2.5" stroke-linecap="round"/><path d="M13.5 4v9a1 1 0 0 1-1 1h-7"/></svg>',
  saved: fill(FILLED.saved),
  admin: fill(FILLED.admin),
  more: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="13" cy="8" r="1.3"/></svg>'
};

/**
 * Every place the rail can show, in the app's order. `group`: learn, community, you, admin (the app's own groups). `main`: also one
 * of the five links of the top bar, so the rail leaves it out when the top bar is showing them. `primary`: kept in the phone's
 * bottom bar, the rest go behind "More". `user` / `admin`: shown only to someone signed in / to the admin. `match`: the address
 * prefix that marks the place as the current one. Keep in step with components/layout/DestinationRail.jsx.
 */
export const PLACES = [
  { id: 'curriculum', label: 'Learn', href: '/', icon: 'curriculum', group: 'learn', primary: true, main: true },
  { id: 'roadmaps', label: 'Roadmaps', href: '/paths/', icon: 'explore', group: 'learn', primary: true, main: true },
  { id: 'explore', label: 'Explore', href: '/#__explore', icon: 'curriculum', group: 'learn' },
  { id: 'videos', label: 'Videos', href: '/videos/', icon: 'videos', group: 'learn', match: '/videos/' },
  { id: 'practice', label: 'Practice', href: '/practice/', icon: 'practice', group: 'learn', main: true, primary: true, match: '/practice/' },
  { id: 'interview', label: 'Interview', href: '/practice/mock/', icon: 'tracker', group: 'learn' },
  { id: 'resources', label: 'Resources', href: '/#__books', icon: 'packs', group: 'learn' },
  { id: 'tracker', label: SITE_LINKS.tracker.label, href: SITE_LINKS.tracker.url, icon: 'tracker', group: 'learn', match: SITE_LINKS.tracker.url },
  { id: 'lab', label: SITE_LINKS.tools.short, title: SITE_LINKS.tools.label, href: SITE_LINKS.tools.url, icon: 'lab', group: 'learn', primary: true, match: SITE_LINKS.tools.url },
  { id: 'packs', label: SITE_LINKS.studyPacks.short, title: SITE_LINKS.studyPacks.label, href: SITE_LINKS.studyPacks.url, icon: 'packs', group: 'learn', match: SITE_LINKS.studyPacks.url },
  { id: 'blogs', label: 'Blogs', href: '/blog/', icon: 'blogs', group: 'community', match: '/blog/' },
  { id: 'community', label: 'Community', href: '/#__community', icon: 'community', group: 'community', main: true },
  { id: 'me', label: 'My Learning', href: '/#__me', icon: 'me', group: 'you', main: true },
  { id: 'saved', label: 'Saved', href: '/#__saved', icon: 'saved', group: 'you', user: true },
  { id: 'workspace', label: 'Workspace', href: '/#__workspace', icon: 'workspace', group: 'you', user: true },
  { id: 'admin', label: 'Admin', href: '/#__admin', icon: 'admin', group: 'admin', admin: true }
];

export const GROUP_LABELS = { learn: 'Learn', community: 'Community', you: 'You', admin: 'Admin' };

/** The places the rail shows: with the top bar's five left out when `wide`, and the signed-in ones only for a signed-in `user`. */
export function railGroups({ wide = false, user = null } = {}) {
  const groups = [];
  for (const id of Object.keys(GROUP_LABELS)) {
    const items = PLACES.filter((p) => p.group === id && !(wide && p.main) && !(p.user && !user) && !(p.admin && !(user && user.isAdmin)));
    if (items.length) groups.push({ id, items });
  }
  return groups;
}

/** The top bar's five main places, with where each goes from a page that is not the app. */
const MAIN_HREF = { learn: '/', roadmaps: '/paths/', practice: '/practice/', community: '/#__community', 'my-learning': '/#__me' };
export function mainLinks() {
  return MAIN_NAV.items.map((item) => ({ id: item.id, label: item.label, href: MAIN_HREF[item.id], match: item.id === 'practice' ? '/practice/' : null }));
}

/** Whether `pathname` is inside `match` (an address prefix such as "/tools/"). */
export function isHere(match, pathname) {
  return !!match && pathname.startsWith(match);
}

const THEMES = ['auto', 'light', 'dark'];
const THEME_ICON = { auto: 'auto', light: 'sun', dark: 'moon' };
const USER_KEY = 'siteFrame:user';

function readCachedUser() {
  try { return JSON.parse(sessionStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
}
function cacheUser(user) {
  try { if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user)); else sessionStorage.removeItem(USER_KEY); } catch { /* storage is blocked: the next page asks again */ }
}

/** Who is signed in, as { picture, initial, isAdmin }, or null for nobody, or undefined when the server could not say (keep what is drawn). */
async function loadUser() {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (!res.ok) return undefined;
    const data = await res.json();
    const u = data && data.user;
    if (!u) return null;
    return { picture: u.picture || '', initial: String(u.email || '?').trim().charAt(0).toUpperCase() || '?', isAdmin: !!u.isAdmin };
  } catch {
    return undefined;
  }
}

function el(doc, tag, className, html) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (html != null) node.innerHTML = html;
  return node;
}

function placeLink(doc, place, here, className) {
  const on = isHere(place.match, here);
  const a = el(doc, 'a', className + (on ? ' on' : ''), ICON[place.icon] + '<span class="site-rail__label"></span>');
  a.href = place.href;
  if (on) a.setAttribute('aria-current', 'page');
  if (place.title) a.title = place.title;
  a.querySelector('svg').setAttribute('aria-hidden', 'true');
  a.querySelector('.site-rail__label').textContent = place.label;
  return a;
}

const BRAND_MARK = '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24"><circle cx="7" cy="17.6" r="1.9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 15.7V13.8Q7 11.3 9.5 11.3H14.5Q17 11.3 17 8.8V8.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="6.3" r="2.5" style="fill:var(--mark-dot)"/></svg></span>';

export function mountSiteFrame(doc = document) {
  if (!doc.body || doc.getElementById('siteRail')) return;
  const here = doc.location ? doc.location.pathname : '/';
  const win = doc.defaultView;
  const phoneQuery = win.matchMedia('(max-width: 860px)');
  const wideQuery = win.matchMedia(`(min-width: ${MAIN_NAV.minWidth}px)`);
  let user = readCachedUser();

  // ---- the top bar
  const top = el(doc, 'header', 'site-top');
  top.id = 'siteTop';
  const brand = el(doc, 'a', 'site-top__brand', BRAND_MARK + '<span class="site-top__name"></span>');
  brand.href = '/';
  brand.querySelector('.site-top__name').textContent = SITE.name;
  brand.setAttribute('aria-label', `${SITE.name}: home`);
  top.append(brand);

  const main = el(doc, 'nav', 'site-top__main');
  main.id = 'siteMain';
  main.setAttribute('aria-label', MAIN_NAV.label);
  for (const link of mainLinks()) {
    const a = el(doc, 'a', 'site-top__link' + (isHere(link.match, here) ? ' on' : ''));
    a.href = link.href;
    a.textContent = link.label;
    if (isHere(link.match, here)) a.setAttribute('aria-current', 'page');
    main.append(a);
  }
  top.append(main);

  const search = el(doc, 'a', 'site-top__search', `${fill(FILLED.search)}<span>Search…</span><kbd>Ctrl K</kbd>`);
  search.href = '/?open=search';
  search.setAttribute('aria-label', 'Search modules and tags');
  top.append(search);
  top.append(el(doc, 'span', 'site-top__spacer'));

  const today = el(doc, 'a', 'site-top__btn site-top__btn--today', `${fill(FILLED.today)}<span>Today</span>`);
  today.href = '/?open=today';
  today.title = 'Today: what to do now';
  const incident = el(doc, 'a', 'site-top__btn site-top__btn--incident', `${fill(FILLED.flame)}<span>Daily Incident</span>`);
  incident.href = '/?open=incident';
  incident.title = 'Daily Incident: live triage challenge';
  incident.querySelector('svg').classList.add('site-top__flame');
  top.append(today, incident);

  const account = el(doc, 'span', 'site-top__account');
  top.append(account);

  const themeBtn = el(doc, 'button', 'site-top__icon');
  themeBtn.type = 'button';
  top.append(themeBtn);

  const paintTheme = () => {
    const saved = readStored(STORAGE.theme);
    const theme = THEMES.includes(saved) ? saved : 'auto';
    themeBtn.innerHTML = fill(FILLED[THEME_ICON[theme]]);
    themeBtn.setAttribute('aria-label', `Theme: ${theme}. Change theme`);
    themeBtn.title = `Theme: ${theme}`;
    return theme;
  };
  themeBtn.addEventListener('click', () => {
    const current = paintTheme();
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    doc.documentElement.dataset.theme = next;
    writeStored(STORAGE.theme, next);
    paintTheme();
  });
  paintTheme();

  const paintAccount = () => {
    account.textContent = '';
    if (user) {
      const a = el(doc, 'a', 'site-top__avatar');
      a.href = '/#__me';
      a.title = 'Signed in: open My Learning';
      a.setAttribute('aria-label', 'My Learning (signed in)');
      const face = el(doc, 'span', 'avatar');
      if (user.picture) {
        const img = doc.createElement('img');
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.src = user.picture;
        img.addEventListener('error', () => { img.remove(); face.textContent = user.initial; });
        face.append(img);
      } else {
        face.textContent = user.initial;
      }
      a.append(face);
      account.append(a);
    } else {
      const a = el(doc, 'a', 'site-top__signin');
      a.href = '/#__me';
      a.textContent = 'Sign in';
      account.append(a);
    }
  };

  // ---- the rail (and, on a phone, the bottom bar with a "More" sheet)
  const nav = el(doc, 'nav', 'site-rail');
  nav.id = 'siteRail';
  nav.setAttribute('aria-label', 'Sections');
  const sheet = el(doc, 'div', 'site-more');
  sheet.id = 'siteMore';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'More places');
  sheet.hidden = true;

  const closeSheet = () => { sheet.hidden = true; };
  const paintRail = () => {
    const phone = phoneQuery.matches;
    const groups = railGroups({ wide: !phone && wideQuery.matches, user });
    nav.textContent = '';
    sheet.textContent = '';
    if (!phone) {
      for (const group of groups) {
        const box = el(doc, 'div', 'site-rail__group');
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', GROUP_LABELS[group.id]);
        for (const place of group.items) box.append(placeLink(doc, place, here, 'site-rail__btn'));
        nav.append(box);
      }
      closeSheet();
      return;
    }
    const all = groups.flatMap((g) => g.items);
    for (const place of all.filter((p) => p.primary)) nav.append(placeLink(doc, place, here, 'site-rail__btn'));
    const rest = groups.map((g) => ({ id: g.id, items: g.items.filter((p) => !p.primary) })).filter((g) => g.items.length);
    if (rest.length) {
      const more = el(doc, 'button', 'site-rail__btn', ICON.more + '<span class="site-rail__label">More</span>');
      more.type = 'button';
      more.setAttribute('aria-haspopup', 'dialog');
      more.setAttribute('aria-expanded', 'false');
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        sheet.hidden = !sheet.hidden;
        more.setAttribute('aria-expanded', String(!sheet.hidden));
      });
      nav.append(more);
      for (const group of rest) {
        const section = el(doc, 'section', 'site-more__group');
        section.append(el(doc, 'h3', 'site-more__h'));
        section.firstChild.textContent = GROUP_LABELS[group.id];
        const grid = el(doc, 'div', 'site-more__grid');
        for (const place of group.items) grid.append(placeLink(doc, place, here, 'site-rail__btn'));
        section.append(grid);
        sheet.append(section);
      }
    }
  };

  doc.addEventListener('click', (e) => { if (!sheet.hidden && !sheet.contains(e.target)) closeSheet(); });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
    // Ctrl or Cmd + K opens the search, as in the app: here that means going to the app with the search open.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      win.location.assign('/?open=search');
    }
  });
  phoneQuery.addEventListener('change', paintRail);
  wideQuery.addEventListener('change', paintRail);

  paintAccount();
  paintRail();
  doc.body.prepend(nav);
  doc.body.prepend(top);
  doc.body.append(sheet);
  doc.body.classList.add('has-site-frame');

  loadUser().then((fresh) => {
    if (fresh === undefined) return;
    cacheUser(fresh);
    const changed = JSON.stringify(fresh) !== JSON.stringify(user);
    user = fresh;
    if (changed) { paintAccount(); paintRail(); }
  });
}

if (typeof document !== 'undefined') {
  if (document.body) mountSiteFrame();
  else document.addEventListener('DOMContentLoaded', () => mountSiteFrame(), { once: true });
}
