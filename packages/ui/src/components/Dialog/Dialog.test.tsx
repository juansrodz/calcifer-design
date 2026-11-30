import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { composeStories } from '@storybook/react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installManualAnimationFrames } from '../../../test/animationFrames';
import { axeDocument } from '../../../test/axe';
import a11yStyles from '../../styles/a11y.module.css';
import closeCircleStyles from '../../styles/closeCircle.module.css';
import popupStyles from '../../styles/popup.module.css';
import { Button } from '../Button/Button';
import { Field } from '../Field/Field';
import { Popover } from '../Popover/Popover';
import { TextInput } from '../TextInput/TextInput';
import { ThemeScope } from '../ThemeScope/ThemeScope';
import { demoTheme } from '../ThemeScope/fixtures';
import { Dialog, type DialogVariant, type SheetSide } from './Dialog';
import styles from './Dialog.module.css';
import * as stories from './Dialog.stories';

// Read as plain text, as `token-reads.test.ts` reads it: Vitest's CSS modules give class names, not
// declarations.
const dialogCss = readFileSync(join(import.meta.dirname, 'Dialog.module.css'), 'utf8');

/** The body of the one rule `prelude` matches (its first capture group); a miss fails the test. */
function ruleBody(prelude: RegExp): string {
  const body = prelude.exec(dialogCss)?.[1];
  if (body === undefined) {
    throw new Error(`Dialog.module.css has no rule matching ${prelude}`);
  }
  return body;
}

const {
  Default,
  OpenOnLoad,
  Sheet,
  SideSheet,
  Persistent,
  HeaderSlots,
  HiddenHeading,
  SheetWithFooter,
  SideSheetWithFooter,
  HiddenClose,
  HeadingHooks,
  LongBody,
  PaddingHooks,
  DrawerPaddingHooks,
  SheetAtTheFloor,
  DrawerAtTheFloor,
  SideSheetRightToLeft,
  HeadingAtDoubleText,
  DefaultAtDoubleText,
  SheetWithForm,
} = composeStories(stories);

