import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const [source, destination, mode = '--verify', selectionFlag, selectionPath, ...extra] = process.argv.slice(2);
const repository = /^[\w.-]+\/[\w.-]+$/;
const categories = new Set(['spec', 'task', 'discussion', 'wishlist']);
const appIdPrefix = /^\[\d{4}(?:, \d{4})*\] /;

function api(repo, path, { method = 'GET', payload, paginate = false } = {}) {
  const args = ['api', '--hostname', 'github.com', '--method', method, `repos/${repo}${path}`];
  if (paginate) args.push('--paginate', '--slurp');
  if (payload) args.push('--input', '-');
  const result = spawnSync('gh', args, {
    encoding: 'utf8', input: payload && JSON.stringify(payload), maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, GH_DEBUG: '', GH_PROMPT_DISABLED: '1' },
  });
  if (result.status !== 0) {
    const status = result.stderr?.match(/\(HTTP (\d{3})\)/)?.[1];
    throw new Error(`${method} ${repo}${path} failed (${status ?? result.error?.code ?? 'CLI error'})`);
  }
  try {
    const data = JSON.parse(result.stdout);
    return paginate ? data.flat() : data;
  } catch {
    throw new Error(`Invalid API response for ${method} ${repo}${path}`);
  }
}

const list = repo => api(repo, '/issues?state=all&per_page=100', { paginate: true });
const labels = issue => issue.labels.map(label => label.name).filter(name => categories.has(name));
const sourceRef = number => `https://github.com/${source}/issues/${number}`;
const marker = number => `<!-- imported-issue: ${sourceRef(number)} -->`;

function destinationMap(issues, numbers) {
  const map = new Map();
  for (const issue of issues) {
    if (issue.pull_request) continue;
    const number = Number(issue.body?.trimEnd().match(/<!-- imported-issue: https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/(\d+) -->$/)?.[1]);
    if (!numbers.has(number) || !issue.body.trimEnd().endsWith(marker(number))) continue;
    if (map.has(number)) throw new Error(`Duplicate destination mapping for source #${number}`);
    map.set(number, issue);
  }
  return map;
}

