import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { packages, readTags, registry, releaseTag, requireCircleCiOidc } from './npm-release-tags.mjs';

const registryOption = `--registry=${registry}`;
const audience = JSON.stringify({ aud: 'npm:registry.npmjs.org' });
const versionOrder = new Intl.Collator('en', { numeric: true });

export function checkReleaseTarget(env, head, workspaceVersion) {
  const version = env.YUNCMS_NPM_RELEASE_VERSION;
  const previous = env.YUNCMS_NPM_PREVIOUS_VERSION;
  const commit = env.YUNCMS_NPM_RELEASE_COMMIT;
  if (env.CIRCLECI !== 'true' || env.CIRCLE_BRANCH !== 'main') {
    throw new Error('Publishing requires the CircleCI main-branch job.');
  }
  const tag = releaseTag(version);
  releaseTag(previous);
  if (version !== workspaceVersion || versionOrder.compare(version, previous) <= 0) {
    throw new Error('Release version must match the workspace and be newer than the previous version.');
  }
  if (!/^[a-f0-9]{40}$/.test(commit) || commit !== head) {
    throw new Error('Checkout must match the full verified release commit.');
  }
  return { version, previous, tag };
}

export function checkReleaseTags(name, tags, { version, previous, tag }) {
  if (tags.latest !== previous && tags.latest !== version) {
    throw new Error(`${name} latest must be ${previous} or ${version}.`);
  }
  if (Object.hasOwn(tags, tag) && tags[tag] !== version) {
    throw new Error(`${name} already has ${tag} pointing to another version.`);
  }
}

function npmWrite(args) {
  const identity = execFileSync('circleci', ['run', 'oidc', 'get', '--claims', audience], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  const env = { ...process.env, NPM_ID_TOKEN: identity };
  requireCircleCiOidc(env);
  execFileSync('npm', [...args, registryOption], { env, stdio: 'inherit' });
}

async function checkOpenIssues() {
  const query = encodeURIComponent('repo:Yunsoft-Software/yuncms is:issue is:open');
  const response = await fetch(`https://api.github.com/search/issues?q=${query}&per_page=1`, {
    cache: 'no-store', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub issue check returned HTTP ${response.status}.`);
  const issues = await response.json();
  if (issues.incomplete_results || issues.total_count !== 0) {
    throw new Error('Review open YunCMS issues before publishing.');
  }
}

function pack(name, version, directory) {
  const output = execFileSync('npm', [
    'pack', '--json', `--workspace=${name}`, `--pack-destination=${directory}`,
  ], { encoding: 'utf8' });
  const [artifact] = JSON.parse(output);
  if (artifact.name !== name || artifact.version !== version || !artifact.integrity) {
    throw new Error(`Unexpected npm artifact for ${name}.`);
  }
  return { ...artifact, archive: join(directory, artifact.filename) };
}

async function registryVersion({ name, version }) {
  const response = await fetch(`${registry}/${encodeURIComponent(name)}/${version}`, {
    cache: 'no-store', signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Reading ${name}@${version} returned HTTP ${response.status}.`);
  return response.json();
}

async function verifyDownload(artifact) {
  const published = await registryVersion(artifact);
  if (!published) return false;
  const { tarball, integrity } = published.dist ?? {};
  if (published.name !== artifact.name || published.version !== artifact.version
      || integrity !== artifact.integrity || new URL(tarball).origin !== registry) {
    throw new Error(`The registry metadata does not match the packed ${artifact.name}.`);
  }
  const response = await fetch(tarball, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`Downloading ${artifact.name} returned HTTP ${response.status}.`);
  const digest = createHash('sha512').update(Buffer.from(await response.arrayBuffer())).digest('base64');
  if (`sha512-${digest}` !== artifact.integrity) {
    throw new Error(`The downloaded ${artifact.name} tarball does not match the packed artifact.`);
  }
  return true;
}

async function waitFor(label, predicate) {
  const deadline = Date.now() + 12 * 60_000;
  do {
    if (await predicate()) return;
    await delay(5_000);
  } while (Date.now() < deadline);
  throw new Error(`Timed out waiting for ${label} on the npm registry.`);
}

async function publish(release) {
  const directory = mkdtempSync(join(tmpdir(), 'yuncms-npm-release-'));
  try {
    const artifacts = packages.map(name => pack(name, release.version, directory));
    for (const name of packages) checkReleaseTags(name, await readTags(name), release);

    await checkOpenIssues();
    for (const artifact of artifacts) {
      if (await registryVersion(artifact)) {
        await waitFor(artifact.name, () => verifyDownload(artifact));
      } else {
        npmWrite(['publish', artifact.archive, '--access=public', `--tag=${release.tag}`]);
      }
    }
    await waitFor('the four verified tarballs', async () =>
      (await Promise.all(artifacts.map(verifyDownload))).every(Boolean));

    await checkOpenIssues();
    for (const name of packages) {
      const tags = await readTags(name);
      checkReleaseTags(name, tags, release);
      if (tags.latest !== release.version) npmWrite(['dist-tag', 'add', `${name}@${release.version}`, 'latest']);
    }
    await waitFor(`latest=${release.version} on all four packages`, async () =>
      (await Promise.all(packages.map(readTags))).every(tags => tags.latest === release.version));
    console.log(`Verified the four npm tarballs and latest tags at ${release.version}.`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const [command, ...extra] = process.argv.slice(2);
    if (extra.length || !['check', 'publish'].includes(command)) {
      throw new Error('Usage: node scripts/npm-release-publish.mjs check|publish');
    }
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const workspace = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const release = checkReleaseTarget(process.env, head, workspace.version);
    if (command === 'publish') await publish(release);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
