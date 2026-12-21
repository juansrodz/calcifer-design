import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  customPropertyNamesOf,
  findUnknownCustomProperties,
  tokens,
  tokensToCss,
} from '@calcifer-design/tokens';
import { rspack } from '@rsbuild/core';
import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json';

const distRoot = path.resolve(import.meta.dirname, '../../dist');
const componentsSource = path.resolve(import.meta.dirname, '../../src/components');

// R7: every class name the build emits starts with `ui<version>-` (`rslib.config.ts` derives it
// from the same `package.json`), so two ui versions on one page never share a class.
const classPrefix = `ui${packageJson.version.replaceAll('.', '-')}-`;

/**
 * Bundles one shipped module as a consumer's bundler would in `mode` (Rspack, which defines
 * `process.env.NODE_ENV` from the mode and minifies a production build), with every import but
 * the module itself left external, and returns the bundle's code.
 */
async function bundleAsAConsumer(
  entry: string,
  mode: 'development' | 'production',
): Promise<string> {
  const outputDirectory = await mkdtemp(path.join(tmpdir(), 'ui-dist-bundle-'));
  try {
    const compiler = rspack({
      mode,
      entry,
      devtool: false,
      target: 'web',
      externalsType: 'module',
      externals: [
        ({ request }, callback) => (request === entry ? callback() : callback(undefined, request)),
      ],
      output: { path: outputDirectory, filename: 'bundle.js', library: { type: 'module' } },
    });
    await new Promise<void>((settle, fail) => {
      compiler.run((error, stats) => {
        compiler.close(() => undefined);
        if (error) {
          fail(error);
        } else if (stats?.hasErrors()) {
          fail(new Error(stats.toString('errors-only')));
        } else {
          settle();
        }
      });
    });
    return await readFile(path.join(outputDirectory, 'bundle.js'), 'utf8');
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
}

async function collectCssFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectCssFiles(entryPath)));
    } else if (entry.name.endsWith('.css')) {
      files.push(entryPath);
    }
  }
  return files;
}

// Custom properties the package reads but never declares, on purpose. Base UI sets the first set
// on the elements it positions or animates (the positioner's anchor and available box, the toast
// stack's index and offset, the tab list's active-tab box, the drawer's swipe progress and release
// strength, and the on-screen keyboard's height on the drawer's viewport); the second set are the
// ones a component's own code writes into an inline `style` (the DataGrid's from its resize
// observer), so no stylesheet declares them.
const BASE_UI_RUNTIME_PROPERTIES = [
  '--anchor-width',
  '--available-width',
  '--available-height',
  '--transform-origin',
  '--toast-index',
  '--toast-offset-y',
  '--active-tab-left',
  '--active-tab-width',
  '--drawer-swipe-progress',
  '--drawer-swipe-strength',
  '--drawer-keyboard-inset',
] as const;

const UI_INLINE_PROPERTIES = [
  '--tree-level',
  '--text-area-rows',
  '--card-list-min-column',
  '--data-grid-view-inline-size',
] as const;

// Set by a consumer on the component's root or an ancestor, never declared by the library (L2-5, L2-17, L2-20).
const UI_CONSUMER_HOOK_PROPERTIES = [
  '--button-fill',
  '--button-fill-hover',
  '--button-label-color',
  '--button-label-color-hover',
  '--button-shadow',
  '--icon-button-shadow',
  '--segmented-pressed-shadow',
  '--dialog-heading-size',
  '--dialog-heading-tracking',
  '--dialog-heading-leading',
  '--sheet-handle-width',
  '--sheet-handle-height',
  '--sheet-padding-block-start',
  '--sheet-padding-inline',
  '--sheet-handle-gap',
  '--drawer-padding-inline',
  '--skeleton-radius',
  '--avatar-size',
  '--avatar-font-size',
  '--collapsible-heading-size',
  '--collapsible-trigger-padding-block',
  '--collapsible-trigger-padding-inline',
  '--empty-state-heading-size',
  '--switch-track-unchecked-background',
  '--switch-track-unchecked-border-color',
  '--switch-track-checked-background',
  '--switch-track-checked-border-color',
  '--switch-thumb-background',
  '--toggle-chip-pressed-ring',
  '--toggle-chip-font-size',
  '--progress-bar-track-size',
  '--toast-edge-info',
  '--toast-edge-success',
  '--toast-edge-warning',
  '--toast-edge-danger',
] as const;

