import type { Meta, StoryObj } from '@storybook/react';
import { useEffect, useRef, useState } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../Button/Button';
import { Field } from '../Field/Field';
import { IconButton } from '../IconButton/IconButton';
import { Tag } from '../Tag/Tag';
import { TextInput } from '../TextInput/TextInput';
import { demoTheme, demoThemeCss } from '../ThemeScope/fixtures';
import { ThemeScope } from '../ThemeScope/ThemeScope';
import { Dialog, type DialogProps } from './Dialog';
import { swipe, swipeStage, tap, type SwipeOptions } from './swipeGesture';

/** A three-dot glyph for the header's "More" button; the library ships no such icon. */
function MoreGlyph() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="3" cy="8" r="1.25" />
      <circle cx="8" cy="8" r="1.25" />
      <circle cx="13" cy="8" r="1.25" />
    </svg>
  );
}

/** Enough paragraphs that a sheet's body has to scroll, so the pinned footer is the point. */
const longBody = Array.from({ length: 24 }, (_unused, index) => (
  <p key={index}>
    Line {index + 1}: anyone already on /projects/showcase will get the not-found page until the
    remote is registered again.
  </p>
));

const meta = {
  title: 'Overlays/Dialog',
  component: Dialog,
  args: {
    trigger: <Button variant="secondary">Remove remote</Button>,
    heading: 'Remove the showcase remote?',
    description: 'It disappears from the registry; the deployment itself is untouched.',
    children: <p>Anyone already on /projects/showcase will get the not-found page.</p>,
    footer: <Button size="sm">Remove</Button>,
  },
  argTypes: {
    variant: { control: 'radio', options: ['center', 'sheet'] },
    side: { control: 'radio', options: ['bottom', 'end'] },
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OpenOnLoad: Story = { args: { defaultOpen: true } };
export const Sheet: Story = { args: { variant: 'sheet', defaultOpen: true } };
export const SideSheet: Story = { args: { variant: 'sheet', side: 'end', defaultOpen: true } };
export const Persistent: Story = { args: { defaultOpen: true, dismissOnOutsidePress: false } };

/** Opens from the keyboard and checks that focus is inside the dialog, not behind it. */
export const KeyboardOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole('button', { name: 'Remove remote' }).focus();
    await userEvent.keyboard('{Enter}');
    const popup = await screen.findByRole('dialog', { name: 'Remove the showcase remote?' });
    // Base UI moves focus a frame after the popup mounts, so the assertion waits for it.
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
  },
};

/**
 * A sheet whose opener leaves the page while the sheet is open, as an item's does when the list
 * behind it re-renders. Base UI has no trigger or focused control left to return to, so
 * `finalFocus` names where focus goes on close: the "Potluck dinners" heading, which needs
 * `tabIndex={-1}` to take focus. Without it, focus would fall to the page body.
 */
export const FinalFocus: Story = {
  args: { variant: 'sheet', trigger: undefined, heading: 'Potluck salad' },
  render: function FinalFocusRender(args) {
    const [open, setOpen] = useState(false);
    const returnRef = useRef<HTMLHeadingElement>(null);
    return (
      <>
        <h3 ref={returnRef} tabIndex={-1}>
          Potluck dinners
        </h3>
        {open ? null : (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            Open item
          </Button>
        )}
        <Dialog
          {...args}
          open={open}
          onOpenChange={(nextOpen) => setOpen(nextOpen)}
          finalFocus={returnRef}
        />
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Open item' }));
    const popup = await screen.findByRole('dialog', { name: 'Potluck salad' });
    // Base UI moves focus a frame after the popup mounts; closing before that proves nothing.
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(canvas.getByRole('heading', { name: 'Potluck dinners' })).toHaveFocus(),
    );
  },
};

/**
 * The header takes a slot before the heading and a group of controls after it. The soft close sits
 * beside a soft "More" button; the close stays the 36 px circle (the "More" button is `md`).
 */
export const HeaderSlots: Story = {
  args: {
    defaultOpen: true,
    heading: 'Pasta night',
    headerStart: <Tag>Draft</Tag>,
    headerEnd: (
      <IconButton variant="soft" label="More">
        <MoreGlyph />
      </IconButton>
    ),
    closeVariant: 'soft',
  },
};

/** The heading names the dialog for assistive technology but is not drawn. */
export const HiddenHeading: Story = {
  args: { defaultOpen: true, headingHidden: true, headerStart: <Tag>Draft</Tag> },
};

/** A bottom sheet whose body scrolls under a footer that stays pinned to the sheet's foot. */
export const SheetWithFooter: Story = {
  args: {
    variant: 'sheet',
    defaultOpen: true,
    children: longBody,
    footer: <Button>Register the remote</Button>,
  },
};

/**
 * A centred dialog whose body is long enough to scroll. While it overflows, the body is a Tab stop
 * (a region named by the heading), so a keyboard can scroll text that holds no control.
 */
export const LongBody: Story = { args: { defaultOpen: true, children: longBody } };

/** The same pinned footer in a full-height panel on the trailing edge. */
export const SideSheetWithFooter: Story = {
  args: {
    variant: 'sheet',
    side: 'end',
    defaultOpen: true,
    children: longBody,
    footer: <Button>Register the remote</Button>,
  },
};

/**
 * A sheet with no header close: the footer's "Cancel" is the visible way out, and Escape and the
 * scrim still close it. Focus opens on the text field, the first tabbable control.
 */
export const HiddenClose: Story = {
  args: {
    variant: 'sheet',
    closeHidden: true,
    heading: 'Rename the remote',
    description: undefined,
  },
  render: function HiddenCloseRender(args) {
    const [open, setOpen] = useState(false);
    return (
      <Dialog
        {...args}
        open={open}
        onOpenChange={(nextOpen) => setOpen(nextOpen)}
        footer={
          <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        }
      >
        <Field label="Name">
          <TextInput defaultValue="Showcase" />
        </Field>
      </Dialog>
    );
  },
};

/**
 * No header close, and the dialog's own close is the body's first control, above a body long
 * enough to scroll. Opened from the keyboard, focus lands on that close, not on the scrolling body.
 */
