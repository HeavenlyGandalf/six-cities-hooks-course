import {resolve} from 'node:path';
import {transformSync, types, type PluginObj} from '@babel/core';
import {build, createServer, type ViteDevServer} from 'vite';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';

// Проверяем результат настоящего client pipeline, а не SSR-преобразования Vitest.
// Структура AST связывает импорт runtime с вызовом внутри нужного компонента.
function getCacheSizes(code: string, componentName: string): number[] {
  const allocators = new Set<string>();
  const sizes: number[] = [];
  transformSync(code, {
    configFile: false,
    babelrc: false,
    plugins: [(): PluginObj => ({
      visitor: {
        Program(program) {
          const runtimes = new Set<string>();
          program.traverse({
            ImportDeclaration(path) {
              if (!path.node.source.value.includes('compiler-runtime')) {
                return;
              }
              for (const specifier of path.node.specifiers) {
                if (types.isImportSpecifier(specifier) && types.isIdentifier(specifier.imported, {name: 'c'})) {
                  allocators.add(specifier.local.name);
                } else if (types.isImportDefaultSpecifier(specifier)) {
                  runtimes.add(specifier.local.name);
                }
              }
            },
          });
          // Vite может переписать named import CommonJS runtime в default import + member.
          program.traverse({
            VariableDeclarator(path) {
              const {id, init} = path.node;
              if (types.isIdentifier(id) && types.isMemberExpression(init)
                && types.isIdentifier(init.object) && runtimes.has(init.object.name)
                && (types.isStringLiteral(init.property, {value: 'c'})
                  || types.isIdentifier(init.property, {name: 'c'}))) {
                allocators.add(id.name);
              }
            },
          });
          program.traverse({
            CallExpression(path) {
              const owner = path.getFunctionParent();
              const {callee, arguments: args} = path.node;
              if (owner && types.isFunctionDeclaration(owner.node)
                && owner.node.id?.name === componentName
                && types.isIdentifier(callee) && allocators.has(callee.name)
                && types.isNumericLiteral(args[0])) {
                sizes.push(args[0].value);
              }
            },
          });
        },
      },
    })],
  });
  return sizes;
}

describe('React Compiler in the Vite client pipeline', () => {
  let server: ViteDevServer | undefined;

  beforeAll(async () => {
    server = await createServer({
      configFile: resolve('vite.config.ts'),
      server: {middlewareMode: true, hmr: false, ws: false, watch: null},
      optimizeDeps: {noDiscovery: true, include: []},
    });
  });

  afterAll(async () => {
    await server?.close();
  });

  it.each([
    ['offer-card', 'OfferCard'],
    ['offers-list', 'OffersList'],
  ])('allocates a memoization cache for %s', async (filename, componentName) => {
    const result = await server?.transformRequest(`/src/components/${filename}/${filename}.tsx`);
    expect(result).toBeDefined();
    const sizes = getCacheSizes(result?.code ?? '', componentName);
    expect(sizes).toHaveLength(1);
    expect(sizes[0]).toBeGreaterThan(0);
  });

  it('compiles both catalog components in the production build', async () => {
    const components = new Map([
      [resolve('src/components/offer-card/offer-card.tsx'), 'OfferCard'],
      [resolve('src/components/offers-list/offers-list.tsx'), 'OffersList'],
    ]);
    const caches = new Map<string, number[]>();
    await build({
      configFile: resolve('vite.config.ts'),
      build: {write: false, minify: false},
      plugins: [{
        name: 'observe-compiled-catalog',
        enforce: 'post',
        transform(code, id) {
          const componentName = components.get(id);
          if (componentName) {
            caches.set(componentName, getCacheSizes(code, componentName));
          }
        },
      }],
    });
    for (const componentName of components.values()) {
      expect(caches.get(componentName), componentName).toHaveLength(1);
      expect(caches.get(componentName)?.[0], componentName).toBeGreaterThan(0);
    }
  }, 30_000);
});
