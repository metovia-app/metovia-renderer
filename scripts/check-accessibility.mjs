import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
const require = createRequire(import.meta.url);

export async function checkAccessibility(page, file, name) {
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'],
      },
    });
    // Do not collect HTML, input values, cookies or session URLs.
    return {
      violations: r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        targets: v.nodes.map((n) => n.target),
      })),
      passedRules: r.passes.length,
      incomplete: r.incomplete.map((v) => ({
        id: v.id,
        nodes: v.nodes.length,
      })),
    };
  });
  const previous = await readFile(file, 'utf8').then(JSON.parse, () => []);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    JSON.stringify([...previous, { name, ...result }], null, 2),
  );
  assert.deepEqual(
    result.violations,
    [],
    `Accessibility ${name}: ${JSON.stringify(result.violations)}`,
  );
  return result;
}
