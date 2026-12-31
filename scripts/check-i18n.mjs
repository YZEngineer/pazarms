// Fails when an Arabic interface text has no Turkish, or is not passed through t().
import { globSync, readFileSync } from 'node:fs';
import { root } from './env.mjs';

const AR = /[\u0600-\u06ff]/, keys = new Set([...readFileSync(root + '/packages/shared/tr.ts', 'utf8').matchAll(/'([^'\n]+)':/g)].map(m => m[1])), bad = [];
const files = globSync(['apps/{shop,owner,admin}/{app,components,lib}/**/*.{ts,tsx}', 'packages/shared/*.{ts,tsx}'], { cwd: root }).filter(f => !f.endsWith('tr.ts'));
for (const f of files) {
  const s = readFileSync(`${root}/${f}`, 'utf8');
  for (const [, text] of s.matchAll(/'([^'\n]*[\u0600-\u06ff][^'\n]*)'/g)) if (!keys.has(text)) bad.push(`${f}: no Turkish for "${text}"`);
  for (const line of s.replace(/'[^'\n]*'/g, '').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').split('\n')) if (AR.test(line)) bad.push(`${f}: untranslated text: ${line.trim().slice(0, 120)}`);
}
console.log(bad.join('\n') || `All interface texts have Turkish (${keys.size} texts, ${files.length} files).`);
process.exit(bad.length ? 1 : 0);
