function accessText(key) {
  const catalog = state.sharingText;
  return catalog?.[window.managerI18n?.language]?.[key] ?? catalog?.en?.[key] ?? key;
}
function sharedReadOnly(item) {
  return item?.access && (item.access.deleted || !item.access.capabilities.includes('editContent'));
}
function sharingPanel(item) {
  const a = item.access;
  const text = (k) => escapeHtml(accessText(k));
  if (!a) return '<small>' + text('local') + '</small>';
  const can = (key) => a.capabilities.includes(key);
  const button = (key, target = '') =>
    '<button type="button" class="secondary-button" data-sharing="' +
    key +
    '" data-target="' +
    escapeHtml(target) +
    '">' +
    text(key) +
    (target ? ' · ' + escapeHtml(target) : '') +
    '</button>';
  const lines = [button('refresh')];
  if (a.invited) lines.push(button('acceptInvite'));
  else if (a.mode === 'inactive') lines.push(button('request'));
  if (a.transfer) lines.push(button('acceptTransfer'));
  if (a.revision)
    lines.push('<small>' + text('version') + ' ' + escapeHtml(a.revision) + '</small>');
  if (!a.deleted) {
    if (can('manageMembers')) {
      if (a.requests?.length)
        lines.push(
          '<strong>' + text('requests') + '</strong>',
          ...a.requests.map((r) => escapeHtml(r.subject)),
        );
      lines.push(
        '<label>' +
          text('subject') +
          '<input data-subject placeholder="person_…" /></label><label>' +
          text('role') +
          '<select data-role>' +
          ['viewer', 'player', 'editor', 'gm']
            .map((role) => '<option value="' + role + '">' + text(role) + '</option>')
            .join('') +
          '</select></label>',
        button('invite'),
      );
      for (const invitation of a.invitations ?? []) {
        lines.push(
          '<span>' + text('invited') + ' · ' + text(invitation.role) + '</span>',
          button('revoke', invitation.subject),
        );
      }
      for (const m of a.members) {
        lines.push('<div>' + escapeHtml(m.subjectId) + ' · ' + text(m.role) + '</div>');
        if (m.role !== 'owner')
          lines.push(button('revoke', m.subjectId), button('transfer', m.subjectId));
      }
      if (a.pending) lines.push(button('cancel'));
    }
    if (can('publish')) lines.push('<p>' + text('hint') + '</p>', button('review'));
    else lines.push('<p>' + text('noPublish') + '</p>');
    if (a.live && can('unpublish')) lines.push(button('unpublish'));
    if (can('deleteCampaign') && a.releases?.length) lines.push(button('delete'));
  }
  if (can('restoreCampaign') && a.releases?.length) {
    lines.push(
      '<label>' +
        text('version') +
        '<select data-release>' +
        a.releases
          .map(
            (r) =>
              '<option value="' +
              escapeHtml(r.revision) +
              '">' +
              escapeHtml(r.revision.slice(0, 8) + ' · ' + r.hash.slice(0, 12)) +
              '</option>',
          )
          .join('') +
        '</select></label>',
      button('restore'),
    );
  }
  return (
    '<details class="campaign-access" data-base="' +
    escapeHtml(a.revision ?? '') +
    '" data-access="' +
    escapeHtml(item.id) +
    '"><summary>' +
    text('title') +
    ' · ' +
    text(a.deleted ? 'retired' : a.mode) +
    '</summary><div>' +
    lines.join('') +
    '</div></details>'
  );
}
document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-sharing]');
  if (!button) return;
  const panel = button.closest('[data-access]');
  const id = panel.dataset.access;
  const action = button.dataset.sharing;
  const subjectId = button.dataset.target || panel.querySelector('[data-subject]')?.value.trim();
  const role = panel.querySelector('[data-role]')?.value;
  const revision = panel.querySelector('[data-release]')?.value;
  const base = panel.dataset.base || undefined;
  const send = (payload) =>
    api('/api/campaigns/' + encodeURIComponent(id) + '/sharing', {
      method: 'POST',
      body: JSON.stringify({ base, ...payload }),
    });
  button.disabled = true;
  try {
    if (action !== 'refresh') {
      const review = action === 'review' ? await send({ action }) : null;
      const details = review
        ? [
            accessText('built') + ' ' + review.count,
            review.hash,
            accessText('live'),
            review.live ?? '—',
          ]
        : action === 'restore'
          ? [revision]
          : action === 'invite'
            ? [subjectId, role]
            : [button.dataset.target];
      if (
        !window.confirm(
          [accessText('confirm') + ' ' + id, accessText(action), ...details].join('\n'),
        )
      )
        return;
      await send({
        action: review ? 'publish' : action,
        confirm: true,
        subjectId,
        role,
        revision,
        hash: review?.hash,
      });
    }
    const library = state.libraryMode;
    await loadState();
    if (!library) await selectCampaign(id);
    else render();
    const panelAfter = document.querySelector('[data-access="' + CSS.escape(id) + '"]');
    if (panelAfter) {
      panelAfter.open = true;
      panelAfter.querySelector('summary').focus();
    }
    toast(accessText('done'));
  } catch (e) {
    toast(e.message, true);
  } finally {
    button.disabled = false;
  }
});
