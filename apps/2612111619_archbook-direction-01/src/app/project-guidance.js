import { listTree } from '../tools/project/files.js';

const skillRoot = '.agents/skills/archbook';
const skillPath = skillRoot + '/SKILL.md';
const oldLink = '[.agents/skills/archbook/SKILL.md](' + skillPath + ')';
const oldPointers = [' for the project files and Archbook commands.', ' for Archbook projects and requests.']
  .map((suffix) => 'Read ' + oldLink + suffix);
const guidePath = 'docs/ARCHBOOK.md';
const guideUrl = 'https://github.com/teodor-andonov/261126_archbook/blob/main/' + guidePath;
const pointer = 'Read `' + guidePath + '` in the current local Archbook checkout first. If the checkout is unavailable, use the [Archbook project guide on GitHub](' + guideUrl + ').';

const ignoreRules = ['/.agents/requests/', '/.agents/results/', '/.agents/work/'];
export const projectGuidanceFiles = {
  'AGENTS.md': '# Project instructions\n\n' + pointer + '\n',
  '.gitignore': ignoreRules.join('\n') + '\n',
};

// Historical fingerprints are used only to remove unmodified generated files.
const generatedHashes = {
  [skillPath]: [
    '8856e394d00cbe06dd4bbbf5c9bbfac94b7b32f07e17c7b6f5945d8fccd9cf44',
    '223329d3388390e6f73f4351509a48c9b7334e2202049c3206c4238236e14cd4',
    '765b8bb922f6dda3fc708ade0f83c182b968835cab6843eaa7152515588fe0eb',
    'c76802ec2edca7c89fb8827e7ac63e91440a1b016b9ad3fdb2a0772ccd3da5d3',
  ],
  [skillRoot + '/references/contracts.md']: [
    '48b347133a2663062d97b809aebddd43277e0bd9dfc52161785ff726167acaac',
    '060078f8f297aa5f01fe90b9195eb5f28fb0d2a8a4efe25bcbd84bba9e9c67c2',
    '9e3371c39a755800ed97465d6ebeedc74b3c82449804b170745d4b03e876c29e',
    '700984d32fff37384c98e5fa8965398456945cfba3f17a9d688ff70fdb8d3846',
    'e2b226f1e777869aebd57c8a65f3089fe40a958a94e0e8d391cedd6c3a5618a6',
    '592071c0647659a4e12e77b9e14c6fedcd78b8413c9a34efa727031ff49968e2',
    'dd9ba559516ea9b081e295dfdb35ed2999f0985a27f9aa1e2c4c475c90b6cb52',
    'f558f83be9b059c5c87a41b39a8cb7e63f613373681ba7f40edcb66508ebe13a',
  ],
  [skillRoot + '/references/requests.md']: [
    '2f6404a7b1d704f8b6ce01ac2fd859231cc93889a017a228578aadada70dfe7b',
    '6f021794eadd0575e161a9c570fd501116f6e32f2aa654a6d54b98d0c0a6e326',
    'ad8a39ad380fc62387c5c388287072882d96cf1d246103fc933bc0cd2ad8dd05',
    'fe1405b35c3356b00e17c4968f70df677b8922c16bed4ca0b1d29161ca18473c',
    'c04dfebfb72482eccd812b04505f2e9d166e61b9d990d12b9d3253c2e5937848',
  ],
  [skillRoot + '/scripts/setup.mjs']: ['9b45ede64fa310244dfe7a94cba6cbaca4866cf23a94c36eb0e423fbaca03b40'],
  [skillRoot + '/scripts/run.mjs']: ['2a8387a2cf800971e83ab6d4e099274b447088216f68ab0c9dbf63d886135a7a'],
};

async function isLegacy(path, text) {
  const expected = generatedHashes[path];
  if (!expected) return false;
  const version = /(?:runtime |version !== ")(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/.exec(text)?.[1];
  const normalized = text.replace(/\]\([^\n)]+\/downloads\/archbook-runtime-[^\n)]+\.zip\)/, '](ARCHBOOK_GENERATED_URL)');
  const template = version ? normalized.replaceAll(version, 'ARCHBOOK_GENERATED_VERSION') : normalized;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(template)));
  return expected.includes(Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join(''));
}

function appendLines(text, lines, eol) {
  if (!lines.length) return text;
  const separator = text.endsWith(eol) ? eol : eol + eol;
  return (text ? text + separator : '') + lines.join(eol) + eol;
}

export async function updateProjectGuidance(files, save, remove) {
  const ifPresent = (promise, fallback) => promise.catch((error) => {
    if (error.name !== 'NotFoundError') throw error;
    return fallback;
  });
  const [agents, ignores, bundle] = await Promise.all([
    ifPresent(files.readText('AGENTS.md')),
    ifPresent(files.readText('.gitignore')),
    ifPresent(listTree(files, skillRoot), []),
  ]);
  const customized = [];
  const generated = [];
  for (const { kind, path } of bundle) {
    if (kind === 'directory') {
      if (path !== skillRoot + '/references' && path !== skillRoot + '/scripts') customized.push(path);
      continue;
    }
    const content = await files.readText(path);
    if (await isLegacy(path, content.replace(/\r\n/g, '\n'))) generated.push([path, content]);
    else customized.push(path);
  }

  const eol = agents?.includes('\r\n') ? '\r\n' : '\n';
  const lines = agents?.split(/\r?\n/);
  if (lines?.some((line) => line.includes(skillRoot) && !oldPointers.includes(line))) customized.push('AGENTS.md');
  let guidance = agents ?? projectGuidanceFiles['AGENTS.md'];
  let hasPointer = guidance.includes(guideUrl);
  if (lines && !customized.length) {
    guidance = guidance.replace(/^[^\r\n]+(\r?\n|$)/gm, (line, ending) => {
      if (!oldPointers.includes(line.replace(/\r?\n$/, ''))) return line;
      if (hasPointer) return '';
      hasPointer = true;
      return pointer + ending;
    });
  }
  if (!hasPointer) guidance = appendLines(guidance, [pointer], eol);
  if (guidance !== agents) await save('AGENTS.md', agents, guidance);

  const rules = new Set(ignores?.split(/\r?\n/));
  const updatedIgnores = appendLines(ignores ?? '', ignoreRules.filter((rule) => !rules.has(rule)),
    ignores?.includes('\r\n') ? '\r\n' : '\n');
  if (updatedIgnores !== ignores) await save('.gitignore', ignores, updatedIgnores);

  // Custom files can still refer to other files in the old bundle.
  if (!customized.length) for (const [path, content] of generated) await remove(path, content);
  return customized;
}
