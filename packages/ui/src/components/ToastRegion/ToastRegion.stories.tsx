import type { Meta, StoryObj } from '@storybook/react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../Button/Button';
import { ToastRegion, createToastManager } from './ToastRegion';

// One manager for the stories, created outside React exactly as a host creates its own: it has
// to outlive every render of the component that shows it.
const storyManager = createToastManager();

const meta = {
  title: 'Overlays/ToastRegion',
  component: ToastRegion,
  args: { manager: storyManager },
  parameters: {
    a11y: {
      // Base UI marks the close control `aria-hidden` while the stack is collapsed and
      // unfocused, and it stays focusable — deliberate, and it trips axe's `aria-hidden-focus`
      // in a real browser. Overriding the attribute would take the control out of Base UI's own
      // expanded/collapsed handling, so the rule is excluded here instead and the behaviour is
      // asserted in the unit test.
      options: { rules: { 'aria-hidden-focus': { enabled: false } } },
    },
  },
} satisfies Meta<typeof ToastRegion>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <>
      <Button
        variant="secondary"
        onClick={() =>
          args.manager.add({
            title: 'Remote removed',
            description: 'showcase is no longer in the registry.',
            tone: 'success',
            action: { label: 'Undo', onClick: () => undefined },
          })
        }
      >
        Raise a toast
      </Button>
      <ToastRegion {...args} />
    </>
  ),
};

export const Danger: Story = {
  render: (args) => (
    <>
      <Button
        variant="secondary"
        onClick={() =>
          args.manager.add({
            title: 'The showcase remote failed to load',
            description: 'The manifest returned 404.',
            tone: 'danger',
            priority: 'high',
            timeout: 0,
          })
        }
      >
        Raise a failure
      </Button>
      <ToastRegion {...args} />
    </>
  ),
};

/** Two buttons on their own row under the title, such as Add details and Undo; Undo closes the toast. */
export const WithTwoActions: Story = {
  render: (args) => (
    <>
      <Button
        variant="secondary"
        onClick={() =>
          args.manager.add({
            title: 'You’re bringing Mango sago.',
            tone: 'success',
            timeout: 0,
            action: { label: 'Add details', onClick: () => undefined },
            secondaryAction: { label: 'Undo', onClick: () => undefined },
          })
        }
      >
        Claim a spot
      </Button>
      <ToastRegion {...args} />
    </>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Claim a spot' }));
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const [addDetails, undo] = within(region).getAllByRole('button');
    await expect([addDetails?.textContent, undo?.textContent]).toEqual(['Add details', 'Undo']);
    // jsdom has no layout, so the row is pinned here: the buttons sit just under a one-line title
    // (the close control does not make the gap taller), start-aligned with it, side by side.
    const heading = within(region).getByRole('heading', { name: 'You’re bringing Mango sago.' });
    const headingBox = heading.getBoundingClientRect();
    const addDetailsBox = addDetails?.getBoundingClientRect();
    const undoBox = undo?.getBoundingClientRect();
    await expect(addDetailsBox?.top).toBeGreaterThanOrEqual(headingBox.bottom);
    await expect(addDetailsBox?.top).toBeLessThanOrEqual(headingBox.bottom + 16);
    await expect(addDetailsBox?.left).toBeCloseTo(headingBox.left, 0);
    await expect(undoBox?.top).toBeCloseTo(addDetailsBox?.top ?? 0, 0);
    await expect(undoBox?.left).toBeGreaterThan(addDetailsBox?.right ?? Infinity);
    // The close control stays at the title's top, beside it.
    const closeBox = within(region).getByLabelText('Close').getBoundingClientRect();
    await expect(closeBox.left).toBeGreaterThanOrEqual(headingBox.right);
    await expect(closeBox.top).toBeCloseTo(headingBox.top, 0);
  },
};

/** The region takes `data-*` attributes and a `className`, for an app that finds it by them. */
export const Tagged: Story = {
  args: { 'data-toast-region': 'main', className: 'app-toasts' },
  render: (args) => (
    <>
      <Button
        variant="secondary"
        onClick={() => args.manager.add({ title: 'Remote removed', timeout: 0 })}
      >
        Raise a toast
      </Button>
      <ToastRegion {...args} />
    </>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Raise a toast' }));
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await expect(region).toHaveAttribute('data-toast-region', 'main');
    await expect(region).toHaveClass('app-toasts');
  },
};

/**
 * Docked at the top, as a phone shows it: the stack hangs from the top edge and peeks downward, and
 * hovering or focusing it fans it out downward. A toast slides in from above and swipes away up or
 * right. Three toasts stay open (`timeout: 0`) so the stack can be seen.
 */
