import { composeStories } from '@storybook/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe, axeDocument } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import {
  findDragLiveRegion,
  installDragLabelRects,
  installRowRects,
} from '../../../test/rowDragRects';
import * as stories from './DataGrid.stories';
import { makeInventoryRows } from './fixtures';

const composedStories = composeStories(stories);
const {
  FileList,
  ViewAllLink,
  FilteredEmpty,
  Search,
  FiltersOff,
  ResultAnnouncement,
  PinnedColumns,
  SavedFilters,
  MoreMenu,
  Export: ExportGrid,
  ServerSaving,
  DragRowsToFolders,
  DropFiles,
  ServerDragRows,
} = composedStories;

/** The text of one column's cell in each rendered body row, top to bottom. */
function textOfEachRow(columnName: string): string[] {
  const columnIndex = screen
    .getAllByRole('columnheader')
    .findIndex((header) => header.textContent === columnName);
  return screen
    .getAllByRole('row')
    .filter((row) => row.closest('tbody') !== null)
    .map((row) => within(row).queryAllByRole('gridcell')[columnIndex]?.textContent ?? '');
}

type User = ReturnType<typeof userEvent.setup>;

/** Focuses a row's grip cell and enters it with Enter, which lands on the grip. */
async function enterGrip(user: User, rowName: string) {
  const gripButton = screen.getByRole('button', { name: `Move ${rowName}` });
  const gripCell = gripButton.closest('td');
  if (gripCell === null) throw new Error(`${rowName} has no grip cell`);
  act(() => gripCell.focus());
  await user.keyboard('{Enter}');
  expect(gripButton).toHaveFocus();
}

/**
 * Picks a row up by its grip, moves one row with an arrow key and drops it there. dnd-kit listens
 * for the keys a task after the pick-up, so each step waits for its announcement.
 */
async function dropByKeyboard(
  user: User,
  rowName: string,
  arrowKey: 'ArrowUp' | 'ArrowDown',
  targetName: string,
) {
  const region = await findDragLiveRegion();
  await enterGrip(user, rowName);
  await user.keyboard(' ');
  await waitFor(() => expect(region).toHaveTextContent('Picked up'));
  await user.keyboard(`{${arrowKey}}`);
  await waitFor(() => expect(region).toHaveTextContent(`Over ${targetName}.`));
  await user.keyboard(' ');
  await waitFor(() => expect(region).toHaveTextContent(/^Dropped /));
}

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
});

