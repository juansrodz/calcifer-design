import type { Meta, StoryObj } from '@storybook/react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../Button/Button';
import { Popover } from './Popover';

const meta = {
  title: 'Overlays/Popover',
  component: Popover,
  args: {
    trigger: <Button variant="secondary">Remote details</Button>,
    heading: 'Showcase remote',
    description: 'Loaded from the registry entry at /projects/showcase.',
    children: <p>Mounted 184ms after the route resolved.</p>,
  },
  argTypes: {
    side: { control: 'radio', options: ['top', 'bottom', 'left', 'right'] },
    align: { control: 'radio', options: ['start', 'center', 'end'] },
  },
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Above: Story = { args: { side: 'top' } };
export const AlignedToTheStart: Story = { args: { align: 'start' } };
export const Modal: Story = { args: { modal: true } };
export const OpenOnLoad: Story = {
  args: { defaultOpen: true },
  parameters: {
    a11y: {
      // An open popover renders Base UI's focus guards beside the trigger: visually hidden spans
      // that are `aria-hidden` and `tabIndex={0}`, so Tab into or out of the portalled popup lands
      // on a guard and is redirected (Base UI's `utils/FocusGuard`). axe's `aria-hidden-focus`
      // flags them unless a dialog is visible on the page, and the popup is `role="dialog"`. Only
      // this story needs the exclusion: the test-runner flags it (loaded on its own page it
      // passes), while KeyboardOpen is checked after its play has waited for focus in the visible
      // dialog and passes with the rule on. Nothing in this library renders the guards, so the
      // rule is excluded, as for ToastRegion's close control.
      options: { rules: { 'aria-hidden-focus': { enabled: false } } },
    },
  },
};

/** Opens from the keyboard and checks that focus lands inside the popup, not behind it. */
export const KeyboardOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole('button', { name: 'Remote details' }).focus();
    await userEvent.keyboard('{Enter}');
    const popup = await screen.findByRole('dialog', { name: 'Showcase remote' });
    // Base UI moves focus into the popup after it mounts, a moment after it is in the DOM.
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
  },
};

/**
 * Anchored low in the frame, with too little room below for the popup, a popover that keeps
 * `side="bottom"`: `collisionAvoidance` turns the side flip off (`side: 'none'`), keeps it from
 * falling back to the left or right (`fallbackAxisSide: 'none'`) and still shifts it along the
 * edge (`align: 'shift'`). The popup takes the room there is, and scrolls inside it. Left out, as
 * in every other story, it would flip above the button.
 */
export const NoSideFlip: Story = {
  args: {
    collisionAvoidance: { side: 'none', align: 'shift', fallbackAxisSide: 'none' },
    // A control in the popup, so the scrolling popup has focusable content (axe's
    // `scrollable-region-focusable`).
    children: (
      <>
        <p>Mounted 184ms after the route resolved.</p>
        <Button variant="secondary">Reload remote</Button>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          minHeight: 'calc(100vh - 2rem)',
          paddingBottom: 'var(--space-10)',
        }}
      >
        <Story />
      </div>
    ),
  ],
  // Runs in a browser only: jsdom has no layout, so the side is read from the positioned popup.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Remote details' }));
    const popup = await screen.findByRole('dialog', { name: 'Showcase remote' });
    // The popup is below the button although the window ends there, so it is cut off by it.
    await waitFor(() => expect(popup).toHaveAttribute('data-side', 'bottom'));
    await waitFor(() =>
      expect(popup.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        canvas.getByRole('button', { name: 'Remote details' }).getBoundingClientRect().bottom,
      ),
    );
    await waitFor(() => expect(popup.contains(document.activeElement)).toBe(true));
  },
};