export const Top: Story = {
  args: { placement: 'top' },
  render: (args) => (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          args.manager.add({ title: 'Remote added', tone: 'success', timeout: 0 });
          args.manager.add({ title: 'Registry refreshed', tone: 'info', timeout: 0 });
          args.manager.add({
            title: 'Showcase is slow to load',
            description: 'The manifest took over two seconds.',
            tone: 'warning',
            timeout: 0,
          });
        }}
      >
        Raise three toasts
      </Button>
      <ToastRegion {...args} />
    </>
  ),
  // Runs in a browser only: jsdom has no layout, so the dock, the peek and the fan-out are measured
  // here. Collapsed, each older toast sits lower than the one in front of it and the stack hangs
  // from the top of the window; expanded, an older toast clears the one in front of it entirely.
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Raise three toasts' }),
    );
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await expect(region).toHaveAttribute('data-placement', 'top');
    await waitFor(() => expect(within(region).getAllByRole('dialog')).toHaveLength(3));
    const [newest, middle, oldest] = within(region).getAllByRole('dialog');
    if (newest === undefined || middle === undefined || oldest === undefined) {
      throw new Error('Expected three toasts');
    }
    // Once the slide-in has settled, the newest toast rests at the top of the window, under the
    // space-5 inset, not at the bottom; the older ones peek out lower, each under the one in front,
    // and a few pixels only, so they still overlap it.
    await waitFor(() => {
      const newestBox = newest.getBoundingClientRect();
      const middleBox = middle.getBoundingClientRect();
      const oldestBox = oldest.getBoundingClientRect();
      expect(newestBox.top).toBeGreaterThan(0);
      expect(newestBox.top).toBeLessThan(48);
      expect(middleBox.top).toBeGreaterThan(newestBox.top);
      expect(oldestBox.top).toBeGreaterThan(middleBox.top);
      expect(middleBox.top).toBeLessThan(newestBox.bottom);
    });
    await userEvent.hover(newest);
    await waitFor(() => expect(middle).toHaveAttribute('data-expanded'));
    await waitFor(() =>
      expect(middle.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        newest.getBoundingClientRect().bottom - 1,
      ),
    );
    await waitFor(() =>
      expect(oldest.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        middle.getBoundingClientRect().bottom - 1,
      ),
    );
  },
};

/**
 * Each tone's start edge reads its own custom property and falls back to the tone's colour token.
 * A class on the region sets `--toast-edge-success` and `--toast-edge-info` to a purple; warning
 * and danger set nothing, so they keep their tokens. Any ancestor of the portal container works as
 * well, since a custom property inherits.
 */
export const CustomEdges: Story = {
  args: { limit: 4 },
  render: (args) => (
    <>
      <style>{`.purple-edges {
  --toast-edge-success: #a968fc;
  --toast-edge-info: #a968fc;
}`}</style>
      <Button
        variant="secondary"
        onClick={() => {
          args.manager.add({ title: 'Remote added', tone: 'success', timeout: 0 });
          args.manager.add({ title: 'Registry refreshed', tone: 'info', timeout: 0 });
          args.manager.add({ title: 'Showcase is slow to load', tone: 'warning', timeout: 0 });
          args.manager.add({
            title: 'The showcase remote failed to load',
            tone: 'danger',
            timeout: 0,
          });
        }}
      >
        Raise one of each tone
      </Button>
      <ToastRegion {...args} className="purple-edges" />
    </>
  ),
  // Runs in a browser only (jsdom loads no CSS). A probe resolves the two tokens in this theme.
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Raise one of each tone' }),
    );
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await waitFor(() => expect(within(region).getAllByRole('dialog')).toHaveLength(4));
    const edgeOf = (tone: string) => {
      const toast = region.querySelector(`[data-type="${tone}"]`);
      if (toast === null) {
        throw new Error(`Expected a ${tone} toast`);
      }
      return getComputedStyle(toast).borderInlineStartColor;
    };
    const probe = canvasElement.ownerDocument.createElement('span');
    canvasElement.append(probe);
    try {
      const colourOf = (value: string) => {
        probe.style.color = value;
        return getComputedStyle(probe).color;
      };
      await expect(edgeOf('success')).toBe(colourOf('#a968fc'));
      await expect(edgeOf('info')).toBe(colourOf('#a968fc'));
      await expect(edgeOf('warning')).toBe(colourOf('var(--color-warning)'));
      await expect(edgeOf('danger')).toBe(colourOf('var(--color-danger)'));
    } finally {
      probe.remove();
    }
  },
};
