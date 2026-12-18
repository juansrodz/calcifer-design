import type { Meta, StoryObj } from '@storybook/react';
import { expect, screen, userEvent, within } from 'storybook/test';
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