export const HiddenCloseLongBody: Story = {
  args: {
    closeHidden: true,
    heading: 'Your month',
    description: undefined,
    children: (
      <>
        <Button variant="secondary" size="sm">
          Dismiss
        </Button>
        {longBody}
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    within(canvasElement).getByRole('button', { name: 'Remove remote' }).focus();
    await userEvent.keyboard('{Enter}');
    const popup = await settledDialog();
    await expect(within(popup).getByRole('region', { name: 'Your month' })).toBeInTheDocument();
    await waitFor(() =>
      expect(within(popup).getByRole('button', { name: 'Dismiss' })).toHaveFocus(),
    );
  },
};

/**
 * A consumer restyles the heading and the sheet's grab handle through five custom properties set
 * on a `ThemeScope` (whose portal host holds the popup) or a DOM ancestor of the popup. The popup
 * portals out of the story's own tree, so the story stylesheet reaches it by its `data-popup`
 * attribute rather than by a wrapper class.
 */
export const HeadingHooks: Story = {
  args: { variant: 'sheet', defaultOpen: true },
  decorators: [
    (Story) => (
      <>
        <style>
          {`[data-popup='sheet'] {
  --dialog-heading-size: var(--text-h2);
  --dialog-heading-tracking: var(--tracking-display);
  --dialog-heading-leading: var(--leading-display);
  --sheet-handle-width: 2.75rem;
  --sheet-handle-height: 0.25rem;
}`}
        </style>
        <Story />
      </>
    ),
  ],
};

/**
 * The hooks as a consumer sets them: from a class on a `ThemeScope`, whose portal host holds the
 * popup, so they inherit into it. These are the WBW mock's container metrics (11b, 11a). The three
 * paddings are a pixel under the mock's figures for the popup's 1 px border: the bottom sheet's
 * handle 10 px down and its content 20 px in, the drawer's content 28 px in. The handle gap is the
 * mock's 12 px as it stands. The scope sets the sheet's hooks and the drawer's together, as an app
 * that switches placement by width would.
 */
const paddingHooksCss = `.dialog-padding-hooks {
  --sheet-padding-block-start: 9px;
  --sheet-padding-inline: 19px;
  --sheet-handle-gap: 12px;
  --drawer-padding-inline: 27px;
}`;

/** Waits for the popup's running transitions, then a frame, so a reset that follows has landed. */
async function transitionsFinished(popup: HTMLElement): Promise<void> {
  // A transition cancelled as it ends rejects `finished`; the wait is for it to be over.
  await Promise.allSettled(popup.getAnimations().map((animation) => animation.finished));
  await new Promise((resume) => requestAnimationFrame(resume));
}

/** Waits for the popup's opening transition, which moves it (and scales a centred one). */
async function settledPopup(popup: HTMLElement): Promise<void> {
  await waitFor(() => expect(popup).not.toHaveAttribute('data-starting-style'));
  await transitionsFinished(popup);
}

/** The one open dialog, once its opening transition is over. */
async function settledDialog(): Promise<HTMLElement> {
  const popup = await screen.findByRole('dialog');
  await settledPopup(popup);
  return popup;
}

const playPaddingHooks: Story['play'] = async () => {
  const popup = await settledDialog();
  const popupStyle = getComputedStyle(popup);
  if (popup.dataset['side'] === 'end') {
    // The drawer reads its own hook alone: the sheet's block-start hook does not reach it.
    await expect(popupStyle.paddingInlineStart).toBe('27px');
    await expect(popupStyle.paddingInlineEnd).toBe('27px');
    await expect(popupStyle.paddingBlockStart).toBe('24px');
    await expect(popupStyle.paddingBlockEnd).toBe('24px');
    return;
  }
  await expect(popupStyle.paddingBlockStart).toBe('9px');
  await expect(popupStyle.paddingInlineStart).toBe('19px');
  await expect(popupStyle.paddingInlineEnd).toBe('19px');
  await expect(popupStyle.paddingBlockEnd).toBe('24px');
  const handle = popup.firstElementChild;
  const header = within(popup).getByRole('heading').parentElement;
  if (!(handle instanceof HTMLElement) || header === null) {
    throw new Error('the bottom sheet has no handle or no header');
  }
  const popupBox = popup.getBoundingClientRect();
  const handleBox = handle.getBoundingClientRect();
  // The handle sits under the 1 px border and the 9 px padding; the header 12 px under the handle.
  await expect(handleBox.top - popupBox.top).toBeCloseTo(10, 1);
  await expect(header.getBoundingClientRect().top - handleBox.bottom).toBeCloseTo(12, 1);
};

/** A bottom sheet padded through the hooks; the play reads the padding the popup computes. */
export const PaddingHooks: Story = {
  args: { variant: 'sheet', defaultOpen: true },
  decorators: [
    (Story) => (
      <>
        <style>{`${demoThemeCss}\n${paddingHooksCss}`}</style>
        <ThemeScope theme={demoTheme} className="dialog-padding-hooks">
          <Story />
        </ThemeScope>
      </>
    ),
  ],
  play: playPaddingHooks,
};

/** The same scope around an end drawer: only the drawer's own hook reaches it. */
export const DrawerPaddingHooks: Story = {
  ...PaddingHooks,
  args: { ...PaddingHooks.args, side: 'end' },
  play: playPaddingHooks,
};

/**
 * The hooks at their floor: the inline paddings at `0px`, and the bottom sheet's top padding at
 * `0px` with a 4 px handle gap, the least that keeps the close clear of the corner at the default
 * radius. The close's 44 px target reaches 4 px past its 36 px circle and the popup clips at its
 * rounded corner, so the header insets the close. The play presses each corner of the target, past
 * the circle, and checks that the popup does not scroll sideways.
 */
const floorCss = `.dialog-padding-floor {
  --sheet-padding-block-start: 0px;
  --sheet-padding-inline: 0px;
  --sheet-handle-gap: 4px;
  --drawer-padding-inline: 0px;
}`;

const playAtTheFloor: Story['play'] = async () => {
  const popup = await settledDialog();
  await expect(getComputedStyle(popup).paddingInlineEnd).toBe('0px');
  const close = within(popup).getByRole('button', { name: 'Close' });
  const closeBox = close.getBoundingClientRect();
  const reach = (44 - closeBox.width) / 2;
  const target = {
    left: closeBox.left - reach,
    right: closeBox.right + reach,
    top: closeBox.top - reach,
    bottom: closeBox.bottom + reach,
  };
  const popupBox = popup.getBoundingClientRect();
  // The target's box sits inside the popup's padding box, inside the 1 px border.
  await expect(target.top).toBeGreaterThanOrEqual(popupBox.top + popup.clientTop);
  await expect(target.right).toBeLessThanOrEqual(
    popupBox.left + popup.clientLeft + popup.clientWidth,
  );
  // Half a pixel inside each corner of the target: the press still lands on the close.
  for (const [horizontal, vertical] of [
    [target.left + 0.5, target.top + 0.5],
    [target.right - 0.5, target.top + 0.5],
    [target.left + 0.5, target.bottom - 0.5],
    [target.right - 0.5, target.bottom - 0.5],
  ] as const) {
    await expect(close.contains(document.elementFromPoint(horizontal, vertical))).toBe(true);
  }
  await expect(popup.scrollWidth).toBe(popup.clientWidth);
};

/** The bottom sheet at the floor. */
export const SheetAtTheFloor: Story = {
  args: { variant: 'sheet', defaultOpen: true },
  decorators: [
    (Story) => (
      <>
        <style>{`${demoThemeCss}\n${floorCss}`}</style>
        <ThemeScope theme={demoTheme} className="dialog-padding-floor">
          <Story />
        </ThemeScope>
      </>
    ),
  ],
  play: playAtTheFloor,
};

/** The end drawer at the floor, its close in the drawer's square end corner. */
export const DrawerAtTheFloor: Story = {
  ...SheetAtTheFloor,
  args: { ...SheetAtTheFloor.args, side: 'end' },
  play: playAtTheFloor,
};

/**
 * Opened with the pointer: the close takes focus with its ring held back, as a pointer user asked
 * for none, and the first key lets it back. A keyboard open (`KeyboardOpen`) draws it at once.
 */
export const QuietPointerOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Remove remote' }));
    const close = await screen.findByRole('button', { name: 'Close' });
    await waitFor(() => expect(close).toHaveFocus());
    await expect(close).toHaveAttribute('data-quiet-focus');
    await expect(getComputedStyle(close).outlineStyle).toBe('none');
    await userEvent.keyboard('{Shift}');
    await expect(close).not.toHaveAttribute('data-quiet-focus');
    await waitFor(() => expect(getComputedStyle(close).outlineStyle).toBe('solid'));
  },
};