describe('DataGrid stories', () => {
  it.each(Object.entries(composedStories))('%s has no axe violations', async (_name, Story) => {
    const { container } = render(<Story />);
    expect(await axe(container)).toHaveNoViolations();
  });

  // Release 3's column stories, each one in the axe check above.
  it('composes the column stories', () => {
    expect(Object.keys(composedStories)).toEqual(
      expect.arrayContaining([
        'PinnedColumns',
        'ResizableColumns',
        'ColumnHiding',
        'ManyColumns',
        'ReorderableColumns',
        'ServerColumns',
      ]),
    );
  });

  // The saving stories, each one in the axe check above.
  it('composes the saving stories', () => {
    expect(Object.keys(composedStories)).toEqual(
      expect.arrayContaining(['SavedFilters', 'MoreMenu', 'Export', 'ServerSaving']),
    );
  });

  // The dragging stories, each one in the axe check above.
  it('composes the dragging stories', () => {
    expect(Object.keys(composedStories)).toEqual(
      expect.arrayContaining(['DragRowsToFolders', 'DropFiles', 'ServerDragRows']),
    );
  });

  describe('dragging rows', () => {
    let restoreRowRects: () => void;
    let restoreLabelRects: () => void;

    beforeEach(() => {
      restoreRowRects = installRowRects();
      restoreLabelRects = installDragLabelRects();
    });

    afterEach(() => {
      restoreLabelRects();
      restoreRowRects();
    });

    it('the drag rows to folders story moves the selected files into a folder from the keyboard', async () => {
      const user = userEvent.setup();
      render(<DragRowsToFolders />);
      expect(screen.getByRole('gridcell', { name: 'Document 2.pdf' })).toBeInTheDocument();

      // Documents 2 and 3 are selected: one grip carries both, and Folder 1 is one row up.
      await dropByKeyboard(user, 'Document 2.pdf', 'ArrowUp', 'Folder 1');

      expect(screen.getByText('Moved 2 files to Folder 1.')).toBeInTheDocument();
      expect(screen.queryByRole('gridcell', { name: 'Document 2.pdf' })).not.toBeInTheDocument();
      expect(screen.queryByRole('gridcell', { name: 'Document 3.pdf' })).not.toBeInTheDocument();
      expect(textOfEachRow('Size')[0]).toBe('2 files');
      expect(screen.queryByRole('checkbox', { checked: true })).not.toBeInTheDocument();
    });

    it('the drag rows to folders story refuses a drop on a file', async () => {
      const user = userEvent.setup();
      render(<DragRowsToFolders />);
      const region = await findDragLiveRegion();
      await enterGrip(user, 'Document 3.pdf');
      await user.keyboard(' ');
      await waitFor(() => expect(region).toHaveTextContent('Picked up'));
      // Document 4.pdf is a file, so it takes nothing.
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(region).toHaveTextContent('Cannot drop on Document 4.pdf.'));
      await user.keyboard('{Escape}');
      expect(screen.getByRole('gridcell', { name: 'Document 3.pdf' })).toBeInTheDocument();
    });

    it('the server drag rows story leaves its rows alone when the move fails, and moves them once it works', async () => {
      // The mock back end answers after 400 ms of real time: room for a loaded machine.
      const serverWait = { timeout: 5000 };
      const user = userEvent.setup();
      render(<ServerDragRows />);
      await screen.findByRole('gridcell', { name: 'Document 2.pdf' }, serverWait);
      await user.click(screen.getByRole('switch', { name: 'The server refuses moves' }));

      await dropByKeyboard(user, 'Document 2.pdf', 'ArrowUp', 'Folder 1');
      expect(
        await screen.findByText(
          'Could not move 1 file to Folder 1: The server refused the move.',
          {},
          serverWait,
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('gridcell', { name: 'Document 2.pdf' })).toBeInTheDocument();
      expect(textOfEachRow('Size')[0]).toBe('—');

      await user.click(screen.getByRole('switch', { name: 'The server refuses moves' }));
      await dropByKeyboard(user, 'Document 2.pdf', 'ArrowUp', 'Folder 1');
      expect(
        await screen.findByText('Moved 1 file to Folder 1.', {}, serverWait),
      ).toBeInTheDocument();
      expect(screen.queryByRole('gridcell', { name: 'Document 2.pdf' })).not.toBeInTheDocument();
      expect(textOfEachRow('Size')[0]).toBe('1 file');
    }, 30000);
  });

  it('the drag rows to folders story moves the selected files from its Move to dialog', async () => {
    const user = userEvent.setup();
    render(<DragRowsToFolders />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move to…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move to' });
    expect(within(dialog).getByText('Choose a folder for 2 files.')).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('button', { name: /^Folder / })
        .map((folder) => folder.textContent),
    ).toEqual(Array.from({ length: 10 }, (_unused, index) => `Folder ${index * 4 + 1}`));
    expect(await axeDocument()).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: 'Folder 5' }));
    expect(screen.getByText('Moved 2 files to Folder 5.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('gridcell', { name: 'Document 2.pdf' })).not.toBeInTheDocument();
    expect(textOfEachRow('Size')[textOfEachRow('Name').indexOf('Folder 5')]).toBe('2 files');
  });

  it("the drag rows to folders story's Move to waits for files to move", async () => {
    const user = userEvent.setup();
    render(<DragRowsToFolders />);
    for (const checkbox of screen.getAllByRole('checkbox', { checked: true })) {
      await user.click(checkbox);
    }
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('menuitem', { name: 'Move to…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('the drop files story adds the files dropped on the card, and the ones its Upload button picks', async () => {
    const user = userEvent.setup();
    render(<DropFiles />);
    const card = screen.getByRole('region', { name: 'Files' });
    const notes = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    const dataTransfer = { types: ['Files'], files: [notes], dropEffect: 'none' };

    fireEvent.dragEnter(card, { dataTransfer });
    expect(screen.getByText('Drop files')).toBeInTheDocument();
    fireEvent.drop(card, { dataTransfer });
    expect(screen.queryByText('Drop files')).not.toBeInTheDocument();
    expect(screen.getByText('Added notes.txt.')).toBeInTheDocument();
    // The newest file is first, with its own size and kind.
    expect(textOfEachRow('Name')[0]).toBe('notes.txt');
    expect(textOfEachRow('Size')[0]).toBe('1 KB');

    // The button opens the file picker; choosing files there adds them the same way.
    const picker = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      await user.click(screen.getByRole('button', { name: 'Upload' }));
      expect(picker).toHaveBeenCalledTimes(1);
    } finally {
      picker.mockRestore();
    }
    const chosen = new File(['plan'], 'plan.pdf', { type: 'application/pdf' });
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (fileInput === null) throw new Error('the story has no file input');
    await user.upload(fileInput, chosen);
    expect(screen.getByText('Added plan.pdf.')).toBeInTheDocument();
    expect(textOfEachRow('Name').slice(0, 2)).toEqual(['plan.pdf', 'notes.txt']);
  });

  it('the saved filters story opens on its default filter and applies the other, layout and all', async () => {
    const user = userEvent.setup();
    render(<SavedFilters />);
    const savedFiltersButton = await screen.findByRole('button', { name: 'Saved filters' });
    // Low stock is the default, so it is applied once the stored settings have loaded.
    await waitFor(() => {
      const statuses = textOfEachRow('Status');
      expect(statuses.length).toBeGreaterThan(0);
      expect(statuses.every((status) => status === 'low')).toBe(true);
    });

    await user.click(savedFiltersButton);
    const popover = await screen.findByRole('dialog', { name: 'Saved filters' });
    expect(within(popover).getByRole('button', { name: 'Low stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(popover).getByText('Default')).toBeInTheDocument();
    expect(await axeDocument()).toHaveNoViolations();

    // Packaging boxes keeps its own query and hides Location and Updated.
    await user.click(within(popover).getByRole('button', { name: 'Packaging boxes' }));
    await waitFor(() => {
      expect(screen.queryByRole('columnheader', { name: /Location/ })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('columnheader', { name: /Updated/ })).not.toBeInTheDocument();
    expect(new Set(textOfEachRow('Category'))).toEqual(new Set(['Packaging']));
    expect(textOfEachRow('Name').every((name) => name.toLowerCase().includes('box'))).toBe(true);
  });

  it('the saved filters story warns when a name is already saved', async () => {
    const user = userEvent.setup();
    render(<SavedFilters />);
    await screen.findByRole('button', { name: 'Saved filters' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Save current filter…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save filter' });
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.type(nameField, 'low STOCK');

    const warning = 'A saved filter named “Low stock” exists. Saving replaces it.';
    expect(nameField).toHaveAccessibleDescription(warning);
    expect(within(dialog).getByRole('status')).toHaveTextContent(warning);
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('the more menu story groups its items, marks the dangerous one and tells the app what is selected', async () => {
    const user = userEvent.setup();
    render(<MoreMenu />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Reset layout', 'Copy SKUs', 'Mark for reorder', 'Delete rows']);
    expect(
      within(menu).getByRole('menuitemcheckbox', { name: 'Compact rows' }),
    ).toBeInTheDocument();
    const group = within(menu).getByRole('group', { name: 'Selected rows' });
    expect(within(group).getByRole('menuitem', { name: 'Delete rows' })).toHaveAttribute(
      'data-tone',
      'danger',
    );
    expect(await axeDocument()).toHaveNoViolations();

    await user.click(within(menu).getByRole('menuitem', { name: 'Copy SKUs' }));
    expect(
      within(screen.getByRole('log', { name: 'Menu log' })).getByText('Copied SKU-1001, SKU-1002.'),
    ).toBeInTheDocument();
  });

  it("the more menu story's selection items wait for a selection", async () => {
    const user = userEvent.setup();
    render(<MoreMenu />);
    // The two preselected rows come off; the items that need rows disable.
    for (const checkbox of screen.getAllByRole('checkbox', { checked: true })) {
      await user.click(checkbox);
    }
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = await screen.findByRole('menu');
    for (const name of ['Copy SKUs', 'Mark for reorder', 'Delete rows']) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('the export story downloads a CSV whose negative numbers cannot run as formulas', async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob) => {
      blobs.push(blob);
      return `blob:story-export-${blobs.length}`;
    };
    URL.revokeObjectURL = () => undefined;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function recordClick(this: HTMLAnchorElement) {
        expect(this.download).toBe('inventory-export-story.csv');
      });
    try {
      render(<ExportGrid />);
      await user.click(screen.getByRole('button', { name: 'More' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Export' }));

      expect(click).toHaveBeenCalledTimes(1);
      const bytes = new Uint8Array(await (blobs[0] as Blob).arrayBuffer());
      const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
      const lines = text.replace('\uFEFF', '').split('\r\n');
      expect(text.startsWith('\uFEFF')).toBe(true);
      expect(lines[0]).toBe('SKU,Name,Category,Quantity,Over reorder level,Notes');
      // The first row holds 5 and reorders at 10, so it is 5 short: the minus is guarded.
      expect(lines[1]).toBe("SKU-1000,Hex bolt M6,Fasteners,5,'-5,");
      expect(lines).toHaveLength(240 + 2);
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('the server saving story hands its export to the app, and undoes the third save', async () => {
    // The story's storage answers after 300 ms of real time: room for a loaded machine.
    const storageWait = { timeout: 5000 };
    const user = userEvent.setup();
    render(<ServerSaving />);
    const log = screen.getByRole('log', { name: 'Settings and export log' });
    const moreButton = screen.getByRole('button', { name: 'More' });

    await user.click(moreButton);
    await user.click(await screen.findByRole('menuitem', { name: 'Export' }, storageWait));
    expect(
      await within(log).findByText(/^Export asked for 0 selected rows, 7 columns/, {}, storageWait),
    ).toBeInTheDocument();

    for (const name of ['First', 'Second', 'Third']) {
      await user.click(moreButton);
      await user.click(
        await screen.findByRole('menuitem', { name: 'Save current filter…' }, storageWait),
      );
      const dialog = await screen.findByRole('dialog', { name: 'Save filter' }, storageWait);
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), name);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      if (name === 'Third') break;
      await waitFor(
        () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        storageWait,
      );
    }

    // The third save is refused: the app hears of it and the dialog stays open.
    expect(
      await within(log).findByText(
        'Could not save the settings: Save 3 was refused.',
        {},
        storageWait,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Save filter' })).toBeInTheDocument();
  }, 30000);

  it('the pinned columns story shows the unit cost as money', () => {
    render(<PinnedColumns />);
    // The first row's unit cost is 3, the second's 56.
    expect(textOfEachRow('Unit cost').slice(0, 2)).toEqual(['3.00', '56.00']);
  });

  it('the file list story opens a file on double click', async () => {
    const user = userEvent.setup();
    render(<FileList />);
    expect(screen.getByText('Nothing opened yet.')).toBeInTheDocument();
    const cell = screen.getByRole('gridcell', { name: 'Document 2.pdf' });
    await user.dblClick(cell);
    expect(screen.getByText('Opened Document 2.pdf.')).toBeInTheDocument();
    // The two clicks of a double click do not highlight the row and then clear it again.
    expect(cell.closest('tr')).toHaveAttribute('data-highlighted');

    // A slow second click, on its own, still clears it.
    await user.click(cell);
    expect(cell.closest('tr')).not.toHaveAttribute('data-highlighted');
  });

  it('the file list story opens a file from its action button', async () => {
    const user = userEvent.setup();
    render(<FileList />);
    await user.click(screen.getByRole('button', { name: 'Open Folder 1' }));
    expect(screen.getByText('Opened Folder 1.')).toBeInTheDocument();
  });

  it('the view all link story opens filtered and sorted', () => {
    render(<ViewAllLink />);
    const rows = makeInventoryRows(240);
    const presetCategories = ['Packaging', 'Fasteners'];
    const isBox = (name: string) => name.toLowerCase().includes('box');
    const boxRows = rows.filter((row) => isBox(row.name));
    const shownRows = boxRows.filter((row) => presetCategories.includes(row.category));
    // Both filters narrow the rows: the categories leave out some of the boxes, and the name some
    // of the rows in those categories. Each category the link names has rows among them.
    expect(shownRows.length).toBeLessThan(boxRows.length);
    expect(shownRows.length).toBeLessThan(
      rows.filter((row) => presetCategories.includes(row.category)).length,
    );
    expect(new Set(shownRows.map((row) => row.category))).toEqual(new Set(presetCategories));
    expect(screen.getByText(`${shownRows.length} of 240 rows`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters, 2 active' })).toBeInTheDocument();
    expect(textOfEachRow('Name').every(isBox)).toBe(true);
    expect(new Set(textOfEachRow('Category'))).toEqual(new Set(presetCategories));
    expect(screen.getByRole('columnheader', { name: 'Quantity' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    const quantities = textOfEachRow('Quantity').map(Number);
    expect(quantities).toEqual([...quantities].sort((first, second) => first - second));
  });

  it('the search story finds rows with a wildcard', async () => {
    const user = userEvent.setup();
    const { container } = render(<Search />);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.keyboard('hex*(2?){Enter}');

    // `*` spans "bolt M6 " and `?` the batch's second digit; the brackets match themselves.
    expect(textOfEachRow('Name')).toEqual(
      ['20', '21', '22', '23', '24'].map((batch) => `Hex bolt M6 (${batch})`),
    );
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('the filtered-empty story clears its filters', async () => {
    const user = userEvent.setup();
    render(<FilteredEmpty />);
    expect(screen.getByRole('status')).toHaveTextContent('No rows match the search or filters.');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(textOfEachRow('Name').length).toBeGreaterThan(0);
  });

  it("the filters-off story filters from the app's tabs, with no filter controls of the grid's", async () => {
    const user = userEvent.setup();
    render(<FiltersOff />);
    expect(screen.queryByRole('button', { name: /^Filters/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Match filters' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Low' }));

    const lowCount = makeInventoryRows(240).filter((row) => row.status === 'low').length;
    expect(screen.getByText(`${lowCount} of 240 rows`)).toBeInTheDocument();
    expect(textOfEachRow('Status').every((status) => status === 'low')).toBe(true);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument();
  });

  it('the result announcement story announces the rows a search found, and shows it', async () => {
    const user = userEvent.setup();
    render(<ResultAnnouncement />);
    expect(screen.getByText('Last announced: nothing yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.keyboard('washer');

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('24 rows found'), {
      timeout: 3000,
    });
    expect(screen.getByText('Last announced: 24 rows found')).toBeInTheDocument();
  });
});
