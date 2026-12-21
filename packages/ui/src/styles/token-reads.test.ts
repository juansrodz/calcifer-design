import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The component CSS reads the type tokens (`--font-display`, `--font-body`, `--font-sans` and the
// weight, stretch and transform tokens) instead of naming a face, a weight or a case, and the
// purpose radii and control sizes (`--radius-control`, `--size-control` and their siblings) instead
// of a scale step or a literal, so a theme restyles type and shape without touching library DOM.
// Shadows read the surface roles (`--shadow-soft`, `--shadow-raised`, `--shadow-dialog` and their
// siblings) instead of the elevation scale, and the chosen state, the navigation and the segmented
// track read the selected, nav and segmented colours instead of the accent and the neutrals.
// Each row below pins the declarations a rule gained (`contains`) and the literals it lost
// (`lacks`). A row with no `rule` asserts on the whole file; with a `rule` it asserts on the rule's
// body only, the regex's first capture group, and a rule that matches nothing fails the row rather
// than skipping it.
interface Expectation {
  file: string;
  rule?: RegExp;
  // A RegExp where the layout of a declaration is Prettier's to choose (a wrapped value).
  contains: readonly (string | RegExp)[];
  lacks: readonly (string | RegExp)[];
}

// Read as plain text via the filesystem for the reason `base.test.ts` records.
const sourceRoot = join(import.meta.dirname, '..');

// Any `font-weight` that is not a `var(...)` read: a number, a keyword (`bold`, `bolder`, `inherit`).
// The lookahead sits right after the colon so `\s*` cannot backtrack to zero and let
// `font-weight: var(--x)` through as if the space were the value.
const anyWeightLiteral = /font-weight:(?!\s*var\()/;

// The display role on a library heading is these four (plan ruling L1-1). Each reader keeps its own
// letter-spacing and line-height; PageHeading's size variants read `--tracking-display` and
// `--leading-display` themselves.
const displayRole = [
  'font-family: var(--font-display);',
  'font-weight: var(--font-weight-display);',
  'font-stretch: var(--font-stretch-display);',
  'text-transform: var(--text-transform-display);',
] as const;

const bodyRole = [
  'font-family: var(--font-body);',
  'font-weight: var(--font-weight-body);',
] as const;

const sansFamily = 'font-family: var(--font-sans);';

// Any `border` shorthand declaration: the property name is not preceded by a hyphen, so the longhands
// and `border-radius` do not match.
const noBorderShorthand = /(?:^|\s)border\s*:/;

// Any declaration that sizes a rule on the block axis or pads it there: a height, a block size, a
// block padding or margin in any longhand, a line height. `Select`'s trigger keeps `.control`'s
// floor and padding with a start icon only while the trigger and the icon's row declare none.
const blockSizing =
  /(?:^|\s)(?:(?:min-|max-)?height|(?:min-|max-)?block-size|padding(?:-block(?:-start|-end)?|-top|-bottom)?|margin(?:-block(?:-start|-end)?|-top|-bottom)?|line-height)\s*:/;

// A physical side, which would not mirror in a right-to-left page: `left`, `right`, a left or right
// margin or padding, or a left or right `text-align`.
const physicalSide =
  /(?:^|\s)(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:|text-align:\s*(?:left|right)/;

// The band `AvatarGroup` draws around each avatar and around its overflow chip: the one value both
// rules are pinned to, so a ring on one and not the other cannot pass.
const avatarGroupRing = '0 0 0 var(--border-width-emphasis) var(--color-avatar-ring)';

// The consumer-content rules in a component's forced-colours block carry `!important`, so a
// consumer's inline colour cannot beat the system colours, as the browser's own recolouring beats
// it outside an opt-out. The declaration lives in that block only: this row reads what precedes the
// block and requires it free of `!important`.
function importantOnlyInForcedBlock(file: string): Expectation {
  return {
    file,
    rule: /^([\s\S]*?)^@media \(forced-colors: active\) \{/m,
    contains: [],
    lacks: [/!important;/],
  };
}

// The consumer-content rules in a forced-colours block (a chosen or pressed control's content takes
// its ink) set colours only. A `Spinner` among that content has its head and track painted in one
// ink, so the track's dotted style is the only cue left; a border shorthand or border style in the
// rule, on any side and in any spelling (`border-top-style`, `border-block-style`, `border-top:`),
// would reset it.
const optionalBorderSide = '(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?';
const consumerContentKeepsStyles = [
  new RegExp(`border${optionalBorderSide}-style`),
  new RegExp(`(?:^|\\s)border${optionalBorderSide}\\s*:`),
] as const;

// A declaration written on one line, matched however Prettier wraps it: any whitespace, a line
// break included, may follow an opening bracket or a comma, or come before a closing bracket. The
// leading space of the text becomes any one whitespace character, as the plain entries' leading
// space keeps a longer property name from matching.
function wrappedDeclaration(declaration: string): RegExp {
  const escaped = declaration.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    escaped
      .replace(/^ /, '\\s')
      .replaceAll('\\(', '\\(\\s*')
      .replaceAll(', ', ',\\s*')
      .replaceAll('\\)', '\\s*\\)'),
  );
}

const expectations: ReadonlyArray<Expectation> = [
  // Whole-file rows: every weight in these files is a token now.
  {
    file: 'components/Button/Button.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-button);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    contains: [
      sansFamily,
      'font-weight: var(--font-weight-label);',
      'font-weight: var(--font-weight-button);',
    ],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Tabs/Tabs.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Avatar/Avatar.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    contains: [
      sansFamily,
      'font-weight: var(--font-weight-nav);',
      'font-weight: var(--font-weight-nav-selected);',
    ],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    contains: [...displayRole, ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Popover/Popover.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);', ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Alert/Alert.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);', ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);', ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/PageHeading/PageHeading.module.css',
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Card/Card.module.css',
    contains: [...displayRole, ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Descriptions/Descriptions.module.css',
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'styles/field.module.css',
    contains: [sansFamily, 'font-weight: var(--font-weight-label);', ...bodyRole],
    lacks: [anyWeightLiteral],
  },

  // Rule-scoped rows for the three files that keep weight literals this plan leaves alone (a
  // whole-file regex could not say which literal went), and for `NavMenu`'s `.link`, whose family
  // and weight are pinned to the rule that reads them.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^\.month \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-label);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/DataTable/DataTable.module.css',
    rule: /^\.caption \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.link \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-nav);'],
    lacks: [anyWeightLiteral],
  },

  // The display readers: a library heading.
  {
    file: 'components/PageHeading/PageHeading.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    // R22: this heading had no weight of its own and read the browser's bold, 700. It now reads
    // the display weight, 600.
    file: 'components/Card/Card.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },
  {
    // R22, as for `Card`.
    file: 'components/Descriptions/Descriptions.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: displayRole,
    lacks: [anyWeightLiteral],
  },

  // The body readers: prose and values.
  {
    file: 'styles/field.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.control \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Card/Card.module.css',
    rule: /^\.body \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Alert/Alert.module.css',
    rule: /^\.body \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Popover/Popover.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='tooltip'\] \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/CardList/CardList.module.css',
    rule: /^\.empty \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/DataTable/DataTable.module.css',
    rule: /^\.table \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.cell \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Timeline/Timeline.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },
  {
    file: 'styles/pair.module.css',
    rule: /^\.value \{([^}]*)\}/m,
    contains: bodyRole,
    lacks: [anyWeightLiteral],
  },

  // The sans readers: a control or a label inside a body region keeps the label face.
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-button);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-label);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-pressed\] \{([^}]*)\}/m,
    contains: ['font-weight: var(--font-weight-button);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Tabs/Tabs.module.css',
    rule: /^\.tab \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Tag/Tag.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  {
    file: 'components/Avatar/Avatar.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.link\[aria-current='page'\] \{([^}]*)\}/m,
    contains: ['font-weight: var(--font-weight-nav-selected);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.label,\n\.legend \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-label);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.optionLabel \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  {
    file: 'components/Alert/Alert.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Popover/Popover.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [sansFamily, 'font-weight: var(--font-weight-heading);'],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^\.action \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.option \{([^}]*)\}/m,
    contains: [sansFamily],
    lacks: [],
  },
  // `Select`'s start icon: the slot and the value share `.lead`, a row at the affix gap that takes
  // the room the chevron leaves. Neither it nor the trigger sizes the block axis, so the trigger
  // keeps `.control`'s floor and padding, and neither names a physical side, so the row mirrors in
  // a right-to-left page. The entries carry a leading space: `gap:` alone is also found in
  // `row-gap:`.
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.lead \{([^}]*)\}/m,
    contains: [
      ' display: flex;',
      ' flex: 1;',
      ' align-items: center;',
      ' gap: var(--space-2);',
      ' min-width: 0;',
    ],
    lacks: [blockSizing, physicalSide],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.trigger \{([^}]*)\}/m,
    contains: [' text-align: start;'],
    lacks: [blockSizing, physicalSide],
  },
  // A highlighted menu item or select option takes the platform's `Highlight` fill and
  // `HighlightText` ink under forced colours, and no edge as well; `Menu.module.css` says why the
  // rule opts out of forced colours. A disabled row gets none, nor a chosen option, nor a focused
  // row, which keyboard focus marks with its ring. These rows find the rule before the hover gate's
  // closing brace, so a rule moved out of the gate fails them.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.item\[data-highlighted\]:not\(\[data-disabled\], :focus-visible\) \{([^}]*)\}/m,
    contains: [' forced-color-adjust: none;', ' background: Highlight;', ' color: HighlightText;'],
    lacks: [' outline'],
  },
  // A disabled menu item reads disabled under forced colours: `GrayText`, where the browser had
  // replaced its subtle token with `CanvasText`, the enabled items' ink. Outside the hover gate, so it
  // holds at rest and under the pointer, and the hover fill above leaves it out.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.item\[data-disabled\] \{([^}]*)\}/m,
    contains: [' color: GrayText;'],
    lacks: [' opacity', ' background'],
  },
  // The opt-out is inherited, and an item's start icon is the consumer's (an icon, an avatar), so
  // its token colours would come back on the fill. Everything inside takes the item's ink, its
  // edges included, with `!important` so a consumer's inline colour cannot beat it, as `NavMenu`'s
  // item content does; it keeps its border styles as the sibling consumer-content rows require.
  // It drops shadows and inks outlines, as the browser does outside the opt-out: an `AvatarGroup`'s
  // ring came back in a theme colour (2.0 to 2.4:1 on the fill) and an avatar's edge stayed
  // transparent.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.item\[data-highlighted\]:not\(\[data-disabled\], :focus-visible\) \* \{([^}]*)\}/m,
    contains: [
      '--menu-content-edge: currentcolor;',
      ' border-color: var(--menu-content-edge) !important;',
      ' outline-color: var(--menu-content-edge) !important;',
      ' background-color: transparent !important;',
      ' box-shadow: none !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/Menu/Menu.module.css'),
  // The start icon's slot sits before the label at the affix gap, logical so a right-to-left menu
  // mirrors it, and sizes a bare `<svg>` as `Select`'s slot does.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^\.startIcon \{([^}]*)\}/m,
    contains: [' display: inline-flex;', ' flex: none;', ' margin-inline-end: var(--space-2);'],
    lacks: [physicalSide],
  },
  // The chosen option takes the same fill under the pointer as the others (before, it kept its check
  // mark alone and showed no hover cue). Its check mark stays: the indicator takes the option's ink,
  // as its token colour would come back inside the opt-out and sit on the fill.
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.option\[data-highlighted\]:not\(\[data-disabled\], :focus-visible\) \{([^}]*)\}/m,
    contains: [' forced-color-adjust: none;', ' background: Highlight;', ' color: HighlightText;'],
    lacks: [' outline'],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.option\[data-highlighted\]:not\(\[data-disabled\], :focus-visible\) \.indicator \{([^}]*)\}/m,
    contains: [' color: inherit;'],
    lacks: [],
  },
  {
    file: 'components/Select/Select.module.css',
    contains: [],
    lacks: ['[data-selected], :focus-visible)'],
  },
  // The select trigger's edge turns 3 px of `Highlight` as `Button`'s does: a 2 px outline inside
  // the 1 px border, and the border says `Highlight` too, as on `Button` and `IconButton`, so the
  // band does not rely on the browser's own hover border. Not on a disabled or a focused trigger.
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.trigger:hover:not\(\[data-disabled\], :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' border-color: Highlight;',
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // A disabled item's start icon follows the item's colour, its label's: the subtle text colour in
  // normal mode, and `GrayText` under forced colours, where the slot's own muted token is replaced
  // with `CanvasText` and the icon read as available. In the normal-mode rules, so it holds in both.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^\.item\[data-disabled\] \.startIcon \{([^}]*)\}/m,
    contains: [' color: inherit;'],
    lacks: [],
  },
  // The separator is a 1 px fill, which forced colours erase; it is drawn in `CanvasText` there, so
  // the groups it parts stay parted. Outside the hover gate: it is never a hover cue.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.separator \{([^}]*)\}/m,
    contains: [' background: CanvasText;'],
    lacks: [],
  },
  // The danger rules sit only in the `not (forced-colors: active)` block: anywhere else they would
  // override the forced `Highlight` fill and `HighlightText` ink.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media not \(forced-colors: active\) \{\n([\s\S]*?)^\}/m,
    contains: [
      "  .item[data-tone='danger']:not([data-disabled]) {",
      '    color: var(--color-danger);',
      "  .item[data-tone='danger'][data-highlighted]:not([data-disabled]) {",
      '    background: var(--color-danger-surface);',
    ],
    lacks: [],
  },
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^([\s\S]*?)^@media not \(forced-colors: active\) \{/m,
    contains: [],
    lacks: ['data-tone'],
  },
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media not \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: ['data-tone'],
  },
  // A disabled option reads as a disabled control does under forced colours: `GrayText`, its content
  // not dimmed (`opacity: 1`). The 0.45 dim left its text at 3.4:1 in High Contrast White, in the
  // enabled options' ink. The chosen one's check mark inherits the `GrayText`: its accent token was
  // replaced with `CanvasText`. Outside the hover gate, so each holds in every state.
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.option\[data-disabled\] \{([^}]*)\}/m,
    contains: [' color: GrayText;'],
    lacks: [' background', ' opacity'],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.option\[data-disabled\] > \* \{([^}]*)\}/m,
    contains: [' opacity: 1;'],
    lacks: [],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.option\[data-disabled\] \.indicator \{([^}]*)\}/m,
    contains: [' color: inherit;'],
    lacks: [],
  },
  // Out of forced colours a disabled option dims its content, not the row, which draws the focus
  // ring: an opacity on the row dimmed the ring to 1.87:1 (light) and 2.49:1 (dark). The highlight's
  // tint is mixed down to the 45% the row's opacity gave it.
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.option\[data-disabled\] \{([^}]*)\}/m,
    contains: [
      ' --select-option-disabled-tint: color-mix(in srgb, var(--color-surface-2) 45%, transparent);',
      ' cursor: not-allowed;',
    ],
    lacks: [' opacity'],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.option\[data-disabled\] > \* \{([^}]*)\}/m,
    contains: [' opacity: 0.45;'],
    lacks: [],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^\.option\[data-disabled\]\[data-highlighted\] \{([^}]*)\}/m,
    contains: [' background: var(--select-option-disabled-tint);'],
    lacks: [],
  },
  // Nothing follows either forced block: a normal-mode rule appended after one would win the
  // cascade back. Every rule inside a block is indented, so the first `}` at the start of a line
  // closes it.
  {
    file: 'components/Menu/Menu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    file: 'components/Select/Select.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // The purpose radii (R4) and the control floors (R17). A control reads `--radius-control` and
  // `--size-control` (`--size-control-sm` for the `sm` step), an option inside a track
  // `--radius-option`, a panel `--radius-panel`, a floating surface `--radius-popup`, a card
  // `--radius-card`, a dialog and a sheet `--radius-dialog`; every default equals the step it
  // replaces. Readers this plan leaves alone keep their size tokens (Checkbox `sm`, Menu and Select
  // items `md`, Avatar square `md`, Skeleton, Tag `full`, DatePicker day `md`, Button primary
  // `full`), and a field keeps `--size-touch` as its floor.
  {
    file: 'components/Button/Button.module.css',
    contains: [
      'min-height: var(--size-control);',
      'min-height: var(--size-control-sm);',
      'min-width: var(--size-touch);',
    ],
    // Whole-file: the row variant (O-21) reads `--radius-md` and `--size-touch`, so only the
    // rule-scoped rows below pin each variant's own radius and floor.
    lacks: ['2.5rem'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    // Primary keeps the pill: the whole-file guard on `--radius-md` went with the row variant, so
    // the base rule pins its own radius here.
    contains: [
      'min-height: var(--size-control);',
      'min-width: var(--size-touch);',
      'border-radius: var(--radius-full);',
    ],
    lacks: ['min-height: var(--size-touch);', '--radius-md'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-size='sm'\] \{([^}]*)\}/m,
    contains: ['min-height: var(--size-control-sm);'],
    lacks: ['2.5rem'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='secondary'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-control);'],
    lacks: ['--radius-md'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='ghost'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-control);'],
    lacks: ['--radius-md'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    contains: [
      'min-height: var(--size-control);',
      'min-width: var(--size-control);',
      'min-height: var(--size-control-sm);',
      'min-width: var(--size-control-sm);',
      'border-radius: var(--radius-control);',
    ],
    lacks: ['2.5rem', '--radius-md', '--size-touch'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['min-height: var(--size-control);', 'min-width: var(--size-control);'],
    lacks: ['--size-touch'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-size='sm'\] \{([^}]*)\}/m,
    contains: ['min-height: var(--size-control-sm);', 'min-width: var(--size-control-sm);'],
    lacks: ['2.5rem'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='secondary'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-control);'],
    lacks: ['--radius-md'],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    contains: [
      'min-height: var(--size-control);',
      'min-width: var(--size-control);',
      'min-height: var(--size-control-sm);',
      'min-width: var(--size-control-sm);',
      'border-radius: var(--radius-control);',
      'border-radius: var(--radius-option);',
    ],
    lacks: ['2.5rem', '--radius-md', '--radius-sm', '--size-touch'],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-control);'],
    lacks: ['--radius-md'],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option \{([^}]*)\}/m,
    contains: [
      'min-height: var(--size-control);',
      'min-width: var(--size-control);',
      'border-radius: var(--radius-option);',
    ],
    lacks: ['--size-touch', '--radius-sm'],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root\[data-size='sm'\] \.option \{([^}]*)\}/m,
    contains: ['min-height: var(--size-control-sm);', 'min-width: var(--size-control-sm);'],
    lacks: ['2.5rem'],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    contains: [
      'min-height: var(--size-control);',
      'width: var(--size-control);',
      'height: var(--size-control);',
      'border-radius: var(--radius-option);',
      'border-radius: var(--radius-control);',
    ],
    lacks: ['--radius-md', '--radius-sm', '--size-touch'],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.link \{([^}]*)\}/m,
    contains: ['min-height: var(--size-control);', 'border-radius: var(--radius-option);'],
    lacks: ['--size-touch', '--radius-sm'],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.trigger \{([^}]*)\}/m,
    contains: [
      'width: var(--size-control);',
      'height: var(--size-control);',
      'border-radius: var(--radius-control);',
    ],
    lacks: ['--size-touch', '--radius-md'],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-control);'],
    lacks: ['--radius-md'],
  },
  {
    // A field keeps `--size-touch` as its floor; only its radius moves to the control purpose. The
    // padding is pinned too: `Select`'s doc promises 26 px of room for a start icon inside the
    // floor, which is 44 less this padding twice and the 1px border twice.
    file: 'styles/field.module.css',
    rule: /^\.control \{([^}]*)\}/m,
    contains: [
      'min-height: var(--size-touch);',
      'padding: var(--space-2) var(--space-3);',
      'border-radius: var(--radius-control);',
    ],
    lacks: ['--radius-md'],
  },
  {
    // The type-qualified selector out-ranks `.control`, which `TextArea` puts on the same element.
    file: 'components/TextArea/TextArea.module.css',
    rule: /^textarea\.root \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-panel);'],
    lacks: [],
  },
  {
    file: 'components/Alert/Alert.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-panel);'],
    lacks: ['--radius-md'],
  },
  {
    file: 'styles/popup.module.css',
    contains: ['border-radius: var(--radius-popup);', 'border-radius: var(--radius-dialog);'],
    lacks: ['--radius-xl', '--radius-lg'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-popup);'],
    lacks: ['--radius-lg'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='dialog'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-dialog);'],
    lacks: ['--radius-xl'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-dialog) var(--radius-dialog) 0 0;'],
    lacks: ['--radius-xl'],
  },
  {
    // R4: the end drawer rounds its free leading corners, and its width is the drawer token.
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\]\[data-side='end'\] \{([^}]*)\}/m,
    contains: [
      'width: min(var(--size-drawer), 100%);',
      'border-radius: var(--radius-dialog) 0 0 var(--radius-dialog);',
    ],
    lacks: ['min(28rem', 'border-radius: 0;'],
  },
  {
    file: 'components/DataTable/DataTable.module.css',
    rule: /^\.scroll \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-popup);'],
    lacks: ['--radius-lg'],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.card \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-popup);'],
    lacks: ['--radius-lg'],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^\.toast \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-popup);'],
    lacks: ['--radius-lg'],
  },
  {
    file: 'components/Card/Card.module.css',
    contains: ['border-radius: var(--radius-card);'],
    lacks: ['--radius-xl'],
  },
  {
    file: 'components/Card/Card.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['border-radius: var(--radius-card);'],
    lacks: ['--radius-xl'],
  },

  // Shadows by surface. Every default equals the elevation it replaces; the three roles that are
  // new on their element (`--shadow-drawer`, `--shadow-segmented`, `--shadow-action`) default to
  // what the element shows today.
  {
    file: 'components/Card/Card.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-soft);'],
    lacks: ['--elevation-1'],
  },
  {
    // The hover lift keeps the elevation scale: it is a motion, not a surface role.
    file: 'components/Card/Card.module.css',
    rule: /^ {2}\.root\[data-interactive\]:hover \{([^}]*)\}/m,
    contains: ['box-shadow: var(--elevation-2);'],
    lacks: ['--shadow-'],
  },
  // Forced colours drop the lift's shadow, and the lift alone only moves the card 2 px: a hovered
  // card looked the same as a resting one. It gains a 2 px `Highlight` edge inside its 1 px border,
  // as on `Button`, so nothing moves further. A plain card has no hover rule, so it gains none.
  {
    file: 'components/Card/Card.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.root\[data-interactive\]:hover \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Nothing follows `Card`'s block, so no normal-mode rule after it wins the cascade back.
  {
    file: 'components/Card/Card.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    file: 'styles/popup.module.css',
    contains: [
      'box-shadow: var(--shadow-raised);',
      'box-shadow: var(--shadow-dialog);',
      'box-shadow: var(--shadow-sheet);',
      'box-shadow: var(--shadow-drawer);',
    ],
    lacks: ['--elevation-3'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-raised);'],
    lacks: ['--elevation'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='dialog'\] \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-dialog);'],
    lacks: ['--elevation'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\] \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-sheet);'],
    lacks: ['--elevation'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\]\[data-side='end'\] \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-drawer);'],
    lacks: ['--elevation'],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    contains: ['box-shadow: var(--shadow-raised);'],
    lacks: ['--elevation-2'],
  },
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^\.toast \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-raised);'],
    lacks: ['--elevation'],
  },
  // A toast's tone edges: each reads the consumer's hook (`--toast-edge-info` and its siblings, set
  // from a class on the region or an ancestor of the portal container) over the tone's colour token.
  // Nothing in the file declares a hook, so the consumer's value wins wherever it is set.
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    contains: [
      ' border-inline-start-color: var(--toast-edge-info, var(--color-accent));',
      ' border-inline-start-color: var(--toast-edge-success, var(--color-success));',
      ' border-inline-start-color: var(--toast-edge-warning, var(--color-warning));',
      ' border-inline-start-color: var(--toast-edge-danger, var(--color-danger));',
    ],
    lacks: [/--toast-edge-(?:info|success|warning|danger)\s*:/],
  },
  // A toast's action lost its hover tint to forced colours and kept only the browser's swap of its
  // 1 px border to `Highlight`, under 3:1 from `ButtonText`. It gains the 2 px edge inside that
  // border, as on `Button`; not while focused, whose ring is the outline too.
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.action:hover:not\(:focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Likewise nothing follows `ToastRegion`'s block.
  {
    file: 'components/ToastRegion/ToastRegion.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['box-shadow: var(--shadow-segmented);'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='primary'\] \{([^}]*)\}/m,
    contains: [' box-shadow: var(--button-shadow, var(--shadow-action));'],
    lacks: [],
  },

  // The selected family: the chosen option, the tab indicator and the chosen day read
  // `--color-selected` and `--color-selected-text`, not the accent pair. A theme can now colour a
  // selection apart from a primary action. `aria-current` (today) keeps its accent border.
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-pressed\] \{([^}]*)\}/m,
    contains: [
      'background: var(--color-selected);',
      'color: var(--color-selected-text);',
      'font-weight: var(--font-weight-button);',
    ],
    lacks: ['--color-accent'],
  },
  {
    // No read of the accent pair. The chosen option's badge re-declares `--color-accent-soft` and
    // `--color-border-accent` for a nested pill (row below), which is a declaration, not a read.
    file: 'components/Segmented/Segmented.module.css',
    contains: [],
    lacks: [/var\(--color-accent/],
  },
  {
    // The track and its border: the defaults are the neutrals they replace, and the width stays
    // the 1px it was.
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      'border: 1px solid var(--color-segmented-border);',
      'background: var(--color-segmented-track);',
    ],
    lacks: ['--color-border-strong', '--color-surface-2'],
  },
  {
    file: 'components/Tabs/Tabs.module.css',
    rule: /^\.indicator \{([^}]*)\}/m,
    contains: ['background: var(--color-selected);'],
    lacks: ['--color-accent'],
  },
  {
    file: 'components/Tabs/Tabs.module.css',
    contains: [],
    lacks: ['--color-accent'],
  },
  {
    // A pressed toggle wears the soft selected pair, as a selected secondary `Button` does.
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-pressed\] \{([^}]*)\}/m,
    contains: [
      'background: var(--color-selected-soft);',
      'color: var(--color-selected-soft-text);',
    ],
    lacks: ['--color-accent'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^ {2}\.root\[data-pressed\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [
      'background: var(--color-selected-soft);',
      'color: var(--color-selected-soft-text);',
    ],
    lacks: ['--color-accent'],
  },
  // A button marked `aria-disabled` (focusable but unavailable, as the `DatePicker`'s month button at
  // the end of its range) takes no hover tint in any variant: under the pointer it looks as it does
  // at rest. A loading button is `data-disabled` too and was already left out. The rows find each
  // rule in the first, normal-mode hover gate, so a rule moved out of it fails them.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(hover: hover\) \{(?:(?!^\})[\s\S])*?^ {2}\.root\[data-variant='ghost'\]:hover:not\(\[data-disabled\], \[aria-disabled='true'\]\) \{([^}]*)\}/m,
    contains: [' background: var(--color-surface-2);'],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(hover: hover\) \{(?:(?!^\})[\s\S])*?^ {2}\.root\[data-variant='secondary'\]:hover:not\(\[data-disabled\], \[aria-disabled='true'\]\) \{([^}]*)\}/m,
    contains: [' background: var(--color-surface-2);'],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(hover: hover\) \{(?:(?!^\})[\s\S])*?^ {2}\.root\[data-variant='primary'\]:hover:not\(\[data-disabled\], \[aria-disabled='true'\]\) \{([^}]*)\}/m,
    contains: [' background: var(--color-accent-hover);'],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(hover: hover\) \{(?:(?!^\})[\s\S])*?^ {2}\.root\[data-variant='soft'\]:hover:not\(\[data-disabled\], \[aria-disabled='true'\]\) \{([^}]*)\}/m,
    contains: [' background: var(--color-surface-3);'],
    lacks: [],
  },
  // Forced colours on `IconButton` and `LinkIconButton`. They erase the selected tint, so a pressed
  // button is filled `Highlight` and drawn outside the browser's own recolouring, with a `Highlight`
  // edge as on a chosen `Button`: inside the opt-out a secondary button's token border was a faint
  // ring on the fill.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.root\[data-pressed\],\n {2}\.root\[data-pressed\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [
      'forced-color-adjust: none;',
      'border-color: Highlight;',
      'background: Highlight;',
      ' color: HighlightText;',
      'outline-color: CanvasText;',
    ],
    lacks: [],
  },
  // The block's rules win by coming later: `.root[data-disabled]` weighs what the variants' border
  // colours and the base 0.45 opacity weigh, and `.root[data-disabled] .badge` what the primary
  // badge weighs. The regex starts at the last normal-mode rule they override, so a block moved
  // above it fails to match.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='primary'\]\[data-pressed\] \.badge \{[^}]*\}[\s\S]*?^@media \(forced-colors: active\) \{\n {2}\.root\[data-pressed\],\n {2}\.root\[data-pressed\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: ['forced-color-adjust: none;'],
    lacks: [],
  },
  // Nothing follows the block either: a normal-mode rule appended after it would win the cascade
  // back from the block, and the row above, which anchors on a rule before it, would not notice.
  // Every rule inside the block is indented, so the first `}` at the start of a line closes it.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  // The icon a caller puts in a pressed button sits inside the opt-out, so its token colours were
  // painted as they are (a tinted icon at 1.4:1 on the fill). It takes the button's ink, as in
  // `Button`, with `!important` so an inline colour cannot beat it; a loading button is left out,
  // as its spinner sits in the same slot and draws its own track.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-pressed\]:not\(\[data-loading\]\) \.icon \* \{([^}]*)\}/m,
    contains: [
      '--icon-button-content-edge: currentcolor;',
      'border-color: var(--icon-button-content-edge) !important;',
      'background-color: transparent !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/IconButton/IconButton.module.css'),
  // The browser paints a hovered button's border `Highlight` and a link's not at all, so a
  // `LinkIconButton` had no hover cue under forced colours. The rule gives it the one an
  // `IconButton`, a `Button` and a `LinkButton` have; a disabled button keeps its `GrayText` edge,
  // and a pressed one, as on `Segmented`, its fill alone. A button marked `aria-disabled` (the
  // `DatePicker`'s month buttons at the end of the range) is left out too: it is unavailable.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{\n {4}\.root:hover:not\(\[data-disabled\], \[aria-disabled='true'\], \[data-pressed\]\) \{([^}]*)\}/m,
    contains: ['border-color: Highlight;'],
    lacks: [],
  },
  // The same thicker edge on a hovered `IconButton` or `LinkIconButton`, as on `Button`: the
  // `Highlight` border alone barely moves from `ButtonText` or `LinkText` in High Contrast White. Not
  // on a focused button, whose ring is the outline, nor on a pressed one, which keeps its fill, nor
  // on one marked `aria-disabled`, as the rule above.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.root:hover:not\(\[data-disabled\], \[aria-disabled='true'\], \[data-pressed\], :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // The browser turns a hovered button's border `Highlight` on its own, and paints it even on a
  // dimmed one, so a button marked `aria-disabled` keeps its resting `ButtonText` there. Not one
  // that is `data-disabled` too (a loading button keeps its `GrayText`), nor a pressed one, nor a
  // focused one, whose border the browser turns `Highlight` with its ring.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.root\[aria-disabled='true'\]:hover:not\(\[data-disabled\], \[data-pressed\], :focus-visible\) \{([^}]*)\}/m,
    contains: [' border-color: ButtonText;'],
    lacks: [],
  },
  // A disabled or loading button (`data-disabled` is set on both) is not dimmed on top of
  // `GrayText`: the dim took the glyph, the edge and a focused loading button's ring under 3:1.
  // The bare `color:` entries here and below carry a leading space: `contains` is a substring test,
  // and `color: GrayText;` alone is also found in `border-color: GrayText;`, so the entry could not
  // fail.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 1;', 'border-color: GrayText;', ' color: GrayText;'],
    lacks: [],
  },
  // A pressed one that is disabled reads disabled while its fill still says pressed: the pressed
  // rule would otherwise leave it `Highlight`.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-pressed\]\[data-disabled\] \{([^}]*)\}/m,
    contains: ['background: GrayText;', 'color: Canvas;'],
    lacks: ['Highlight'],
  },
  // The badge's fill is the page colour in forced colours, so its shape needs an edge of its own.
  // The border is declared in the forced-colours block only; the top-level rule keeps none.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.badge \{([^}]*)\}/m,
    contains: ['border: 1px solid transparent;'],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.badge \{([^}]*)\}/m,
    contains: [],
    lacks: [noBorderShorthand],
  },
  // A disabled or loading button's badge is `GrayText` too. Without this rule a loading button's
  // badge would be drawn in the text colour, as the browser does not hold that button disabled.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-disabled\] \.badge \{([^}]*)\}/m,
    contains: [' color: GrayText;', 'border-color: GrayText;'],
    lacks: [],
  },
  // The pressed badge is drawn outside the recolouring, so its border is named: `Highlight`, the
  // button's own fill, or half of the badge would vanish into the page. Disabled, it is `GrayText`.
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-variant\]\[data-pressed\] \.badge \{([^}]*)\}/m,
    contains: ['background: HighlightText;', ' color: Highlight;', 'border-color: Highlight;'],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-variant\]\[data-pressed\]\[data-disabled\] \.badge \{([^}]*)\}/m,
    contains: ['background: Canvas;', ' color: GrayText;', 'border-color: GrayText;'],
    lacks: ['Highlight'],
  },
  {
    // The grid's selected and highlighted rows take the soft selected tint and its text colour.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.row\[data-highlighted\],\n\.row\[aria-selected='true'\] \{([^}]*)\}/m,
    contains: ['background: var(--color-selected-soft);'],
    lacks: ['--color-accent'],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.row\[data-highlighted\] \.cell,\n\.row\[aria-selected='true'\] \.cell \{([^}]*)\}/m,
    contains: ['color: var(--color-selected-soft-text);'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.row\[data-highlighted\] \.cell\.pinnedCell,\n\.row\[aria-selected='true'\] \.cell\.pinnedCell \{([^}]*)\}/m,
    contains: ['var(--color-selected-soft)'],
    lacks: ['--color-accent'],
  },
  {
    // A body row's divider is the line along the top of each of its cells, drawn by every row but
    // the first. Along the bottom, a pinned (sticky) cell's line went missing or jogged at
    // fractional row offsets; the stylesheet says why.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^tr:not\(:first-child\) > :is\(\.cell, \.detailCell, \.errorCell\) \{([^}]*)\}/m,
    contains: ['box-shadow: inset 0 1px 0 var(--color-border);'],
    lacks: [],
  },
  {
    // No cell draws a line along its bottom edge any more, and the last row needs no rule to drop
    // one; the expanded row's panel draws the line above itself and the row after it the one below.
    file: 'components/DataGrid/DataGrid.module.css',
    contains: [],
    lacks: ['inset 0 -1px 0', /^\.row:last-child \.cell/m, /^\.detailRow \{/m],
  },
  {
    // The divider rule above is the only place a cell gets a shadow.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.cell \{([^}]*)\}/m,
    contains: [],
    lacks: ['box-shadow'],
  },
  {
    // The grid's checkboxes are blocks centred in their cells, not inline boxes on the cell's text
    // baseline, where a box sat above the middle by 3.2px unchecked and 1.7px checked. Two classes,
    // so the field skin's `display: inline-flex` loses in whatever order the stylesheets load.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.selectHeader > \.checkbox,\n\.selectCell > \.checkbox \{([^}]*)\}/m,
    contains: ['display: flex;', 'margin-inline: auto;'],
    lacks: [],
  },
  {
    // The error cell spans the table, which can be wider than the scroll area (a phone), so its
    // focus ring goes on the in-view box rather than on the cell, whose far edge is out of view.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.errorCell:focus-visible \{([^}]*)\}/m,
    contains: ['outline: none;'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.errorCell:focus-visible > \.inView \{([^}]*)\}/m,
    contains: [
      'outline: var(--focus-ring-width) solid var(--color-focus);',
      'outline-offset: calc(var(--focus-ring-width) * -1);',
    ],
    lacks: [],
  },
  {
    // The cell's block padding moves onto the in-view box, so the ring keeps clear of the button.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.errorCell \{([^}]*)\}/m,
    contains: ['padding: 0;'],
    lacks: ['var(--space-3)'],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.errorContent \{([^}]*)\}/m,
    contains: ['padding-block: var(--space-3);'],
    lacks: [],
  },
  {
    // The shared ring rule no longer names the error cell.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^(\.headerCell:focus-visible,[^{]*)\{/m,
    contains: ['.detailCell:focus-visible'],
    lacks: ['.errorCell'],
  },
  {
    // The band sticks 1px above the scroll area's top edge. A composited sticky layer can land up
    // to a device pixel below the clip (headed, GPU-composited Chrome), which let one row of body
    // text show above the band; the overlap puts that rounding under the band instead.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.head \{([^}]*)\}/m,
    contains: ['position: sticky;', 'inset-block-start: -1px;'],
    lacks: ['inset-block-start: 0;'],
  },
  {
    // The band's top hairline is the scroll area's own border: outside the clip, so it stays put
    // while the band sticks 1px above it.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.scroll \{([^}]*)\}/m,
    contains: ['border-block-start: 1px solid var(--color-border);'],
    lacks: [],
  },
  {
    // The header cells draw only their bottom hairline: the top one is the scroll area's border.
    file: 'components/DataGrid/DataGrid.module.css',
    contains: [],
    lacks: [/\.headerCell::before/],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.headerCell::after \{([^}]*)\}/m,
    contains: ['inset-block-end: 0;', 'border-block-start: 1px solid var(--color-border);'],
    lacks: ['inset-block-start'],
  },
  {
    // The row actions header's hairline joins that border to the bottom one, so it draws no top
    // line of its own.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.headerCell\.actionsHeader::after \{([^}]*)\}/m,
    contains: ['border-block-start: 0;', 'border-block-end: 1px solid var(--color-border);'],
    lacks: [],
  },
  {
    // The state and error rows' content sticks to the scroll area's inline start, so it stays in
    // view while the body scrolls sideways, and keeps to the width the grid measures and sets on
    // the scroll area; jsdom lays nothing out, so the stylesheet is the pin.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.inView \{([^}]*)\}/m,
    contains: [
      'position: sticky;',
      'inset-inline-start: 0;',
      'max-inline-size: var(--data-grid-view-inline-size, none);',
    ],
    lacks: [],
  },
  {
    // Forced colours drop box-shadow, so there each row and each open panel draws the line under
    // it as a border instead, all but the last.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.row,\n {2}\.detailRow \{([^}]*)\}/m,
    contains: ['border-block-end: 1px solid var(--color-border);'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^ {2}\.row:last-child,\n {2}\.detailRow:last-child \{([^}]*)\}/m,
    contains: ['border-block-end: 0;'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.row \{([^}]*)\}/m,
    contains: ['transition-property: background-color;'],
    lacks: ['border'],
  },
  {
    // A row drag's target: accent edges inside the row, drawn by every cell as inset shadows,
    // so no browser has to outline a row.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^\.row\[data-drop-target\] > \.cell \{([^}]*)\}/m,
    contains: [
      'inset 0 var(--focus-ring-width) 0 var(--color-accent)',
      'inset 0 calc(var(--focus-ring-width) * -1) 0 var(--color-accent)',
      'box-shadow: var(--drop-edges);',
    ],
    lacks: ['outline'],
  },
  {
    // Nor does the row itself draw an outline.
    file: 'components/DataGrid/DataGrid.module.css',
    contains: [],
    lacks: [/^\.row\[data-drop-target\] \{/m],
  },
  {
    // Forced colours drop those shadows, so there each cell outlines its part in the highlight
    // colour.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.row\[data-drop-target\] > \.cell \{([^}]*)\}/m,
    contains: ['outline: var(--focus-ring-width) solid Highlight;'],
    lacks: [],
  },
  {
    // Under forced colours the rows a drag carries keep a dashed edge in the text colour, and the
    // label and its count a border.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.row\[data-dragged\] \{([^}]*)\}/m,
    contains: ['outline: 1px dashed CanvasText;'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.row\[data-dragged\] \{(?:(?!^\})[\s\S])*?^ {2}\.rowDragCopy,\n {2}\.rowDragCount \{([^}]*)\}/m,
    contains: ['border: 1px solid CanvasText;'],
    lacks: [],
  },
  {
    // Over a drag of files the overlay keeps its dashed edge in the highlight colour and no tint;
    // the badge opts out of forced colours so no backplate hides its text.
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.fileDrop \{([^}]*)\}/m,
    contains: ['border-color: Highlight;', 'background: transparent;'],
    lacks: [],
  },
  {
    file: 'components/DataGrid/DataGrid.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.fileDrop \{[^}]*\}\n\n {2}\.fileDropBadge \{([^}]*)\}/m,
    contains: ['forced-color-adjust: none;', 'background: Highlight;', 'color: HighlightText;'],
    lacks: [],
  },
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^\.day\[aria-selected='true'\] \{([^}]*)\}/m,
    contains: ['background: var(--color-selected);', 'color: var(--color-selected-text);'],
    lacks: ['--color-accent'],
  },
  {
    // Today keeps its accent border: `aria-current` is not a selection.
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^\.day\[aria-current='date'\] \{([^}]*)\}/m,
    contains: ['border: 1px solid var(--color-accent);'],
    lacks: ['--color-selected'],
  },

  // The room kept for a sixth week is kept only while the calendar sits above its trigger, where a
  // shorter month would move the buttons out from under a pointer; below it, nothing moves.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^\.popup\[data-side='top'\] \.gridSlot \{([^}]*)\}/m,
    contains: ['min-height: calc(7 * var(--size-touch));'],
    lacks: [],
  },
  {
    file: 'components/DatePicker/DatePicker.module.css',
    contains: [],
    lacks: [/^\.gridSlot \{[^}]*min-height/m],
  },
  // Forced colours drop a hovered day's tint, so a hovered day showed no change at all. It gains a
  // 2 px `Highlight` edge, an outline inside the cell, so nothing moves and no neighbour is
  // covered; today's sits inside its 1 px border, as on `Button`. Not on an unavailable or chosen
  // day, nor on a focused one, whose ring is the outline too.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.day:hover:not\(\[aria-disabled='true'\], \[aria-selected='true'\], :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1 * var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.day\[aria-current='date'\]:hover:not\(\s*\[aria-disabled='true'\],\s*\[aria-selected='true'\],\s*:focus-visible\s*\) \{([^}]*)\}/m,
    contains: [' outline-offset: calc(-1px - var(--border-width-emphasis));'],
    lacks: [' outline:'],
  },
  // The month button at the end of the range (`aria-disabled`, so it stays focusable) reads as
  // `IconButton`'s disabled one does under forced colours: `GrayText` glyph and edge, not dimmed
  // (`opacity: 1`). The 0.45 dim left the glyph at 3.4:1 and the focus ring at 2.5:1 in High
  // Contrast White. Outside the hover gate, so it holds at rest, under the pointer and in focus.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^@media \(forced-colors: active\) \{(?:(?!^ {2}@media)[\s\S])*?^ {2}\.previous\[aria-disabled='true'\],\n {2}\.next\[aria-disabled='true'\] \{([^}]*)\}/m,
    contains: [' opacity: 1;', ' border-color: GrayText;', ' color: GrayText;'],
    lacks: [],
  },
  // Under the pointer `IconButton` holds an `aria-disabled` button's border at `ButtonText`, a rule
  // that weighs four classes; this one weighs five, so the month button's edge stays `GrayText`. A
  // focused one is left to the rule above, as `IconButton`'s is.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.header \.previous\[aria-disabled='true'\]:hover:not\(:focus-visible\),\n {4}\.header \.next\[aria-disabled='true'\]:hover:not\(:focus-visible\) \{([^}]*)\}/m,
    contains: [' border-color: GrayText;'],
    lacks: [' outline'],
  },
  // Nothing follows the block: a normal-mode rule appended after it would win the cascade back.
  // Every rule inside the block is indented, so the first `}` at the start of a line closes it.
  {
    file: 'components/DatePicker/DatePicker.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  // `FilterBar`'s remove control has no border, so the browser's hover swap of the border colour
  // draws nothing, and its tint is dropped: no cue at all. It gains the same 2 px inset edge, not on
  // a focused control nor on one a disabled fieldset disables.
  {
    file: 'components/FilterBar/FilterBar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.remove:hover:not\(:disabled, :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1 * var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Likewise nothing follows `FilterBar`'s block.
  {
    file: 'components/FilterBar/FilterBar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  // `Upload`'s zone is one control, the file input laid over the whole of it, so the pictured
  // button under the input is never hovered itself. Forced colours drop the zone's hover tint, so a
  // hovered zone showed no change at all. It gains the 2 px edge inside the face's 1 px border, as
  // on `Button`; not on a disabled zone, nor while the input is focused, whose ring is the outline.
  {
    file: 'components/Upload/Upload.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.zone:not\(\[data-disabled\]\):hover \.input:not\(:focus-visible\) \+ \.face \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Likewise nothing follows `Upload`'s block.
  {
    file: 'components/Upload/Upload.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // The checkbox's box and the radio's dot are known by their boundary alone, so it reads the
  // opaque control border, which the tokens hold to 3:1 (WCAG 1.4.11), not the translucent hairline.
  // The hairline stays as the fallback only: a page still on a tokens sheet older than 0.4.0 has
  // no `--color-border-control`, and without a fallback the whole `border` would drop to none.
  {
    file: 'styles/field.module.css',
    rule: /^\.controlBox \{([^}]*)\}/m,
    contains: ['border: 1px solid var(--color-border-control, var(--color-border-strong));'],
    lacks: [/border: 1px solid var\(--color-border-strong\)/],
  },
  {
    // Forced colours replace the mixed border and fill, so a dimmed control's edge takes `GrayText`,
    // the system's own disabled colour, as a disabled `ChoiceCard`'s does. It is read after the
    // `@supports` block, because both rules weigh the same and the later one wins the tie.
    file: 'styles/field.module.css',
    rule: /^@supports \(color: color-mix\(in srgb, red, blue\)\) \{[\s\S]*?^@media \(forced-colors: active\) \{\n {2}\.dimmedControl \{([^}]*)\}/m,
    contains: ['border-color: GrayText;'],
    lacks: [],
  },

  // Invalid, the box is still unchecked and its boundary still all that marks it, so the error
  // colour is the opaque danger the tokens hold to 3:1, not the translucent danger border.
  {
    file: 'styles/field.module.css',
    rule: /^\.controlBox\[data-invalid\] \{([^}]*)\}/m,
    contains: ['border-color: var(--color-danger);'],
    lacks: ['--color-danger-border'],
  },

  // The navigation colours. The current link's background defaults to `transparent`, so the link
  // looks as it does today until a theme gives it a fill.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.link \{([^}]*)\}/m,
    contains: ['color: var(--color-nav-text);'],
    lacks: ['--color-text-muted'],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.link\[aria-current='page'\] \{([^}]*)\}/m,
    contains: [
      'background: var(--color-nav-selected);',
      'color: var(--color-nav-selected-text);',
      'font-weight: var(--font-weight-nav-selected);',
    ],
    lacks: ['color: var(--color-text);'],
  },
  {
    // The hover rule skips the current link: `.link:hover` ties `.link[aria-current='page']` on
    // specificity and comes later, so a bare hover rule would repaint the current link in
    // `--color-text` and lose `--color-nav-selected-text` the moment a theme sets them apart.
    file: 'components/NavMenu/NavMenu.module.css',
    contains: [".link:hover:not([aria-current='page'])"],
    lacks: [/\.link:hover\s*\{/],
  },
  {
    // Hover on the other links is unchanged.
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^ {2}\.link:hover:not\(\[aria-current='page'\]\) \{([^}]*)\}/m,
    contains: ['color: var(--color-text);'],
    lacks: ['--color-nav-selected'],
  },
  // Forced colours keep a nav link in `LinkText` on hover, so the colour change above is gone and
  // a hovered link showed no change at all. A wide-layout link gains a 2 px underline instead: it
  // has no inline padding, so an edge inside its box would cross its first and last letters. Not
  // on the current link nor a focused one, which keeps its ring. As for `Menu` and `Select`, these
  // rows find each rule before the hover gate's closing brace.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.list \.link:hover:not\(\[aria-current='page'\], :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' text-decoration-line: underline;',
      ' text-decoration-thickness: var(--border-width-emphasis);',
    ],
    lacks: [' outline'],
  },
  // The menu button below `md` showed no hover cue either: the browser turns its border `Highlight`,
  // but the border is 0 px. It draws the 3 px edge a hovered ghost `IconButton` shows, all of it
  // outline, flush inside the box. Not on a focused button.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.trigger:hover:not\(:focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: calc(1px + var(--border-width-emphasis)) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // The menu's items take `Menu`'s forced highlight: a `Highlight` fill with `HighlightText` ink,
  // not on the current page's item nor a focused one.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.item\[data-highlighted\]:not\(\[aria-current='page'\], :focus-visible\) \{([^}]*)\}/m,
    contains: [' forced-color-adjust: none;', ' background: Highlight;', ' color: HighlightText;'],
    lacks: [' outline'],
  },
  // The opt-out is inherited, and an item's content is the consumer's (`renderLink`), so its colours
  // would come back on the fill. Everything inside takes the item's ink, its edges included, with
  // `!important` so a consumer's inline colour cannot beat it, as in `IconButton`'s pressed rule,
  // and it keeps its border styles as the sibling consumer-content rows require. Shadows go and
  // outlines take the ink, as in `Menu`'s item.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{(?:(?!^ {2}\})[\s\S])*?^ {4}\.item\[data-highlighted\]:not\(\[aria-current='page'\], :focus-visible\) \* \{([^}]*)\}/m,
    contains: [
      '--nav-menu-content-edge: currentcolor;',
      ' border-color: var(--nav-menu-content-edge) !important;',
      ' outline-color: var(--nav-menu-content-edge) !important;',
      ' background-color: transparent !important;',
      ' box-shadow: none !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/NavMenu/NavMenu.module.css'),
  // Nothing follows the block: a normal-mode rule appended after it would win the cascade back.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // The sheet's scrim has its own hook. The centred dialog and the end drawer keep `--color-scrim`.
  {
    file: 'styles/popup.module.css',
    rule: /^\.scrim \{([^}]*)\}/m,
    contains: ['background: var(--color-scrim);'],
    lacks: ['--color-scrim-sheet'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.scrim\[data-variant='sheet'\]\[data-side='bottom'\] \{([^}]*)\}/m,
    contains: ['background: var(--color-scrim-sheet);'],
    lacks: [],
  },

  // `Button`'s tones (plan L2, Task 10). The inverse and selected fills read their colour families
  // and the inverse primary its own shadow role; a toned fill keeps its colour on hover, so the
  // two hover rules name the accent tone; the inverse primary's disabled state paints a dimmed fill
  // and ink (L2-3: the two `color-mix` values live in local custom properties on that rule) in
  // place of the house 0.45 opacity; and the `lg` size reads the display role (L2-17).
  {
    file: 'components/Button/Button.module.css',
    contains: [
      'var(--color-inverse)',
      'var(--color-inverse-soft)',
      'var(--shadow-action-inverse)',
      'var(--color-selected-soft)',
    ],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    contains: [
      "[data-tone='inverse'][data-disabled]",
      '--button-inverse-disabled-fill',
      '--button-inverse-disabled-ink',
    ],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    contains: [
      "[data-size='lg']",
      '--button-lg-padding-inline',
      'var(--font-display)',
      'var(--font-stretch-display)',
    ],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='primary'\]\[data-tone='inverse'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-inverse);',
      ' --button-default-color: var(--color-inverse-text);',
      ' box-shadow: var(--button-shadow, var(--shadow-action-inverse));',
    ],
    lacks: ['--color-accent'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='secondary'\]\[data-tone='inverse'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-inverse-soft);',
      ' --button-default-color: var(--color-inverse-soft-text);',
      'border-color: transparent;',
    ],
    lacks: ['--color-border-strong'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='primary'\]\[data-tone='selected'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-selected);',
      ' --button-default-color: var(--color-selected-text);',
    ],
    lacks: ['--color-accent'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='secondary'\]\[data-tone='selected'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-selected-soft);',
      ' --button-default-color: var(--color-selected-soft-text);',
      'border-color: transparent;',
    ],
    lacks: ['--color-accent', '--color-border-strong'],
  },
  // Forced colours: a chosen primary or secondary is a `Highlight` fill with `HighlightText` ink,
  // drawn outside the browser's own recolouring (`forced-color-adjust: none`) as a pressed
  // `IconButton` is. The `Highlight` edge alone moved it only 1.9:1 (light) and 2.3:1 (dark) from
  // the resting edge, so the fill is the cue. The opt-out would keep the primary's shadow, so it is
  // cleared, and the ring is `CanvasText`, as the fill would swallow a `Highlight` one. The bare
  // `[data-variant]` weighs it (0,4,0), over the selected secondary's (0,3,0) transparent border,
  // so it does not win by source order alone.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.root\[data-tone='selected'\]\[data-variant\]:is\(\s*\[data-variant='primary'\],\s*\[data-variant='secondary'\]\s*\) \{([^}]*)\}/m,
    contains: [
      'forced-color-adjust: none;',
      'box-shadow: none;',
      'border-color: Highlight;',
      'background: Highlight;',
      ' color: HighlightText;',
      'outline-color: CanvasText;',
    ],
    lacks: [],
  },
  // A disabled or loading button (Base UI sets `data-disabled` on both) is `GrayText`, the system's
  // own disabled colour, and not dimmed as well, as on `ChoiceCard`: the 45% dim on top of it left
  // the label and the edge at 3.0 and 3.3:1, and a loading button (not natively disabled) was
  // `ButtonText` at 45%. A pending button is exempt: it is busy, not dimmed. The rule weighs
  // (0,5,0), as the inverse primary's disabled rule inside `@supports` does, so it comes after that
  // one in the file.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@supports \(color: color-mix\(in srgb, red, blue\)\) \{[\s\S]*?^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-variant\]\[data-tone\]\[data-disabled\]:not\(\[data-pending\]\) \{([^}]*)\}/m,
    contains: ['opacity: 1;', 'border-color: GrayText;', ' color: GrayText;'],
    lacks: ['opacity: 0.45'],
  },
  // A chosen button that is disabled or loading reads disabled while its fill still says chosen: a
  // `GrayText` fill with a `Canvas` ink, as a pressed disabled `IconButton`. It weighs (0,6,0),
  // over the disabled rule above whatever the order.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-tone='selected'\]\[data-variant\]\[data-disabled\]:not\(\[data-pending\]\):is\(\s*\[data-variant='primary'\],\s*\[data-variant='secondary'\]\s*\) \{([^}]*)\}/m,
    contains: ['background: GrayText;', ' color: Canvas;'],
    lacks: ['Highlight'],
  },
  // What the caller puts inside a chosen button (a `Tag`, an icon with a colour of its own) sits
  // inside the opt-out, where its token colours were painted as they are: a light `Tag` pill, a
  // tinted icon at 1.3:1 on the fill. Every descendant takes the button's ink, drops its fill and
  // draws any border in that ink; a disabled or loading button's content follows its `GrayText`. In
  // a pending button only the spinner is left out, as it draws its own track; with a start icon it
  // takes that slot, and the third selector covers the label, badge and end icon that stay in view.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-tone='selected'\]\[data-variant\]:not\(\[data-pending\]\):is\(\s*\[data-variant='primary'\],\s*\[data-variant='secondary'\]\s*\)\s*\*,\n {2}\.root\[data-variant\]\[data-tone\]\[data-disabled\]:not\(\[data-pending\]\) \*,\n {2}\.root\[data-tone='selected'\]\[data-variant\]\[data-pending\]:is\(\s*\[data-variant='primary'\],\s*\[data-variant='secondary'\]\s*\)\s*:is\(\.label, \.badge, \.endIcon\)\s*\* \{([^}]*)\}/m,
    contains: [
      '--button-content-edge: currentcolor;',
      'border-color: var(--button-content-edge) !important;',
      'background-color: transparent !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/Button/Button.module.css'),
  // The browser paints a hovered button's border `Highlight` and a link's not at all, so a
  // `LinkButton` had no hover cue under forced colours. The rule gives it the one a `Button` has
  // (a ghost `Button`'s, painted in the text colour before, turns `Highlight` too). A disabled
  // button keeps its `GrayText` edge.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{\n {4}\.root:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: ['border-color: Highlight;'],
    lacks: [],
  },
  // In High Contrast White the hover border's change is faint: `ButtonText` or `LinkText` to
  // `Highlight` is under 2:1, in Chromium's emulated palette and on Windows alike. So a hovered
  // button's edge thickens as well, by an outline drawn inside its border: nothing moves, and it
  // stays clear of the focus ring outside the box. A focused button keeps its ring instead, as both
  // are the outline; a chosen one keeps its fill.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.root:hover:not\(\s*\[data-disabled\],\s*:focus-visible,\s*\[data-tone='selected'\]:is\(\[data-variant='primary'\], \[data-variant='secondary'\]\)\s*\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // The loading label's own 70% dim would take the `GrayText` label under 7:1. A pending button is
  // left to the rule after this one.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-loading\]:not\(\[data-pending\]\) \.label \{([^}]*)\}/m,
    contains: ['opacity: 1;'],
    lacks: [],
  },
  // A pending button's label is hidden under the spinner by `opacity: 0` alone in forced colours:
  // the `color: transparent` that hides it in the default look reverts to the system text colour.
  // A button that is `loading` as well meets the loading rule's 70% at (0,3,0), which beats the
  // overlay rule's (0,2,0), so the label showed through at 70%; this rule weighs (0,4,0).
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root\[data-pending\] \.pendingOverlay \+ \.label \{([^}]*)\}/m,
    contains: ['opacity: 0;'],
    lacks: [],
  },
  // Nothing follows the block: a normal-mode rule appended after it would win the cascade back, as
  // the block's rules tie with the `@supports` rule and the base rules and win by coming later.
  // Every rule inside the block is indented, so the first `}` at the start of a line closes it.
  {
    file: 'components/Button/Button.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    // The dimmed fill and ink sit inside the `@supports` block, and nothing else in the file mixes a
    // colour: a browser without `color-mix()` keeps the house 0.45 opacity of `.root[data-disabled]`
    // instead of an unset fill at full opacity. The regex takes the `@supports` header and the rule
    // directly inside it, so a rule hoisted out of the block fails to match.
    file: 'components/Button/Button.module.css',
    rule: /^@supports \(color: color-mix\(in srgb, red, blue\)\) \{\n {2}\.root\[data-variant='primary'\]\[data-tone='inverse'\]\[data-disabled\]:not\(\[data-pending\]\) \{([^}]*)\}\n\}/m,
    contains: [
      '--button-inverse-disabled-fill: color-mix(in srgb, var(--color-inverse) 55%, transparent);',
      '--button-inverse-disabled-ink: color-mix(in srgb, var(--color-inverse-text) 50%, transparent);',
      'opacity: 1;',
      ' --button-default-background: var(--button-inverse-disabled-fill);',
      ' --button-default-color: var(--button-inverse-disabled-ink);',
    ],
    lacks: ['opacity: 0.45;'],
  },
  {
    // Outside the `@supports` block nothing reads the two disabled properties, and the house
    // disabled rule keeps its 0.45 opacity for every tone.
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 0.45;'],
    lacks: ['--button-inverse-disabled', 'color-mix'],
  },
  {
    // Hover repaints the accent tone only; a toned fill keeps its colour.
    file: 'components/Button/Button.module.css',
    contains: [
      ".root[data-variant='primary'][data-tone='accent']:hover:not([data-disabled])",
      ".root[data-variant='secondary'][data-tone='accent']:hover:not([data-disabled])",
    ],
    lacks: [
      ".root[data-variant='primary']:hover",
      ".root[data-variant='secondary']:hover",
      /\[data-tone='(?:inverse|selected)'\]:hover/,
    ],
  },

  // `Button`'s fill hooks: `--button-fill`, `--button-fill-hover`, `--button-label-color` and
  // `--button-label-color-hover`, set from a consumer's class. The variant, tone and state rules
  // set only the library's defaults (`--button-default-background`, `--button-default-color`), and
  // one rule paints them, under the hook for the state. The rows above pin each default by its full
  // private name; these pin the hooks and the paint, a declaration with a leading space so a longer
  // property name cannot match it. Nothing in the file declares a hook, so a consumer's class wins
  // in every state at any weight, with no `[data-tone]` to match.
  {
    file: 'components/Button/Button.module.css',
    contains: [
      'var(--button-fill)',
      'var(--button-fill-hover, var(--button-fill))',
      'var(--button-label-color)',
      'var(--button-label-color-hover, var(--button-label-color))',
    ],
    lacks: [/--button-(?:fill|label-color)(?:-hover)?\s*:/],
  },
  {
    // At rest the hook in force is the rest pair.
    file: 'components/Button/Button.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      ' --button-state-fill: var(--button-fill);',
      ' --button-state-label-color: var(--button-label-color);',
    ],
    lacks: [],
  },
  {
    // The one rule that paints the root's fill and ink, at (0,2,0), the weight of today's variant
    // rules: under the state's hook, the state's default.
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant\] \{([^}]*)\}/m,
    contains: [
      ' background: var(--button-state-fill, var(--button-default-background));',
      ' color: var(--button-state-label-color, var(--button-default-color));',
    ],
    lacks: [],
  },
  {
    // Hovered, the hook in force is the hover pair, each falling back to its rest hook, so a consumer
    // who sets only the rest pair keeps it on hover instead of meeting the accent hover. Inside the
    // `@media (hover: hover)` block (two-space indent), as every other hover rule.
    file: 'components/Button/Button.module.css',
    rule: /^ {2}\.root:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [
      ' --button-state-fill: var(--button-fill-hover, var(--button-fill));',
      ' --button-state-label-color: var(--button-label-color-hover, var(--button-label-color));',
    ],
    lacks: [],
  },
  {
    // The (0,5,0) accent hover sets the default only: it paints nothing, so it outranks no
    // consumer's fill (WBW's danger button met it at #E0433B).
    file: 'components/Button/Button.module.css',
    rule: /^ {2}\.root\[data-variant='primary'\]\[data-tone='accent'\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [' --button-default-background: var(--color-accent-hover);'],
    lacks: [/(?:^|[\s{;])background(?:-color)?\s*:/, /(?:^|[\s{;])color\s*:/],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^ {2}\.root\[data-variant='secondary'\]\[data-tone='accent'\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [' --button-default-background: var(--color-surface-2);'],
    lacks: [/(?:^|[\s{;])background(?:-color)?\s*:/],
  },
  {
    // A row's press paints its hover surface, so it takes the hover pair too, fill and label (on a
    // touch screen, where no hover rule runs, as well).
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='row'\]:active:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [
      ' --button-state-fill: var(--button-fill-hover, var(--button-fill));',
      ' --button-state-label-color: var(--button-label-color-hover, var(--button-label-color));',
      ' --button-default-background: var(--color-surface-2);',
    ],
    lacks: [/(?:^|[\s{;])background(?:-color)?\s*:/],
  },
  {
    // The disabled inverse primary dims a consumer's pair as it dims its own: 55% of the fill, 50%
    // of the ink. With no hook set the mix is invalid and the dimmed default shows. It repeats the
    // paint, so that state weighs (0,5,0) as in 0.12: a consumer's direct `background` under that
    // weight cannot show at full strength on a button that looks enabled.
    file: 'components/Button/Button.module.css',
    rule: /^@supports \(color: color-mix\(in srgb, red, blue\)\) \{\n {2}\.root\[data-variant='primary'\]\[data-tone='inverse'\]\[data-disabled\]:not\(\[data-pending\]\) \{([^}]*)\}\n\}/m,
    contains: [
      ' --button-state-fill: color-mix(in srgb, var(--button-fill) 55%, transparent);',
      ' --button-state-label-color: color-mix(in srgb, var(--button-label-color) 50%, transparent);',
      ' background: var(--button-state-fill, var(--button-default-background));',
      ' color: var(--button-state-label-color, var(--button-default-color));',
    ],
    lacks: [],
  },
  {
    // The rest defaults of the three untoned variants (the row's is pinned with its other rows).
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='primary'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-accent);',
      ' --button-default-color: var(--color-accent-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='secondary'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: var(--color-surface-raised);',
      ' --button-default-color: var(--color-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='ghost'\] \{([^}]*)\}/m,
    contains: [
      ' --button-default-background: transparent;',
      ' --button-default-color: var(--color-link);',
    ],
    lacks: [],
  },
  {
    // The private properties the file may declare, by name: a misspelt default
    // (`--button-defualt-background`) or a stray one (`--button-fill-background`) is never read by
    // the paint, and the rows above, which look for the right name, would not see it.
    file: 'components/Button/Button.module.css',
    contains: [],
    lacks: [
      /(?:^|[\s{;])--button-(?!(?:default-background|default-color|state-fill|state-label-color|inverse-disabled-fill|inverse-disabled-ink|lg-padding-inline|content-edge)\s*:)[\w-]+\s*:/,
    ],
  },
  // `Button`'s elevation hook, `--button-shadow`: a consumer's class gives any variant a shadow (a
  // comma list, so an inset ring can ride with it). The base read is `:where(.root)`, at (0,0,0);
  // the primary and the inverse primary read it first over `--shadow-action` and
  // `--shadow-action-inverse`, at the weight they had. Nothing declares the hook, so a class that
  // sets it wins in every state. Forced colours drop every shadow, and the chosen opt-out clears it.
  {
    file: 'components/Button/Button.module.css',
    contains: [' var(--button-shadow, '],
    lacks: [/--button-shadow\s*:/],
  },
  {
    // Every variant reads the hook, with today's `none` under it, at zero weight: a secondary,
    // ghost or row that sets no hook draws no shadow, and a consumer's own unlayered `box-shadow` on
    // one, at any weight above zero and in any order, still wins, as when nothing was declared. A
    // rule in a cascade layer, or a zero-weight tie loaded first, now loses there.
    file: 'components/Button/Button.module.css',
    rule: /^:where\(\.root\) \{([^}]*)\}/m,
    contains: [' box-shadow: var(--button-shadow, none);'],
    lacks: [],
  },
  {
    // `.root` itself declares no shadow, so the base read cannot drift back to (0,1,0), where a
    // consumer's element selector or an equal-weight rule loaded first would lose to it.
    file: 'components/Button/Button.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [],
    // A declaration, not the word: `transition-property` names `box-shadow` too.
    lacks: [/(?:^|[\s{;])box-shadow\s*:/],
  },
  {
    // Nor does a secondary, ghost or row variant rule: one there, at (0,2,0) or more, would beat a
    // consumer's (0,1,x) `box-shadow` on that variant, which wins on base.
    file: 'components/Button/Button.module.css',
    contains: [],
    lacks: [/^\.root\[data-variant='(?:secondary|ghost|row)'\][^{]*\{[^}]*box-shadow\s*:/m],
  },
  {
    // Before the forced-colours block every `box-shadow` reads the hook, so no state or tone draws
    // a shadow of its own over a consumer's.
    file: 'components/Button/Button.module.css',
    rule: /^([\s\S]*?)^@media \(forced-colors: active\) \{/m,
    contains: [],
    lacks: [/(?:^|[\s{;])box-shadow\s*:(?!\s*var\(--button-shadow, )/m],
  },
  {
    // Outside the forced-colours block nothing else paints the root's fill or ink: every variant,
    // tone and state goes through the hooks. The only other inks are on descendants, the pending
    // label's transparent one and the row's muted end icon. (The forced block paints system colours
    // over all of it, at (0,4,0) and above.)
    file: 'components/Button/Button.module.css',
    rule: /^([\s\S]*?)^@media \(forced-colors: active\) \{/m,
    contains: [],
    lacks: [
      /(?:^|[\s{;])background(?:-color)?\s*:(?!\s*var\(--button-state-fill, var\(--button-default-background\)\);)/m,
      /(?:^|[\s{;])color\s*:(?!\s*(?:var\(--button-state-label-color, var\(--button-default-color\)\)|transparent|var\(--color-text-muted\));)/m,
    ],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-size='lg'\] \{([^}]*)\}/m,
    contains: [
      '--button-lg-padding-inline: calc(var(--space-5) + var(--space-1));',
      'min-height: 3rem;',
      'padding: var(--space-2) var(--button-lg-padding-inline);',
      'font-size: var(--text-lg);',
      ...displayRole,
    ],
    lacks: [anyWeightLiteral, 'var(--font-sans)', 'padding: var(--space-3)'],
  },
  {
    // The label-to-count distance is the button's own `gap`; the badge adds no margin of its own.
    file: 'components/Button/Button.module.css',
    rule: /^\.badge \{([^}]*)\}/m,
    contains: ['display: inline-flex;'],
    lacks: ['margin'],
  },

  // `Button`'s list-row variant (plan L2, Task 15; O-21, L2-19). A row is as wide as the box it
  // sits in, start-aligned, with no fill or border at rest, the 44 px touch floor where R17 lowers
  // `--size-control` for the other variants, and `--color-surface-2` on hover and press. jsdom
  // loads no CSS, so these rows are where the full width is pinned; Task 14 measures it.
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='row'\] \{([^}]*)\}/m,
    contains: [
      'display: flex;',
      'width: 100%;',
      'justify-content: flex-start;',
      'text-align: start;',
      'white-space: normal;',
      'min-height: var(--size-touch);',
      'padding: var(--space-2) var(--space-3);',
      'border-color: transparent;',
      'border-radius: var(--radius-md);',
      ' --button-default-background: transparent;',
      ' --button-default-color: var(--color-text);',
    ],
    lacks: ['--size-control', '--radius-control', '--radius-full', '--color-link'],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='row'\] \.label \{([^}]*)\}/m,
    contains: ['flex: 1 1 auto;', 'min-width: 0;'],
    lacks: [],
  },
  {
    // Hover sits inside the `@media (hover: hover)` block (two-space indent); the press is outside
    // it, so a touch press paints too, and it also drops the 2 % shrink that would move both edges
    // of a full-width row.
    file: 'components/Button/Button.module.css',
    rule: /^ {2}\.root\[data-variant='row'\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [' --button-default-background: var(--color-surface-2);'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='row'\]:active:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: [' --button-default-background: var(--color-surface-2);', 'transform: none;'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    contains: [
      "[data-variant='row']:hover:not([data-disabled])",
      "[data-variant='row']:active:not([data-disabled])",
      'var(--color-surface-2)',
      '.endIcon',
      'var(--color-text-muted)',
    ],
    lacks: [],
  },
  {
    // The two icon slots share one rule: a decorative holder that never shrinks and sizes its glyph.
    // The end icon is pushed to the row's end by the label, and only the row draws it in the muted
    // ink.
    file: 'components/Button/Button.module.css',
    rule: /^\.icon,\n\.endIcon \{([^}]*)\}/m,
    contains: ['display: inline-flex;', 'flex: none;'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.icon > svg,\n\.endIcon > svg \{([^}]*)\}/m,
    contains: ['width: 1rem;', 'height: 1rem;'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='row'\] \.endIcon \{([^}]*)\}/m,
    contains: ['color: var(--color-text-muted);'],
    lacks: [],
  },

  // `Button`'s leading icon and pending state (plan L2, Task 16; O-22, L2-20). A pending button
  // keeps the label in the layout and the accessible name, so the label is hidden with `opacity`
  // and a transparent ink, never `visibility`; the spinner's head reads the accent, which vanishes
  // on the accent fill, so the primary variant hands it the button's own ink; the pending look
  // lifts the disabled dimming; and the inverse primary's dimmed fill leaves a pending button
  // alone. jsdom loads no CSS, so these rows pin it and Task 14 checks the name in the browser.
  {
    file: 'components/Button/Button.module.css',
    contains: ['.icon > svg', '--color-accent: currentcolor', ':not([data-pending])'],
    lacks: [],
  },
  {
    // One rule for both places the spinner sits: the start slot and the overlay.
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-variant='primary'\] \.icon,\n\.root\[data-variant='primary'\] \.pendingOverlay \{([^}]*)\}/m,
    contains: ['--color-accent: currentcolor;'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.root\[data-pending\] \{([^}]*)\}/m,
    contains: ['position: relative;', 'opacity: 1;', 'cursor: progress;'],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.pendingOverlay \{([^}]*)\}/m,
    contains: [
      'position: absolute;',
      'inset: 0;',
      'display: flex;',
      'align-items: center;',
      'justify-content: center;',
      'pointer-events: none;',
    ],
    lacks: [],
  },
  {
    file: 'components/Button/Button.module.css',
    rule: /^\.pendingOverlay \+ \.label \{([^}]*)\}/m,
    contains: ['opacity: 0;', 'color: transparent;'],
    lacks: ['visibility'],
  },
  {
    // The badge and the end icon hide under the spinner too, by opacity: the badge is named.
    file: 'components/Button/Button.module.css',
    rule: /^\.pendingOverlay ~ \.badge,\n\.pendingOverlay ~ \.endIcon \{([^}]*)\}/m,
    contains: ['opacity: 0;'],
    lacks: ['visibility', 'display'],
  },

  // `Skeleton`'s radius hook (plan L2, Task 16; O-22): a consumer rounds the text and block bars
  // through `--skeleton-radius`, each falling back to the step it read before; the circle keeps
  // the full radius and never reads the hook.
  {
    file: 'components/Skeleton/Skeleton.module.css',
    contains: [
      'var(--skeleton-radius, var(--radius-sm))',
      'var(--skeleton-radius, var(--radius-md))',
    ],
    lacks: [],
  },
  {
    file: 'components/Skeleton/Skeleton.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['border-radius: var(--skeleton-radius, var(--radius-sm));'],
    lacks: [],
  },
  {
    file: 'components/Skeleton/Skeleton.module.css',
    rule: /^\.root\[data-variant='block'\] \{([^}]*)\}/m,
    contains: ['border-radius: var(--skeleton-radius, var(--radius-md));'],
    lacks: [],
  },
  {
    file: 'components/Skeleton/Skeleton.module.css',
    rule: /^\.root\[data-variant='circle'\] \{([^}]*)\}/m,
    contains: ['var(--radius-full)'],
    lacks: ['--skeleton-radius'],
  },

  // `IconButton`'s `soft` variant: a quiet fill that reads the surface roles, a hover one step up,
  // the one consumer hook (L2-17, `--icon-button-shadow`, on `soft` only) and the 16 px glyph in
  // both sizes (L2-12).
  {
    file: 'components/IconButton/IconButton.module.css',
    contains: [
      "[data-variant='soft']",
      'var(--color-surface-3)',
      "[data-variant='soft'] .icon > svg",
      'var(--icon-button-shadow, none)',
    ],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='soft'\] \{([^}]*)\}/m,
    contains: [
      'background: var(--color-surface-2);',
      'color: var(--color-text);',
      'border-color: transparent;',
      'box-shadow: var(--icon-button-shadow, none);',
    ],
    lacks: [],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='soft'\] \.icon > svg \{([^}]*)\}/m,
    contains: ['width: 1rem;', 'height: 1rem;'],
    lacks: [],
  },
  {
    // The hook is read on `soft` alone: the base, secondary and primary rules do not read it (ghost
    // has no rule of its own beyond its hover).
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [],
    lacks: ['--icon-button-shadow'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='secondary'\] \{([^}]*)\}/m,
    contains: [],
    lacks: ['--icon-button-shadow'],
  },
  {
    file: 'components/IconButton/IconButton.module.css',
    rule: /^\.root\[data-variant='primary'\] \{([^}]*)\}/m,
    contains: [],
    lacks: ['--icon-button-shadow'],
  },

  // `Segmented`'s badge slot (contract §2.2, styled as `Button`'s badge), the full-width group
  // (L2-17) and the one consumer hook on the chosen option, `--segmented-pressed-shadow`.
  {
    // As on `Button`: the option's `gap` spaces the count from the label, the badge adds no margin.
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.badge \{([^}]*)\}/m,
    contains: ['display: inline-flex;'],
    lacks: ['margin'],
  },
  {
    // A pill in the chosen option is drawn as the option's inverse: every token a `Tag` reads is
    // re-pointed to the selected pair, so it stays legible on `--color-selected`.
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-pressed\] \.badge \{([^}]*)\}/m,
    contains: [
      '--color-surface-2: var(--color-selected-text);',
      '--color-accent-soft: var(--color-selected-text);',
      '--color-border: transparent;',
      '--color-border-accent: transparent;',
      '--color-text: var(--color-selected);',
      '--color-text-muted: var(--color-selected);',
    ],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root\[data-fill\] \{([^}]*)\}/m,
    contains: ['display: flex;', 'width: 100%;'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.root\[data-fill\] \.option \{([^}]*)\}/m,
    contains: ['flex: 1 1 0;'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-pressed\] \{([^}]*)\}/m,
    contains: ['box-shadow: var(--segmented-pressed-shadow, none);'],
    lacks: [],
  },
  {
    // The hook is read on the chosen option alone.
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option \{([^}]*)\}/m,
    contains: [],
    lacks: ['--segmented-pressed-shadow'],
  },

  // `Dialog`'s header slots, pinned sheet footer, grab handle and heading hooks (contract §2.2,
  // L2-17). Its close control wears the shared close circle (the rows below).
  {
    file: 'components/Dialog/Dialog.module.css',
    contains: [
      'margin-top: auto',
      'flex: 1 1 auto',
      'var(--color-sheet-handle)',
      'var(--dialog-heading-size, var(--text-h3))',
      'var(--dialog-heading-tracking, var(--tracking-heading))',
      'var(--dialog-heading-leading, var(--leading-snug))',
      'h4.heading',
      'var(--sheet-handle-width, 2.5rem)',
    ],
    lacks: [],
  },
  // The close circle `Dialog`'s close and `SearchField`'s clear control wear (L2-21 / O-33, PF-8):
  // drawn at `--size-close` by a three-class rule that beats `IconButton`'s
  // `.root[data-size='sm']`, and a `::before` grows its pointer target to `--size-touch` without
  // changing the drawn size.
  {
    file: 'styles/closeCircle.module.css',
    rule: /^\.close\[data-variant\]\[data-size\] \{([^}]*)\}/m,
    contains: [
      'position: relative;',
      'min-height: var(--size-close);',
      'min-width: var(--size-close);',
    ],
    lacks: ['--size-touch', '--size-control'],
  },
  {
    file: 'styles/closeCircle.module.css',
    rule: /^\.close\[data-variant\]\[data-size\]::before \{([^}]*)\}/m,
    contains: ["content: '';", 'position: absolute;', 'inset: calc(50% - var(--size-touch) / 2);'],
    lacks: [],
  },
  {
    // The mock centres every close-circle header row, so the row centres its children.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.header \{([^}]*)\}/m,
    contains: ['display: flex;', 'align-items: center;'],
    lacks: ['flex-start'],
  },
  {
    // The body pads the focus ring's room and takes it back as a negative margin, so a focused
    // control at its edge is not clipped by `overflow-y: auto` and the layout does not move.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.body \{([^}]*)\}/m,
    contains: [
      '--dialog-body-ring-room: calc(var(--focus-ring-width) + var(--focus-ring-offset));',
      '--dialog-body-ring-reach: calc(var(--dialog-body-ring-room) * -1);',
      'margin: var(--dialog-body-ring-reach);',
      'padding: var(--dialog-body-ring-room);',
      'overflow-y: auto;',
    ],
    lacks: [],
  },
  {
    // A body that overflows is a Tab stop; its ring is drawn inward, inside the ring room.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.body:focus-visible \{([^}]*)\}/m,
    contains: ['outline-offset: calc(-1 * var(--focus-ring-width));'],
    lacks: [],
  },
  {
    // The sheet pin, one row per rule. The footer's own rule is told apart from the grouped one by
    // what precedes it: the grouped rule's last selector follows a comma.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\[data-popup='sheet'\] > \.header,\n\[data-popup='sheet'\] > \.description,\n\[data-popup='sheet'\] > \.footer \{([^}]*)\}/m,
    contains: ['flex: none;'],
    lacks: ['margin-top', 'min-height'],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\[data-popup='sheet'\] > \.body \{([^}]*)\}/m,
    contains: ['flex: 1 1 auto;', 'min-height: 0;'],
    lacks: ['flex: none'],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /(?<!,\n)^\[data-popup='sheet'\] > \.footer \{([^}]*)\}/m,
    contains: ['margin-top: auto;'],
    lacks: ['flex: none'],
  },
  // A close whose opening ring is held back (`quietFocus`) but which Chromium also marks
  // `:focus-visible` (a trigger-less quiet open, a mouse reopen from a keyboard-focused trigger)
  // takes the same forced-colours hover edge as an ordinary close: `IconButton`'s 3 px `Highlight`
  // band skips a focused button, whose ring is the outline, and the quiet rule removes that ring,
  // which left only the browser's 1 px `Highlight` border. Inside the hover gate, under forced
  // colours only.
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.closeButton\[data-quiet-focus\]:focus-visible:hover \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Nothing follows the forced block: a normal-mode rule after it would win the cascade back.
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.headerEnd \{([^}]*)\}/m,
    contains: ['margin-inline-start: auto;', 'display: flex;', 'gap: var(--space-2);'],
    lacks: [],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.handle \{([^}]*)\}/m,
    contains: [
      'width: var(--sheet-handle-width, 2.5rem);',
      'height: var(--sheet-handle-height, 0.3125rem);',
      'align-self: center;',
      'flex: none;',
      'border-radius: var(--radius-full);',
      'background: var(--color-sheet-handle);',
    ],
    lacks: [],
  },
  // `Dialog`'s padding hooks (V-m3): `--sheet-padding-block-start`, `--sheet-padding-inline`,
  // `--sheet-handle-gap` and `--drawer-padding-inline`, each defaulting to the step it replaces.
  // Each placement declares `--dialog-surface-padding-inline`, which the header and the body read.
  // The entries carry a leading space, so a longer property name cannot match them.
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='dialog'\] \{([^}]*)\}/m,
    contains: [' --dialog-surface-padding-inline: var(--space-5);', ' padding: var(--space-5);'],
    lacks: ['--sheet-padding', '--drawer-padding', '--dialog-padding'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\] \{([^}]*)\}/m,
    contains: [
      ' --dialog-surface-padding-inline: var(--space-5);',
      ' padding-block: var(--space-5);',
      ' padding-inline: var(--dialog-surface-padding-inline);',
      // The gap the handle's margin takes back is the sheet's own.
      ' gap: var(--space-4);',
    ],
    lacks: [' padding:', '--sheet-padding', '--drawer-padding', '--dialog-padding'],
  },
  {
    // The bottom sheet's hooks, on the bottom side alone, so none reaches the drawer.
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\]\[data-side='bottom'\] \{([^}]*)\}/m,
    contains: [
      ' --dialog-surface-padding-inline: var(--sheet-padding-inline, var(--space-5));',
      // The block-end padding adds Drawer's on-screen keyboard height, `0px` with no keyboard up.
      ' --dialog-sheet-padding-block-end: calc(var(--space-5) + var(--drawer-keyboard-inset, 0px));',
      // The two values of `padding-block`, which Prettier breaks across lines.
      ' padding-block: var(--sheet-padding-block-start, var(--space-5))',
      'var(--dialog-sheet-padding-block-end);',
    ],
    lacks: [' padding:', ' padding-block-', ' padding-inline', '--drawer-padding'],
  },
  {
    file: 'styles/popup.module.css',
    rule: /^\.surface\[data-popup='sheet'\]\[data-side='end'\] \{([^}]*)\}/m,
    contains: [' --dialog-surface-padding-inline: var(--drawer-padding-inline, var(--space-5));'],
    lacks: [' padding', '--sheet-padding', '--drawer-keyboard-inset'],
  },
  {
    // No registered custom properties: the hooks take a length with a unit.
    file: 'styles/popup.module.css',
    contains: [],
    lacks: ['@property', '--dialog-surface-padding-block'],
  },
  {
    // The close's 44 px target reaches 4 px past its 36 px circle, and its square corner clears
    // the popup's rounded corner 0.293 r in from both edges. Under a thinner inline padding the
    // header pads the rest at its inline end; at the default 24 px the room is `0px`.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.header \{([^}]*)\}/m,
    contains: [
      ' --dialog-close-reach: calc((var(--size-touch) - var(--size-close)) / 2);',
      ' --dialog-close-corner: calc(var(--radius-dialog) * 0.293);',
      wrappedDeclaration(
        ' --dialog-header-room-inline-end: max(0px, calc(var(--dialog-close-reach) + var(--dialog-close-corner) - var(--dialog-surface-padding-inline)));',
      ),
      ' padding-inline-end: var(--dialog-header-room-inline-end);',
    ],
    lacks: [' padding:', ' padding-inline:', ' padding-block', 'header-room-block'],
  },
  {
    // Only the inline end has a room: no hook moves a header's block edges.
    file: 'components/Dialog/Dialog.module.css',
    contains: [],
    lacks: ['.header:first-child', '.header:last-child', '.body:last-child', '@property'],
  },
  {
    // The body's ring room reaches past the content edge by its negative margin; under an inline
    // padding thinner than the room the margin takes back only the padding, so the popup does not
    // scroll sideways. At the default it is the whole room.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.body \{([^}]*)\}/m,
    contains: [
      wrappedDeclaration(
        ' --dialog-body-ring-reach-inline: calc(min(var(--dialog-body-ring-room), var(--dialog-surface-padding-inline)) * -1);',
      ),
      ' margin-inline: var(--dialog-body-ring-reach-inline);',
    ],
    lacks: [],
  },
  {
    // `--sheet-handle-gap` replaces the sheet's `--space-4` gap under the handle: the handle's end
    // margin is the hook less that gap, `0px` by default.
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.handle \{([^}]*)\}/m,
    contains: [
      ' --dialog-handle-gap-shift: calc(var(--sheet-handle-gap, var(--space-4)) - var(--space-4));',
      ' margin-block-end: var(--dialog-handle-gap-shift);',
    ],
    lacks: [' margin:', ' margin-block:', '--dialog-handle-gap:'],
  },
  {
    // `base.css` tracks `h1` to `h3` only, so an `h4` heading keeps the browser's `normal`; the hook
    // still moves it (the default of the hook on `h4.heading` is `normal`, not the heading tracking).
    file: 'components/Dialog/Dialog.module.css',
    rule: /^h4\.heading \{([^}]*)\}/m,
    contains: ['letter-spacing: var(--dialog-heading-tracking, normal);'],
    lacks: ['--tracking-heading'],
  },
  {
    file: 'components/Dialog/Dialog.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [
      'font-size: var(--dialog-heading-size, var(--text-h3));',
      'letter-spacing: var(--dialog-heading-tracking, var(--tracking-heading));',
      'line-height: var(--dialog-heading-leading, var(--leading-snug));',
    ],
    lacks: [],
  },

  // The affix pieces (`field.module.css`, PF-9): a wrapper that wears `.control` plus `.affix`, an
  // input that wears `.affixInput`, a glyph that wears `.affixIcon`. One ring, drawn on the wrapper
  // and never on the input; one placeholder colour, because the input has no `.control` to give it.
  {
    file: 'styles/field.module.css',
    rule: /^\.affix \{([^}]*)\}/m,
    // The pill's non-input area says text, as a press there focuses the input.
    contains: ['gap: var(--space-2);', 'cursor: text;'],
    // The padding and the floor stay `.control`'s: a single-class re-declaration would tie with it.
    lacks: ['padding', 'min-height'],
  },
  // A focused field shows one border in the focus colour: the outline lies on the border, not
  // outside it, and no accent border sits inside a ring.
  {
    file: 'styles/field.module.css',
    rule: /^\.control:focus-visible \{([^}]*)\}/m,
    contains: [
      'border-color: var(--color-focus);',
      'outline: var(--focus-ring-width) solid var(--color-focus);',
      'outline-offset: calc(-1 * var(--focus-ring-width));',
    ],
    lacks: ['--color-accent', '--focus-ring-offset'],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affix:has\(> \.affixInput:focus-visible\) \{([^}]*)\}/m,
    contains: [
      'border-color: var(--color-focus);',
      'outline: var(--focus-ring-width) solid var(--color-focus);',
      'outline-offset: calc(-1 * var(--focus-ring-width));',
    ],
    lacks: ['--color-accent', '--focus-ring-offset'],
  },
  {
    file: 'components/Upload/Upload.module.css',
    rule: /^\.input:focus-visible \+ \.face \{([^}]*)\}/m,
    contains: [
      'border-color: var(--color-focus);',
      'outline: var(--focus-ring-width) solid var(--color-focus);',
      'outline-offset: calc(-1 * var(--focus-ring-width));',
    ],
    lacks: ['--color-accent', '--focus-ring-offset'],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affixInput \{([^}]*)\}/m,
    contains: [
      'flex: 1;',
      'align-self: stretch;',
      'min-width: 0;',
      'padding: 0;',
      'border: 0;',
      'background: transparent;',
    ],
    lacks: ['outline'],
  },
  {
    // Two classes' worth of weight over `base.css`'s `:focus-visible` ring, whatever the bundle order,
    // and only where `:has()` draws the pill's ring instead.
    file: 'styles/field.module.css',
    rule: /^@supports selector\(:has\(\*\)\) \{\n {2}\.affixInput:focus-visible \{([^}]*)\}/m,
    contains: ['outline: none;'],
    lacks: [],
  },
  {
    // A disabled input would show the browser's arrow over the wrapper's `not-allowed`; `:disabled`
    // reaches `SearchField`'s plain input too.
    file: 'styles/field.module.css',
    rule: /^\.affixInput:disabled \{([^}]*)\}/m,
    contains: ['cursor: not-allowed;'],
    lacks: [],
  },
  {
    // `TimePicker`'s leading icon opens the picker, so the browser's own button is hidden.
    file: 'styles/field.module.css',
    rule: /^\.affix\[data-icon-opens-picker\] > \.affixInput::-webkit-calendar-picker-indicator \{([^}]*)\}/m,
    contains: ['display: none;'],
    lacks: [],
  },
  {
    // The icon that opens the picker shows a pointer, unless the field is disabled.
    file: 'styles/field.module.css',
    rule: /^\.affix\[data-icon-opens-picker\]:not\(:has\(> \.affixInput\[data-disabled\]\)\) > \.affixIcon \{([^}]*)\}/m,
    contains: ['cursor: pointer;'],
    lacks: [],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affixInput::placeholder \{([^}]*)\}/m,
    contains: ['color: var(--color-text-subtle);'],
    lacks: [],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affixIcon \{([^}]*)\}/m,
    contains: ['display: inline-flex;', 'flex: none;', 'color: var(--color-text-muted);'],
    // `Select`'s start icon wears this rule too, so its content alone sets its height.
    lacks: [blockSizing],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affixIcon > svg \{([^}]*)\}/m,
    contains: ['width: 1rem;', 'height: 1rem;'],
    lacks: [],
  },

  // `TextInput` and `TimePicker` with a leading icon (L2-18): the wrapper is not the input, so the
  // input's `data-invalid` and `data-disabled` are read through `:has`, repeating `.control`'s own
  // declarations. Both rules weigh (0,3,0), the focus ring's weight, and follow it, so an invalid
  // focused field keeps the danger border as a bare `.control` one does.
  {
    file: 'styles/field.module.css',
    contains: [
      '.affix:has(> .affixInput:focus-visible)',
      '.affix:has(> .affixInput[data-invalid])',
      '.affix:has(> .affixInput[data-disabled])',
      'var(--focus-ring-width)',
    ],
    lacks: [],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affix:has\(> \.affixInput\[data-invalid\]\) \{([^}]*)\}/m,
    contains: [
      'border-color: var(--color-danger-border);',
      'background: var(--color-danger-surface);',
    ],
    lacks: [],
  },
  {
    file: 'styles/field.module.css',
    rule: /^\.affix:has\(> \.affixInput\[data-disabled\]\) \{([^}]*)\}/m,
    contains: ['cursor: not-allowed;', 'opacity: 0.55;'],
    lacks: [],
  },
  {
    // `PickerField`'s icon at the start: the trigger packs its parts to the start instead of
    // spreading them across it, and says so through the attribute.
    file: 'components/Field/PickerField.module.css',
    contains: ["[data-icon-placement='start']"],
    lacks: [],
  },
  {
    file: 'components/Field/PickerField.module.css',
    rule: /^\.trigger\[data-icon-placement='start'\] \{([^}]*)\}/m,
    // One gap after a leading icon across `DatePicker`, `TextInput` and `TimePicker`.
    contains: ['justify-content: flex-start;', 'gap: var(--space-2);'],
    lacks: [],
  },

  // `SearchField` (L2-8, PF-8): the pill is one height with or without the clear control. Its
  // padding-block is zero, so the `--size-touch` floor alone sets it (`.control`'s); the clear
  // control is drawn at `--size-close` rather than a 40 px `IconButton` floor, and the 44 px hit
  // area is an absolutely positioned `::before` that adds nothing to the layout.
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.root \.box \{([^}]*)\}/m,
    contains: [
      'padding-block: 0;',
      'padding-inline: var(--space-4) var(--space-1);',
      // The larger of the touch floor and the clear circle plus the pill's two 1px borders, so a
      // larger root font (the circle is `rem`, the floor `px`) cannot make the circle outgrow it.
      'min-height: max(var(--size-touch), calc(var(--size-close) + 2px));',
    ],
    lacks: ['gap'],
  },
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.root\[data-size='sm'\] \.box \{([^}]*)\}/m,
    // The same `max()` over the small floor: the md rule above reads `--size-touch`, this one never.
    contains: ['min-height: max(var(--size-control-sm), calc(var(--size-close) + 2px));'],
    lacks: ['padding', '--size-touch'],
  },
  {
    // The small pill's target stops at the pill's inner edge, not the shared circle's 44 px. Four
    // classes' worth of weight, over the shared rule's three.
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.root\[data-size='sm'\] \.clear\[data-size\]::before \{([^}]*)\}/m,
    contains: ['inset-block: -1px;'],
    lacks: [],
  },
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.input \{([^}]*)\}/m,
    contains: ['appearance: none;', ...bodyRole],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.input::-webkit-search-cancel-button \{([^}]*)\}/m,
    contains: ['appearance: none;'],
    lacks: [],
  },
  {
    // No bare `.box` rule: every declaration the box adds sits under `.root`, out-ranking `.control`.
    file: 'components/SearchField/SearchField.module.css',
    contains: [],
    lacks: [/^\.box\b/m],
  },
  // The clear control's hover is one surface step off the input's, so it shows where a theme gives
  // the input `--color-surface-2`; the small pill's keyboard ring is drawn inward.
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^@media \(hover: hover\) \{\n {2}\.root \.clear\[data-size\]:hover:not\(\[data-disabled\]\) \{([^}]*)\}/m,
    contains: ['background: var(--color-surface-3);'],
    lacks: ['--color-surface-2'],
  },
  {
    file: 'components/SearchField/SearchField.module.css',
    rule: /^\.root\[data-size='sm'\] \.clear:focus-visible \{([^}]*)\}/m,
    contains: ['outline-offset: calc(-1 * var(--focus-ring-width));'],
    lacks: [],
  },

  // `Avatar` sizes from its two consumer hooks over the five presets, and wears the theme's six
  // fill and ink pairs through `data-color`. The hooks are read, never declared, so only this row
  // and the dist scan's allow-list stand between a misspelt one and a silent fallback.
  {
    file: 'components/Avatar/Avatar.module.css',
    contains: [
      'inline-size: var(--avatar-size, var(--avatar-preset));',
      'block-size: var(--avatar-size, var(--avatar-preset));',
      'font-size: var(--avatar-font-size, var(--avatar-preset-font));',
      '--avatar-preset: 1.5rem;',
      '--avatar-preset: 1.75rem;',
      '--avatar-preset: 2.5rem;',
      '--avatar-preset: 4rem;',
      '--avatar-preset: 6rem;',
      ...[1, 2, 3, 4, 5, 6].flatMap((index) => [
        `.root[data-color='${index}']`,
        `background: var(--color-avatar-fill-${index});`,
        `color: var(--color-avatar-ink-${index});`,
      ]),
    ],
    lacks: [],
  },

  // `Collapsible`'s heading is a display reader (the four declarations and nothing else of the
  // role: its tracking and leading stay its own) at one consumer hook, which is read here and
  // never declared, so only this row and the dist scan's allow-list stand between a misspelt hook
  // and a silent fallback. The chevron turns on the motion tokens.
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [
      ...displayRole,
      'font-size: var(--collapsible-heading-size, var(--text-md));',
      'letter-spacing: var(--tracking-heading);',
      'line-height: var(--leading-snug);',
      'color: var(--color-text);',
    ],
    lacks: [anyWeightLiteral, '--tracking-display', '--leading-display'],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger \{([^}]*)\}/m,
    contains: [
      'position: relative;',
      'display: flex;',
      'align-items: center;',
      'gap: var(--space-2);',
      'width: 100%;',
      // Two consumer hooks, read here and never declared, so a misspelt one falls back silently
      // past everything but this row and the dist scan's allow-list. Both default to no padding.
      'padding-block: var(--collapsible-trigger-padding-block, 0);',
      'padding-inline: var(--collapsible-trigger-padding-inline, 0);',
      'background: transparent;',
    ],
    lacks: ['padding: 0;'],
  },
  // The pointer target is at least 24 px tall (WCAG 2.5.8) without a taller row: the pseudo-element
  // adds only what the row lacks, and by default the row has no padding.
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger::before \{([^}]*)\}/m,
    contains: [
      "content: '';",
      'position: absolute;',
      'inset-inline: 0;',
      'inset-block: min(0px, calc((100% - 1.5rem) / 2));',
    ],
    lacks: ['--size-touch'],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger\[data-disabled\] \{([^}]*)\}/m,
    contains: ['cursor: not-allowed;'],
    // The button itself is not dimmed, so a ring round it keeps its strength; what it shows is.
    lacks: ['opacity'],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger\[data-disabled\] > \* \{([^}]*)\}/m,
    contains: ['opacity: 0.45;'],
    lacks: [],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.chevron \{([^}]*)\}/m,
    contains: [
      'width: 1rem;',
      'height: 1rem;',
      'margin-inline-start: auto;',
      'color: var(--color-text-muted);',
      'transition-duration: var(--motion-duration-1);',
      'transition-timing-function: var(--motion-ease);',
    ],
    lacks: [],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger\[data-panel-open\] \.chevron \{([^}]*)\}/m,
    contains: ['transform: rotate(180deg);'],
    lacks: [],
  },
  // `chevron="end-down"`: closed, the down glyph turns a quarter to the reading end (right, or left
  // in a right-to-left page); open, it is the glyph as drawn. Each rule outranks the one before it,
  // so the open rule wins in both directions and the default rule above, at (0,3,0), loses to it.
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.chevron\[data-chevron='end-down'\] \{([^}]*)\}/m,
    contains: ['transform: rotate(-90deg);'],
    lacks: [],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.chevron\[data-chevron='end-down'\]\[data-direction='rtl'\] \{([^}]*)\}/m,
    contains: ['transform: rotate(90deg);'],
    lacks: [],
  },
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.trigger\[data-panel-open\] \.chevron\[data-chevron='end-down'\] \{([^}]*)\}/m,
    contains: ['transform: none;'],
    lacks: [],
  },
  // The gap between the heading and what it opens. The visual check reads 12 px against the mock.
  {
    file: 'components/Collapsible/Collapsible.module.css',
    rule: /^\.panel \{([^}]*)\}/m,
    contains: ['padding-block-start: var(--space-3);'],
    lacks: [],
  },

  // `Tree` writes its direction under this mark, and this rule is what holds the closed chevrons'
  // turns still for that write, so a closed branch mounting in a right-to-left page does not spin
  // to its angle. A jsdom test sees the mark come and go, not what the rule does with it.
  {
    file: 'components/Tree/Tree.module.css',
    rule: /^\.root\[data-direction-changing\] \.toggle > svg \{([^}]*)\}/m,
    contains: ['transition: none;'],
    lacks: [],
  },
  // Forced colours drop a hovered row's tint, so it showed no change at all. It gains a 2 px
  // `Highlight` edge, an outline inside the row, so nothing moves. Not on a disabled or selected
  // row, nor on a focused one, whose ring is the outline too.
  {
    file: 'components/Tree/Tree.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.item:not\(\[aria-disabled='true'\], \[aria-selected='true'\], :focus-visible\) > \.row:hover \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1 * var(--border-width-emphasis));',
    ],
    lacks: [],
  },
  // Nothing follows `Tree`'s block.
  {
    file: 'components/Tree/Tree.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // `NavMenu`'s sidebar form. `flex: 1 1 auto` is what makes the list span the sidebar: `.root` is
  // a row flex container, so without it the list shrinks to its widest label. The link rule makes
  // each link as wide as the list, and the nav's own rule keeps the list at the top of a grown nav.
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.root\[data-orientation='vertical'\] \{([^}]*)\}/m,
    contains: ['align-items: stretch;'],
    lacks: [],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.list\[data-orientation='vertical'\] \{([^}]*)\}/m,
    contains: [
      'flex: 1 1 auto;',
      'flex-direction: column;',
      'align-items: stretch;',
      'gap: var(--space-2);',
    ],
    lacks: [],
  },
  {
    file: 'components/NavMenu/NavMenu.module.css',
    rule: /^\.list\[data-orientation='vertical'\] \.link \{([^}]*)\}/m,
    contains: ['display: flex;'],
    lacks: [],
  },

  // `SkipLink` reads the inverse pair, which no brand's accent exemption reaches, not the accent.
  {
    file: 'components/SkipLink/SkipLink.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: ['background: var(--color-inverse);', 'color: var(--color-inverse-text);'],
    lacks: ['--color-accent'],
  },

  // `TabBar`'s measure. The pill is 44 + 2 x 2.5 = 49 px through its block padding alone (the mock
  // draws 49; the items keep the 44 px target), and the current link's fill is its `::before`, 33 px
  // high, so a 44 px link carries a smaller fill. A jsdom test sees none of this, so each declaration
  // that produces a number is pinned here and the browser check measures the result.
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      'position: fixed;',
      'inset-inline: var(--space-4);',
      'inset-block-end: calc(var(--space-5) + env(safe-area-inset-bottom, 0px));',
      'display: flex;',
      'gap: var(--space-3);',
      'align-items: center;',
      'z-index: 40;',
    ],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.nav \{([^}]*)\}/m,
    contains: ['display: flex;', 'flex: 1;', 'min-width: 0;'],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.pill \{([^}]*)\}/m,
    contains: [
      '--tab-bar-pill-padding-block: calc(var(--space-1) * 0.625);',
      'padding-block: var(--tab-bar-pill-padding-block);',
      'padding-inline: var(--space-1);',
      'border-radius: var(--radius-full);',
      'background: var(--color-tab-bar);',
      'box-shadow: var(--shadow-tab-bar);',
      'justify-content: space-around;',
      'flex: 1;',
      'min-width: 0;',
    ],
    lacks: [],
  },
  // A short bar (five items and the action at 360 px) shrinks the current label rather than
  // overflowing: the pill and the label may go below their content, the item keeps the 44 px floor.
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: ['min-width: var(--size-touch);'],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.link \{([^}]*)\}/m,
    contains: [
      '--tab-bar-current-inset: calc((var(--size-touch) - 1.0625rem) / 2 - var(--space-2));',
      'position: relative;',
      'isolation: isolate;',
      'min-height: var(--size-touch);',
      'min-width: var(--size-touch);',
      'border-radius: var(--radius-full);',
      'color: var(--color-tab-bar-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.link\[aria-current='page'\] \{([^}]*)\}/m,
    contains: [
      'gap: var(--space-2);',
      'padding-inline: var(--space-3);',
      'color: var(--color-tab-bar-active-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.link\[aria-current='page'\]::before \{([^}]*)\}/m,
    contains: [
      "content: '';",
      'position: absolute;',
      'inset-inline: 0;',
      'inset-block: var(--tab-bar-current-inset);',
      'z-index: -1;',
      'border-radius: var(--radius-full);',
      'background: var(--color-tab-bar-active);',
      'box-shadow: var(--shadow-soft);',
    ],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.icon > svg \{([^}]*)\}/m,
    contains: ['width: 1.3125rem;', 'height: 1.3125rem;'],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.link\[aria-current='page'\] \.icon > svg \{([^}]*)\}/m,
    contains: ['width: 1.0625rem;', 'height: 1.0625rem;'],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^\.label \{([^}]*)\}/m,
    contains: [
      sansFamily,
      'font-size: var(--text-sm);',
      'font-weight: var(--font-weight-button);',
      'min-width: 0;',
      'overflow: hidden;',
      'text-overflow: ellipsis;',
      'white-space: nowrap;',
    ],
    lacks: [anyWeightLiteral],
  },
  // Forced colours: the pill keeps an edge and the current link's fill a `Highlight` outline.
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.pill \{([^}]*)\}/m,
    contains: ['border: 1px solid transparent;'],
    lacks: [],
  },
  {
    file: 'components/TabBar/TabBar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.link\[aria-current='page'\]::before \{([^}]*)\}/m,
    contains: ['outline: 1px solid Highlight;'],
    lacks: [],
  },

  // `EmptyState`'s card. The tone and the alignment are data attributes the component always
  // writes, so each rule is pinned on its own: a misspelt attribute selector would fall silent.
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      'position: relative;',
      'display: flex;',
      'flex-direction: column;',
      'gap: var(--space-3);',
      'padding: var(--space-5);',
      'border-radius: var(--radius-card);',
      'background: var(--color-surface-raised);',
      'box-shadow: var(--shadow-soft);',
      'color: var(--color-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-align='center'\] \{([^}]*)\}/m,
    contains: ['align-items: center;', 'text-align: center;'],
    lacks: [],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-align='start'\] \{([^}]*)\}/m,
    contains: ['align-items: flex-start;', 'text-align: start;'],
    lacks: [],
  },
  // `bare` drops the card's shadow and, under the neutral tone, its surface, for a container that
  // already frames it. The selected tone keeps its fill, which its text colour needs.
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-bare\] \{([^}]*)\}/m,
    contains: ['box-shadow: none;'],
    lacks: ['background'],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-bare\]\[data-tone='neutral'\] \{([^}]*)\}/m,
    contains: ['background: none;'],
    lacks: [],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-tone='selected'\] \{([^}]*)\}/m,
    contains: ['background: var(--color-selected);', 'color: var(--color-selected-text);'],
    lacks: [],
  },
  // The picture's slot places nothing itself: a `position` here would make an absolutely
  // positioned picture spill from the slot's box instead of the card's.
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.illustration \{([^}]*)\}/m,
    contains: ['display: flex;'],
    lacks: ['position'],
  },
  // The headline is the display role at one consumer hook (read, never declared) and the one
  // library reader of `--leading-display`; it reads no `--tracking-display`, and its tracking is
  // the house heading's at every level.
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.heading \{([^}]*)\}/m,
    contains: [
      ...displayRole,
      'margin: 0;',
      'font-size: var(--empty-state-heading-size, var(--text-h3));',
      'letter-spacing: var(--tracking-heading);',
      'line-height: var(--leading-display);',
    ],
    lacks: [anyWeightLiteral, '--tracking-display', '--leading-snug'],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.body \{([^}]*)\}/m,
    contains: [
      ...bodyRole,
      'max-width: 28ch;',
      'font-size: var(--text-md);',
      'line-height: var(--leading-prose);',
    ],
    lacks: [anyWeightLiteral, 'color:'],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-tone='neutral'\] \.body \{([^}]*)\}/m,
    contains: ['color: var(--color-text-muted);'],
    lacks: [],
  },
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.actions \{([^}]*)\}/m,
    contains: [
      'display: flex;',
      'flex-wrap: wrap;',
      'gap: var(--space-2);',
      'margin-top: var(--space-2);',
    ],
    lacks: ['justify-content'],
  },
  // Only under `center`: the row shrink-wraps its buttons, so a wrapped line would otherwise
  // start-align inside it. `start` keeps the default `flex-start`, which no rule restates.
  {
    file: 'components/EmptyState/EmptyState.module.css',
    rule: /^\.root\[data-align='center'\] \.actions \{([^}]*)\}/m,
    contains: ['justify-content: center;'],
    lacks: [],
  },

  // `AvatarGroup`'s overlap and its ring. The overlap is a local property, because a `calc` of a
  // token is not a value the token lint accepts as a `margin` declaration, and the avatars after
  // the first read it. The ring is the ground colour, so where two avatars overlap a band of the
  // page cuts the later one from the earlier one.
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.list \{([^}]*)\}/m,
    contains: [
      '--avatar-group-overlap: calc(-1 * var(--space-2));',
      'display: flex;',
      'list-style: none;',
    ],
    lacks: [],
  },
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: ['display: flex;', 'flex: none;'],
    lacks: [],
  },
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.item \+ \.item \{([^}]*)\}/m,
    contains: ['margin-inline-start: var(--avatar-group-overlap);'],
    lacks: [],
  },
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.ring \{([^}]*)\}/m,
    contains: [`box-shadow: ${avatarGroupRing};`],
    lacks: [],
  },
  // The chip: a pill as tall as the avatars beside it, with its count at their initials size. Its
  // box and text read the avatars' own two consumer hooks (`--avatar-size`, `--avatar-font-size`:
  // read here, never declared) and fall back to the group's `--avatar-group-size` and
  // `--avatar-group-font-size`, which the size test at the end of the file keeps equal to
  // `Avatar`'s presets. A chip with no hook read would stay at the preset when a wrapper resizes
  // the avatars. The fill is the raised neutral with the muted ink, ringed as the avatars are and
  // over the chip shadow. The two shadows are one local property, because a two-shadow value is
  // not one the token lint accepts as a `box-shadow` declaration.
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.overflow \{([^}]*)\}/m,
    contains: [
      `${avatarGroupRing}, var(--shadow-chip);`,
      'box-shadow: var(--avatar-group-chip-shadow);',
      'min-width: var(--avatar-size, var(--avatar-group-size));',
      'height: var(--avatar-size, var(--avatar-group-size));',
      'padding-inline: var(--space-1);',
      'border-radius: var(--radius-full);',
      'background: var(--color-surface-3);',
      'color: var(--color-text-muted);',
      sansFamily,
      'font-size: var(--avatar-font-size, var(--avatar-group-font-size));',
      'font-weight: var(--font-weight-heading);',
    ],
    lacks: [anyWeightLiteral, 'font-size: var(--text-'],
  },
  // Forced colours drop the chip's fill to Canvas and its ring with every other shadow, so the
  // `+N` had no edge on a Canvas page. A transparent 1 px outline, which forced colours paint in
  // the system text colour, gives it one, and `outline-offset: -1px` draws it inside the box so it
  // takes no layout. It is declared in the forced block only; the top-level chip keeps no outline.
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.overflow \{([^}]*)\}/m,
    contains: [' outline: 1px solid transparent;', ' outline-offset: -1px;'],
    lacks: [' border', 'forced-color-adjust'],
  },
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^\.overflow \{([^}]*)\}/m,
    contains: [],
    lacks: [' outline'],
  },
  // Nothing follows the block: a later `.overflow` rule that sets an outline would beat its rule at
  // the same weight.
  {
    file: 'components/AvatarGroup/AvatarGroup.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // `ChoiceCard`: a radio group drawn as cards. The grid's column count is a local property set per
  // `data-columns`; the card's outline and the ring's hollow circle are inset shadows held in local
  // properties too, because an `inset` value is not one the token lint accepts as a `box-shadow`
  // declaration. The checked card swaps the outline for the selected colour at the emphasis width.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.grid \{([^}]*)\}/m,
    contains: [
      'display: grid;',
      'grid-template-columns: repeat(var(--choice-card-columns), minmax(0, 1fr));',
      'gap: var(--space-2);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.grid\[data-columns='1'\] \{([^}]*)\}/m,
    contains: ['--choice-card-columns: 1;'],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.grid\[data-columns='2'\] \{([^}]*)\}/m,
    contains: ['--choice-card-columns: 2;'],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.card \{([^}]*)\}/m,
    contains: [
      '--choice-card-ring: inset 0 0 0 1px var(--color-border-strong);',
      '--choice-card-dot: inset 0 0 0 var(--border-width-emphasis) var(--color-border-strong);',
      // The ring's size is named once; the clearance reads it, so the two cannot drift apart.
      '--choice-card-ring-size: 1.125rem;',
      '--choice-card-ring-clearance: calc(var(--choice-card-ring-size) + var(--space-2));',
      // The card is a column that starts every part at the start edge, so the disc keeps its own
      // width instead of stretching, and a long word breaks inside the card instead of widening it.
      'position: relative;',
      'display: flex;',
      'flex-direction: column;',
      'align-items: flex-start;',
      // The card fills its grid cell, so the cards of a row are one height.
      'flex-grow: 1;',
      'padding: var(--space-3);',
      'border-radius: var(--radius-panel);',
      'background: var(--color-surface-raised);',
      'box-shadow: var(--choice-card-ring);',
      'overflow-wrap: anywhere;',
    ],
    // No border at the top level, not even a transparent one: an inset shadow is drawn inside the
    // padding box, so a border holds the empty ring in a smaller circle than the filled one, leaves
    // a halo outside the chosen card's ring and pushes the content in. The forced-colours block
    // below declares the border, which is then the only edge left.
    lacks: [noBorderShorthand],
  },
  // The wrapper Base UI renders for each option is the grid's item. A column the card grows to fill.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.item \{([^}]*)\}/m,
    contains: ['display: flex;', 'flex-direction: column;'],
    lacks: [],
  },
  // The keyboard focus rings the whole card, with the base focus ring's own width, colour and
  // offset. Where `:has()` is understood the ring's own outline is dropped, and only there: an
  // unconditional `.ring:focus-visible { outline: none }` would leave a browser without `:has()`
  // with no focus indicator, so the whole-file row below refuses one at the top level.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.card:has\(\.ring:focus-visible\) \{([^}]*)\}/m,
    contains: [
      'outline: var(--focus-ring-width) solid var(--color-focus);',
      'outline-offset: var(--focus-ring-offset);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@supports selector\(:has\(\*\)\) \{\s*\.ring:focus-visible \{([^}]*)\}/m,
    contains: ['outline: none;'],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    contains: [],
    lacks: [/^\.ring:focus-visible/m, /^\.ring:focus-visible,/m],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.card\[data-checked\] \{([^}]*)\}/m,
    contains: [
      '--choice-card-ring: inset 0 0 0 var(--border-width-emphasis) var(--color-selected);',
      'background: var(--color-selected-soft);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.card\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 0.45;'],
    lacks: [],
  },
  // The icon disc: a circle on the second neutral surface with the muted ink, and on a chosen card
  // the raised surface with the selected-soft ink.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.disc \{([^}]*)\}/m,
    contains: [
      'width: 1.875rem;',
      'height: 1.875rem;',
      'border-radius: var(--radius-full);',
      'background: var(--color-surface-2);',
      'color: var(--color-text-muted);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.card\[data-checked\] \.disc \{([^}]*)\}/m,
    contains: [
      'background: var(--color-surface-raised);',
      'color: var(--color-selected-soft-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.disc > svg \{([^}]*)\}/m,
    contains: ['width: 0.9375rem;', 'height: 0.9375rem;'],
    lacks: [],
  },
  // The title is the sans heading weight and the line under it the body role, as the contract's
  // type roles name them; the gap under the disc exists only where a disc does.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.title \{([^}]*)\}/m,
    contains: [
      sansFamily,
      'font-weight: var(--font-weight-heading);',
      'font-size: var(--text-md);',
      'line-height: var(--leading-snug);',
    ],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.disc \+ \.title \{([^}]*)\}/m,
    contains: ['margin-top: var(--space-2);'],
    lacks: [],
  },
  // A card with no icon starts with its title, on the row the ring sits in, so that title keeps
  // clear of the ring by the clearance the card computes.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.title:first-child \{([^}]*)\}/m,
    contains: ['padding-inline-end: var(--choice-card-ring-clearance);'],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.description \{([^}]*)\}/m,
    contains: [
      'margin-top: var(--space-1);',
      ...bodyRole,
      'font-size: var(--text-sm);',
      'line-height: var(--leading-snug);',
      'color: var(--color-text-muted);',
    ],
    lacks: [anyWeightLiteral],
  },
  // The ring: the radio itself, 18 px in the card's corner, hollow until chosen and then filled
  // with the selected colour around an 11 px check in the selected text colour.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.ring \{([^}]*)\}/m,
    contains: [
      'inset-block-start: var(--space-3);',
      'inset-inline-end: var(--space-3);',
      'width: var(--choice-card-ring-size);',
      'height: var(--choice-card-ring-size);',
      'border-radius: var(--radius-full);',
      'box-shadow: var(--choice-card-dot);',
    ],
    // No border here either: with one the empty ring would draw at 16 px and grow to 18 when chosen.
    lacks: [noBorderShorthand],
  },
  // An errored group's rings take the danger border, as `RadioGroup`'s dots do.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.ring\[data-invalid\] \{([^}]*)\}/m,
    contains: [
      '--choice-card-dot: inset 0 0 0 var(--border-width-emphasis) var(--color-danger-border);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.ring\[data-checked\] \{([^}]*)\}/m,
    contains: [
      '--choice-card-dot: none;',
      'background: var(--color-selected);',
      'color: var(--color-selected-text);',
    ],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^\.mark > svg \{([^}]*)\}/m,
    contains: ['width: 0.6875rem;', 'height: 0.6875rem;'],
    lacks: [],
  },
  // Forced colours remove the shadows and the fills, so each box gets the 1 px border that is then
  // its only edge, and the chosen card and its ring are told apart by system colours on it.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.card,\n {2}\.ring \{([^}]*)\}/m,
    contains: ['border: 1px solid transparent;'],
    lacks: [],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.card\[data-checked\] \{([^}]*)\}/m,
    contains: ['border-color: Highlight;'],
    lacks: [],
  },
  {
    // A disabled card reads the system's disabled colour, after the chosen card's rule. `GrayText`
    // is the cue, so the card is not dimmed as well.
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.card\[data-checked\] \{[^}]*\}\n\n {2}\.card\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 1;', 'border-color: GrayText;', ' color: GrayText;'],
    lacks: ['opacity: 0.45'],
  },
  // A disabled card's disc and description, and what the caller put in them, kept the system text
  // colour the browser gives a coloured element; they take the card's `GrayText`. The ring is not in
  // the selector, so a chosen one keeps its `Highlight` fill.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.card\[data-disabled\] :is\(\.disc, \.description, \.disc \*, \.description \*\) \{([^}]*)\}/m,
    contains: [
      '--choice-card-content-edge: currentcolor;',
      'border-color: var(--choice-card-content-edge) !important;',
      'background-color: transparent !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/ChoiceCard/ChoiceCard.module.css'),
  // Nothing follows the block: a normal-mode rule appended after it would win the cascade back, and
  // the `!important` guard above reads only what precedes it. Every rule inside the block is
  // indented, so the first `}` at the start of a line closes it.
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  {
    file: 'components/ChoiceCard/ChoiceCard.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.ring\[data-checked\] \{([^}]*)\}/m,
    contains: [
      'forced-color-adjust: none;',
      'border-color: Highlight;',
      'background: Highlight;',
      'color: HighlightText;',
    ],
    lacks: [],
  },

  // `ToggleChip` and `ToggleChipGroup`, one stylesheet. An unpressed chip is the quiet surface fill
  // and a pressed one the selected pair, whose ring an app sets through `--toggle-chip-pressed-ring`
  // (default `none`, so the look without the hook is the fill alone). The chip's label is the sans
  // face at the label weight, in a token size.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip \{([^}]*)\}/m,
    contains: [
      'display: inline-flex;',
      'gap: var(--space-1);',
      'padding: var(--space-2) var(--space-3);',
      'border: 0;',
      'border-radius: var(--radius-full);',
      'background: var(--color-surface-2);',
      'color: var(--color-text);',
      sansFamily,
      'font-weight: var(--font-weight-label);',
      ' font-size: var(--toggle-chip-font-size, var(--text-sm));',
      'line-height: var(--leading-tight);',
    ],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-with-icon\] \{([^}]*)\}/m,
    contains: ['padding-inline-start: var(--space-1);'],
    lacks: [],
  },
  // `size="sm"` is the WBW mock's chip (4e, 4f, 10g): 28 px tall with no icon and 36 px with the
  // 26 px disc, in the 12 px type, against md's 32 and 42 px at 14 px. The heights are floors, not
  // padding sums, so the line's leading cannot move them and a wrapped label still grows the chip.
  // Both are past WCAG 2.5.8's 24 px.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-size='sm'\] \{([^}]*)\}/m,
    contains: [
      ' min-height: 1.75rem;',
      ' padding-block: var(--space-1);',
      ' font-size: var(--toggle-chip-font-size, var(--text-xs));',
    ],
    // The inline padding and the icon chip's start inset stay md's: a `padding` shorthand here,
    // at the icon rule's (0,2,0) and after it, would silently drop the inset.
    lacks: [' padding:', ' padding-inline', ' height:'],
  },
  // `--toggle-chip-font-size`, the label's size: a consumer sets it on a chip or a wrapper, in place
  // of re-scoping a type token, and each size falls back to its own step (`--text-sm` at md,
  // `--text-xs` at sm). Nothing declares it, and every `font-size` in the file reads it, so no
  // state sets a size of its own over a consumer's.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    contains: [' var(--toggle-chip-font-size, '],
    lacks: [
      /--toggle-chip-font-size\s*:/,
      /(?:^|[\s{;])font-size\s*:(?!\s*var\(--toggle-chip-font-size, )/m,
    ],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-size='sm'\]\[data-with-icon\] \{([^}]*)\}/m,
    contains: [' min-height: 2.25rem;'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^ {2}\.chip:hover:not\(\[data-disabled\], \[data-pressed\]\) \{([^}]*)\}/m,
    contains: ['background: var(--color-surface-3);'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-pressed\] \{([^}]*)\}/m,
    contains: [
      'background: var(--color-selected);',
      'color: var(--color-selected-text);',
      'box-shadow: var(--toggle-chip-pressed-ring, none);',
    ],
    lacks: [],
  },
  // An errored group's unpressed chips draw the danger ring `ChoiceCard`'s rings draw.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.group\[data-invalid\] \.chip:not\(\[data-pressed\]\) \{([^}]*)\}/m,
    contains: [
      '--toggle-chip-invalid-ring: inset 0 0 0 var(--border-width-emphasis) var(--color-danger-border);',
      'box-shadow: var(--toggle-chip-invalid-ring);',
    ],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^ {2}\.chip\[data-pressed\] \{([^}]*)\}/m,
    contains: ['forced-color-adjust: none;', 'outline-color: CanvasText;'],
    lacks: [],
  },
  // An unpressed chip has no fill in forced colours and no border by default, so it would have no
  // edge. The border is declared in the forced-colours block only; the top-level rule keeps none.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.chip \{([^}]*)\}/m,
    contains: ['border: 1px solid transparent;'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 0.45;'],
    lacks: [],
  },
  // A disabled chip is `GrayText` and not dimmed as well: the 45% dim on top of it left the label
  // and the edge at 3.0 and 3.3:1. A pressed one is a `GrayText` fill with a `Canvas` ink, not a
  // dimmed `Highlight` (2.4:1): it reads disabled and its fill still says pressed. Both follow the
  // top-level disabled rule, as the first ties it at (0,2,0) and wins by coming later.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-disabled\] \{[^}]*\}[\s\S]*?^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.chip\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 1;', 'border-color: GrayText;', ' color: GrayText;'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.chip\[data-disabled\] \{[^}]*\}[\s\S]*?^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.chip\[data-pressed\]\[data-disabled\] \{([^}]*)\}/m,
    contains: ['background: GrayText;', ' color: Canvas;'],
    lacks: ['Highlight'],
  },
  // A pressed chip's icon sits inside the opt-out, so its own token colours were painted as they
  // are (a tinted icon at 1.4:1 on the fill). It takes the chip's ink, as in `Button`.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.chip\[data-pressed\] \.icon \* \{([^}]*)\}/m,
    contains: [
      '--toggle-chip-content-edge: currentcolor;',
      'border-color: var(--toggle-chip-content-edge) !important;',
      'background-color: transparent !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  // A hovered chip under forced colours had only the browser's swap of its edge from `ButtonText`
  // to `Highlight`, under 2:1 in High Contrast White. As on `IconButton`, the hover rule turns the
  // 1 px border `Highlight` itself, and a 2 px outline inside it makes the hovered edge 3 px: no
  // border width, padding or margin changes, so the box does not move. A disabled chip keeps its
  // `GrayText` edge and a pressed one its fill alone; a focused one keeps its ring, both being
  // the outline.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{\n {4}\.chip:hover:not\(\[data-disabled\], \[data-pressed\]\) \{([^}]*)\}/m,
    contains: [' border-color: Highlight;'],
    lacks: [' border:', ' border-width', ' padding', ' margin', ' outline'],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{[\s\S]*?^ {4}\.chip:hover:not\(\[data-disabled\], \[data-pressed\], :focus-visible\) \{([^}]*)\}/m,
    contains: [
      ' outline: var(--border-width-emphasis) solid Highlight;',
      ' outline-offset: calc(-1px - var(--border-width-emphasis));',
    ],
    lacks: [' border', ' padding', ' margin'],
  },
  importantOnlyInForcedBlock('components/ToggleChip/ToggleChip.module.css'),
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.icon > \* \{([^}]*)\}/m,
    contains: ['width: 1.625rem;', 'height: 1.625rem;', 'border-radius: var(--radius-full);'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.check > svg \{([^}]*)\}/m,
    contains: ['width: 0.75rem;', 'height: 0.75rem;'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.group \{([^}]*)\}/m,
    contains: ['min-width: 0;', 'margin: 0;', 'padding: 0;', 'border: 0;'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.row \{([^}]*)\}/m,
    contains: ['display: flex;', 'flex-wrap: wrap;', 'gap: var(--space-2);'],
    lacks: [],
  },
  // The forced-colours block comes after the last normal-mode rule (`.row`), as in `Button` and
  // `IconButton`: its rules tie with the top-level ones they override, or beat them by a little.
  // This row pins the position only; the next one pins that nothing follows the block, as a
  // normal-mode rule appended after it would win the cascade back (and the `!important` guard above
  // reads only what precedes the block). Every rule inside the block is indented, so the first `}`
  // at the start of a line closes it.
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^\.row \{[^}]*\}\n\n(?:\/\*[\s\S]*?\*\/\n)?@media \(forced-colors: active\) \{([\s\S]*?)^\}\n/m,
    contains: ['.chip[data-pressed] {'],
    lacks: [],
  },
  {
    file: 'components/ToggleChip/ToggleChip.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // Forced colours on `Segmented`: the chosen option is a `Highlight` fill with `HighlightText`
  // ink, drawn outside the recolouring. A disabled option is `GrayText` and not dimmed as well (the
  // dim took the label to 3.0 and 3.3:1), and a chosen one that is disabled is a `GrayText` fill
  // with a `Canvas` ink, not a dimmed `Highlight` (2.4:1). Both follow the top-level disabled rule,
  // as the first ties it at (0,2,0) and wins by coming later.
  //
  // An option has no border, so the `Highlight` edge the browser paints on a hovered button had
  // nothing to draw on and an option had no hover cue. In forced colours only, each option takes a
  // 1 px `Canvas` border, unseen on the track, and hover turns it `Highlight`; the chosen and the
  // disabled chosen fills carry it in their own colour, so they stay flush. The top-level option
  // keeps no border.
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^@media \(forced-colors: active\) \{\n {2}\.option \{([^}]*)\}/m,
    contains: ['border: 1px solid Canvas;'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option \{([^}]*)\}/m,
    contains: ['border: 0;'],
    lacks: ['Canvas', 'Highlight'],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}@media \(hover: hover\) \{\n {4}\.option:hover:not\(\[data-disabled\], \[data-pressed\]\) \{([^}]*)\}/m,
    contains: ['border-color: Highlight;'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.option\[data-pressed\] \{([^}]*)\}/m,
    contains: [
      'forced-color-adjust: none;',
      'border-color: Highlight;',
      'background: Highlight;',
      ' color: HighlightText;',
      'outline-color: CanvasText;',
    ],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-disabled\] \{[^}]*\}[\s\S]*?^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.option\[data-disabled\] \{([^}]*)\}/m,
    contains: ['opacity: 1;', ' color: GrayText;'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-disabled\] \{[^}]*\}[\s\S]*?^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.option\[data-pressed\]\[data-disabled\] \{([^}]*)\}/m,
    contains: ['border-color: GrayText;', 'background: GrayText;', ' color: Canvas;'],
    lacks: ['Highlight'],
  },
  // A badge or an icon inside the chosen option sits inside the opt-out: a `Tag` kept the token
  // pill the default look re-points, and a tinted icon fell to 1.4:1. They take the option's ink.
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.option\[data-pressed\] :is\(\.icon, \.badge\) \* \{([^}]*)\}/m,
    contains: [
      '--segmented-content-edge: currentcolor;',
      'border-color: var(--segmented-content-edge) !important;',
      'background-color: transparent !important;',
      ' color: inherit !important;',
    ],
    lacks: consumerContentKeepsStyles,
  },
  importantOnlyInForcedBlock('components/Segmented/Segmented.module.css'),
  // The block comes after the chosen option's badge rule (the last normal-mode rule), and nothing
  // follows it, for the reasons given for `ToggleChip` above.
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^\.option\[data-pressed\] \.badge \{[^}]*\}\n\n(?:\/\*[\s\S]*?\*\/\n)?@media \(forced-colors: active\) \{([\s\S]*?)^\}\n/m,
    contains: ['.option[data-pressed] {'],
    lacks: [],
  },
  {
    file: 'components/Segmented/Segmented.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // `ProgressBar`: a label row, a track and a helper line. The fill's colour is a local property,
  // so each tone and status names a colour once: the accent by default, the selected colour for the
  // `selected` tone, and the success and danger colours for the statuses, which win over a tone.
  // The label is the sans face at the label weight and the value at the button weight, both in a
  // token size; every weight in the file is a token.
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    contains: [],
    lacks: [anyWeightLiteral],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      '--progress-bar-fill: var(--color-accent);',
      'position: relative;',
      'display: flex;',
      'flex-direction: column;',
      'gap: var(--space-2);',
    ],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root\[data-tone='selected'\] \{([^}]*)\}/m,
    contains: ['--progress-bar-fill: var(--color-selected);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root\[data-status='finished'\] \{([^}]*)\}/m,
    contains: ['--progress-bar-fill: var(--color-success);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root\[data-status='error'\] \{([^}]*)\}/m,
    contains: ['--progress-bar-fill: var(--color-danger);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.row \{([^}]*)\}/m,
    contains: ['display: flex;', 'justify-content: space-between;', 'gap: var(--space-2);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.label,\n\.value \{([^}]*)\}/m,
    contains: [
      'color: var(--color-text);',
      sansFamily,
      'font-size: var(--text-sm);',
      'line-height: var(--leading-snug);',
    ],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.label \{([^}]*)\}/m,
    contains: ['font-weight: var(--font-weight-label);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    // After a blank line: `.value {` also begins the line of the shared `.label,\n.value {` rule.
    rule: /\n\n\.value \{([^}]*)\}/,
    contains: ['font-weight: var(--font-weight-button);'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.track \{([^}]*)\}/m,
    contains: [
      'position: relative;',
      // The consumer hook, read and never declared, over the default height.
      'height: var(--progress-bar-track-size, 0.5rem);',
      'border-radius: var(--radius-full);',
      'background: var(--color-surface-3);',
      'overflow: hidden;',
    ],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root\[data-size='sm'\] \.track \{([^}]*)\}/m,
    contains: ['height: var(--progress-bar-track-size, 0.25rem);'],
    lacks: [],
  },
  // The fill: the local colour, and a width transition on the motion tokens (Base UI writes the
  // width itself, inline).
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.indicator \{([^}]*)\}/m,
    contains: [
      'border-radius: var(--radius-full);',
      'background: var(--progress-bar-fill);',
      'transition-property: width;',
      'transition-duration: var(--motion-duration-2);',
      'transition-timing-function: var(--motion-ease);',
    ],
    lacks: [],
  },
  // Indeterminate: a 40% segment that rests centred and slides on `translate`, symmetrically about
  // its rest (its own width's percentages: 175% is 70% of the track, fully off either edge).
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.indicator\[data-indeterminate\] \{([^}]*)\}/m,
    contains: [
      'position: absolute;',
      'inset-inline-start: 30%;',
      'inline-size: 40%;',
      'animation-name: slide;',
      'animation-duration: var(--motion-duration-4);',
      'animation-timing-function: var(--motion-ease);',
      'animation-iteration-count: infinite;',
    ],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    contains: ['translate: -175% 0;', 'translate: 175% 0;'],
    lacks: [],
  },
  // Reduced motion: `base.css` only shortens an animation to its end frame, which here lies off the
  // track, so the slide stops and the segment stays at its rest: centred, 40% wide, 30% in.
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^ {2}\.indicator\[data-indeterminate\] \{([^}]*)\}/m,
    contains: ['animation-name: none;'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.helper \{([^}]*)\}/m,
    contains: [
      'color: var(--color-text-muted);',
      ...bodyRole,
      'font-size: var(--text-xs);',
      'line-height: var(--leading-snug);',
    ],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^\.root\[data-status='error'\] \.helper \{([^}]*)\}/m,
    contains: ['color: var(--color-danger);'],
    lacks: [],
  },
  // Forced colours: the track keeps an edge in the text colour and the fill the system highlight.
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^ {2}\.track \{([^}]*)\}/m,
    contains: ['outline: 1px solid CanvasText;'],
    lacks: [],
  },
  {
    file: 'components/ProgressBar/ProgressBar.module.css',
    rule: /^ {2}\.indicator \{([^}]*)\}/m,
    contains: ['forced-color-adjust: none;', 'background: Highlight;'],
    lacks: [],
  },

  // `Spinner`: a ring with one quarter in the accent colour. Forced colours collapse every border to
  // the text colour, so the ring was uniform and its rotation invisible, and an ancestor with
  // `forced-color-adjust: none` (a pressed control) let the token colours through. The forced rule
  // names the colours: a head in the ink the spinner inherits (a local property holds `currentcolor`
  // because the style lint takes `currentColor` from one rule and `currentcolor` from another) and a
  // thinner, dotted `GrayText` track under a solid head, so the head is told apart by weight and
  // style, not by colour alone: where one ink paints both (a loading `IconButton`'s `GrayText`, the
  // content rule of a chosen or pressed control) the style is the cue that survives, which
  // `consumerContentKeepsStyles` guards. The head keeps its width; the track is 1 px.
  {
    file: 'components/Spinner/Spinner.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [
      'border: var(--border-width-emphasis) solid var(--color-border-strong);',
      'border-top-color: var(--color-accent);',
    ],
    lacks: ['GrayText', 'currentcolor', 'dotted'],
  },
  {
    file: 'components/Spinner/Spinner.module.css',
    rule: /^\.root \{[\s\S]*?^@media \(forced-colors: active\) \{\n {2}\.root \{([^}]*)\}/m,
    contains: [
      '--spinner-head: currentcolor;',
      'border-width: 1px;',
      'border-style: dotted;',
      'border-color: GrayText;',
      'border-top: var(--border-width-emphasis) solid var(--spinner-head);',
    ],
    lacks: ['--color-accent', '--color-border-strong'],
  },
  // Nothing follows the block either: the forced rule ties the base `.root` at (0,1,0) and wins by
  // coming later, so a rule appended after it would win the borders back.
  {
    file: 'components/Spinner/Spinner.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },

  // `Switch`'s unchecked track. Its fill and its border colour are two consumer hooks, read here and
  // never declared, so a misspelt one falls back silently past everything but this row and the dist
  // scan's allow-list. The default border is the opaque control colour, as the checkbox's: unchecked,
  // the boundary is what says a switch is there, and WCAG 1.4.11 asks 3:1 of it. The hairline it
  // replaces measured 1.44 to 1.78:1 on the five surfaces. The border hook is a colour, not a
  // shorthand, so the 1 px width the thumb's travel counts stays, and forced colours still paint it.
  // Prettier wraps the border's value, so the pin allows any whitespace where a wrap can fall.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^\.track \{([^}]*)\}/m,
    contains: [
      / border: 1px solid\s+var\(\s*--switch-track-unchecked-border-color,\s*var\(--color-border-control,\s*var\(--color-border-strong\)\)\s*\);/,
      ' background: var(--switch-track-unchecked-background, var(--color-surface-3));',
    ],
    lacks: [
      ' border: 1px solid var(--color-border-strong);',
      ' background: var(--color-surface-3);',
      '--switch-track-checked',
      '--switch-thumb',
    ],
  },
  // Checked, the track reads two hooks of its own, which fall back to the accent: the unchecked
  // hooks never reach it. The checked look was the accent and nothing else, so a consumer whose
  // surface the accent fails 3:1 on had no way to move it.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^\.track\[data-checked\] \{([^}]*)\}/m,
    contains: [
      ' border-color: var(--switch-track-checked-border-color, var(--color-accent));',
      ' background: var(--switch-track-checked-background, var(--color-accent));',
    ],
    lacks: [
      '--switch-track-unchecked',
      ' border-color: var(--color-accent);',
      ' background: var(--color-accent);',
    ],
  },
  // The thumb reads one hook, in both states, which falls back to the raised surface: a dark theme
  // whose raised surface sits close to the track (WBW's measured 1.54:1) needs a lighter knob.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^\.thumb \{([^}]*)\}/m,
    contains: [' background: var(--switch-thumb-background, var(--color-surface-raised));'],
    lacks: [' background: var(--color-surface-raised);'],
  },

  // Forced colours on `Switch`. The browser drops the fills to Canvas, so the thumb (no border of its
  // own) vanished into the track in both states. The track opts out (`forced-color-adjust` inherits
  // to the thumb) and names system colours: unchecked, a Canvas track with a ButtonText edge and a
  // solid ButtonText thumb; checked, a Highlight track with a HighlightText thumb; disabled,
  // GrayText and not dimmed as well; the focus ring CanvasText, not the token the opt-out lets
  // through. The block overrides all five hooks too.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track \{([^}]*)\}/m,
    contains: [' forced-color-adjust: none;', ' border-color: ButtonText;', ' background: Canvas;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track:focus-visible \{([^}]*)\}/m,
    contains: [' outline-color: CanvasText;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.thumb \{([^}]*)\}/m,
    contains: [' background: ButtonText;', ' box-shadow: none;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-checked\] \{([^}]*)\}/m,
    contains: [' border-color: Highlight;', ' background: Highlight;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-checked\] \.thumb \{([^}]*)\}/m,
    contains: [' background: HighlightText;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-disabled\] \{([^}]*)\}/m,
    contains: [' opacity: 1;', ' border-color: GrayText;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-disabled\] \.thumb \{([^}]*)\}/m,
    contains: [' background: GrayText;'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-checked\]\[data-disabled\] \{([^}]*)\}/m,
    contains: [' border-color: GrayText;', ' background: GrayText;'],
    lacks: ['Highlight'],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.track\[data-checked\]\[data-disabled\] \.thumb \{([^}]*)\}/m,
    contains: [' background: Canvas;'],
    lacks: [],
  },
  // The block comes right after the last normal-mode rule (`.thumb[data-checked]`), and nothing
  // follows it: its rules tie the top-level ones they override and win by coming later, so a
  // normal-mode rule appended after it would win the cascade back. Every rule inside is indented,
  // so the first `}` at the start of a line closes the block.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^\.thumb\[data-checked\] \{[^}]*\}\n\n(?:\/\*[\s\S]*?\*\/\n)?@media \(forced-colors: active\) \{([\s\S]*?)^\}\n/m,
    contains: [' .track {', ' .thumb {'],
    lacks: [],
  },
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
  // The forced block names system colours only and reads none of the five hooks, so a consumer's
  // track and thumb colours never reach a forced-colours page.
  {
    file: 'components/Switch/Switch.module.css',
    rule: /^@media \(forced-colors: active\) \{([\s\S]*?)^\}\n/m,
    contains: [' background: Canvas;'],
    lacks: ['--switch-', 'var('],
  },

  // Forced colours drop `Avatar`'s fill to Canvas, so an initials disc on a Canvas page had no
  // shape left. A transparent 1 px outline, drawn inside the box (`outline-offset: -1px`) so it
  // takes no layout and is not clipped, is painted in the system text colour by forced colours.
  // It is declared in the forced block only, so the normal look is untouched.
  {
    file: 'components/Avatar/Avatar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^ {2}\.root \{([^}]*)\}/m,
    contains: [' outline: 1px solid transparent;', ' outline-offset: -1px;'],
    lacks: [' border:', 'forced-color-adjust'],
  },
  {
    file: 'components/Avatar/Avatar.module.css',
    rule: /^\.root \{([^}]*)\}/m,
    contains: [],
    lacks: [' outline'],
  },
  // Nothing follows the block: its rule ties the top-level `.root` and would lose to a later one.
  {
    file: 'components/Avatar/Avatar.module.css',
    rule: /^@media \(forced-colors: active\) \{[\s\S]*?^\}\n([\s\S]*)/m,
    contains: [],
    lacks: [/\{/],
  },
];

// The chip's box is `--avatar-group-size` and its text `--avatar-group-font-size`, and each
// `data-size` on the list must set them to what `Avatar` draws for that size (`--avatar-preset` and
// `--avatar-preset-font`), or the chip is taller, shorter or smaller-typed than the avatars beside
// it. Both stylesheets declare one `[data-size='…'] { --name: value; }` rule per size; this reads
// the two sets and requires them equal, so a size added to `Avatar` and not to the group (or a
// preset changed in one place) fails here instead of drawing a chip that does not match.
function sizeDeclarations(file: string, property: string): Record<string, string> {
  const contents = readFileSync(join(sourceRoot, file), 'utf-8');
  const byRule: Record<string, string> = {};
  for (const rule of contents.matchAll(/\[data-size='(\w+)'\] \{([^}]*)\}/g)) {
    const [, size, body] = rule;
    const value = body?.match(new RegExp(`${property}: ([^;]+);`))?.[1];
    if (size !== undefined && value !== undefined) {
      byRule[size] = value;
    }
  }
  return byRule;
}

