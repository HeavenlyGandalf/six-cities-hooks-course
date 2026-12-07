// Запуск из корня проекта: node docs/perf/2026-12-07/compiler-diagnostics.mjs
// Отдельный Babel-проход для диагностики; клиентский Vite-проход проверяет integration test.
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {transformSync} from '@babel/core';
import compiler from 'babel-plugin-react-compiler';

function files(directory) {
  return readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}
const events = [];
const inputs = files('src').filter((path) => /\.tsx?$/.test(path)
  && !/\.test\./.test(path) && !path.startsWith('src/mocks/')
  && !path.endsWith('setup-tests.ts') && !path.endsWith('.d.ts'));
for (const filename of inputs) {
  transformSync(readFileSync(filename, 'utf8'), {
    filename, configFile: false, babelrc: false, ast: false, code: false,
    parserOpts: {plugins: ['typescript', 'jsx']},
    plugins: [[compiler, {logger: {logEvent(file, event) {
      if (event.kind === 'Timing') { return; }
      events.push({file: relative(process.cwd(), file), ...event});
    }}}]],
  });
}
const counts = {};
for (const event of events) { counts[event.kind] = (counts[event.kind] ?? 0) + 1; }
writeFileSync('docs/perf/2026-12-07/compiler-diagnostics.json',
  JSON.stringify({method: 'Babel React Compiler 1.0.0 logger; default options', inputs, counts, events}) + '\n');
console.log(counts);
