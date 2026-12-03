const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const questFilename = /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');

function imagePath(value) {
  return (
    typeof value === 'string' &&
    value.startsWith('images/') &&
    /^[\w./ -]+$/.test(value) &&
    value.split('/').every((part) => part && part !== '.' && part !== '..')
  );
}

function imageVariants(file) {
  const posix = path.posix;
  const dir = posix.dirname(file);
  const name = posix.basename(file);
  const display = name.replace(/\.png$/i, '.jpg');
  return [
    file,
    posix.join(dir, 'thumbs', name),
    posix.join(dir, 'display', display),
    posix.join(dir, 'display', 'thumbs', display),
  ];
}

function publicReferences(dataRoot) {
  return fs
    .readdirSync(dataRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !path.relative(dataRoot, file).startsWith('quests' + path.sep))
    .map((file) => fs.readFileSync(file, 'utf8'));
}

function projectCampaign(source, destination) {
  const data = path.join(source, 'data');
  const questDir = path.join(data, 'quests');
  const manifest = path.join(questDir, 'manifest.json');
  const publicQuests = new Map();
  const privateImages = new Set();
  if (fs.existsSync(manifest)) {
    const filenames = readJson(manifest);
    if (!Array.isArray(filenames) || new Set(filenames).size !== filenames.length) {
      throw new Error('Invalid quest manifest in ' + path.basename(source));
    }
    for (const filename of filenames) {
      if (
        typeof filename !== 'string' ||
        filename === 'manifest.json' ||
        !questFilename.test(filename)
      ) {
        throw new Error('Invalid quest filename in ' + path.basename(source));
      }
      const quest = readJson(path.join(questDir, filename));
      if (!['party', 'owners', 'gm'].includes(quest.audience)) {
        throw new Error('Every quest must define an audience before publication.');
      }
      if (quest.audience === 'party') {
        delete quest.reviewEvidenceIds;
        publicQuests.set(filename, quest);
      } else {
        for (const update of quest.updates ?? []) {
          const image = update.image?.url;
          if (image === undefined) continue;
          if (!imagePath(image)) throw new Error('Invalid private quest illustration path.');
          privateImages.add(image);
        }
      }
    }
  }

  const retired = new Set();
  if (fs.existsSync(questDir)) {
    for (const filename of fs.readdirSync(questDir)) {
      if (
        filename !== 'manifest.json' &&
        questFilename.test(filename) &&
        !publicQuests.has(filename)
      ) {
        retired.add('data/quests/' + filename);
      }
    }
  }
  if (privateImages.size) {
    const publishedCopy = [...publicReferences(data), JSON.stringify([...publicQuests.values()])];
    for (const image of privateImages) {
      const variants = imageVariants(image);
      if (!publishedCopy.some((copy) => variants.some((variant) => copy.includes(variant)))) {
        for (const variant of variants) retired.add(variant);
      }
    }
  }
  fs.cpSync(source, destination, {
    recursive: true,
    filter(file) {
      const relative = path.relative(source, file).split(path.sep).join('/');
      if (relative === 'data/quests' || retired.has(relative)) return false;
      if (fs.lstatSync(file).isSymbolicLink())
        throw new Error('Campaign publication does not accept symbolic links.');
      return true;
    },
  });
  if (fs.existsSync(manifest)) {
    const target = path.join(destination, 'data', 'quests');
    fs.mkdirSync(target, { recursive: true });
    writeJson(path.join(target, 'manifest.json'), [...publicQuests.keys()]);
    for (const [filename, quest] of publicQuests) writeJson(path.join(target, filename), quest);
  }
  return [...retired];
}

function pruneStaleAssets(destination, staging) {
  for (const entry of fs.readdirSync(destination, { withFileTypes: true })) {
    const installed = path.join(destination, entry.name);
    const incoming = path.join(staging, entry.name);
    if (
      !fs.existsSync(incoming) ||
      entry.isSymbolicLink() ||
      entry.isDirectory() !== fs.lstatSync(incoming).isDirectory()
    ) {
      fs.rmSync(installed, { recursive: entry.isDirectory(), force: true, maxRetries: 3 });
    } else if (entry.isDirectory()) {
      pruneStaleAssets(installed, incoming);
    }
  }
}

function projectPublicCampaigns(root) {
  const source = path.join(root, 'src', 'campaigns');
  const workspace = path.join(root, '.questkeeper');
  if (fs.existsSync(workspace) && fs.lstatSync(workspace).isSymbolicLink()) {
    throw new Error('The publication workspace must be a local directory.');
  }
  const destination = path.join(workspace, 'public-campaigns');
  const plan = path.join(workspace, 'retired-quest-assets.json');
  const staging = destination + '.' + randomUUID();
  const manifest = readJson(path.join(source, 'campaigns.json'));
  if (!Array.isArray(manifest) || new Set(manifest.map((row) => row.id)).size !== manifest.length) {
    throw new Error('Invalid campaign registry.');
  }
  fs.mkdirSync(staging, { recursive: true });
  const retired = [];
  try {
    writeJson(path.join(staging, 'campaigns.json'), manifest);
    for (const { id } of manifest) {
      if (!idPattern.test(id)) throw new Error('Invalid campaign ID.');
      retired.push(
        ...projectCampaign(path.join(source, id), path.join(staging, id)).map(
          (file) => 'campaigns/' + id + '/' + file,
        ),
      );
    }
    if (fs.existsSync(destination) && fs.lstatSync(destination).isSymbolicLink()) {
      throw new Error('The publication asset directory must be a local directory.');
    }
    if (fs.existsSync(destination)) pruneStaleAssets(destination, staging);
    fs.cpSync(staging, destination, { recursive: true });
    const planFile = staging + '.json';
    writeJson(planFile, retired);
    fs.renameSync(planFile, plan);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
  return { destination, retired };
}

function readRetiredQuestAssets(root) {
  const file = path.join(root, '.questkeeper', 'retired-quest-assets.json');
  if (!fs.existsSync(file)) return [];
  const paths = readJson(file);
  if (!Array.isArray(paths)) throw new Error('Invalid retired quest assets.');
  for (const relative of paths) {
    const match =
      typeof relative === 'string' &&
      /^campaigns\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(.+)$/.exec(relative);
    if (
      !match ||
      !(
        imagePath(match[2]) ||
        (match[2].startsWith('data/quests/') &&
          questFilename.test(match[2].slice('data/quests/'.length)) &&
          match[2] !== 'data/quests/manifest.json')
      )
    ) {
      throw new Error('Invalid retired quest asset path.');
    }
  }
  return paths;
}

if (require.main === module) {
  projectPublicCampaigns(path.resolve(__dirname, '..'));
  console.info('Prepared campaign assets with public quest records only.');
}

module.exports = { projectPublicCampaigns, readRetiredQuestAssets };
