import { pathToFileURL } from 'node:url';
import { stagedImportId } from './staged-import.mjs';
import {
  archiveStage,
  archiveRow,
  localFile,
  value,
  unknownRights,
  issue,
  stageCommand,
} from './archive-source.mjs';
const types = { JournalEntry: 'note', Actor: 'npc', Scene: 'location' };
const protectedDoc = (d) =>
  Boolean(
    d.pack || d._stats?.compendiumSource || d.flags?.core?.sourceId?.startsWith('Compendium.'),
  );
export async function foundryStage(root, config) {
  const stage = archiveStage('foundry', config.sourceIdentity);
  if (![12, 13].includes(config.generation) || !Array.isArray(config.documents))
    throw Error('Use individual journal, actor or scene JSON exports from Foundry 12 or 13.');
  const media = new Map();
  for (const spec of config.documents) {
    const file = spec.file,
      d = JSON.parse((await localFile(root, file)).toString('utf8'));
    const actual = d._stats?.exportSource?.coreVersion ?? d._stats?.coreVersion;
    if (actual && Number(String(actual).split('.')[0]) !== config.generation)
      throw Error(
        'Version mismatch in ' + file + '. Export documents from one supported generation.',
      );
    if (!Object.hasOwn(types, spec.type) || typeof d._id !== 'string' || !d._id || !d.name)
      throw Error('Unrecognized document: ' + file);
    const kind = spec.type === 'Actor' && d.type === 'character' ? 'character' : types[spec.type];
    const row = archiveRow(stage, kind, spec.type + '.' + d._id, file);
    if (spec.authored !== true || protectedDoc(d)) {
      issue(
        row,
        file,
        'restricted',
        d._id,
        'Protected or unconfirmed origin. Skip this reference.',
      );
      continue;
    }
    row.values.title = value(file, '/name', d.name);
    const addMedia = async (ref, key) => {
      if (!ref) return;
      if (!config.ownedMedia?.includes(ref)) {
        issue(row, file, key, ref, 'Media requires a separately approved local source.');
        return;
      }
      if (!media.has(ref)) {
        const asset = archiveRow(stage, 'media', ref, ref);
        asset.values.content = value(
          ref,
          'file',
          (await localFile(root, ref)).toString('base64'),
          unknownRights,
        );
        asset.values.filename = value(ref, 'name', ref, unknownRights);
        media.set(ref, asset.id);
      }
      row.links[key] = media.get(ref);
    };
    if (spec.type === 'JournalEntry') {
      for (const [i, page] of (d.pages ?? []).entries()) {
        const key = 'page' + i;
        if (protectedDoc(page)) {
          issue(row, file, key, page._id, 'Compendium page excluded.');
          continue;
        }
        if (page.type === 'text' && typeof page.text?.content === 'string') {
          const content = page.text.content;
          row.values[key] = value(file, '/pages/' + i + '/text/content', content, unknownRights);
          for (const [j, ref] of [...content.matchAll(/@UUID\[(Compendium\.[^\]]+)\]/g)].entries())
            issue(
              row,
              file,
              key + 'Ref' + j,
              ref[1],
              'External compendium reference; never resolved.',
            );
        } else if (page.type === 'image') await addMedia(page.src, key);
        else issue(row, file, key, page.type, 'Unsupported page type.');
      }
    } else if (spec.type === 'Actor') {
      await addMedia(d.img, 'portrait');
      if (d.system)
        issue(row, file, 'system', Object.keys(d.system), 'Game-system fields excluded.');
      if (d.items?.length) issue(row, file, 'items', d.items.length, 'Embedded items excluded.');
    } else {
      await addMedia(d.background?.src, 'map');
      for (const [i, n] of (d.notes ?? []).entries()) {
        if (n.entryId)
          row.links['journal' + i] = stagedImportId(
            'foundry',
            config.sourceIdentity,
            'note',
            'JournalEntry.' + n.entryId,
          );
        if (n.text)
          row.values['note' + i] = value(file, '/notes/' + i + '/text', n.text, unknownRights);
      }
    }
  }
  return stage;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await stageCommand(foundryStage);