function remap(body, entries, mapped) {
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const qualified = new RegExp(`(?<![\\w/.-])${escape(source)}#(\\d+)\\b`, 'gi');
  const url = new RegExp(`${escape(sourceRef(''))}(\\d+)(?![\\w/#?%-])`, 'gi');
  const link = (number, original) => {
    const target = mapped.get(Number(number));
    return target ? `https://github.com/${destination}/issues/${target.number}` : original;
  };
  let fence;
  let blockers = false;
  return body.split(/(\r?\n)/).map(line => {
    const ticks = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (ticks && ticks[1][0] === fence[0] && ticks[1].length >= fence.length && !ticks[2].trim()) fence = undefined;
      return line;
    }
    if (ticks) { fence = ticks[1]; return line; }
    if (/^(?: {4}|\t)/.test(line)) return line;
    if (/^\s*#{1,6}\s/.test(line)) blockers = /^\s*#{1,6}\s+Blocked by\s*$/i.test(line);
    const relationship = /^(?:\s*(?:[-*]\s+)?(?:Part of|Originated from)\s+|\s*[-*]\s+\[[ xX]\]\s+|\s*(?:[-*]\s+)?(?=#\d))/i;
    return line.split(/(`+[^`]*`+)/).map((segment, index) => {
      if (index % 2) return segment;
      const explicit = segment.replace(url, (original, number) => link(number, original))
        .replace(qualified, (original, number) => link(number, original));
      if (index || !relationship.test(line) || (!blockers && /^\s*(?:[-*]\s+)?#\d/.test(line))) return explicit;
      return explicit.replace(/(?<![\w/\\])#(\d+)\b/g, (original, number) => {
        const entry = entries.get(Number(number));
        return link(number, entry?.html_url ?? original);
      });
    }).join('');
  }).join('');
}

function attributes(issue, body, copy) {
  const provenance = [
    `Original project: ${source}`,
    `Original issue: \u0060${sourceRef(issue.number)}\u0060`,
    `Original author: \u0060${issue.user?.login ?? 'unknown'}\u0060`,
    `Created: ${issue.created_at}`,
    `Updated: ${issue.updated_at}`,
  ];
  if (issue.closed_at) provenance.push(`Closed: ${issue.closed_at}`);
  const prefix = copy?.title.match(appIdPrefix)?.[0];
  const title = prefix ? prefix + issue.title.replace(appIdPrefix, '') : issue.title;
  return { title, labels: labels(issue),
    body: `${body}\n\n---\n\n${provenance.join('\n\n')}\n\n${marker(issue.number)}` };
}

function matches(actual, expected, sourceIssue) {
  return actual?.title === expected.title && actual.body === expected.body
    && actual.labels.length === expected.labels.length && labels(actual).join() === expected.labels.join()
    && actual.state === sourceIssue.state
    && (!sourceIssue.state_reason || actual.state_reason === sourceIssue.state_reason)
    && actual.comments === 0;
}

async function main() {
  if (!repository.test(source ?? '') || !repository.test(destination ?? '') || source.toLowerCase() === destination.toLowerCase()
    || !['--apply', '--verify', '--plan'].includes(mode) || extra.length
    || (selectionFlag !== undefined && (selectionFlag !== '--selection' || !selectionPath))) {
    throw new Error('Usage: node scripts/import-issues.mjs SOURCE DESTINATION [--plan|--apply|--verify] [--selection FILE]');
  }
  const sourceRepo = api(source, '');
  const targetRepo = api(destination, '');
  const selection = selectionPath ? JSON.parse(readFileSync(selectionPath, 'utf8')) : null;
  if (selection && (selection.repository !== source || !Array.isArray(selection.issues)
    || selection.issues.some(number => !Number.isSafeInteger(number) || number < 1))) {
    throw new Error('Expected a reviewed issue selection for the source repository');
  }
  if (sourceRepo.id === targetRepo.id || targetRepo.visibility !== 'public'
    || (sourceRepo.visibility !== 'public' && !selection)) {
    throw new Error('Expected distinct repositories and an explicit selection for a private source');
  }
  const selected = selection && new Set(selection.issues);
  const shouldCopy = issue => !issue.pull_request && (!selected || selected.has(issue.number));
  const entries = new Map(list(source).map(issue => [issue.number, issue]));
  const originals = [...entries.values()].filter(shouldCopy).sort((a, b) => a.number - b.number);
  if (selected && originals.length !== selected.size) throw new Error('Some selected issue numbers were not found');
  const numbers = new Set(originals.map(issue => issue.number));
  let mapped = destinationMap(list(destination), numbers);
  const failures = [];
  let created = 0;
  let updated = 0;

  if (mode === '--apply') {
    for (const issue of originals) {
      if (mapped.has(issue.number)) continue;
      try {
        const copy = api(destination, '/issues', { method: 'POST', payload: attributes(issue, issue.body ?? '') });
        mapped.set(issue.number, copy);
        created++;
        await sleep(1200);
      } catch (error) {
        failures.push({ source: issue.number, error: error.message });
        break;
      }
    }
    if (!failures.length) {
      for (const issue of originals) {
        const copy = mapped.get(issue.number);
        const expected = attributes(issue, remap(issue.body ?? '', entries, mapped), copy);
        if (matches(copy, expected, issue)) continue;
        try {
          const state_reason = issue.state_reason ?? (issue.state === 'open' ? 'reopened' : undefined);
          api(destination, `/issues/${copy.number}`, { method: 'PATCH', payload: { ...expected, state: issue.state, state_reason } });
          updated++;
          await sleep(1200);
        } catch (error) {
          failures.push({ source: issue.number, error: error.message });
          break;
        }
      }
    }
    mapped = destinationMap(list(destination), numbers);
    const current = new Map(list(source).filter(shouldCopy).map(issue => [issue.number, issue]));
    if (current.size !== originals.length || originals.some(issue => JSON.stringify(issue) !== JSON.stringify(current.get(issue.number)))) {
      failures.push({ error: 'Source issue snapshot changed during the import' });
    }
  }

  let verified = 0;
  if (mode !== '--plan') {
    for (const issue of originals) {
      const copy = mapped.get(issue.number);
      const expected = attributes(issue, remap(issue.body ?? '', entries, mapped), copy);
      if (matches(copy, expected, issue)) verified++;
      else failures.push({ source: issue.number, error: copy ? 'Verification mismatch' : 'Missing destination issue' });
    }
  }
  console.log(JSON.stringify({ total: originals.length, open: originals.filter(issue => issue.state === 'open').length,
    mapped: mapped.size, created, updated, verified, failures,
    mapping: Object.fromEntries([...mapped].map(([number, issue]) => [number, issue.number])),
  }, null, 2));
  if (failures.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
