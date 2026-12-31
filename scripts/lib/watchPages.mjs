import { watchPath, chapterPath, playerUrl, watchTitle, watchDescription } from '../../webapp/src/lib/curriculum/watch.js';
import { formatClock, isoDuration, notesAddress, nextVideo } from '../../webapp/src/lib/curriculum/videos.js';
import { thumbnailUrl, PLAYER_ALLOW, watchUrl } from '../../webapp/src/lib/markdown/videoCard.js';
import { videoLessonUrl } from '../../webapp/src/lib/curriculum/moduleUrl.js';
import { escapeHtml as esc } from '../../webapp/src/lib/seo/shellPage.js';

const link = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`;

export function watchPage(v, { site, siteName, author, publisher, videos, notes }) {
  const url = watchPath(v);
  const canonical = site + url;
  const description = watchDescription(v);
  const embedUrl = playerUrl(v.id);
  const thumb = thumbnailUrl(v.id);
  const chapters = v.chapters.map(([startOffset, name], i) => ({
    '@type': 'Clip', name, startOffset,
    endOffset: v.chapters[i + 1]?.[0] ?? v.seconds,
    url: site + chapterPath(v, startOffset)
  }));
  const next = nextVideo(videos, v);
  const pdf = notesAddress(v, notes);
  const video = {
    '@type': 'VideoObject', '@id': canonical + '#video',
    name: v.title, url: canonical, description: v.summary || description,
    thumbnailUrl: thumb, uploadDate: v.published, duration: isoDuration(v.seconds),
    embedUrl, author, publisher, inLanguage: 'en', isAccessibleForFree: true,
    sameAs: watchUrl(v.id), hasPart: chapters
  };
  const crumbs = [[siteName, '/'], ['Video library', '/videos/'], [v.title, url]];
  return {
    url, title: v.title, fullTitle: watchTitle(v), description, type: 'video.other',
    image: { url: thumb, alt: v.title },
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebPage', '@id': canonical, url: canonical, name: v.title, description,
          mainEntity: { '@id': video['@id'] }, relatedLink: site + videoLessonUrl(v) },
        video,
        { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, path], i) =>
          ({ '@type': 'ListItem', position: i + 1, name, item: site + path })) }
      ]
    },
    body: `<nav aria-label="Breadcrumb">${link('/', siteName)} / ${link('/videos/', 'Video library')}</nav>`
      + `<h1>${esc(v.title.split(' | ')[0])}</h1><iframe loading="lazy" title="${esc(v.title)}" src="${embedUrl}" allow="${PLAYER_ALLOW}" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0"></iframe>`
      + `<p>${esc(author.name)} · ${formatClock(v.seconds)} · <time datetime="${v.published}">${v.published.slice(0, 10)}</time></p>`
      + `<p>${esc(v.summary || description)}</p><p>${link(videoLessonUrl(v), 'Written lesson')}${pdf ? ' · ' + link(pdf, 'PDF notes') : ''} · ${link(watchUrl(v.id), 'YouTube')}</p>`
      + '<h2>Chapters</h2><ol>' + chapters.map(c => `<li>${link(chapterPath(v, c.startOffset), formatClock(c.startOffset) + ' ' + c.name)}</li>`).join('') + '</ol>'
      + (next?.file ? `<p>Up next · ${link(watchPath(next) || videoLessonUrl(next), next.title)}</p>` : '')
  };
}

export function videoSitemap(videos, site) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n'
    + videos.map(v => '<url><loc>' + esc(site + watchPath(v)) + '</loc><video:video>'
      + '<video:thumbnail_loc>' + esc(thumbnailUrl(v.id)) + '</video:thumbnail_loc>'
      + '<video:title>' + esc(v.title) + '</video:title>'
      + '<video:description>' + esc(watchDescription(v)) + '</video:description>'
      + '<video:player_loc>' + esc(playerUrl(v.id)) + '</video:player_loc>'
      + '<video:duration>' + v.seconds + '</video:duration>'
      + '<video:publication_date>' + esc(v.published) + '</video:publication_date>'
      + '</video:video></url>').join('\n') + '\n</urlset>\n';
}