describe('Dialog', () => {
  it.each([
    ['Default', Default],
    ['OpenOnLoad', OpenOnLoad],
    ['Sheet', Sheet],
    ['SideSheet', SideSheet],
    ['Persistent', Persistent],
    ['HeaderSlots', HeaderSlots],
    ['HiddenHeading', HiddenHeading],
    ['SheetWithFooter', SheetWithFooter],
    ['SideSheetWithFooter', SideSheetWithFooter],
    ['HeadingHooks', HeadingHooks],
    ['LongBody', LongBody],
    ['PaddingHooks', PaddingHooks],
    ['DrawerPaddingHooks', DrawerPaddingHooks],
    ['SheetAtTheFloor', SheetAtTheFloor],
    ['DrawerAtTheFloor', DrawerAtTheFloor],
    ['SideSheetRightToLeft', SideSheetRightToLeft],
    ['HeadingAtDoubleText', HeadingAtDoubleText],
    ['DefaultAtDoubleText', DefaultAtDoubleText],
  ])('%s has no axe violations', async (_name, Story) => {
    render(<Story />);
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('stays closed until the trigger is pressed, then names and describes itself', async () => {
    render(<Default />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
    const popup = await screen.findByRole('dialog', { name: 'Remove the showcase remote?' });
    expect(popup).toHaveAccessibleDescription(
      'It disappears from the registry; the deployment itself is untouched.',
    );
  });

  it('moves focus to the close control, so the first Tab lands inside the dialog', async () => {
    render(<Default />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
    const popup = await screen.findByRole('dialog');
    // Base UI focuses a frame after the popup mounts; `findByRole` returns before that.
    await waitFor(() => expect(within(popup).getByRole('button', { name: 'Close' })).toHaveFocus());
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<Default />);
    const trigger = screen.getByRole('button', { name: 'Remove remote' });
    await userEvent.click(trigger);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('closes from the header control', async () => {
    render(<OpenOnLoad />);
    const popup = await screen.findByRole('dialog');
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes on a press outside it', async () => {
    render(<OpenOnLoad />);
    await screen.findByRole('dialog');
    await userEvent.click(document.body);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps a persistent dialog open on a press outside it', async () => {
    render(<Persistent />);
    await screen.findByRole('dialog');
    await userEvent.click(document.body);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('renders the heading as an h2 by default, and at the level asked for', async () => {
    const { unmount } = render(<OpenOnLoad />);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Remove the showcase remote?' }),
    ).toBeInTheDocument();
    unmount();
    render(<OpenOnLoad headingLevel={3} />);
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Remove the showcase remote?' }),
    ).toBeInTheDocument();
  });

  it('renders the footer inside the dialog', async () => {
    render(<OpenOnLoad />);
    const popup = await screen.findByRole('dialog');
    expect(within(popup).getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('marks the sheet variant on both the popup and the viewport that docks it', async () => {
    render(<Sheet />);
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveAttribute('data-popup', 'sheet');
    expect(popup).toHaveAttribute('data-side', 'bottom');
    expect(popup.parentElement).toHaveAttribute('data-variant', 'sheet');
    expect(popup.parentElement).toHaveAttribute('data-side', 'bottom');
  });

  it('docks a side sheet to the end edge, on both the popup and the viewport', async () => {
    render(<SideSheet />);
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveAttribute('data-popup', 'sheet');
    expect(popup).toHaveAttribute('data-side', 'end');
    expect(popup.parentElement).toHaveAttribute('data-side', 'end');
  });

  it('marks the centred variant too, so the two never share a rule by accident', async () => {
    render(<OpenOnLoad />);
    const popup = await screen.findByRole('dialog');
    expect(popup).toHaveAttribute('data-popup', 'dialog');
    expect(popup).not.toHaveAttribute('data-side');
    expect(popup.parentElement).not.toHaveAttribute('data-side');
  });

  // The scrim carries the same two attributes as the viewport so `popup.module.css` can give the
  // bottom sheet's backdrop its own colour. The backdrop is found by its class: the viewport also
  // carries `data-variant` and `data-side`, so an attribute query would match both. The tests'
  // `classNameStrategy: 'non-scoped'` keeps `popupStyles.scrim` as `scrim`.
  it('marks the bottom sheet’s scrim with the variant and the side', async () => {
    render(<Sheet />);
    await screen.findByRole('dialog');
    const scrim = document.querySelector('.scrim');
    expect(scrim).not.toBeNull();
    expect(scrim).toHaveAttribute('data-variant', 'sheet');
    expect(scrim).toHaveAttribute('data-side', 'bottom');
  });

  it('marks the end drawer’s scrim with the end side', async () => {
    render(<SideSheet />);
    await screen.findByRole('dialog');
    const scrim = document.querySelector('.scrim');
    expect(scrim).toHaveAttribute('data-variant', 'sheet');
    expect(scrim).toHaveAttribute('data-side', 'end');
  });

  it('marks the centred dialog’s scrim with the variant and no side', async () => {
    render(<OpenOnLoad />);
    await screen.findByRole('dialog');
    const scrim = document.querySelector('.scrim');
    expect(scrim).not.toBeNull();
    expect(scrim).toHaveAttribute('data-variant', 'center');
    expect(scrim).not.toHaveAttribute('data-side');
  });

  it('has no axe violations when the hidden-close sheet is open', async () => {
    render(<HiddenClose />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
    await screen.findByRole('dialog');
    expect(await axeDocument()).toHaveNoViolations();
  });

  describe('the close control', () => {
    // L2-21 / O-33: the close is drawn at the `--size-close` circle through the shared close-circle
    // class (`styles/closeCircle.module.css`), so it is `sm` in both variants, never `md`, and its
    // 44 px hit area is that stylesheet's.
    it('is a ghost control carrying the close class by default', async () => {
      render(<OpenOnLoad />);
      const close = within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Close',
      });
      expect(close).toHaveAttribute('data-variant', 'ghost');
      expect(close).toHaveAttribute('data-size', 'sm');
      expect(close).toHaveClass(closeCircleStyles.close);
    });

    it('is soft and still the close circle with closeVariant="soft"', async () => {
      render(<HeaderSlots />);
      const close = within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Close',
      });
      expect(close).toHaveAttribute('data-variant', 'soft');
      expect(close).toHaveAttribute('data-size', 'sm');
      expect(close).toHaveClass(closeCircleStyles.close);
    });

    // Dialog's own class on the close is what its forced-colours rule for a quiet-focused close
    // (`.closeButton[data-quiet-focus]:focus-visible:hover`) matches: without it the rule matches
    // nothing, and a hovered quiet close shows only the browser's 1 px border again.
    it('carries the dialog’s own close class beside the close-circle one', async () => {
      render(<OpenOnLoad />);
      const close = within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Close',
      });
      expect(styles.closeButton).toEqual(expect.any(String));
      expect(styles.closeButton).not.toBe(closeCircleStyles.close);
      expect(close).toHaveClass(styles.closeButton);
    });
  });

  describe('the header slots', () => {
    it('lays out the start slot, the heading, then the end group holding the controls and the close', async () => {
      render(<HeaderSlots />);
      const popup = await screen.findByRole('dialog');
      const heading = within(popup).getByRole('heading', { name: 'Pasta night' });
      const header = heading.parentElement as HTMLElement;
      const [start, title, end] = Array.from(header.children);
      expect(start).toHaveTextContent('Draft');
      expect(title).toBe(heading);
      expect(end).toHaveClass('headerEnd');
      expect(header.children).toHaveLength(3);
      const [more, close] = Array.from((end as HTMLElement).children);
      expect(more).toBe(within(popup).getByRole('button', { name: 'More' }));
      expect(close).toBe(within(popup).getByRole('button', { name: 'Close' }));
    });

    // Review Focus 5: a slot button must never take the opening focus.
    it('opens with focus on Close, not on the end slot’s button, and Escape returns it to the trigger', async () => {
      render(<HeaderSlots defaultOpen={false} />);
      const trigger = screen.getByRole('button', { name: 'Remove remote' });
      await userEvent.click(trigger);
      const popup = await screen.findByRole('dialog');
      await waitFor(() =>
        expect(within(popup).getByRole('button', { name: 'Close' })).toHaveFocus(),
      );
      expect(within(popup).getByRole('button', { name: 'More' })).not.toHaveFocus();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
    });

    it('keeps the end slot and draws no close with closeHidden', async () => {
      render(<HeaderSlots closeHidden />);
      const popup = await screen.findByRole('dialog');
      expect(within(popup).getByRole('button', { name: 'More' })).toBeInTheDocument();
      expect(within(popup).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    });

    it('gives a plain dialog a header of the heading and an end group holding only the close', async () => {
      render(<OpenOnLoad />);
      const popup = await screen.findByRole('dialog');
      const heading = within(popup).getByRole('heading');
      const header = heading.parentElement as HTMLElement;
      const [first, end] = Array.from(header.children);
      expect(header.children).toHaveLength(2);
      expect(first).toBe(heading);
      expect(Array.from((end as HTMLElement).children)).toEqual([
        within(popup).getByRole('button', { name: 'Close' }),
      ]);
    });

    it('draws no end group at all with closeHidden and no end slot', async () => {
      render(<OpenOnLoad closeHidden />);
      const heading = await screen.findByRole('heading');
      expect(heading.parentElement?.children).toHaveLength(1);
    });
  });

  describe('the hidden heading', () => {
    it('stays the dialog’s name while carrying the visually-hidden class', async () => {
      render(<HiddenHeading />);
      const popup = await screen.findByRole('dialog', { name: 'Remove the showcase remote?' });
      const heading = within(popup).getByRole('heading', { name: 'Remove the showcase remote?' });
      expect(heading).toHaveClass(a11yStyles.visuallyHidden);
    });

    it('does not hide the heading unless asked', async () => {
      render(<OpenOnLoad />);
      const heading = await screen.findByRole('heading', { name: 'Remove the showcase remote?' });
      expect(heading).not.toHaveClass(a11yStyles.visuallyHidden);
    });
  });

  describe('the touch rule for the opening focus', () => {
    it('focuses the popup itself, not Close, when a sheet is opened by touch', async () => {
      render(<Sheet defaultOpen={false} />);
      const trigger = screen.getByRole('button', { name: 'Remove remote' });
      await userEvent.pointer({ keys: '[TouchA]', target: trigger });
      const popup = await screen.findByRole('dialog');
      await waitFor(() => expect(popup).toHaveFocus());
      expect(within(popup).getByRole('button', { name: 'Close' })).not.toHaveFocus();
    });
  });

  // Base UI returns focus to the trigger, or to the control that held it when the dialog opened. A
  // dialog opened from a URL, or whose opener unmounts while it is open, has neither, so the page
  // says where focus goes with `finalFocus`.
  describe('the focus returned on close', () => {
    type ReturnMode =
      'none' | 'ref' | 'function' | 'recording' | 'null' | 'nothing' | 'true' | 'off';
    /** What the return ref points at: Base UI focuses it only if it can take focus. */
    type Target = 'button' | 'heading' | 'plainHeading' | 'headingWithLink';

    function ItemPage({
      returnMode,
      target = 'button',
      keepOpener = true,
      startOpen = false,
      movesFocusOnClose = false,
      closeTypes,
      variant,
      side,
    }: {
      returnMode: ReturnMode;
      target?: Target;
      keepOpener?: boolean;
      startOpen?: boolean;
      /** The page's own close handler focuses "Somewhere else" as the dialog closes. */
      movesFocusOnClose?: boolean;
      closeTypes?: string[];
      variant?: DialogVariant;
      side?: SheetSide;
    }) {
      const [open, setOpen] = useState(startOpen);
      const returnRef = useRef<HTMLElement | null>(null);
      const elsewhereRef = useRef<HTMLButtonElement>(null);
      const finalFocus = {
        none: undefined,
        ref: returnRef,
        function: () => returnRef.current,
        recording: (closeType: string) => {
          closeTypes?.push(closeType);
          return returnRef.current;
        },
        null: () => null,
        nothing: () => undefined,
        true: true,
        off: false,
      }[returnMode];
      const attachReturnRef = (element: HTMLElement | null) => {
        returnRef.current = element;
      };
      const targets = {
        button: (
          <button ref={attachReturnRef} data-testid="return-target" type="button">
            Back to the list
          </button>
        ),
        heading: (
          <h3 ref={attachReturnRef} data-testid="return-target" tabIndex={-1}>
            Back to the list
          </h3>
        ),
        plainHeading: (
          <h3 ref={attachReturnRef} data-testid="return-target">
            Back to the list
          </h3>
        ),
        headingWithLink: (
          <h3 ref={attachReturnRef} data-testid="return-target" tabIndex={-1}>
            <a href="#list">Back to the list</a>
          </h3>
        ),
      };
      return (
        <>
          {open && !keepOpener ? null : (
            <button type="button" onClick={() => setOpen(true)}>
              Open item
            </button>
          )}
          {targets[target]}
          <button ref={elsewhereRef} type="button">
            Somewhere else
          </button>
          <Dialog
            heading="The item"
            variant={variant}
            side={side}
            open={open}
            onOpenChange={(nextOpen) => {
              setOpen(nextOpen);
              if (movesFocusOnClose && !nextOpen) elsewhereRef.current?.focus();
            }}
            finalFocus={finalFocus}
          >
            <p>Body.</p>
          </Dialog>
        </>
      );
    }

    const getTarget = () => screen.getByTestId('return-target');
    const getOpener = () => screen.getByRole('button', { name: 'Open item' });
    const getElsewhere = () => screen.getByRole('button', { name: 'Somewhere else' });

    async function waitForFocusInside(popup: HTMLElement) {
      // Base UI moves focus in a frame after the popup mounts; closing before that would leave
      // focus where it began, which tells the tests nothing about where it returns to.
      await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
    }

    async function closeWithEscape() {
      await waitForFocusInside(await screen.findByRole('dialog'));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }

    async function openFromOpenerAndClose() {
      await userEvent.click(getOpener());
      await closeWithEscape();
    }

    it.each([
      ['a ref', 'ref'],
      ['a function', 'function'],
    ] as const)(
      'sends focus to the element %s names when a dialog opened with no trigger is closed',
      async (_form, returnMode) => {
        render(<ItemPage returnMode={returnMode} startOpen />);
        await closeWithEscape();
        expect(getTarget()).toHaveFocus();
      },
    );

    it.each([
      ['a centred dialog', 'center', undefined],
      ['a bottom sheet', 'sheet', 'bottom'],
      ['an end sheet', 'sheet', 'end'],
    ] as const)('sends focus to the named element for %s', async (_name, variant, side) => {
      render(<ItemPage returnMode="ref" variant={variant} side={side} startOpen />);
      await closeWithEscape();
      expect(getTarget()).toHaveFocus();
    });

    it('sends focus there when the control that opened the dialog has unmounted', async () => {
      render(<ItemPage returnMode="ref" keepOpener={false} />);
      await openFromOpenerAndClose();
      expect(getTarget()).toHaveFocus();
    });

    it('prefers the named element to the control that opened the dialog', async () => {
      render(<ItemPage returnMode="ref" />);
      await openFromOpenerAndClose();
      expect(getTarget()).toHaveFocus();
      expect(getOpener()).not.toHaveFocus();
    });

    it('hands a function how the dialog was closed', async () => {
      const closeTypes: string[] = [];
      render(<ItemPage returnMode="recording" closeTypes={closeTypes} startOpen />);
      await closeWithEscape();
      expect(closeTypes).toEqual(['keyboard']);
      expect(getTarget()).toHaveFocus();
    });

    it.each([
      ['false', 'off'],
      ['a function that returns nothing', 'nothing'],
    ] as const)(
      'moves focus nowhere with %s, not even back to the opener',
      async (_form, returnMode) => {
        render(<ItemPage returnMode={returnMode} />);
        await openFromOpenerAndClose();
        expect(getOpener()).not.toHaveFocus();
        expect(getTarget()).not.toHaveFocus();
      },
    );

    it.each([
      ['true', 'true'],
      ['a function that returns null', 'null'],
    ] as const)(
      'keeps the default with %s: focus goes back to the opener',
      async (_form, returnMode) => {
        render(<ItemPage returnMode={returnMode} />);
        await openFromOpenerAndClose();
        expect(getOpener()).toHaveFocus();
        expect(getTarget()).not.toHaveFocus();
      },
    );

    describe('the element named has to be able to take focus', () => {
      it('takes focus when it is a heading with tabIndex -1', async () => {
        render(<ItemPage returnMode="ref" target="heading" startOpen />);
        await closeWithEscape();
        expect(getTarget()).toHaveFocus();
      });

      it('does not take focus when it is a plain heading, and the opener does not take over', async () => {
        render(<ItemPage returnMode="ref" target="plainHeading" />);
        await openFromOpenerAndClose();
        expect(getTarget()).not.toHaveFocus();
        expect(getOpener()).not.toHaveFocus();
        expect(document.body).toHaveFocus();
      });

      it('hands focus to its first tabbable descendant when it is not tabbable itself', async () => {
        render(<ItemPage returnMode="ref" target="headingWithLink" startOpen />);
        await closeWithEscape();
        expect(screen.getByRole('link', { name: 'Back to the list' })).toHaveFocus();
        expect(getTarget()).not.toHaveFocus();
      });
    });

    describe('against focus the page moves itself as the dialog closes', () => {
      it('is unchanged without the prop: focus stays where the page put it', async () => {
        render(<ItemPage returnMode="none" movesFocusOnClose />);
        await openFromOpenerAndClose();
        expect(getElsewhere()).toHaveFocus();
      });

      it('lets the named element win over it', async () => {
        render(<ItemPage returnMode="ref" movesFocusOnClose />);
        const focusedElsewhere = vi.fn();
        getElsewhere().addEventListener('focusin', focusedElsewhere);
        await openFromOpenerAndClose();
        // The page did move focus, so the named element beat a real move.
        expect(focusedElsewhere).toHaveBeenCalledOnce();
        expect(getTarget()).toHaveFocus();
      });
    });

    describe('on a dialog nested in another', () => {
      function NestedPage() {
        const [open, setOpen] = useState(true);
        const returnRef = useRef<HTMLButtonElement>(null);
        return (
          <>
            <button ref={returnRef} type="button">
              Back to the list
            </button>
            <Dialog heading="The item" open={open} onOpenChange={setOpen} finalFocus={returnRef}>
              <Dialog heading="Remove the item?" trigger={<button type="button">Remove</button>}>
                <p>This cannot be undone.</p>
              </Dialog>
            </Dialog>
          </>
        );
      }

      it('keeps the outer dialog’s target for the outer dialog, not its confirm', async () => {
        render(<NestedPage />);
        const outer = await screen.findByRole('dialog', { name: 'The item' });
        await waitForFocusInside(outer);
        await userEvent.click(within(outer).getByRole('button', { name: 'Remove' }));
        const confirm = await screen.findByRole('dialog', { name: 'Remove the item?' });
        await waitForFocusInside(confirm);
        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
          expect(
            screen.queryByRole('dialog', { name: 'Remove the item?' }),
          ).not.toBeInTheDocument(),
        );
        // The confirm closed alone: the outer is open and focus is back on the confirm's trigger.
        expect(screen.getByRole('dialog', { name: 'The item' })).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus());
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: 'Back to the list' })).toHaveFocus();
      });
    });

    describe('without the prop', () => {
      it('is unchanged: focus goes back to the opener, not to a bystander', async () => {
        render(<ItemPage returnMode="none" />);
        await openFromOpenerAndClose();
        expect(getOpener()).toHaveFocus();
        expect(getTarget()).not.toHaveFocus();
      });

      it('is unchanged: an opener that has gone is not replaced by a bystander', async () => {
        render(<ItemPage returnMode="none" keepOpener={false} />);
        await openFromOpenerAndClose();
        expect(getTarget()).not.toHaveFocus();
      });
    });
  });

  describe('the grab handle', () => {
    it.each([
      ['Sheet', Sheet],
      ['SheetWithFooter', SheetWithFooter],
    ])('is the first child of the bottom sheet in %s', async (_name, Story) => {
      render(<Story />);
      const popup = await screen.findByRole('dialog');
      const handle = popup.firstElementChild;
      expect(handle).toHaveAttribute('aria-hidden', 'true');
      expect(handle).toHaveClass('handle');
    });

    it.each([
      ['SideSheet', SideSheet],
      ['SideSheetWithFooter', SideSheetWithFooter],
      ['OpenOnLoad', OpenOnLoad],
    ])('is absent from %s', async (_name, Story) => {
      render(<Story />);
      const popup = await screen.findByRole('dialog');
      expect(popup.querySelector('.handle')).toBeNull();
      expect(popup.firstElementChild).not.toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('the sheet footer', () => {
    it.each([
      ['SheetWithFooter', SheetWithFooter],
      ['SideSheetWithFooter', SideSheetWithFooter],
    ])('keeps the footer after the scrolling body in %s', async (_name, Story) => {
      render(<Story />);
      const popup = await screen.findByRole('dialog');
      const footer = within(popup).getByRole('button', { name: 'Register the remote' })
        .parentElement as HTMLElement;
      expect(footer).toHaveClass('footer');
      expect(footer.previousElementSibling).toHaveClass('body');
      expect(footer.nextElementSibling).toBeNull();
    });
  });

  // jsdom does no layout and has no ResizeObserver. These stub both: every `.body` is 200px tall
  // and 300px wide, its content `contentHeight` by `contentWidth`, and each observer runs when
  // `reportResize` says the browser would have (its first report, then any later resize). Each
  // stub instance records what it observes, lets go of and whether it was disconnected.
  describe('the scrolling body', () => {
    const bodyHeight = 200;
    const bodyWidth = 300;
    let contentHeight = 0;
    let contentWidth = bodyWidth;
    interface ObserverRecord {
      callback: () => void;
      observed: Element[];
      unobserved: Element[];
      /** What the instance watches now: observed and not since let go of. */
      watching: Set<Element>;
      disconnects: number;
    }
    let observerRecords: ObserverRecord[] = [];
    // jsdom's MutationObserver is real; this subclass also counts the disconnects of each one that
    // watches a `.body`.
    let bodyMutationRecords: Array<{ disconnects: number }> = [];
    const RealMutationObserver = globalThis.MutationObserver;
    class RecordingMutationObserver extends RealMutationObserver {
      private readonly record = { disconnects: 0 };
      override observe(target: Node, options?: MutationObserverInit) {
        if (target instanceof Element && target.classList.contains('body')) {
          bodyMutationRecords.push(this.record);
        }
        super.observe(target, options);
      }
      override disconnect() {
        this.record.disconnects += 1;
        super.disconnect();
      }
    }
    const elementPrototype = HTMLElement.prototype;
    const measuredProperties = [
      'scrollHeight',
      'clientHeight',
      'scrollWidth',
      'clientWidth',
    ] as const;
    const originalDescriptors = measuredProperties.map(
      (property) =>
        [property, Object.getOwnPropertyDescriptor(elementPrototype, property)] as const,
    );

    function stubBodySize(property: (typeof measuredProperties)[number], read: () => number) {
      Object.defineProperty(elementPrototype, property, {
        configurable: true,
        get(this: HTMLElement) {
          return this.classList.contains('body') ? read() : 0;
        },
      });
    }

    beforeEach(() => {
      contentHeight = 0;
      contentWidth = bodyWidth;
      observerRecords = [];
      bodyMutationRecords = [];
      globalThis.MutationObserver = RecordingMutationObserver;
      class ResizeObserverStub {
        private readonly record: ObserverRecord;
        constructor(callback: () => void) {
          this.record = {
            callback,
            observed: [],
            unobserved: [],
            watching: new Set(),
            disconnects: 0,
          };
          observerRecords.push(this.record);
        }
        // A real ResizeObserver throws on anything but an element (a text node, say).
        observe(target: Element) {
          if (!(target instanceof Element)) {
            throw new TypeError('ResizeObserver.observe: the target is not an Element.');
          }
          this.record.observed.push(target);
          this.record.watching.add(target);
        }
        unobserve(target: Element) {
          if (!(target instanceof Element)) {
            throw new TypeError('ResizeObserver.unobserve: the target is not an Element.');
          }
          this.record.unobserved.push(target);
          this.record.watching.delete(target);
        }
        disconnect() {
          this.record.disconnects += 1;
          this.record.watching.clear();
        }
      }
      globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
      stubBodySize('scrollHeight', () => contentHeight);
      stubBodySize('clientHeight', () => bodyHeight);
      stubBodySize('scrollWidth', () => contentWidth);
      stubBodySize('clientWidth', () => bodyWidth);
    });

    afterEach(() => {
      delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
      globalThis.MutationObserver = RealMutationObserver;
      for (const [property, original] of originalDescriptors) {
        if (original) Object.defineProperty(elementPrototype, property, original);
        else delete (elementPrototype as unknown as Record<string, unknown>)[property];
      }
    });

    function reportResize(nextContentHeight: number, nextContentWidth = bodyWidth) {
      contentHeight = nextContentHeight;
      contentWidth = nextContentWidth;
      act(() => {
        for (const observerRecord of observerRecords) observerRecord.callback();
      });
    }

    /** The observers watching a `.body`: the hook's, not any Base UI keeps for itself. */
    function bodyObservers() {
      return observerRecords.filter((observerRecord) =>
        observerRecord.observed.some((target) => target.classList.contains('body')),
      );
    }

    async function openSheet() {
      render(<SheetWithFooter />);
      const popup = await screen.findByRole('dialog');
      return { popup, body: popup.querySelector('.body') as HTMLElement };
    }

    /** A dialog the test opens and closes by its own toggle, so the popup unmounts in between. */
    function ToggledDialog({ closeHidden = false }: { closeHidden?: boolean }) {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen((wasOpen) => !wasOpen)}>
            Toggle
          </button>
          <Dialog heading="Notes" open={open} onOpenChange={setOpen} closeHidden={closeHidden}>
            <p>First paragraph.</p>
            <Field label="Title">
              <TextInput />
            </Field>
          </Dialog>
        </>
      );
    }

    // While the dialog is open the page behind it is inert, so the toggle is pressed directly.
    function pressToggle() {
      act(() => screen.getByRole('button', { name: 'Toggle', hidden: true }).click());
    }

    async function closeAndReopen() {
      pressToggle();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      pressToggle();
      return screen.findByRole('dialog');
    }

    it('is a Tab stop and a region named by the heading while its content overflows', async () => {
      const { popup, body } = await openSheet();
      reportResize(600);
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
      const heading = within(popup).getByRole('heading', { name: 'Remove the showcase remote?' });
      expect(body).toHaveAttribute('aria-labelledby', heading.id);
      expect(within(popup).getByRole('region', { name: 'Remove the showcase remote?' })).toBe(body);
      expect(await axeDocument()).toHaveNoViolations();
    });

    // Measured as it mounts, not at the observer's first report a frame later: in between, an
    // overflowing body was a scroller with no Tab stop, which the test runner's axe check, run as
    // the story mounts, caught as `scrollable-region-focusable` whenever that frame ran long.
    it('is a Tab stop as it mounts, before the observer first reports, when it overflows then', async () => {
      contentHeight = 600;
      const { body } = await openSheet();
      expect(bodyObservers()).toHaveLength(1);
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
    });

    it('adds no Tab stop, role or name while its content fits', async () => {
      const { body } = await openSheet();
      reportResize(bodyHeight);
      expect(body).not.toHaveAttribute('tabindex');
      expect(body).not.toHaveAttribute('role');
      expect(body).not.toHaveAttribute('aria-labelledby');
    });

    it('counts content wider than the body as overflow too', async () => {
      const { body } = await openSheet();
      reportResize(bodyHeight, 600);
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
    });

    it('follows a change between fitting and overflowing, both ways', async () => {
      const { body } = await openSheet();
      reportResize(100);
      expect(body).not.toHaveAttribute('tabindex');
      reportResize(600);
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
      reportResize(150);
      expect(body).not.toHaveAttribute('tabindex');
      expect(body).not.toHaveAttribute('role');
      expect(body).not.toHaveAttribute('aria-labelledby');
    });

    it('is reached by Tab from Close while it overflows', async () => {
      const { popup, body } = await openSheet();
      reportResize(600);
      await waitFor(() =>
        expect(within(popup).getByRole('button', { name: 'Close' })).toHaveFocus(),
      );
      await userEvent.tab();
      expect(body).toHaveFocus();
    });

    it('observes the body and each of its children, and disconnects when the dialog closes', async () => {
      render(<ToggledDialog />);
      const popup = await screen.findByRole('dialog');
      const body = popup.querySelector('.body') as HTMLElement;
      const [observer, ...others] = bodyObservers();
      expect(others).toHaveLength(0);
      expect(observer?.observed).toEqual([body, ...Array.from(body.children)]);
      expect(observer?.disconnects).toBe(0);
      expect(bodyMutationRecords).toEqual([{ disconnects: 0 }]);
      pressToggle();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(observer?.disconnects).toBe(1);
      expect(bodyMutationRecords).toEqual([{ disconnects: 1 }]);
    });

    it('observes a child added after it opened, and measures again', async () => {
      const { body } = await openSheet();
      reportResize(100);
      const [observer] = bodyObservers();
      contentHeight = 600;
      const lateParagraph = document.createElement('p');
      lateParagraph.textContent = 'A late paragraph.';
      await act(async () => {
        body.appendChild(lateParagraph);
        await Promise.resolve();
      });
      expect(observer?.observed).toContain(lateParagraph);
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
    });

    it('measures again when a text node is added straight to the body, and when it leaves', async () => {
      const { body } = await openSheet();
      reportResize(100);
      contentHeight = 600;
      const looseText = document.createTextNode('A line of loose text.');
      await act(async () => {
        body.appendChild(looseText);
        await Promise.resolve();
      });
      expect(body).toHaveAttribute('tabindex', '0');
      expect(body).toHaveAttribute('role', 'region');
      contentHeight = 100;
      await act(async () => {
        looseText.remove();
        await Promise.resolve();
      });
      expect(body).not.toHaveAttribute('tabindex');
      expect(body).not.toHaveAttribute('role');
    });

    it('watches only the body’s own children, so nothing nested outlives its removed ancestor', async () => {
      const { body } = await openSheet();
      reportResize(100);
      const [observer] = bodyObservers();
      const paragraph = body.firstElementChild as Element;
      const nested = document.createElement('span');
      await act(async () => {
        paragraph.appendChild(nested);
        await Promise.resolve();
      });
      await act(async () => {
        paragraph.remove();
        await Promise.resolve();
      });
      expect(observer?.observed).not.toContain(nested);
      expect(observer?.watching.has(paragraph)).toBe(false);
      expect(observer?.watching.has(nested)).toBe(false);
    });

    it('lets go of a child that leaves, and measures again', async () => {
      const { body } = await openSheet();
      reportResize(600);
      const [observer] = bodyObservers();
      const firstChild = body.firstElementChild as Element;
      contentHeight = 100;
      await act(async () => {
        firstChild.remove();
        await Promise.resolve();
      });
      expect(observer?.unobserved).toEqual([firstChild]);
      expect(body).not.toHaveAttribute('tabindex');
    });

    it('measures again when text set straight in the body changes', async () => {
      render(
        <Dialog heading="Notes" defaultOpen>
          {'A short note.'}
        </Dialog>,
      );
      const popup = await screen.findByRole('dialog');
      const body = popup.querySelector('.body') as HTMLElement;
      reportResize(100);
      contentHeight = 600;
      await act(async () => {
        (body.firstChild as Text).data = 'A note that has grown far longer than the body.';
        await Promise.resolve();
      });
      expect(body).toHaveAttribute('tabindex', '0');
    });

    it('reopens with no Tab stop on a body that fits, before any measure', async () => {
      render(<ToggledDialog />);
      await screen.findByRole('dialog');
      reportResize(600);
      contentHeight = 100;
      const popup = await closeAndReopen();
      expect(popup.querySelector('.body')).not.toHaveAttribute('tabindex');
      expect(popup.querySelector('.body')).not.toHaveAttribute('role');
    });

    it('reopens a dialog without a header close with focus on its field, not the body', async () => {
      render(<ToggledDialog closeHidden />);
      await screen.findByRole('dialog');
      reportResize(600);
      contentHeight = 100;
      const popup = await closeAndReopen();
      await waitFor(() => expect(within(popup).getByLabelText('Title')).toHaveFocus());
    });

    describe('opening without a header close while the body overflows', () => {
      beforeEach(() => {
        contentHeight = 600;
      });

      it('focuses the first control inside the body, not the body', async () => {
        render(
          <Dialog heading="Results" closeHidden defaultOpen footer={<Button>Continue</Button>}>
            <Button>Dismiss</Button>
            <p>A long result.</p>
          </Dialog>,
        );
        const popup = await screen.findByRole('dialog');
        expect(popup.querySelector('.body')).toHaveAttribute('tabindex', '0');
        await waitFor(() =>
          expect(within(popup).getByRole('button', { name: 'Dismiss' })).toHaveFocus(),
        );
      });

      it('still puts a header control first', async () => {
        render(
          <Dialog heading="Results" closeHidden defaultOpen headerEnd={<Button>More</Button>}>
            <Button>Dismiss</Button>
          </Dialog>,
        );
        const popup = await screen.findByRole('dialog');
        await waitFor(() =>
          expect(within(popup).getByRole('button', { name: 'More' })).toHaveFocus(),
        );
      });

      it('focuses the body when it holds no control, not the footer', async () => {
        render(
          <Dialog heading="Terms" closeHidden defaultOpen footer={<Button>Accept</Button>}>
            <p>Long terms.</p>
          </Dialog>,
        );
        const popup = await screen.findByRole('dialog');
        await waitFor(() =>
          expect(within(popup).getByRole('region', { name: 'Terms' })).toHaveFocus(),
        );
      });
    });
  });

  describe('without a header close', () => {
    async function openByKeyboard() {
      render(<HiddenClose />);
      const trigger = screen.getByRole('button', { name: 'Remove remote' });
      trigger.focus();
      await userEvent.keyboard('{Enter}');
      const popup = await screen.findByRole('dialog', { name: 'Rename the remote' });
      return { trigger, popup };
    }

    it('draws no Close and opens with focus on the text field', async () => {
      const { popup } = await openByKeyboard();
      expect(within(popup).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
      await waitFor(() =>
        expect(within(popup).getByRole('textbox', { name: 'Name' })).toHaveFocus(),
      );
    });

    it('closes on Escape and returns focus to the trigger', async () => {
      const { trigger } = await openByKeyboard();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
    });

    it('closes from the footer’s Cancel', async () => {
      const { popup } = await openByKeyboard();
      await userEvent.click(within(popup).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });

  describe('the heading hooks', () => {
    it('are set by the story stylesheet on the sheet popup', async () => {
      render(<HeadingHooks />);
      await screen.findByRole('dialog');
      const css = Array.from(document.querySelectorAll('style'))
        .map((sheet) => sheet.textContent)
        .join('\n');
      for (const hook of [
        '--dialog-heading-size',
        '--dialog-heading-tracking',
        '--dialog-heading-leading',
        '--sheet-handle-width',
        '--sheet-handle-height',
      ]) {
        expect(css).toContain(hook);
      }
    });
  });

  // The padding itself is computed in a browser (the stories' plays, the token-reads pins); jsdom
  // checks the structure the hooks rely on.
  describe('the padding hooks', () => {
    it('find the handle first in the bottom sheet, with the header straight after it', async () => {
      render(<Dialog heading="Pasta night" variant="sheet" defaultOpen />);
      const popup = await screen.findByRole('dialog');
      expect(popup.firstElementChild).toHaveClass('handle');
      expect(popup.children[1]).toHaveClass('header');
    });

    it('reach the popup from a scope around the dialog, which holds the portal', async () => {
      render(
        <ThemeScope theme={demoTheme} className="padding-scope">
          <Dialog heading="Pasta night" variant="sheet" side="end" defaultOpen />
        </ThemeScope>,
      );
      const popup = await screen.findByRole('dialog');
      expect(popup.closest('.padding-scope')).not.toBeNull();
    });
  });

  // A focus trap keeps the keyboard in; a screen reader's virtual cursor walks the DOM, not the tab
  // order, so the page behind has to be hidden from it as well, and the popup has to say it is modal.
  describe('the page behind a modal dialog', () => {
    function PageWithDialog({ scoped = false }: { scoped?: boolean }) {
      const [open, setOpen] = useState(false);
      const page = (
        <>
          <main data-testid="page">
            <button type="button" onClick={() => setOpen(true)}>
              Edit
            </button>
          </main>
          <Dialog heading="Edit the potluck" open={open} onOpenChange={setOpen}>
            <p>Body.</p>
          </Dialog>
        </>
      );
      return scoped ? <ThemeScope theme={demoTheme}>{page}</ThemeScope> : page;
    }

    it('marks the popup aria-modal', async () => {
      render(<OpenOnLoad />);
      expect(await screen.findByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    });

    it.each([
      ['portalled to the body', false],
      ['portalled into a ThemeScope', true],
    ])(
      'hides the page from assistive tech while open and gives it back after, %s',
      async (_where, scoped) => {
        render(<PageWithDialog scoped={scoped} />);
        const page = screen.getByTestId('page');
        expect(page.closest('[aria-hidden="true"], [inert]')).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
        const popup = await screen.findByRole('dialog');
        expect(page.closest('[aria-hidden="true"], [inert]')).not.toBeNull();
        expect(popup.closest('[aria-hidden="true"], [inert]')).toBeNull();
        // Only the dialog is left in the accessibility tree.
        expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(page.closest('[aria-hidden="true"], [inert]')).toBeNull();
        expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus();
      },
    );
  });

  // A pointer did not ask for a ring: the opening focus holds it back until a key or a move.
  describe('the quiet opening focus', () => {
    it('holds the ring back on Close after a mouse open', async () => {
      render(<Default />);
      await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveFocus());
      expect(close).toHaveAttribute('data-quiet-focus');
    });

    it('holds it back on the popup itself after a touch open', async () => {
      render(<Sheet defaultOpen={false} />);
      const trigger = screen.getByRole('button', { name: 'Remove remote' });
      await userEvent.pointer({ keys: '[TouchA]', target: trigger });
      const popup = await screen.findByRole('dialog');
      await waitFor(() => expect(popup).toHaveFocus());
      expect(popup).toHaveAttribute('data-quiet-focus');
    });

    it('draws the ring after a keyboard open', async () => {
      render(<Default />);
      screen.getByRole('button', { name: 'Remove remote' }).focus();
      await userEvent.keyboard('{Enter}');
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveFocus());
      expect(close).not.toHaveAttribute('data-quiet-focus');
    });

    it('lets the ring back at the first key', async () => {
      render(<Default />);
      await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveAttribute('data-quiet-focus'));
      await userEvent.keyboard('{Shift}');
      expect(close).not.toHaveAttribute('data-quiet-focus');
      expect(close).toHaveFocus();
    });

    it('lets the ring back when focus leaves the control', async () => {
      render(<Default />);
      await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveAttribute('data-quiet-focus'));
      act(() => screen.getByRole('button', { name: 'Remove' }).focus());
      expect(close).not.toHaveAttribute('data-quiet-focus');
      act(() => close.focus());
      expect(close).not.toHaveAttribute('data-quiet-focus');
    });

    it('never holds it back with quietFocus={false}', async () => {
      render(<Default quietFocus={false} />);
      await userEvent.click(screen.getByRole('button', { name: 'Remove remote' }));
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveFocus());
      expect(close).not.toHaveAttribute('data-quiet-focus');
    });

    it('draws the ring on an open no trigger saw, unless quietFocus says a pointer opened it', async () => {
      const { rerender } = render(<Dialog heading="Pasta night" open />);
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveFocus());
      expect(close).not.toHaveAttribute('data-quiet-focus');
      rerender(<Dialog heading="Pasta night" open={false} />);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      rerender(<Dialog heading="Pasta night" open quietFocus />);
      const reopenedClose = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(reopenedClose).toHaveFocus());
      expect(reopenedClose).toHaveAttribute('data-quiet-focus');
    });

    it('never holds back a text field’s ring', async () => {
      render(
        <Dialog heading="Rename" closeHidden open quietFocus>
          <Field label="Name">
            <TextInput />
          </Field>
        </Dialog>,
      );
      const field = await screen.findByRole('textbox', { name: 'Name' });
      await waitFor(() => expect(field).toHaveFocus());
      expect(field).not.toHaveAttribute('data-quiet-focus');
    });

    it('is drawn by a rule that drops the outline style', () => {
      expect(
        ruleBody(
          /^\.popup\[data-quiet-focus\]:focus-visible,\n\.popup \[data-quiet-focus\]:focus-visible \{([^}]*)\}/m,
        ),
      ).toContain(' outline-style: none;');
    });

    // A pointer opens a dialog whose field focuses itself at open: Base UI places no opening focus.
    async function openWithAutoFocusField(): Promise<void> {
      render(
        <Dialog
          heading="Rename"
          trigger={<Button variant="secondary">Rename</Button>}
          footer={<Button size="sm">Save</Button>}
          closeHidden
        >
          <Field label="Name">
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the case under test: a field that focuses itself at open */}
            <TextInput autoFocus defaultValue="Showcase" />
          </Field>
        </Dialog>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Rename' }));
      const field = await screen.findByRole('textbox', { name: 'Name' });
      await waitFor(() => expect(field).toHaveFocus());
    }

    it('arms nothing when focus is already inside at open, so the first Tab rings', async () => {
      await openWithAutoFocusField();
      await userEvent.tab();
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).toHaveFocus();
      expect(save).not.toHaveAttribute('data-quiet-focus');
    });

    it('arms nothing when focus is already inside at open, so a later focus is not held back', async () => {
      await openWithAutoFocusField();
      const save = screen.getByRole('button', { name: 'Save' });
      act(() => save.focus());
      expect(save).not.toHaveAttribute('data-quiet-focus');
    });

    it('lifts the mark when the dialog closes while still quiet', async () => {
      const { rerender } = render(<Dialog heading="Pasta night" open quietFocus />);
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toHaveAttribute('data-quiet-focus'));
      rerender(<Dialog heading="Pasta night" open={false} quietFocus />);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(close).not.toHaveAttribute('data-quiet-focus');
    });

    it('holds back a control that takes no typing, such as a slider', async () => {
      render(
        <Dialog heading="Volume" closeHidden open quietFocus>
          <input type="range" aria-label="Volume" />
        </Dialog>,
      );
      const slider = await screen.findByRole('slider', { name: 'Volume' });
      await waitFor(() => expect(slider).toHaveFocus());
      expect(slider).toHaveAttribute('data-quiet-focus');
    });
  });

  // Base UI places the opening focus a frame after it asks where (`enqueueFocus`); a key pressed in
  // between is a keyboard user, so the focus that then lands is not held back.
  describe('a key before the opening focus lands', () => {
    const { queuedFrames, runOneFrame } = installManualAnimationFrames();
    // The helper's spies are restored by the file's own `vi.restoreAllMocks()`; this file has none
    // at the top level, so the block restores them before a later test needs real frames.
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('disarms the quiet opening', async () => {
      render(<Dialog heading="Pasta night" open quietFocus />);
      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => expect(queuedFrames.size).toBeGreaterThan(0));
      expect(close).not.toHaveFocus();
      await userEvent.keyboard('{Shift}');
      for (let frame = 0; frame < 3 && !close.matches(':focus'); frame += 1) {
        act(() => runOneFrame());
      }
      expect(close).toHaveFocus();
      expect(close).not.toHaveAttribute('data-quiet-focus');
    });
  });

  // Base UI's focus guards hand a Tab back into the popup a frame later; until then the guard,
  // outside the popup, held focus, and a second Tab inside that frame went on to the page behind.
  describe('the focus trap’s guards', () => {
    it('hold focus inside the popup the moment a guard takes it, before Base UI’s frame', async () => {
      render(<Default defaultOpen />);
      const popup = await screen.findByRole('dialog');
      await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
      const guards = Array.from(
        popup.parentElement?.querySelectorAll(':scope > [data-base-ui-focus-guard]') ?? [],
      );
      expect(guards).toHaveLength(2);
      for (const guard of guards) {
        act(() => (guard as HTMLElement).focus());
        expect(popup.contains(document.activeElement)).toBe(true);
      }
    });

    it('leave a popover’s own guards alone: Tab out of a popover in the dialog reaches the next control', async () => {
      render(
        <Dialog heading="Edit" defaultOpen>
          <Popover trigger={<Button variant="secondary">Info</Button>} heading="Info">
            <Button size="sm">Inside</Button>
          </Popover>
          <Button size="sm">After</Button>
        </Dialog>,
      );
      await userEvent.click(await screen.findByRole('button', { name: 'Info' }));
      const inside = await screen.findByRole('button', { name: 'Inside' });
      act(() => inside.focus());
      await userEvent.tab();
      await waitFor(() => expect(screen.getByRole('button', { name: 'After' })).toHaveFocus());
    });

    it('leave a nested dialog’s guards to it: one Tab past its last control stays in it', async () => {
      render(
        <Dialog heading="Outer" defaultOpen>
          <Dialog
            heading="Inner"
            trigger={<Button variant="secondary">Open inner</Button>}
            footer={<Button size="sm">Inner save</Button>}
          />
        </Dialog>,
      );
      await userEvent.click(await screen.findByRole('button', { name: 'Open inner' }));
      const inner = await screen.findByRole('dialog', { name: 'Inner' });
      await waitFor(() => expect(inner.contains(document.activeElement)).toBe(true));
      const afterGuard = inner.nextElementSibling;
      if (
        !(afterGuard instanceof HTMLElement) ||
        !afterGuard.hasAttribute('data-base-ui-focus-guard')
      ) {
        throw new Error('the inner popup has no guard after it');
      }
      act(() => afterGuard.focus());
      expect(inner.contains(document.activeElement)).toBe(true);
    });
  });

  describe('the end drawer under a right-to-left page', () => {
    it('rounds its inline-start corners, written logically', () => {
      const body = ruleBody(
        /^\.viewport > \.popup\[data-popup='sheet'\]\[data-side='end'\] \{([^}]*)\}/m,
      );
      expect(body).toContain(' border-start-start-radius: var(--radius-dialog);');
      expect(body).toContain(' border-end-start-radius: var(--radius-dialog);');
    });

    it('slides in from the left under a [dir="rtl"] ancestor', () => {
      expect(
        ruleBody(
          /^\[dir='rtl'\] \.viewport > \.popup\[data-popup='sheet'\]\[data-side='end'\]\[data-starting-style\],\n\[dir='rtl'\] \.viewport > \.popup\[data-popup='sheet'\]\[data-side='end'\]\[data-ending-style\] \{([^}]*)\}/m,
        ),
      ).toContain(' transform: translateX(-100%);');
    });
  });

  // 200% text on a 390 px phone: the heading takes what the end group leaves, the header wraps
  // before a word breaks, and only a word wider than the row breaks. Measured in a browser by the
  // `HeadingAtDoubleText` story's play.
  describe('the heading beside the close', () => {
    it('grows from nothing, never narrower than its longest word nor wider than the row', () => {
      const body = ruleBody(/^\.heading \{([^}]*)\}/m);
      expect(body).toContain(' flex: 1 1 0;');
      expect(body).toContain(' max-width: 100%;');
      expect(body).not.toContain('min-width');
      expect(body).toContain(' overflow-wrap: break-word;');
    });

    it('wraps the header row', () => {
      expect(ruleBody(/^\.header \{([^}]*)\}/m)).toContain(' flex-wrap: wrap;');
    });
  });

  // A bare number in a padding hook is no length, and CSS says nothing about it.
  describe('the unitless padding hook warning', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    function renderWithHooks(css: string, side: SheetSide) {
      return render(
        <>
          <style>{css}</style>
          <div className="hook-scope">
            <ThemeScope theme={demoTheme}>
              <Dialog heading="Pasta night" variant="sheet" side={side} defaultOpen />
            </ThemeScope>
          </div>
        </>,
      );
    }

    it('names each bottom-sheet hook set to a bare number', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      renderWithHooks(
        `[data-popup] { --sheet-padding-block-start: 0; --sheet-padding-inline: 12px; --sheet-handle-gap: 0; }`,
        'bottom',
      );
      await screen.findByRole('dialog');
      expect(warn.mock.calls.map(([message]) => message)).toEqual([
        'Dialog: --sheet-padding-block-start is "0", a number with no unit, which the dialog cannot use; write a length such as "0px".',
        'Dialog: --sheet-handle-gap is "0", a number with no unit, which the dialog cannot use; write a length such as "0px".',
      ]);
    });

    it('names the drawer’s hook, and only the drawer’s', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      renderWithHooks(
        `[data-popup] { --sheet-padding-inline: 0; --drawer-padding-inline: 8; }`,
        'end',
      );
      await screen.findByRole('dialog');
      expect(warn.mock.calls.map(([message]) => message)).toEqual([
        'Dialog: --drawer-padding-inline is "8", a number with no unit, which the dialog cannot use; write a length such as "8px".',
      ]);
    });

    it('stays quiet for lengths and in a production build', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { unmount } = renderWithHooks(
        `[data-popup] { --sheet-padding-inline: 0px; --sheet-handle-gap: 1rem; }`,
        'bottom',
      );
      await screen.findByRole('dialog');
      expect(warn).not.toHaveBeenCalled();
      unmount();
      vi.stubEnv('NODE_ENV', 'production');
      try {
        renderWithHooks(`[data-popup] { --sheet-padding-inline: 0; }`, 'bottom');
        await screen.findByRole('dialog');
        expect(warn).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe('the sheet on Drawer', () => {
    it('renders the sheet popup with Drawer’s swipe direction attribute', async () => {
      render(<Sheet />);
      const popup = await screen.findByRole('dialog');
      expect(popup).toHaveAttribute('data-popup', 'sheet');
      expect(popup).toHaveAttribute('data-swipe-direction', 'down');
    });

    // With no scope the popup lands in `<body>`, so the swipe direction reads `dir` from there.
    it('swipes an end sheet left under a right-to-left body when it has no container', async () => {
      document.body.setAttribute('dir', 'rtl');
      try {
        render(<Dialog heading="Pasta night" variant="sheet" side="end" open />);
        const popup = await screen.findByRole('dialog');
        expect(popup).toHaveAttribute('data-swipe-direction', 'left');
      } finally {
        document.body.removeAttribute('dir');
      }
    });

    // Today's scrim catches presses until it unmounts; Drawer's lets them through as it closes.
    it.each(['center', 'sheet'] as const)(
      'keeps the %s scrim taking presses while it closes',
      async (variant) => {
        // A closing transition that never ends holds the dialog in its ending state (jsdom has none).
        const pendingClose = { finished: new Promise(() => undefined) } as Animation;
        Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
          configurable: true,
          value: () => [pendingClose],
        });
        try {
          const { rerender } = render(<Dialog heading="Pasta night" variant={variant} open />);
          const popup = await screen.findByRole('dialog');
          rerender(<Dialog heading="Pasta night" variant={variant} open={false} />);
          await waitFor(() => expect(popup).toHaveAttribute('data-ending-style'));
          const scrim = document.querySelector<HTMLElement>(`.${popupStyles.scrim}`);
          expect(scrim).not.toBeNull();
          expect(scrim?.style.pointerEvents).not.toBe('none');
        } finally {
          Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
        }
      },
    );

    it('keeps the centred dialog off Drawer', async () => {
      render(<OpenOnLoad />);
      const popup = await screen.findByRole('dialog');
      expect(popup).not.toHaveAttribute('data-swipe-direction');
    });
  });

  // jsdom applies no stylesheet, so the padding the inset adds is checked in the SheetWithForm story
  // (Chromium) and pinned in `token-reads.test.ts`; here, that Drawer writes it where the skin reads.
  describe('the keyboard inset', () => {
    it('is written by Drawer on the sheet popup’s parent, the viewport', async () => {
      render(<SheetWithForm />);
      const popup = await screen.findByRole('dialog');
      const field = within(popup).getByRole('textbox', { name: 'Dish' });
      act(() => field.focus());
      await waitFor(() =>
        expect(popup.parentElement?.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px'),
      );
    });

    it('is not written for a centred dialog', async () => {
      render(
        <Dialog heading="Bring a dish" defaultOpen>
          <Field label="Dish">
            <TextInput />
          </Field>
        </Dialog>,
      );
      const popup = await screen.findByRole('dialog');
      act(() => within(popup).getByRole('textbox', { name: 'Dish' }).focus());
      // A negative check: the wait lets a write that was going to come show up first.
      await act(async () => {
        await new Promise((resume) => setTimeout(resume, 50));
      });
      expect(popup.parentElement?.style.getPropertyValue('--drawer-keyboard-inset')).toBe('');
    });
  });
});
