async function certError(res, fallback) {
  try {
    const data = await res.json();
    return new Error(data && data.error ? data.error : fallback);
  } catch {
    return new Error(fallback);
  }
}

export async function fetchMyCertificates() {
  const res = await fetch('/api/certificates');
  if (!res.ok) throw await certError(res, 'failed to load certificates');
  return res.json();
}

export async function claimCertificate({ pathId, projectUrl = '' }) {
  const res = await fetch('/api/certificates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pathId, projectUrl: projectUrl || undefined })
  });
  if (!res.ok) throw await certError(res, 'failed to issue certificate');
  return res.json();
}

export async function fetchCertificate(id) {
  const res = await fetch(`/api/certificates/${encodeURIComponent(id)}`);
  if (!res.ok) throw await certError(res, 'certificate not found');
  return res.json();
}
