import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeDocument } from '../../../test/axe';
import { Button } from '../Button/Button';
import { Menu } from './Menu';
import * as stories from './Menu.stories';

const { Default, AlignedToTheStart, OpenOnLoad, WithStartIcons, GroupsAndTones } =
  composeStories(stories);

describe('Menu', () => {
  it.each([
    ['Default', Default],
    ['AlignedToTheStart', AlignedToTheStart],
    ['OpenOnLoad', OpenOnLoad],
    ['WithStartIcons', WithStartIcons],
  ])('%s has no axe violations', async (_name, Story) => {
    render(<Story />);
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('marks the trigger as a menu owner and keeps the items out of the document until it opens', async () => {
    render(<Default />);
    const trigger = screen.getByRole('button', { name: 'Remote actions' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    await userEvent.click(trigger);
    expect(await screen.findByRole('menuitem', { name: 'Reload manifest' })).toBeInTheDocument();
  });

  it('selects the highlighted item with Enter and closes', async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        items={[{ id: 'reload', label: 'Reload manifest', onSelect }]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Remote actions' });
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    const reload = await screen.findByRole('menuitem', { name: 'Reload manifest' });
    // The highlight lands a frame after the popup mounts. Pressing Enter before it does sends
    // the key to the trigger, which closes the menu and selects nothing — measured, and the
    // reason this wait is here rather than a bare assertion.
    await waitFor(() => expect(reload).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('selects an item with the pointer', async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        items={[{ id: 'reload', label: 'Reload manifest', onSelect }]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remote actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reload manifest' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and returns focus to the trigger, selecting nothing', async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        items={[{ id: 'reload', label: 'Reload manifest', onSelect }]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Remote actions' });
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    await screen.findByRole('menuitem', { name: 'Reload manifest' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('marks a disabled item in the accessibility tree and does not fire it', async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        items={[{ id: 'pin', label: 'Pin version', onSelect, disabled: true }]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remote actions' }));
    const pin = await screen.findByRole('menuitem', { name: 'Pin version' });
    expect(pin).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(pin);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('draws a separator above an item that asks for one, and nowhere else', async () => {
    render(<OpenOnLoad />);
    await screen.findByRole('menuitem', { name: 'Reload manifest' });
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });

  it('renders a plain menu exactly as before', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[
          { id: 'reload', label: 'Reload manifest' },
          { id: 'open', label: 'Open standalone' },
          { id: 'pin', label: 'Pin', startIcon: <svg data-testid="pin-icon" /> },
          { id: 'archive', label: 'Archive', disabled: true },
          { id: 'remove', label: 'Remove from registry', separatorBefore: true },
        ]}
      />,
    );
    const popup = await screen.findByRole('menu');
    // React's generated ids count up across the file's renders, so they are pinned to one value.
    const markup = popup.innerHTML.replace(/id="base-ui-[^"]*"/g, 'id="item"');
    expect(markup).toMatchInlineSnapshot(
      `"<div role="menuitem" id="item" tabindex="-1" class="item">Reload manifest</div><div role="menuitem" id="item" tabindex="-1" class="item">Open standalone</div><div role="menuitem" id="item" tabindex="-1" class="item"><span class="startIcon" aria-hidden="true"><svg data-testid="pin-icon"></svg></span>Pin</div><div data-disabled="" role="menuitem" aria-disabled="true" id="item" tabindex="-1" class="item">Archive</div><div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="separator"></div><div role="menuitem" id="item" tabindex="-1" class="item">Remove from registry</div>"`,
    );
  });

  it('marks the popup so the shared skin can style it', async () => {
    render(<OpenOnLoad />);
    expect(await screen.findByRole('menu')).toHaveAttribute('data-popup', 'menu');
  });

  it('draws a start icon in a hidden slot before the label, and keeps the label as the name', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">People</Button>}
        defaultOpen
        items={[
          {
            id: 'sebastian',
            label: 'Sebastian',
            startIcon: <span data-testid="initials">JS</span>,
          },
          { id: 'christian', label: 'Christian' },
        ]}
      />,
    );
    const sebastian = await screen.findByRole('menuitem', { name: 'Sebastian' });
    const slot = screen.getByTestId('initials').parentElement;
    expect(slot).toHaveAttribute('aria-hidden', 'true');
    expect(slot?.parentElement).toBe(sebastian);
    expect(sebastian.firstElementChild).toBe(slot);
    // Without a start icon the item holds its label alone, as before the prop.
    const christian = screen.getByRole('menuitem', { name: 'Christian' });
    expect(christian.children).toHaveLength(0);
    expect(christian).toHaveTextContent(/^Christian$/);
  });

  it('matches typeahead against the label, not the start icon’s text', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">People</Button>}
        items={[
          { id: 'christian', label: 'Christian', startIcon: <span>S</span> },
          { id: 'sebastian', label: 'Sebastian', startIcon: <span>C</span> },
        ]}
      />,
    );
    screen.getByRole('button', { name: 'People' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    const christian = await screen.findByRole('menuitem', { name: 'Christian' });
    await waitFor(() => expect(christian).toHaveFocus());
    // The first item's text content starts with "S", its icon's; the label says "Christian".
    await userEvent.keyboard('s');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Sebastian' })).toHaveFocus());
  });

  it('a danger item carries data-tone="danger" and a neutral one carries no tone', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[
          { id: 'reload', label: 'Reload manifest' },
          { id: 'open', label: 'Open standalone', tone: 'neutral' },
          { id: 'remove', label: 'Remove from registry', tone: 'danger' },
        ]}
      />,
    );
    const remove = await screen.findByRole('menuitem', { name: 'Remove from registry' });
    expect(remove).toHaveAttribute('data-tone', 'danger');
    expect(screen.getByRole('menuitem', { name: 'Reload manifest' })).not.toHaveAttribute(
      'data-tone',
    );
    expect(screen.getByRole('menuitem', { name: 'Open standalone' })).not.toHaveAttribute(
      'data-tone',
    );
  });

  it('a checked item is a menuitemcheckbox that reports its state', async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        trigger={<Button variant="secondary">View</Button>}
        items={[
          { id: 'compact', label: 'Compact rows', checked: true, onSelect },
          { id: 'striped', label: 'Striped rows', checked: false },
          { id: 'plain', label: 'Reset' },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'View' }));
    const compact = await screen.findByRole('menuitemcheckbox', { name: 'Compact rows' });
    expect(compact).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Striped rows' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    // An item without `checked` stays a plain menuitem.
    expect(screen.getByRole('menuitem', { name: 'Reset' })).toBeInTheDocument();
    await userEvent.click(compact);
    expect(onSelect).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('draws the tick in the start slot while checked and an empty slot of its own while not', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">View</Button>}
        defaultOpen
        items={[
          { id: 'compact', label: 'Compact rows', checked: true },
          { id: 'striped', label: 'Striped rows', checked: false },
        ]}
      />,
    );
    const compact = await screen.findByRole('menuitemcheckbox', { name: 'Compact rows' });
    const striped = screen.getByRole('menuitemcheckbox', { name: 'Striped rows' });
    expect(compact.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(compact.firstElementChild?.querySelector('svg')).not.toBeNull();
    expect(striped.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(striped.firstElementChild?.querySelector('svg')).toBeNull();
  });

  it('with a checked item anywhere, every item keeps the start slot so labels line up', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">View</Button>}
        defaultOpen
        items={[
          { id: 'save', label: 'Save view' },
          { id: 'pin', label: 'Pin', startIcon: <svg data-testid="pin-icon" /> },
          {
            id: 'display',
            label: 'Display',
            items: [
              { id: 'compact', label: 'Compact rows', checked: false },
              { id: 'reset', label: 'Reset layout', disabled: true },
            ],
          },
        ]}
      />,
    );
    const save = await screen.findByRole('menuitem', { name: 'Save view' });
    const compact = screen.getByRole('menuitemcheckbox', { name: 'Compact rows' });
    const reset = screen.getByRole('menuitem', { name: 'Reset layout' });
    const pin = screen.getByRole('menuitem', { name: 'Pin' });
    const slotClass = compact.firstElementChild?.className;
    for (const item of [save, reset]) {
      expect(item.firstElementChild).toHaveAttribute('aria-hidden', 'true');
      expect(item.firstElementChild?.className).toBe(slotClass);
      expect(item.firstElementChild).toBeEmptyDOMElement();
    }
    // A start icon keeps its own slot, in the same place.
    expect(pin.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(within(pin).getByTestId('pin-icon')).toBeInTheDocument();
    expect(pin.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
    // The group label lines up with the slotted labels too.
    expect(screen.getByText('Display')).toHaveAttribute('data-start-slot');
  });

  it('a group label in a menu with no checked item keeps no start slot', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[
          {
            id: 'danger-zone',
            label: 'Danger zone',
            items: [{ id: 'remove', label: 'Remove from registry', tone: 'danger' }],
          },
        ]}
      />,
    );
    await screen.findByRole('group', { name: 'Danger zone' });
    expect(screen.getByText('Danger zone')).not.toHaveAttribute('data-start-slot');
  });

  it('a group is labelled by its label and holds its items', async () => {
    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[
          { id: 'reload', label: 'Reload manifest' },
          {
            id: 'danger-zone',
            label: 'Danger zone',
            items: [
              { id: 'remove', label: 'Remove from registry', tone: 'danger' },
              { id: 'wipe', label: 'Wipe cache' },
            ],
          },
        ]}
      />,
    );
    const group = await screen.findByRole('group', { name: 'Danger zone' });
    const names = within(group)
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(names).toEqual(['Remove from registry', 'Wipe cache']);
    expect(within(group).getByText('Danger zone')).not.toHaveAttribute('tabindex');
    expect(within(group).queryByRole('menuitem', { name: 'Reload manifest' })).toBeNull();
  });

  it('puts a separator before a group that follows other entries and not before a first group', async () => {
    const dangerZone = {
      id: 'danger-zone',
      label: 'Danger zone',
      items: [{ id: 'remove', label: 'Remove from registry' }],
    };
    const { unmount } = render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[{ id: 'reload', label: 'Reload manifest' }, dangerZone]}
      />,
    );
    const laterGroup = await screen.findByRole('group', { name: 'Danger zone' });
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    expect(laterGroup.previousElementSibling).toHaveAttribute('role', 'separator');
    unmount();

    render(
      <Menu
        trigger={<Button variant="secondary">Remote actions</Button>}
        defaultOpen
        items={[dangerZone, { id: 'reload', label: 'Reload manifest' }]}
      />,
    );
    const firstGroup = await screen.findByRole('group', { name: 'Danger zone' });
    expect(screen.queryAllByRole('separator')).toHaveLength(0);
    expect(firstGroup.previousElementSibling).toBeNull();
  });

  it('has no axe violations open with a group, a danger item and a checked item', async () => {
    render(<GroupsAndTones />);
    // Waits for the popup, so the positioner has settled before axe looks.
    await screen.findByRole('group', { name: 'Danger zone' });
    expect(screen.getByRole('menuitemcheckbox', { name: 'Compact rows' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Clear saved filters' })).toHaveAttribute(
      'data-tone',
      'danger',
    );
    expect(await axeDocument()).toHaveNoViolations();
  });
});
