const { spawn } = require('node:child_process');
const { existsSync, watch } = require('node:fs');
const { resolve } = require('node:path');
const { projectPublicCampaigns } = require('./project-public-campaigns.cjs');

async function serve() {
  const root = resolve(__dirname, '..');
  const storagePath = resolve(root, 'tools', 'storage-paths.cjs');
  const storage = existsSync(storagePath) ? require(storagePath) : undefined;
  const source =
    storage?.resolveStoragePaths(root).campaignsRoot ?? resolve(root, 'src', 'campaigns');
  async function refresh() {
    await storage?.materializeCampaigns(root);
    projectPublicCampaigns(root);
  }
  await refresh();
  let active;
  let changed = false;
  let timer;
  async function update() {
    changed = true;
    if (active) return;
    active = true;
    try {
      while (changed) {
        changed = false;
        await refresh();
      }
    } catch (error) {
      console.error('Could not refresh the preview campaigns:', error.message);
    } finally {
      active = false;
    }
  }

  const watcher = watch(source, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(update, 350);
  });
  const ng = require.resolve('@angular/cli/bin/ng.js');
  const child = spawn(process.execPath, [ng, 'serve', ...process.argv.slice(2)], {
    cwd: root,
    stdio: 'inherit',
  });
  function close() {
    watcher.close();
    clearTimeout(timer);
  }
  watcher.on('error', (error) => console.error('Campaign preview watcher:', error.message));
  child.on('error', (error) => {
    close();
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    close();
    process.exitCode = code ?? 0;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      close();
      child.kill(signal);
    });
  }
}

serve().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
