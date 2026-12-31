import { trackConversion } from './api.js';

// Attribute only tagged arrivals on a lesson. Never send a referrer, query string or reader identifier.
export function videoCampaign(search) {
  const params = new URLSearchParams(search);
  const id = params.get('utm_content');
  return params.get('utm_source') === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null;
}

let recorded = false;
let clicked = false;

export function observeVideoVisit(lessonUrl) {
  const id = videoCampaign(location.search);
  if (!id || location.pathname !== lessonUrl) return;
  const source = '/videos/' + id + '/';
  if (!recorded) {
    recorded = true;
    trackConversion('youtube_arrival', source);
  }
  function onClick(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || clicked) return;
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || !target.pathname.endsWith('.pdf')) return;
    clicked = true;
    trackConversion('youtube_pdf_click', source);
  }
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