/** The window event `QuietReopenMidClose`'s play sends to stand in for the app's own state. */
const APP_STATE_EVENT = 'dialog-story-app-state';

interface AppDialogState {
  open: boolean;
  quietFocus: boolean;
}

function sendAppState(state: AppDialogState): void {
  window.dispatchEvent(new CustomEvent<AppDialogState>(APP_STATE_EVENT, { detail: state }));
}

/**
 * A dialog the app reopens from its own state while it is still closing, as a live update can:
 * opened quietly (`quietFocus`, no trigger), closed, then reopened mid-close with the ring wanted
 * (`quietFocus={false}`). Nothing moves focus in between, so the close keeps it, still marked
 * quiet, and Base UI keeps the same popup: the reopen ends the earlier quiet mark before it places
 * the opening focus, so the ring draws.
 *
 * The `play` stands in for the app, setting `open` and `quietFocus` through a window event (an
 * args update would end the test runner's play early), and holds the closing transition still so
 * the reopen lands mid-close however busy the machine is.
 */
export const QuietReopenMidClose: Story = {
  args: { trigger: undefined },
  render: function QuietReopenMidCloseRender(args) {
    const [state, setState] = useState<AppDialogState>({ open: true, quietFocus: true });
    useEffect(() => {
      const takeState = (event: Event) => setState((event as CustomEvent<AppDialogState>).detail);
      window.addEventListener(APP_STATE_EVENT, takeState);
      return () => window.removeEventListener(APP_STATE_EVENT, takeState);
    }, []);
    return (
      <Dialog
        {...args}
        open={state.open}
        quietFocus={state.quietFocus}
        onOpenChange={(nextOpen) => setState((current) => ({ ...current, open: nextOpen }))}
      />
    );
  },
  play: async () => {
    const popup = await settledDialog();
    const close = within(popup).getByRole('button', { name: 'Close' });
    await waitFor(() => expect(close).toHaveFocus());
    await expect(close).toHaveAttribute('data-quiet-focus');

    sendAppState({ open: false, quietFocus: true });
    await waitFor(() => expect(popup).toHaveAttribute('data-ending-style'));
    for (const animation of popup.getAnimations()) {
      animation.pause();
    }
    // Mid-close: the popup is still there and the close still holds focus, marked quiet.
    await expect(popup.isConnected).toBe(true);
    await expect(close).toHaveFocus();
    await expect(close).toHaveAttribute('data-quiet-focus');

    sendAppState({ open: true, quietFocus: false });
    await waitFor(() => expect(popup).not.toHaveAttribute('data-ending-style'));
    // The same popup, reopened, not a fresh one mounted after the close finished.
    await expect(screen.getByRole('dialog')).toBe(popup);
    await waitFor(() => expect(close).toHaveFocus());
    await expect(close).not.toHaveAttribute('data-quiet-focus');
    await waitFor(() => expect(getComputedStyle(close).outlineStyle).toBe('solid'));
  },
};

/**
 * The end drawer in a right-to-left page: it docks on the inline end, the left, and rounds its
 * inline-start corners, the right pair, while the two that meet the viewport's edges stay square.
 * It slides out to the left as it closes.
 */
export const SideSheetRightToLeft: Story = {
  args: { variant: 'sheet', side: 'end', defaultOpen: true, heading: 'تعديل الطبق' },
  decorators: [
    (Story) => (
      <div dir="rtl">
        <style>{demoThemeCss}</style>
        <ThemeScope theme={demoTheme}>
          <Story />
        </ThemeScope>
      </div>
    ),
  ],
  play: async () => {
    const popup = await settledDialog();
    const popupStyle = getComputedStyle(popup);
    await expect(popupStyle.direction).toBe('rtl');
    await expect(popup.getBoundingClientRect().left).toBeCloseTo(0, 0);
    await expect(popupStyle.borderTopLeftRadius).toBe('0px');
    await expect(popupStyle.borderBottomLeftRadius).toBe('0px');
    await expect(popupStyle.borderTopRightRadius).not.toBe('0px');
    await expect(popupStyle.borderBottomRightRadius).toBe(popupStyle.borderTopRightRadius);
    // The slide, read from the closing transition itself.
    await userEvent.keyboard('{Escape}');
    const slide = await waitFor(() => {
      const transition = popup
        .getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === 'transform',
        );
      if (transition === undefined) {
        throw new Error('the drawer has no transform transition yet');
      }
      return transition;
    });
    // Held halfway through, the drawer's painted position lies off its left edge.
    slide.pause();
    const halfway = Number(slide.effect?.getComputedTiming().duration ?? 0) / 2;
    slide.currentTime = halfway;
    const slidTo = new DOMMatrixReadOnly(getComputedStyle(popup).transform);
    slide.finish();
    await expect(halfway).toBeGreaterThan(0);
    await expect(slidTo.m41).toBeLessThan(0);
  },
};

/**
 * The 200% text stories run in a real 390 px phone window (the `mobile` viewport, which the test
 * runner sizes its page to as the Storybook toolbar does) with the root at twice the size. The
 * viewport's gutter is `--space-4`, which doubles with the text: the popup is 326 px, not the
 * 358 px a 16 px gutter would leave.
 */
const doubleText = 'html { font-size: 200%; }';

