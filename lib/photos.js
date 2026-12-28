'use client';

// shrink a phone photo to max 1600 px JPEG before upload (saves storage and data)
export async function compress(file) {
  try {
    const img = await createImageBitmap(file);
    const s = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.78));
    return blob || file;
  } catch {
    return file;
  }
}

export async function uploadPhoto(sb, { carId, jobId = null, issueId = null, kind, file }) {
  const blob = await compress(file);
  const path = `${carId}/${crypto.randomUUID()}.jpg`;
  const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const { data: { session: { user } } } = await sb.auth.getSession();
  const ins = await sb.from('photos').insert({ car_id: carId, job_id: jobId, issue_id: issueId, kind, path, taken_by: user.id });
  if (ins.error) throw ins.error;
}

export async function uploadAll(sb, files, opts) {
  await Promise.all(files.map((file) => uploadPhoto(sb, { ...opts, file })));
}

// links stay valid for an hour; reusing them lets the browser reuse the pictures too
const links = new Map();
export const knownUrls = (all) => Object.fromEntries(all.filter((p) => links.get(p)?.until > Date.now()).map((p) => [p, links.get(p).url]));

export async function signedUrls(sb, all) {
  const now = Date.now();
  const paths = all.filter((p) => !(links.get(p)?.until > now));
  if (paths.length) {
    const { data } = await sb.storage.from('photos').createSignedUrls(paths, 3600);
    (data || []).filter((d) => d.signedUrl).forEach((d) => links.set(d.path, { url: d.signedUrl, until: now + 50 * 60000 }));
  }
  return Object.fromEntries(all.filter((p) => links.has(p)).map((p) => [p, links.get(p).url]));
}
