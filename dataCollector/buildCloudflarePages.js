const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.resolve(root, 'dist');
const maxAssetBytes = 25 * 1024 * 1024;
const allowedDirectories = new Set(['data', 'dataCollector', 'image']);
const oversizedAssets = [];
const sourceBranch = process.env.CF_PAGES_BRANCH || 'main';
const allowedRootFiles = new Set(
  fs.readdirSync(root).filter((name) =>
    name === 'index.html' || /\.(?:css|js)$/i.test(name)
  )
);

if (output === root || !output.startsWith(`${root}${path.sep}`)) {
  throw new Error(`Unsafe Cloudflare output path: ${output}`);
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  const isStaticDirectory = entry.isDirectory() && (
    allowedDirectories.has(entry.name) || /Nominate$/i.test(entry.name)
  );
  const isStaticRootFile = entry.isFile() && allowedRootFiles.has(entry.name);

  if (!isStaticDirectory && !isStaticRootFile) continue;

  const sourcePath = path.join(root, entry.name);
  const outputPath = path.join(output, entry.name);

  if (isStaticRootFile) {
    fs.copyFileSync(sourcePath, outputPath);
    continue;
  }

  fs.cpSync(sourcePath, outputPath, {
    recursive: true,
    dereference: false,
    filter: (candidate) => {
      const stat = fs.lstatSync(candidate);
      if (!stat.isFile() || stat.size <= maxAssetBytes) return true;
      oversizedAssets.push(path.relative(root, candidate).split(path.sep).join('/'));
      return false;
    }
  });
}

if (oversizedAssets.length) {
  const redirects = oversizedAssets.map((relativePath) => {
    const encodedPath = relativePath.split('/').map(encodeURIComponent).join('/');
    const sourceUrl = `/${encodedPath}`;
    const targetUrl = `https://raw.githubusercontent.com/Gongbang-lab/AnimeAwards/${encodeURIComponent(sourceBranch)}/${encodedPath}`;
    return `${sourceUrl} ${targetUrl} 302`;
  });
  fs.writeFileSync(path.join(output, '_redirects'), `${redirects.join('\n')}\n`);
  console.log(`Excluded ${oversizedAssets.length} files over 25 MiB and added GitHub raw fallbacks:`);
  for (const asset of oversizedAssets) console.log(`  ${asset}`);
}

console.log(`Cloudflare Pages static site prepared at ${path.relative(root, output)}`);