/**
 * The play for the 200% text stories: the end group and the heading stay inside the popup's
 * padding box, the heading holds its text (nothing runs past its box), no line of it crosses the
 * end group, a word breaks only when it is wider than the whole header row, and the close stays
 * the 36 px circle (twice that here, as the text is twice its size).
 */
const playHeadingAtDoubleText: Story['play'] = async () => {
  // The phone's own window, not a wider one with the popup pinned to a phone's width.
  await expect(window.innerWidth).toBe(390);
  const popup = await settledDialog();
  const heading = within(popup).getByRole('heading');
  const close = within(popup).getByRole('button', { name: 'Close' });
  const header = heading.parentElement;
  const endGroup = close.parentElement;
  if (header === null || endGroup === null) {
    throw new Error('the heading has no header row, or the close no end group');
  }
  const popupBox = popup.getBoundingClientRect();
  const popupStyle = getComputedStyle(popup);
  const contentLeft =
    popupBox.left + parseFloat(popupStyle.borderLeftWidth) + parseFloat(popupStyle.paddingLeft);
  const contentRight =
    popupBox.right - parseFloat(popupStyle.borderRightWidth) - parseFloat(popupStyle.paddingRight);
  const groupBox = endGroup.getBoundingClientRect();
  await expect(groupBox.left).toBeGreaterThanOrEqual(contentLeft - 0.5);
  await expect(groupBox.right).toBeLessThanOrEqual(contentRight + 0.5);
  const headingBox = heading.getBoundingClientRect();
  await expect(headingBox.left).toBeGreaterThanOrEqual(contentLeft - 0.5);
  await expect(headingBox.right).toBeLessThanOrEqual(contentRight + 0.5);
  await expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth);

  const headingText = heading.firstChild;
  if (!(headingText instanceof Text)) {
    throw new Error('the heading holds no text node');
  }
  const headerStyle = getComputedStyle(header);
  const rowWidth =
    header.clientWidth - parseFloat(headerStyle.paddingLeft) - parseFloat(headerStyle.paddingRight);
  const range = document.createRange();
  range.selectNodeContents(heading);
  for (const line of Array.from(range.getClientRects())) {
    const sharesRow = line.bottom > groupBox.top && line.top < groupBox.bottom;
    await expect(sharesRow && line.right > groupBox.left).toBe(false);
  }
  for (const word of headingText.data.matchAll(/\S+/g)) {
    range.setStart(headingText, word.index);
    range.setEnd(headingText, word.index + word[0].length);
    const pieces = Array.from(range.getClientRects());
    if (pieces.length > 1) {
      const wordWidth = pieces.reduce((total, piece) => total + piece.width, 0);
      await expect({ word: word[0], widerThanTheRow: wordWidth > rowWidth }).toEqual({
        word: word[0],
        widerThanTheRow: true,
      });
    }
  }
  const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  await expect(close.getBoundingClientRect().width).toBeCloseTo((36 / 16) * rootSize, 0);
};

/**
 * A long heading beside a `headerStart` tag, a "More" button and the close, at 200% text on a
 * 390 px phone. The header wraps before any word breaks, so the end group takes a row of its own;
 * only "Grandmother’s", wider than the whole row, breaks.
 */
export const HeadingAtDoubleText: Story = {
  args: {
    defaultOpen: true,
    // The header is the subject; at twice the text a body would scroll.
    description: undefined,
    children: undefined,
    heading: 'Grandmother’s extravagant lasagne',
    headerStart: <Tag>Draft</Tag>,
    headerEnd: (
      <IconButton label="More" variant="soft">
        <MoreGlyph />
      </IconButton>
    ),
  },
  globals: { viewport: { value: 'mobile' } },
  decorators: [
    (Story) => (
      <>
        <style>{doubleText}</style>
        <Story />
      </>
    ),
  ],
  play: playHeadingAtDoubleText,
};

/** The default dialog at 200% text on a 390 px phone: the heading reads in whole words. */
export const DefaultAtDoubleText: Story = {
  args: { defaultOpen: true, description: undefined, children: undefined },
  globals: HeadingAtDoubleText.globals,
  decorators: HeadingAtDoubleText.decorators,
  play: playHeadingAtDoubleText,
};

/** A phone sheet in the demo theme: the swipe stories run in the 390 px `mobile` window. */
const swipeStory = {
  globals: { viewport: { value: 'mobile' } },
  decorators: [
    (Story) => (
      <>
        <style>{demoThemeCss}</style>
        <ThemeScope theme={demoTheme}>
          <Story />
        </ThemeScope>
      </>
    ),
  ],
} satisfies Story;

/** A bottom sheet open on load, with its own `onOpenChange` spy. */
function swipeArgs(): Story['args'] {
  return { variant: 'sheet', defaultOpen: true, onOpenChange: fn() };
}

/** The open bottom sheet's scrim, which Drawer renders as a presentation `div`. */
function sheetScrim(): HTMLElement {
  const scrim = document.querySelector<HTMLElement>('[role="presentation"][data-variant="sheet"]');
  if (scrim === null) {
    throw new Error('the sheet has no scrim');
  }
  return scrim;
}

/** The transform transitions running on the element. */
function transformTransitions(element: Element): Animation[] {
  return element
    .getAnimations()
    .filter(
      (animation) =>
        animation instanceof CSSTransition && animation.transitionProperty === 'transform',
    );
}

/** Waits for `onOpenChange` to report a close the swipe caused. */
async function waitForSwipeClose(onOpenChange: DialogProps['onOpenChange']): Promise<void> {
  await waitFor(() =>
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: 'swipe' })),
  );
}

/** A drag of this share of a popup's size is past the half that closes it. */
const PAST_HALF = 0.6;

/** A slow drag down past half the popup's height. */
function downDrag(popup: HTMLElement): SwipeOptions {
  return { deltaY: popup.offsetHeight * PAST_HALF, durationMs: 300 };
}

/** A slow drag past half the popup's width, toward `direction`. */
function sideDrag(popup: HTMLElement, direction: 'right' | 'left'): SwipeOptions {
  const sign = direction === 'right' ? 1 : -1;
  return { deltaX: popup.offsetWidth * PAST_HALF * sign, durationMs: 300 };
}

/** Too short and slow to close the sheet. */
const SHORT_SWIPE: SwipeOptions = { deltaY: 40, durationMs: 800 };

/** Short but fast enough to close the sheet. */
const FLICK: SwipeOptions = { deltaY: 60, durationMs: 60, steps: 4 };