/** Every component source a consumer gets: `.tsx` under `src/components`, minus tests and stories. */
async function collectComponentSources(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { recursive: true });
  return entries
    .filter((entry) => entry.endsWith('.tsx') && !/\.(test|stories)\.tsx$/.test(entry))
    .map((entry) => path.join(directory, entry));
}

describe('@calcifer-design/ui dist', () => {
  it('exports the components from dist/index.js', async () => {
    const uiModule = (await import(path.join(distRoot, 'index.js'))) as Record<string, unknown>;
    for (const exportName of [
      'Button',
      'Card',
      'Tag',
      'NavMenu',
      'DataTable',
      'PageHeading',
      'Spinner',
      'Skeleton',
      'IconButton',
      'LinkIconButton',
      'Alert',
      'Avatar',
      'avatarColorIndex',
      'ErrorBoundary',
      'Popover',
      'Dialog',
      'Menu',
      'Tooltip',
      'TooltipProvider',
      'ToastRegion',
      'createToastManager',
      'Field',
      'TextInput',
      'Select',
      'Checkbox',
      'RadioGroup',
      'Switch',
      'ViewField',
      'Descriptions',
      'PageShell',
      'Segmented',
      'Breadcrumb',
      'Toolbar',
      'ToolbarButton',
      'ToolbarGroup',
      'ToolbarSeparator',
      'Steps',
      'TextArea',
      'TimePicker',
      'Form',
      'DatePicker',
      'Upload',
      'Tree',
      'TreeSelect',
      'FilterBar',
      'CardList',
      'Timeline',
      'DataGrid',
      'createDataGridColumnHelper',
      'dataGridSearchPattern',
      'createBrowserGridStorage',
      'ThemeScope',
      'usePortalContainer',
      'SearchField',
      'Collapsible',
      'TabBar',
      'EmptyState',
      'AvatarGroup',
      'ChoiceCard',
      'ToggleChip',
      'ToggleChipGroup',
      'ProgressBar',
    ]) {
      expect(typeof uiModule[exportName], exportName).toBe('function');
    }
  });

  // The built helper is the grid's own matcher: `?` stands for one character and the term
  // matches anywhere in the text, so a server can match exactly as client mode does.
  it('exports the DataGrid search pattern from dist/index.js', async () => {
    const uiModule = (await import(path.join(distRoot, 'index.js'))) as {
      dataGridSearchPattern?: (term: string) => RegExp | null;
    };
    expect(uiModule.dataGridSearchPattern?.('ab?d')?.test('xabcdx')).toBe(true);
  });

  // `AVATAR_COLOR_COUNT` is a number, so the function list above cannot hold it. Six is the count
  // the theme's `avatarFill1` to `avatarFill6` roles define, and `avatarColorIndex` is modulo it.
  it('exports the avatar colour count from dist/index.js', async () => {
    const uiModule = (await import(path.join(distRoot, 'index.js'))) as Record<string, unknown>;
    expect(uiModule['AVATAR_COLOR_COUNT']).toBe(6);
  });

  // L2-11: `TabBar` warns about its item count behind `process.env.NODE_ENV !== 'production'`,
  // written as that literal expression because it is the one form a consumer's bundler replaces
  // at build time. Rslib must leave it alone: a build that resolved it here would bake the
  // library's own mode into every consumer's bar.
  it('leaves TabBar’s `process.env.NODE_ENV` for the consumer’s bundler', async () => {
    const tabBar = await readFile(path.join(distRoot, 'components/TabBar/TabBar.js'), 'utf8');
    expect(tabBar).toContain('process.env.NODE_ENV');
  });

  // The other half of that contract: a consumer's production build drops each development warning
  // outright, message and all. Each shipped module is bundled on its own, every import external,
  // as a consumer's bundler would in `production` and `development` mode. The development build is
  // the control: it keeps the message, so a missing match below is the guard at work, not a
  // misspelt message. A warning left unguarded keeps its message in production too.
  it.each([
    ['Dialog', 'a number with no unit'],
    ['TabBar', 'expected two to five items'],
    ['DatePicker', 'Intl.DateTimeFormat refused formatOptions'],
  ])('drops %s’s development warning from a production build', async (component, message) => {
    const entry = path.join(distRoot, `components/${component}/${component}.js`);
    expect(await bundleAsAConsumer(entry, 'development')).toContain(message);
    const production = await bundleAsAConsumer(entry, 'production');
    // Still the component, not an empty bundle that would hold no message either.
    expect(production).toMatch(new RegExp(`export\\s*\\{[^}]*\\b${component}\\b`));
    expect(production).not.toContain(message);
  });

  it('emits per-component stylesheets with the hashed class-name pattern', async () => {
    const cssFiles = await collectCssFiles(path.join(distRoot, 'components'));
    expect(cssFiles.length).toBeGreaterThan(5);
    const buttonCss = cssFiles.find((file) => file.includes(`${path.sep}Button${path.sep}`));
    expect(buttonCss).toBeDefined();
    const css = await readFile(buttonCss ?? '', 'utf8');
    expect(css).toMatch(new RegExp(`\\.${classPrefix}[a-zA-Z][a-zA-Z0-9]*-[A-Za-z0-9_-]{5}\\b`));
    // The list-row variant (O-21) survives the build, whatever quotes the minifier keeps.
    expect(css).toMatch(/\[data-variant=['"]?row['"]?\]/);
    // The pending state (O-22) survives it too.
    expect(css).toMatch(/\[data-pending\]/);
  });

  // R7: the class selectors are read from rule preludes only (the text before each `{` that does
  // not start with `@`), so `@media` and `@keyframes` preludes and declaration values such as
  // `scale(0.96)` are never scanned. The count guard keeps an empty scan from passing.
  it('prefixes every class selector in every module stylesheet with the package version', async () => {
    const moduleCssFiles = (await collectCssFiles(distRoot)).filter((file) =>
      file.endsWith('_module.css'),
    );
    expect(moduleCssFiles.length).toBeGreaterThan(5);
    const classSelectors: string[] = [];
    const unprefixed: string[] = [];
    for (const file of moduleCssFiles) {
      const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
      for (const match of css.matchAll(/([^{}]*)\{/g)) {
        const prelude = (match[1] ?? '').slice((match[1] ?? '').lastIndexOf(';') + 1).trim();
        if (prelude.startsWith('@')) continue;
        for (const selector of prelude.matchAll(/\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)) {
          const className = selector[1] ?? '';
          classSelectors.push(className);
          if (!className.startsWith(classPrefix)) {
            unprefixed.push(`${path.relative(distRoot, file)}: .${className}`);
          }
        }
      }
    }
    expect(classSelectors.length).toBeGreaterThan(100);
    expect(unprefixed).toEqual([]);
  });

  // The scan above skips `@` preludes, so the class selectors inside an `@scope (…) to (…)`
  // prelude are checked here: the CSS Modules build once left `:local(.root)` in one unhashed.
  it('hashes the classes in every @scope prelude and leaves no :local or :global behind', async () => {
    const moduleCssFiles = (await collectCssFiles(distRoot)).filter((file) =>
      file.endsWith('_module.css'),
    );
    const scopePreludes: { file: string; prelude: string }[] = [];
    const leftovers: string[] = [];
    for (const file of moduleCssFiles) {
      const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
      if (/:(local|global)\(/.test(css)) {
        leftovers.push(path.relative(distRoot, file));
      }
      for (const match of css.matchAll(/@scope([^{]*)\{/g)) {
        scopePreludes.push({
          file: path.relative(distRoot, file),
          prelude: (match[1] ?? '').trim(),
        });
      }
    }
    expect(leftovers).toEqual([]);
    // ThemeScope's mode-change rule is the one `@scope` today; the guard keeps an empty scan out.
    expect(scopePreludes.length).toBeGreaterThan(0);
    const unprefixed = scopePreludes.filter(({ prelude }) =>
      [...prelude.matchAll(/\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)].some(
        (selector) => !(selector[1] ?? '').startsWith(classPrefix),
      ),
    );
    expect(unprefixed).toEqual([]);
  });

  // Stories, tests, the sample data they share and the swipe helper the stories drive are for this
  // repository, not for consumers.
  it('ships no story, test or fixture modules', async () => {
    const entries = await readdir(distRoot, { recursive: true });
    const devOnly = entries.filter((entry) =>
      /(\.stories|\.test|(^|\/)fixtures|(^|\/)swipeGesture)\./.test(entry),
    );
    expect(devOnly).toEqual([]);
  });

  it('ships base.css and the declarations', async () => {
    expect((await stat(path.join(distRoot, 'styles/base.css'))).isFile()).toBe(true);
    const declarations = await readFile(path.join(distRoot, 'index.d.ts'), 'utf8');
    expect(declarations).toContain('Button');
  });

  // Release 3's layout type is a type export only: `initialColumnLayout` and
  // `onColumnLayoutChange` take it, so an app that keeps a layout can name it. Nothing new ships
  // at runtime with it, which the function list above holds.
  it('declares the DataGrid column layout type among the DataGrid types', async () => {
    const declarations = await readFile(path.join(distRoot, 'index.d.ts'), 'utf8');
    const typeExports = declarations.match(
      /export type \{([^}]*)\} from '\.\/components\/DataGrid\/types\.js';/,
    );
    expect(typeExports?.[1]?.split(',').map((name) => name.trim())).toContain(
      'DataGridColumnLayout',
    );
  });

  // The storage, snapshot, menu and export types are type exports only: an app that builds its
  // own storage adapter or menu items names them, and `MenuGroup` goes with `Menu`.
  it('declares the DataGrid saving types and the Menu group type', async () => {
    const declarations = await readFile(path.join(distRoot, 'index.d.ts'), 'utf8');
    const gridTypeExports = declarations.match(
      /export type \{([^}]*)\} from '\.\/components\/DataGrid\/types\.js';/,
    );
    expect(gridTypeExports?.[1]?.split(',').map((name) => name.trim())).toEqual(
      expect.arrayContaining([
        'DataGridStorage',
        'DataGridSettings',
        'DataGridSavedFilter',
        'DataGridSavedLayout',
        'DataGridSnapshot',
        'DataGridMenuItem',
        'DataGridExportRequest',
      ]),
    );
    const menuTypeExports = declarations.match(
      /export type \{([^}]*)\} from '\.\/components\/Menu\/Menu\.js';/,
    );
    expect(menuTypeExports?.[1]?.split(',').map((name) => name.trim())).toContain('MenuGroup');
    const storageTypeExports = declarations.match(
      /export type \{([^}]*)\} from '\.\/components\/DataGrid\/browserGridStorage\.js';/,
    );
    expect(storageTypeExports?.[1]?.split(',').map((name) => name.trim())).toContain(
      'BrowserGridStorageOptions',
    );
  });

  // The dragging props are optional, so an app that sets none compiles as before; each label they
  // add ships with an English default and is in the label type.
  it('declares the DataGrid dragging props and ships the labels they add', async () => {
    const gridTypes = await readFile(path.join(distRoot, 'components/DataGrid/types.d.ts'), 'utf8');
    for (const prop of ['onRowDrop', 'canDropOnRow', 'onFilesDrop']) {
      expect(gridTypes, prop).toMatch(new RegExp(`\\b${prop}\\?:`));
    }
    const labelTypes = await readFile(
      path.join(distRoot, 'components/DataGrid/labels.d.ts'),
      'utf8',
    );
    const labelsModule = (await import(path.join(distRoot, 'components/DataGrid/labels.js'))) as {
      defaultDataGridLabels: Record<string, unknown>;
    };
    for (const key of [
      'moveRowsColumn',
      'moveRow',
      'moveRowInstructions',
      'draggedRows',
      'draggedCount',
      'rowsPickedUp',
      'rowDropTarget',
      'rowNoDropTarget',
      'rowsDropped',
      'rowMoveCancelled',
      'dropFiles',
    ]) {
      expect(labelTypes, key).toMatch(new RegExp(`\\b${key}:`));
      expect(labelsModule.defaultDataGridLabels[key], key).toBeDefined();
    }
  });

  // The grip column's size and the room it takes at the start are set by the stylesheet itself, so
  // the allow-list of inline properties above needs nothing for them.
  it('declares the grip column’s custom properties in the DataGrid stylesheet', async () => {
    const css = await readFile(
      path.join(distRoot, 'components/DataGrid/DataGrid_module.css'),
      'utf8',
    );
    for (const property of ['--data-grid-drag-size', '--data-grid-drag-room']) {
      expect(css, property).toMatch(new RegExp(`${property}\\s*:`));
    }
  });

  // 0.2.0 shipped `dist/styles/base.css` with 122 bytes of the source dangling after its last
  // brace: the bundleless compile and `output.copy` both wrote the file, and the shorter write
  // did not truncate the longer one. Browsers skipped the garbage; Vite's minifier refused it and
  // every consumer's production build failed. The copy is now the only writer, so the shipped
  // file is the source, byte for byte.
  it('ships base.css byte for byte from src/styles', async () => {
    const shipped = await readFile(path.join(distRoot, 'styles/base.css'), 'utf8');
    const source = await readFile(path.resolve(distRoot, '../src/styles/base.css'), 'utf8');
    expect(shipped).toBe(source);
  });

  it('emits stylesheets that are structurally whole', async () => {
    const cssFiles = await collectCssFiles(distRoot);
    expect(cssFiles.length).toBeGreaterThan(5);
    for (const file of cssFiles) {
      const css = await readFile(file, 'utf8');
      const opens = css.split('{').length - 1;
      const closes = css.split('}').length - 1;
      expect(opens, `${path.relative(distRoot, file)} has unbalanced braces`).toBe(closes);
      expect(css.trimEnd().endsWith('}'), `${path.relative(distRoot, file)} ends mid-rule`).toBe(
        true,
      );
    }
  });

  it('emits each shared stylesheet once, as its own dist entry', async () => {
    for (const name of ['a11y', 'popup', 'field', 'pair']) {
      expect((await stat(path.join(distRoot, `styles/${name}.module.js`))).isFile()).toBe(true);
      expect((await stat(path.join(distRoot, `styles/${name}_module.css`))).isFile()).toBe(true);
    }
    // One copy of the rule in the whole package: the reason the shared class is imported from
    // TSX rather than `composes`-d, which would inline it into every consuming stylesheet.
    const popupCss = await readFile(path.join(distRoot, 'styles/popup_module.css'), 'utf8');
    expect(popupCss).toMatch(new RegExp(`\\.${classPrefix}surface-[A-Za-z0-9_-]{5}\\b`));
    const fieldCss = await readFile(path.join(distRoot, 'styles/field_module.css'), 'utf8');
    expect(fieldCss).toMatch(new RegExp(`\\.${classPrefix}control-[A-Za-z0-9_-]{5}\\b`));
    const componentCss = await collectCssFiles(path.join(distRoot, 'components'));
    for (const file of componentCss) {
      const css = await readFile(file, 'utf8');
      expect(css, file).not.toContain('clip-path: inset(50%)');
    }
    // One copy of the control surface in the whole package, and it is the shared stylesheet's:
    // `TextInput`'s input, `Select`'s trigger, `Checkbox`'s box and `RadioGroup`'s dot all wear
    // an emitted rule from `field.module.css` rather than restating the input surface in their
    // own. Ruling R1 had to scope this to `components/Select` while the box and the dot each
    // declared the colour themselves; the shared `.controlBox` is what makes the whole-package
    // claim true, so the loop is back over every component stylesheet.
    for (const file of componentCss) {
      const css = await readFile(file, 'utf8');
      expect(css, file).not.toContain('var(--color-surface-input)');
    }
  });

  // Contract §2.1, L1-12: a portal without `container` goes to `<body>` and leaves the theme scope.
  // The scan reads the source, where the element is still `<X.Portal …>`; it must find the nine
  // sites L1 wired, so an empty scan (a moved folder, a broken pattern) cannot pass.
  it('passes the scope’s portal container to every Portal', async () => {
    const portalPattern = /<([A-Za-z]+)\.Portal\b([^>]*)>/g;
    const sites: string[] = [];
    for (const file of await collectComponentSources(componentsSource)) {
      const source = await readFile(file, 'utf8');
      for (const match of source.matchAll(portalPattern)) {
        const site = `${path.relative(componentsSource, file)}: ${match[0]}`;
        sites.push(site);
        expect(match[2], site).toContain('container={container}');
      }
    }
    expect(sites.length).toBeGreaterThanOrEqual(9);
  });

  // R5: a dialog, a sheet and the toast stack size from percentages, never a viewport unit, so an
  // embedded scope's overlays are meant to follow its box rather than the window. A dialog or
  // sheet resolves against the grid area of its fixed `.viewport`; the toast width,
  // `calc(100% - …)`, against the fixed stack's containing block. The scan is per file:
  // `popup_module.css` carries the surfaces, `Dialog_module.css` the viewport they sit in,
  // `ToastRegion_module.css` the stack. The unit pattern covers the dynamic, small and large
  // variants, the logical axes, `vmin` and `vmax`; the two positive guards keep the scan from
  // passing vacuously if a rule moves out of its file.
  it('sizes dialogs, sheets and toasts without a viewport unit', async () => {
    const files = [
      'styles/popup_module.css',
      'components/Dialog/Dialog_module.css',
      'components/ToastRegion/ToastRegion_module.css',
    ];
    const css: Record<string, string> = {};
    for (const file of files) {
      css[file] = await readFile(path.join(distRoot, file), 'utf8');
      expect(css[file], file).not.toMatch(/\d(?:[sld]?v(?:h|w|i|b)|vmin|vmax)\b/);
    }
    expect(css['styles/popup_module.css']).toContain('max-height: 85%');
    expect(css['components/ToastRegion/ToastRegion_module.css']).toContain('calc(100% -');
  });

  // A `var(--name)` the package never declares resolves to nothing at runtime and fails silently
  // (`--radius-contorl` would). `defined` is every name the tokens' generated sheet declares, every
  // name any shipped stylesheet declares, and the three lists above. The guard keeps an empty scan
  // (a moved dist folder) from passing.
  async function readDistCss(): Promise<{ allDistCss: string; defined: Set<string> }> {
    const cssFiles = await collectCssFiles(distRoot);
    expect(cssFiles.length).toBeGreaterThan(5);
    const allDistCss = (await Promise.all(cssFiles.map((file) => readFile(file, 'utf8')))).join(
      '\n',
    );
    const defined = new Set<string>([
      ...customPropertyNamesOf(tokensToCss(tokens)),
      ...customPropertyNamesOf(allDistCss),
      ...BASE_UI_RUNTIME_PROPERTIES,
      ...UI_INLINE_PROPERTIES,
      ...UI_CONSUMER_HOOK_PROPERTIES,
    ]);
    return { allDistCss, defined };
  }

  it('reads no custom property that the package never declares', async () => {
    const { allDistCss, defined } = await readDistCss();
    expect(allDistCss).toContain('var(--');
    expect(findUnknownCustomProperties(allDistCss, defined)).toEqual([]);
  });

  // The hooks are allowed by name, not by pattern: a misspelt one (`--avatar-sise`) is still an
  // unknown read, so the allow-list cannot hide the typo it exists to catch.
  // Each listed hook must also be read somewhere in the shipped CSS: an entry no stylesheet reads
  // any more (a renamed or removed hook) would otherwise stay on the allow-list unnoticed.
  it('allows each consumer hook by name and still catches a misspelt one', async () => {
    const { allDistCss, defined } = await readDistCss();
    for (const hook of UI_CONSUMER_HOOK_PROPERTIES) {
      expect(allDistCss, `${hook} is read by no shipped stylesheet`).toMatch(
        new RegExp(`var\\(\\s*${hook}\\s*[,)]`),
      );
    }
    expect(
      findUnknownCustomProperties('.probe { inline-size: var(--avatar-sise); }', defined),
    ).toEqual(['--avatar-sise']);
  });

  // L1-13: one brand symbol per page, and it is the tokens package's; a second `Symbol(` here would
  // make every theme fail the check.
  it('reads the theme brand from the tokens package and mints no symbol of its own', async () => {
    const themeScope = await readFile(
      path.join(distRoot, 'components/ThemeScope/ThemeScope.js'),
      'utf8',
    );
    expect(themeScope).toContain('from "@calcifer-design/tokens"');
    expect(themeScope).not.toContain('Symbol(');
  });
});
