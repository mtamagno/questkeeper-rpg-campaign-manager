// This dedicated page loads no third-party content. Clear the fragment before
// exchanging the single-use identity assertion for an HttpOnly desk session.
const fields = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, '', location.pathname);
async function finish() {
  if (!fields.has('id_token'))
    return fields.get('error') === 'access_denied' ? 'googleCancelled' : 'googleFailed';
  const response = await fetch('/callback/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: fields.get('state'), token: fields.get('id_token') }),
  });
  const data = await response.json();
  if (response.ok) return data.linked ? 'googleLinked' : '';
  return ['googleConflict', 'googleDenied'].includes(data.error) ? data.error : 'googleFailed';
}
finish()
  .catch(() => 'googleFailed')
  .then((message) => location.replace(message ? '/?auth=' + message : '/'));