const playSwipeToDismiss: Story['play'] = async ({ args }) => {
  const popup = await settledDialog();
  await swipe(popup, downDrag(popup));
  await waitForSwipeClose(args.onOpenChange);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

const playShortSwipeReturns: Story['play'] = async ({ args }) => {
  const popup = await settledDialog();
  const restTop = popup.getBoundingClientRect().top;
  await swipe(popup, SHORT_SWIPE);
  await waitFor(() => expect(popup.getBoundingClientRect().top).toBeCloseTo(restTop, 0));
  await expect(args.onOpenChange).not.toHaveBeenCalled();
};

const playFlickCloses: Story['play'] = async ({ args }) => {
  const popup = await settledDialog();
  await swipe(popup, FLICK);
  await waitForSwipeClose(args.onOpenChange);
};

/** Swiping down past half the sheet's height closes it with the swipe reason. */
export const SheetSwipeToDismiss: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: playSwipeToDismiss,
};

/**
 * Mid-drag the popup is translated by the drag, less the few px Drawer waits out before it takes a
 * move as a swipe, with no transition running on transform.
 */
export const SheetFollowsTheFinger: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: async () => {
    const popup = await settledDialog();
    const restTop = popup.getBoundingClientRect().top;
    // 2 px moves, so the swipe starts within a move of the 6 px wait.
    const drag = await swipeStage(popup, { deltaY: 80, steps: 41 });
    const moved = popup.getBoundingClientRect().top - restTop;
    await expect(moved).toBeGreaterThanOrEqual(80 - 8);
    await expect(moved).toBeLessThanOrEqual(80);
    await expect(
      popup.getAnimations().filter((animation) => animation instanceof CSSTransition),
    ).toHaveLength(0);
    // The scrim lightens with the share of the sheet dragged away.
    const scrim = sheetScrim();
    await expect(Number(getComputedStyle(scrim).opacity)).toBeCloseTo(
      1 - moved / popup.offsetHeight,
      2,
    );
    await drag.release();
  },
};

/**
 * A swipe close slides on from where the finger let go, and quicker than a close from rest; the
 * scrim fades quicker too, as the popup can finish before a full fade does and takes it along.
 */
export const SheetSwipeCloseKeepsTheDrag: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: async () => {
    const popup = await settledDialog();
    const scrim = sheetScrim();
    const restDurationMs = parseFloat(getComputedStyle(popup).transitionDuration) * 1000;
    const restFadeMs = parseFloat(getComputedStyle(scrim).transitionDuration) * 1000;
    const drag = await swipeStage(popup, downDrag(popup));
    const releasedTop = popup.getBoundingClientRect().top;
    await drag.release();
    const [slide] = transformTransitions(popup);
    if (slide === undefined) {
      throw new Error('the sheet runs no transform transition as it closes');
    }
    // Held in place, so the sheet stays mounted while its scrim is read.
    slide.pause();
    slide.currentTime = 0;
    await expect(popup.getBoundingClientRect().top).toBeCloseTo(releasedTop, 0);
    await expect(scrim).toHaveAttribute('data-swipe-dismiss');
    const fadeMs = parseFloat(getComputedStyle(scrim).transitionDuration) * 1000;
    const slideDurationMs = Number(slide.effect?.getComputedTiming().duration ?? 0);
    slide.finish();
    await expect(slideDurationMs).toBeGreaterThan(0);
    await expect(slideDurationMs).toBeLessThan(restDurationMs);
    await expect(fadeMs).toBeGreaterThan(0);
    await expect(fadeMs).toBeLessThan(restFadeMs);
  },
};

/** A slow drag of 40 px springs back and never calls `onOpenChange`. */
export const SheetShortSwipeReturns: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: playShortSwipeReturns,
};

/** A fast 60 px flick closes even though it is short of half the height. */
export const SheetFlickCloses: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: playFlickCloses,
};

/** Hidden text past the fold, like a list's live region; absolutely placed, as screen-reader-only text is. */
const HIDDEN_TEXT_STYLE = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const;

/**
 * A long body ending in hidden text still swipes closed from the handle: the drag's transform must
 * not let that text stretch the popup into a scroller that takes the gesture.
 */
