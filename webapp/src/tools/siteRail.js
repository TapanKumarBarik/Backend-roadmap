// The app's left rail, on the pages that are not screens of the app (the Network Lab, the Prep Tracker, the study packs, /about/,
// /corrections/). Those pages are plain HTML built as their own entries, so they never had the app's navigation: a reader who
// opened a lab lost the sidebar and had only the browser's Back button. This draws the same destinations, with the same icons
// and labels, as plain links (components/layout/DestinationRail.jsx is the original: keep the two lists in step). On a phone it
// is the bottom bar, as in the app.
import { SITE_LINKS } from '../config/siteLinks.js';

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
  me: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="4.8" r="2.4"/><path d="M3.4 10.2c.9-.9 2.7-1.3 4.6-1.3s3.7.4 4.6 1.3"/><line x1="2.5" y1="13.5" x2="13.5" y2="13.5"/><line x1="2.5" y1="13.5" x2="9" y2="13.5" stroke-width="2.2"/></svg>'
};

// `primary`: kept in the phone's bottom bar (five fit in 390px); the rest are on the desktop rail only, and the page's own header
// links cover them on a phone. `match`: the address prefix that marks this destination as the current one.
const GROUPS = [
  [
    { label: 'Curriculum', href: '/', icon: 'curriculum', primary: true },
    { label: 'Explore', href: '/#__explore', icon: 'explore' },
    { label: 'Videos', href: '/videos/', icon: 'videos' },
    { label: 'Practice', href: '/practice/', icon: 'practice', primary: true },
    { label: SITE_LINKS.tracker.label, href: SITE_LINKS.tracker.url, icon: 'tracker', match: SITE_LINKS.tracker.url, primary: true },
    { label: SITE_LINKS.tools.short, title: SITE_LINKS.tools.label, href: SITE_LINKS.tools.url, icon: 'lab', match: SITE_LINKS.tools.url, primary: true },
    { label: SITE_LINKS.studyPacks.short, title: SITE_LINKS.studyPacks.label, href: SITE_LINKS.studyPacks.url, icon: 'packs', match: SITE_LINKS.studyPacks.url }
  ],
  [
    { label: 'Blogs', href: '/blog/', icon: 'blogs' },
    { label: 'Community', href: '/#__community', icon: 'community' }
  ],
  [
    { label: 'My Learning', href: '/#__me', icon: 'me', primary: true }
  ]
];

function link(item, here) {
  const on = item.match && here.startsWith(item.match);
  const a = document.createElement('a');
  a.className = 'site-rail__btn' + (on ? ' on' : '') + (item.primary ? ' is-primary' : '');
  a.href = item.href;
  if (on) a.setAttribute('aria-current', 'page');
  if (item.title) a.title = item.title;
  a.innerHTML = ICON[item.icon] + '<span class="site-rail__label"></span>';
  a.querySelector('svg').setAttribute('aria-hidden', 'true');
  a.querySelector('.site-rail__label').textContent = item.label;
  return a;
}

export function mountSiteRail(doc = document) {
  if (!doc.body || doc.getElementById('siteRail')) return;
  const here = doc.location ? doc.location.pathname : '/';
  const nav = doc.createElement('nav');
  nav.id = 'siteRail';
  nav.className = 'site-rail';
  nav.setAttribute('aria-label', 'Sections');
  for (const items of GROUPS) {
    const group = doc.createElement('div');
    group.className = 'site-rail__group';
    for (const item of items) group.appendChild(link(item, here));
    nav.appendChild(group);
  }
  doc.body.prepend(nav);
  doc.body.classList.add('has-site-rail');
}

if (typeof document !== 'undefined') {
  if (document.body) mountSiteRail();
  else document.addEventListener('DOMContentLoaded', () => mountSiteRail(), { once: true });
}
