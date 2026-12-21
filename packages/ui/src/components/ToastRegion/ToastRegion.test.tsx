import { composeStories } from '@storybook/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeDocument } from '../../../test/axe';
import { ToastRegion, createToastManager } from './ToastRegion';
import type { ToastPlacement } from './ToastRegion';
import * as stories from './ToastRegion.stories';

const { Default, Danger, WithTwoActions, Tagged, Top, CustomEdges } = composeStories(stories);

describe('ToastRegion', () => {
  it.each([
    ['Default', Default],
    ['Danger', Danger],
    ['WithTwoActions', WithTwoActions],
    ['Tagged', Tagged],
    ['Top', Top],
    ['CustomEdges', CustomEdges],
  ])('%s has no axe violations', async (_name, Story) => {
    render(<Story />);
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('renders exactly one notifications landmark, which is the whole reason it ships as one component', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({ title: 'Remote removed' });
    await screen.findByText('Remote removed');
    expect(screen.getAllByRole('region', { name: 'Notifications' })).toHaveLength(1);
  });

  it('hands its data attributes and className to the landmark it draws', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} data-toast-region="main" className="app-toasts" />);
    manager.add({ title: 'Remote removed' });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    expect(region).toHaveAttribute('data-toast-region', 'main');
    // The library's own classes stay beside the caller's.
    expect(region).toHaveClass('viewport', 'app-toasts');
  });

  it('names the toast with its title and describes it with its description', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({ title: 'Remote removed', description: 'showcase is no longer registered.' });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const toast = within(region).getByRole('dialog');
    expect(toast).toHaveAccessibleName('Remote removed');
    expect(toast).toHaveAccessibleDescription('showcase is no longer registered.');
    // Passes rather than flagging the close control's `aria-hidden` focusable button: axe's
    // `aria-hidden-focus` rule short-circuits while an open `[role=dialog]` is in the document,
    // and a mounted toast is one.
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('carries the tone as a data attribute, for the rail colour', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({ title: 'Saved', tone: 'success' });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    expect(within(region).getByRole('dialog')).toHaveAttribute('data-type', 'success');
  });

  it('runs the action and keeps its own label', async () => {
    const manager = createToastManager();
    const onClick = vi.fn();
    render(<ToastRegion manager={manager} />);
    manager.add({ title: 'Remote removed', action: { label: 'Undo', onClick } });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await userEvent.click(within(region).getByRole('button', { name: 'Undo' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders both actions in order', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'You’re bringing Mango sago.',
      action: { label: 'Add details', onClick: () => undefined },
      secondaryAction: { label: 'Undo', onClick: () => undefined },
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const buttonNames = within(region)
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(buttonNames).toEqual(['Add details', 'Undo']);
    // The styles key the two-button row off this attribute.
    expect(within(region).getByRole('dialog')).toHaveAttribute('data-two-actions');
  });

  it('has no axe violations with both actions showing', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'You’re bringing Mango sago.',
      action: { label: 'Add details', onClick: () => undefined },
      secondaryAction: { label: 'Undo', onClick: () => undefined },
    });
    await screen.findByRole('button', { name: 'Undo' });
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('the secondary action calls its handler and closes the toast', async () => {
    const manager = createToastManager();
    const onUndo = vi.fn();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'You’re bringing Mango sago.',
      action: { label: 'Add details', onClick: () => undefined },
      secondaryAction: { label: 'Undo', onClick: onUndo },
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await userEvent.click(within(region).getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByText('You’re bringing Mango sago.')).not.toBeInTheDocument(),
    );
  });

  it('the primary action calls its handler and leaves the toast open', async () => {
    const manager = createToastManager();
    const onAddDetails = vi.fn();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'You’re bringing Mango sago.',
      timeout: 0,
      action: { label: 'Add details', onClick: onAddDetails },
      secondaryAction: { label: 'Undo', onClick: () => undefined },
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    await userEvent.click(within(region).getByRole('button', { name: 'Add details' }));
    expect(onAddDetails).toHaveBeenCalledTimes(1);
    // A close would start at once and finish within a frame or two in jsdom, so wait past that.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByText('You’re bringing Mango sago.')).toBeInTheDocument();
    expect(within(region).getByRole('dialog')).not.toHaveAttribute('data-ending-style');
  });

  it('a toast without secondaryAction renders one action', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'Remote removed',
      action: { label: 'Undo', onClick: () => undefined },
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    expect(within(region).getAllByRole('button')).toHaveLength(1);
    expect(within(region).getByRole('dialog')).not.toHaveAttribute('data-two-actions');
  });

  it('a lone secondary action is a single button, not the two-button row', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({
      title: 'Remote removed',
      secondaryAction: { label: 'Undo', onClick: () => undefined },
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    expect(within(region).getAllByRole('button')).toHaveLength(1);
    expect(within(region).getByRole('dialog')).not.toHaveAttribute('data-two-actions');
  });

  it('adds a secondary action to a toast through update', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    const identifier = manager.add({ title: 'Saving', timeout: 0 });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    expect(within(region).queryAllByRole('button')).toHaveLength(0);
    manager.update(identifier, { secondaryAction: { label: 'Undo', onClick: () => undefined } });
    expect(await within(region).findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('closes from the close control, which is reachable by its label while the stack is collapsed', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    manager.add({ title: 'Saved' });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    // `getByRole('button', { name: 'Close' })` cannot find this one: Base UI marks it
    // `aria-hidden` while the stack is collapsed and unfocused, which takes it out of the
    // accessibility tree without taking it out of the tab order. Measured, and deliberate on
    // their side — it comes back when the viewport is hovered or focused.
    const closeControl = within(region).getByLabelText('Close');
    expect(closeControl).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(closeControl);
    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument());
  });

  it('closes from the manager', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    const identifier = manager.add({ title: 'Saved' });
    await screen.findByText('Saved');
    manager.close(identifier);
    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument());
  });

  it('updates a toast in place rather than stacking a second one', async () => {
    const manager = createToastManager();
    render(<ToastRegion manager={manager} />);
    const identifier = manager.add({ title: 'Uploading', timeout: 0 });
    expect(await screen.findByText('Uploading')).toBeInTheDocument();
    manager.update(identifier, { title: 'Uploaded' });
    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    expect(screen.queryByText('Uploading')).not.toBeInTheDocument();
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });

  it('drops a toast raised while no region is mounted, and still returns an id', () => {
    const manager = createToastManager();
    const identifier = manager.add({ title: 'Nobody is listening' });
    expect(typeof identifier).toBe('string');
    expect(identifier.length).toBeGreaterThan(0);
    expect(screen.queryByText('Nobody is listening')).not.toBeInTheDocument();
  });

  describe('placement', () => {
    /**
     * Drags a pointer across a toast and returns the direction Base UI says it is being swiped,
     * which it writes as `data-swipe-direction` only while the drag runs in a direction the toast
     * allows. Base UI takes the drag's start from the first move, so there are two.
     */
    function swipeDirectionAfterDragging(
      toast: HTMLElement,
      { deltaX, deltaY }: { deltaX: number; deltaY: number },
    ) {
      const pointer = { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 };
      fireEvent.pointerDown(toast, { ...pointer, button: 0 });
      fireEvent.pointerMove(toast, pointer);
      fireEvent.pointerMove(toast, {
        ...pointer,
        clientX: pointer.clientX + deltaX,
        clientY: pointer.clientY + deltaY,
      });
      const direction = toast.getAttribute('data-swipe-direction');
      fireEvent.pointerCancel(toast, pointer);
      return direction;
    }

    async function raiseToast(placement?: ToastPlacement) {
      const manager = createToastManager();
      render(<ToastRegion manager={manager} placement={placement} />);
      manager.add({ title: 'Saved', timeout: 0 });
      const region = await screen.findByRole('region', { name: 'Notifications' });
      return { region, toast: within(region).getByRole('dialog') };
    }

    it('docks at the bottom by default', async () => {
      const { region } = await raiseToast();
      expect(region).toHaveAttribute('data-placement', 'bottom');
    });

    it('docks at the bottom when asked to', async () => {
      const { region } = await raiseToast('bottom');
      expect(region).toHaveAttribute('data-placement', 'bottom');
    });

    it('docks at the top when asked to', async () => {
      const { region } = await raiseToast('top');
      expect(region).toHaveAttribute('data-placement', 'top');
    });

    it('swipes away downward or right at the bottom, as Base UI does by default', async () => {
      const { toast } = await raiseToast('bottom');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 0, deltaY: 30 })).toBe('down');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 30, deltaY: 0 })).toBe('right');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 0, deltaY: -30 })).toBeNull();
      expect(swipeDirectionAfterDragging(toast, { deltaX: -30, deltaY: 0 })).toBeNull();
    });

    it('swipes away upward or right at the top, toward the edge it hangs from', async () => {
      const { toast } = await raiseToast('top');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 0, deltaY: -30 })).toBe('up');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 30, deltaY: 0 })).toBe('right');
      expect(swipeDirectionAfterDragging(toast, { deltaX: 0, deltaY: 30 })).toBeNull();
      expect(swipeDirectionAfterDragging(toast, { deltaX: -30, deltaY: 0 })).toBeNull();
    });
  });
});