export const SheetSwipesPastHiddenText: Story = {
  ...swipeStory,
  args: {
    ...swipeArgs(),
    children: (
      <>
        {longBody}
        <span style={HIDDEN_TEXT_STYLE}>24 lines loaded</span>
      </>
    ),
  },
  play: async ({ args }) => {
    const popup = await settledDialog();
    const handle = popup.firstElementChild;
    if (handle === null) {
      throw new Error('the bottom sheet has no handle');
    }
    await swipe(popup, { ...downDrag(popup), startAt: handle });
    await waitForSwipeClose(args.onOpenChange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  },
};

/**
 * With the body scrolled to 300 px, a downward drag on the body: every move reaches the body
 * uncancelled, so the browser is free to scroll it; the sheet does not move and `onOpenChange` is
 * not called. The browser's scroll itself is not checked.
 */
export const SheetScrollsBeforeSwipe: Story = {
  ...swipeStory,
  args: { ...swipeArgs(), children: longBody },
  play: async ({ args }) => {
    const popup = await settledDialog();
    const body = within(popup).getByRole('region');
    body.scrollTop = 300;
    await expect(body.scrollTop).toBe(300);
    const restTop = popup.getBoundingClientRect().top;
    // The drawer claims a move by stopping it before the body sees it and cancelling it.
    const movesCancelled: boolean[] = [];
    const recordMove = (event: Event) => movesCancelled.push(event.defaultPrevented);
    body.addEventListener('touchmove', recordMove);
    try {
      await swipe(body, { deltaY: 120 });
    } finally {
      body.removeEventListener('touchmove', recordMove);
    }
    await expect(movesCancelled).toEqual(Array.from({ length: 10 }, () => false));
    await expect(popup).not.toHaveAttribute('data-swiping');
    await expect(popup.getBoundingClientRect().top).toBeCloseTo(restTop, 0);
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

/** With the body at its top, a long drag down on the body swipes the sheet closed. */
export const SheetSwipesFromTheBodyTop: Story = {
  ...swipeStory,
  args: { ...swipeArgs(), children: longBody },
  play: async ({ args }) => {
    const popup = await settledDialog();
    const body = within(popup).getByRole('region');
    await expect(body.scrollTop).toBe(0);
    await swipe(body, downDrag(popup));
    await waitForSwipeClose(args.onOpenChange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  },
};

/** Content marked `data-base-ui-swipe-ignore=""` inside the sheet still takes no swipe. */
export const SheetContentOptsOutOfSwipe: Story = {
  ...swipeStory,
  args: {
    ...swipeArgs(),
    children: <p data-base-ui-swipe-ignore="">Drag here and the sheet stays put</p>,
  },
  play: async ({ args }) => {
    const popup = await settledDialog();
    const restTop = popup.getBoundingClientRect().top;
    const optedOut = within(popup).getByText('Drag here and the sheet stays put');
    await swipe(optedOut, downDrag(popup));
    await expect(popup).not.toHaveAttribute('data-swiping');
    await expect(popup.getBoundingClientRect().top).toBeCloseTo(restTop, 0);
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

/** The footer button's own handler, which the tap story counts. */
const registerClick = fn();

/**
 * A touch tap (no move) on the footer button: its touchstart and touchend go through uncancelled,
 * the sheet does not move and `onOpenChange` is not called. The click is sent by hand.
 */
export const SheetTapIsNotASwipe: Story = {
  ...swipeStory,
  args: { ...swipeArgs(), footer: <Button onClick={registerClick}>Register the remote</Button> },
  play: async ({ args }) => {
    registerClick.mockClear();
    const popup = await settledDialog();
    const button = within(popup).getByRole('button', { name: 'Register the remote' });
    // Caught at the window on the way down, so no handler can hide an event by stopping it. The
    // browser sends no click after a tap whose touchstart or touchend was cancelled.
    const touches: Event[] = [];
    const recordTouch = (event: Event) => touches.push(event);
    window.addEventListener('touchstart', recordTouch, { capture: true });
    window.addEventListener('touchend', recordTouch, { capture: true });
    try {
      await tap(button);
    } finally {
      window.removeEventListener('touchstart', recordTouch, { capture: true });
      window.removeEventListener('touchend', recordTouch, { capture: true });
    }
    await expect(touches.map((touch) => touch.type)).toEqual(['touchstart', 'touchend']);
    await expect(touches.filter((touch) => touch.defaultPrevented)).toEqual([]);
    // A stand-in for the click the browser sends after an uncancelled tap.
    button.click();
    await expect(registerClick).toHaveBeenCalledTimes(1);
    await expect(popup).not.toHaveAttribute('data-swiping');
    await expect(screen.getByRole('dialog')).toBe(popup);
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

/**
 * The short swipe, the flick and the long swipe under reduced motion, which the test runner
 * emulates for this story (`parameters.reducedMotion`). The snap back runs no transform transition.
 */
export const SheetSwipeReducedMotion: Story = {
  ...swipeStory,
  args: swipeArgs(),
  parameters: { reducedMotion: true },
  play: async (context) => {
    await expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    const onOpenChange = context.args.onOpenChange as ReturnType<typeof fn>;
    const popup = await settledDialog();
    const restTop = popup.getBoundingClientRect().top;
    await swipe(popup, SHORT_SWIPE);
    // Read straight after the release: the snap back is already over.
    await expect(transformTransitions(popup)).toHaveLength(0);
    await expect(popup.getBoundingClientRect().top).toBeCloseTo(restTop, 0);
    await expect(onOpenChange).not.toHaveBeenCalled();
    // The flick closes with no slide either.
    await swipe(popup, FLICK);
    await expect(transformTransitions(popup)).toHaveLength(0);
    await waitForSwipeClose(onOpenChange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    within(context.canvasElement).getByRole('button', { name: 'Remove remote' }).click();
    onOpenChange.mockClear();
    await playSwipeToDismiss?.(context);
  },
};

/** A side panel in the demo theme: the 1280 px `desktop` window is wide enough to show it as one. */
const sideSwipeStory = {
  ...swipeStory,
  globals: { viewport: { value: 'desktop' } },
} satisfies Story;

/** A side sheet open on load, with its own `onOpenChange` spy. */
function sideSwipeArgs(): Story['args'] {
  return { variant: 'sheet', side: 'end', defaultOpen: true, onOpenChange: fn() };
}

/** A drag away from the edge springs the side sheet back; one toward it closes it. */
function playSideSwipe(toward: 'right' | 'left'): Story['play'] {
  const away = toward === 'right' ? 'left' : 'right';
  return async ({ args }) => {
    const popup = await settledDialog();
    const restLeft = popup.getBoundingClientRect().left;
    await swipe(popup, sideDrag(popup, away));
    await waitFor(() => expect(popup.getBoundingClientRect().left).toBeCloseTo(restLeft, 0));
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    await swipe(popup, sideDrag(popup, toward));
    await waitForSwipeClose(args.onOpenChange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };
}

/** Swiping a side sheet toward its edge, right in a left-to-right page, closes it. */
export const SideSheetSwipeRight: Story = {
  ...sideSwipeStory,
  args: sideSwipeArgs(),
  play: playSideSwipe('right'),
};

/** In a right-to-left page the side sheet docks on the left, so it closes on a swipe left. */
export const SideSheetRightToLeftSwipesLeft: Story = {
  ...SideSheetRightToLeft,
  args: { ...SideSheetRightToLeft.args, onOpenChange: fn() },
  globals: sideSwipeStory.globals,
  play: playSideSwipe('left'),
};

/** A finger's drift during a tap: a couple of px, under the 6 px a swipe has to travel to start. */
const BOTTOM_TAP_DRIFT: SwipeOptions = { deltaX: 1, deltaY: 2, durationMs: 80, steps: 2 };
const SIDE_TAP_DRIFT: SwipeOptions = { deltaX: 2, deltaY: 1, durationMs: 80, steps: 2 };

/**
 * A tap that drifts a little on a footer button cancels none of its touch events (iOS sends no
 * click after a cancelled touchmove), and the sheet neither moves nor closes.
 */
function playTapWithDrift(drift: SwipeOptions): Story['play'] {
  return async ({ args }) => {
    const popup = await settledDialog();
    const button = within(popup).getByRole('button', { name: 'Register the remote' });
    // Caught at the window on the way down, before Drawer's own document listener.
    const touches: Event[] = [];
    const recordTouch = (event: Event) => touches.push(event);
    const touchTypes = ['touchstart', 'touchmove', 'touchend'];
    for (const type of touchTypes) {
      window.addEventListener(type, recordTouch, { capture: true });
    }
    try {
      await swipe(button, drift);
    } finally {
      for (const type of touchTypes) {
        window.removeEventListener(type, recordTouch, { capture: true });
      }
    }
    await expect(touches.map((touch) => touch.type)).toEqual([
      'touchstart',
      'touchmove',
      'touchmove',
      'touchend',
    ]);
    await expect(touches.filter((touch) => touch.defaultPrevented)).toEqual([]);
    await expect(popup).not.toHaveAttribute('data-swiping');
    await expect(screen.getByRole('dialog')).toBe(popup);
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  };
}

const tapFooter = <Button>Register the remote</Button>;

/** A bottom sheet that fits without scrolling keeps a drifting tap's click. */
export const SheetTapWithDriftKeepsItsClick: Story = {
  ...swipeStory,
  args: { ...swipeArgs(), footer: tapFooter },
  play: playTapWithDrift(BOTTOM_TAP_DRIFT),
};

/** So does a side sheet. */
export const SideSheetTapWithDriftKeepsItsClick: Story = {
  ...sideSwipeStory,
  args: { ...sideSwipeArgs(), footer: tapFooter },
  play: playTapWithDrift(SIDE_TAP_DRIFT),
};

/**
 * A mouse or pen press on the sheet starts no swipe: held 60% of the way, the popup has not moved
 * and is not swiping, and letting go closes nothing.
 */
function playIgnoresDrag(kind: 'mouse' | 'pen', side: 'bottom' | 'end'): Story['play'] {
  return async ({ args }) => {
    const popup = await settledDialog();
    const restBox = popup.getBoundingClientRect();
    const travel =
      side === 'bottom'
        ? { deltaY: restBox.height * PAST_HALF }
        : { deltaX: restBox.width * PAST_HALF };
    const drag = await swipeStage(popup, { ...travel, durationMs: 300, kind });
    const draggedBox = popup.getBoundingClientRect();
    await expect(popup).not.toHaveAttribute('data-swiping');
    await expect(draggedBox.top).toBeCloseTo(restBox.top, 0);
    await expect(draggedBox.left).toBeCloseTo(restBox.left, 0);
    await drag.release();
    await expect(screen.getByRole('dialog')).toBe(popup);
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  };
}

/** Swiping is for touch: a mouse drag does not move the bottom sheet. */
export const SheetIgnoresMouseDrag: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: playIgnoresDrag('mouse', 'bottom'),
};

/** A pen drag does not move the bottom sheet either. */
export const SheetIgnoresPenDrag: Story = {
  ...swipeStory,
  args: swipeArgs(),
  play: playIgnoresDrag('pen', 'bottom'),
};

/** A mouse drag does not move the side sheet. */
export const SideSheetIgnoresMouseDrag: Story = {
  ...sideSwipeStory,
  args: sideSwipeArgs(),
  play: playIgnoresDrag('mouse', 'end'),
};

const GUARDED_HEADING = 'Edit the potluck item';
const DISCARD_HEADING = 'Discard changes?';

/** A sheet holding unsaved changes: any close asks first, through a centred confirm of its own. */
function GuardedSheet(args: DialogProps) {
  const [open, setOpen] = useState(true);
  const [confirming, setConfirming] = useState(false);
  return (
    <Dialog
      {...args}
      heading={GUARDED_HEADING}
      description="Change the dish or its note, then save."
      footer={<Button>Save</Button>}
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        args.onOpenChange?.(nextOpen, eventDetails);
        // The close is refused: the sheet stays open and the confirm asks.
        setConfirming(true);
      }}
    >
      <p>The dish name and the note are not saved yet.</p>
      <Dialog
        heading={DISCARD_HEADING}
        description="The changes to this item are lost."
        open={confirming}
        onOpenChange={setConfirming}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
              Keep editing
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setConfirming(false);
                setOpen(false);
              }}
            >
              Discard
            </Button>
          </>
        }
      />
    </Dialog>
  );
}

/** The guarded sheet, open on load, with its own `onOpenChange` spy. */
function guardedArgs(): Story['args'] {
  return { variant: 'sheet', trigger: undefined, onOpenChange: fn() };
}

interface FrameSample {
  top: number;
  scrimOpacity: number;
}

/**
 * Samples the sheet's top and its scrim's opacity on every frame until `stop()`, which is safe to
 * call twice.
 */
function recordFrames(popup: HTMLElement, scrim: HTMLElement): { stop(): FrameSample[] } {
  const frames: FrameSample[] = [];
  let recording = true;
  const sample = () => {
    if (!recording) {
      return;
    }
    frames.push({
      top: popup.getBoundingClientRect().top,
      scrimOpacity: Number(getComputedStyle(scrim).opacity),
    });
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
  return {
    stop() {
      recording = false;
      return frames;
    },
  };
}

/**
 * A swipe close the caller refuses, as WBW's dirty guard does: the sheet stays open and returns to
 * rest from where the finger let go, never further down, and the discard confirm opens with focus.
 */
export const SheetRefusesSwipeClose: Story = {
  ...swipeStory,
  args: guardedArgs(),
  render: GuardedSheet,
  play: async ({ args }) => {
    const sheet = await settledDialog();
    const restTop = sheet.getBoundingClientRect().top;
    const scrim = sheetScrim();
    const drag = await swipeStage(sheet, downDrag(sheet));
    const releasedTop = sheet.getBoundingClientRect().top;
    const releasedScrimOpacity = Number(getComputedStyle(scrim).opacity);
    const frames = recordFrames(sheet, scrim);
    try {
      await drag.release();
      await waitForSwipeClose(args.onOpenChange);
      const confirm = await screen.findByRole('dialog', { name: DISCARD_HEADING });
      await waitFor(() => expect(sheet.getBoundingClientRect().top).toBeLessThan(releasedTop - 1));
      await transitionsFinished(sheet);
      await settledPopup(confirm);
      await expect(confirm).toBeVisible();
      await expect(confirm.contains(document.activeElement)).toBe(true);
    } finally {
      // A failed wait must not leave the frame loop running.
      frames.stop();
    }
    const samples = frames.stop();
    await expect(samples.length).toBeGreaterThan(1);
    await expect(sheet.isConnected).toBe(true);
    await expect(sheet).not.toHaveAttribute('data-ending-style');
    await expect(Math.abs(sheet.getBoundingClientRect().top - restTop)).toBeLessThanOrEqual(1);
    // No jump toward closed on the way back, and the scrim never lightens past the release.
    await expect(Math.max(...samples.map((sample) => sample.top))).toBeLessThanOrEqual(
      releasedTop + 1,
    );
    await expect(Math.min(...samples.map((sample) => sample.scrimOpacity))).toBeGreaterThanOrEqual(
      releasedScrimOpacity - 0.01,
    );
    await expect(args.onOpenChange).toHaveBeenCalledTimes(1);
  },
};

/**
 * With the discard confirm over the sheet, a touch drag across the sheet (from the confirm, and from
 * the confirm's layer over the sheet's handle) moves nothing, and the confirm stays open.
 */
export const SheetUnderConfirm: Story = {
  ...swipeStory,
  args: guardedArgs(),
  render: GuardedSheet,
  play: async ({ args }) => {
    const sheet = await settledDialog();
    within(sheet).getByRole('button', { name: 'Close' }).click();
    const confirm = await screen.findByRole('dialog', { name: DISCARD_HEADING });
    await settledPopup(confirm);
    const restTop = sheet.getBoundingClientRect().top;
    const handle = sheet.firstElementChild;
    if (handle === null) {
      throw new Error('the bottom sheet has no handle');
    }
    for (const startAt of [sheet, handle]) {
      // The point is under the confirm's layer: the press does not land inside the sheet.
      const startBox = startAt.getBoundingClientRect();
      const pressed = document.elementFromPoint(
        startBox.left + startBox.width / 2,
        startBox.top + startBox.height / 2,
      );
      await expect(sheet.contains(pressed)).toBe(false);
      const drag = await swipeStage(sheet, { ...downDrag(sheet), startAt });
      await expect(sheet).not.toHaveAttribute('data-swiping');
      await expect(sheet.getBoundingClientRect().top).toBeCloseTo(restTop, 0);
      await drag.release();
      await transitionsFinished(sheet);
      await expect(sheet.getBoundingClientRect().top).toBeCloseTo(restTop, 0);
      await expect(confirm.isConnected).toBe(true);
      await expect(confirm).not.toHaveAttribute('data-ending-style');
    }
    // The one close is the X that opened the confirm.
    await expect(args.onOpenChange).toHaveBeenCalledTimes(1);
  },
};

const PARENT_HEADING = 'Edit the potluck';
const CHILD_HEADING = 'Switch to Request?';

/** The story's args: the sheet's own, and a spy for the child sheet's `onOpenChange`. */
type SheetOnSheetArgs = DialogProps & {
  onChildOpenChange: NonNullable<DialogProps['onOpenChange']>;
};

/** A sheet that opens a second sheet over itself, as WBW's who-can-join switch confirm does. */
function SheetWithChildSheet({ onChildOpenChange, ...args }: SheetOnSheetArgs) {
  const [childOpen, setChildOpen] = useState(false);
  return (
    <Dialog
      {...args}
      heading={PARENT_HEADING}
      description="Set who can join and what the potluck needs."
      footer={<Button>Save</Button>}
    >
      <p>Who can join decides who sees the event and who has to ask.</p>
      <Button variant="secondary" onClick={() => setChildOpen(true)}>
        Change who can join
      </Button>
      <Dialog
        variant="sheet"
        heading={CHILD_HEADING}
        description="People who are not friends of a host have to ask to join."
        open={childOpen}
        onOpenChange={(nextOpen, eventDetails) => {
          onChildOpenChange(nextOpen, eventDetails);
          setChildOpen(nextOpen);
        }}
        footer={<Button size="sm">Switch</Button>}
      />
    </Dialog>
  );
}

/** What a parent sheet looks like: where it is, and how it is transformed and rounded. */
function sheetLook(popup: HTMLElement) {
  const { top, left, width, height } = popup.getBoundingClientRect();
  const computed = getComputedStyle(popup);
  return { top, left, width, height, transform: computed.transform, radius: computed.borderRadius };
}

/**
 * A sheet on a sheet: the parent keeps its look while the child is open, the child swipes closed
 * on its own, and the parent then swipes closed too.
 */
export const SheetOnSheet: StoryObj<SheetOnSheetArgs> = {
  ...swipeStory,
  args: { ...swipeArgs(), trigger: undefined, onChildOpenChange: fn() },
  render: SheetWithChildSheet,
  play: async ({ args }) => {
    const parent = await settledDialog();
    const restLook = sheetLook(parent);
    within(parent).getByRole('button', { name: 'Change who can join' }).click();
    const child = await screen.findByRole('dialog', { name: CHILD_HEADING });
    await settledPopup(child);
    // Drawer's nested state is on, and the skin draws nothing for it.
    await expect(parent).toHaveAttribute('data-nested-drawer-open');
    await expect(sheetLook(parent)).toEqual(restLook);
    const parentScrim = sheetScrim();
    const parentScrimOpacity = getComputedStyle(parentScrim).opacity;
    // Mid-drag the child moves, and the parent and its scrim stay as they are.
    const childRestTop = child.getBoundingClientRect().top;
    const drag = await swipeStage(child, downDrag(child));
    await expect(child.getBoundingClientRect().top).toBeGreaterThan(childRestTop + 1);
    await expect(sheetLook(parent)).toEqual(restLook);
    await expect(getComputedStyle(parentScrim).opacity).toBe(parentScrimOpacity);
    await drag.release();
    await waitForSwipeClose(args.onChildOpenChange);
    await waitFor(() => expect(child.isConnected).toBe(false));
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    await expect(parent.isConnected).toBe(true);
    await expect(parent).not.toHaveAttribute('data-ending-style');
    await transitionsFinished(parent);
    await expect(sheetLook(parent)).toEqual(restLook);
    await swipe(parent, downDrag(parent));
    await waitForSwipeClose(args.onOpenChange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  },
};

/** The keyboard height the form stories stand in for, as Drawer would measure it on a phone. */
const KEYBOARD_INSET = 300;

/**
 * A bottom sheet holding a text field, with its action pinned in the footer. While the on-screen
 * keyboard is up, the sheet pads its foot by the keyboard's height so the footer rides above it.
 */
export const SheetWithForm: Story = {
  ...swipeStory,
  args: {
    ...swipeArgs(),
    heading: 'Bring a dish',
    description: undefined,
    children: (
      <Field label="Dish">
        <TextInput />
      </Field>
    ),
    footer: <Button>Add the dish</Button>,
  },
  play: async () => {
    const popup = await settledDialog();
    // Drawer writes the keyboard's height on the viewport, the popup's parent.
    const viewport = popup.parentElement;
    if (viewport === null) {
      throw new Error('the sheet has no viewport');
    }
    const footerButton = within(popup).getByRole('button', { name: 'Add the dish' });
    const restBottom = footerButton.getBoundingClientRect().bottom;
    const restPaddingEnd = parseFloat(getComputedStyle(popup).paddingBlockEnd);
    await expect(restPaddingEnd).toBeGreaterThan(0);
    viewport.style.setProperty('--drawer-keyboard-inset', `${KEYBOARD_INSET}px`);
    try {
      await expect(getComputedStyle(popup).paddingBlockEnd).toBe(
        `${restPaddingEnd + KEYBOARD_INSET}px`,
      );
      await expect(footerButton.getBoundingClientRect().bottom).toBeCloseTo(
        restBottom - KEYBOARD_INSET,
        0,
      );
    } finally {
      viewport.style.removeProperty('--drawer-keyboard-inset');
    }
  },
};

/** A touch tap on the field focuses it, and typing lands in it. */
export const SheetWithFormTyping: Story = {
  ...SheetWithForm,
  play: async () => {
    const popup = await settledDialog();
    const field = within(popup).getByRole('textbox', { name: 'Dish' });
    await tap(field);
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.keyboard('Tamales');
    await expect(field).toHaveValue('Tamales');
    await expect(field).toHaveFocus();
  },
};