describe('the theme tokens the component CSS reads', () => {
  for (const { file, rule, contains, lacks } of expectations) {
    it(rule ? `${file} ${rule.source}` : `${file} (whole file)`, () => {
      const contents = readFileSync(join(sourceRoot, file), 'utf-8');
      let scope = contents;
      if (rule) {
        const match = contents.match(rule);
        expect(match, `${rule.source} matches nothing in ${file}`).not.toBeNull();
        expect(match?.[1], `${rule.source} has no capture group in ${file}`).toBeDefined();
        scope = match?.[1] ?? '';
      }
      for (const declaration of contains) {
        if (typeof declaration === 'string') {
          expect(scope).toContain(declaration);
        } else {
          expect(scope).toMatch(declaration);
        }
      }
      for (const forbidden of lacks) {
        if (typeof forbidden === 'string') {
          expect(scope).not.toContain(forbidden);
        } else {
          expect(scope).not.toMatch(forbidden);
        }
      }
    });
  }
});

describe('AvatarGroup’s chip box', () => {
  it.each([
    ['--avatar-group-size', '--avatar-preset'],
    ['--avatar-group-font-size', '--avatar-preset-font'],
  ])('%s equals Avatar’s %s at every size', (groupProperty, avatarProperty) => {
    const avatarPresets = sizeDeclarations('components/Avatar/Avatar.module.css', avatarProperty);
    const groupSizes = sizeDeclarations(
      'components/AvatarGroup/AvatarGroup.module.css',
      groupProperty,
    );
    // An empty read on both sides would pass the equality below, so the presets must be found.
    expect(Object.keys(avatarPresets).length).toBeGreaterThan(0);
    expect(groupSizes).toEqual(avatarPresets);
  });
});
