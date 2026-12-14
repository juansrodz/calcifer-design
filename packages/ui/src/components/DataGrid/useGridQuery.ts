import type { RowData, SortingState } from '@tanstack/react-table';
import { useLayoutEffect, useRef, useState } from 'react';
import type { DataGridColumnDef } from './columns';
import { countActiveCriteria, isSameQuery, normaliseQuery } from './query';
import type { DataGridFilterValue, DataGridQuery } from './types';
import { useLatest } from './useLatest';

export interface UseGridQueryOptions<Row extends RowData> {
  columns: readonly DataGridColumnDef<Row, unknown>[];
  initialQuery?: Partial<DataGridQuery>;
  initialSorting?: SortingState;
  /** Makes the query controlled: it is shown, normalised, and the setters only report changes. */
  query?: DataGridQuery;
  /**
   * The shown query changed. Called from the setter that changed it, in the same event, with the
   * new query; for a controlled query, from a layout effect once the app passes a different one.
   * `previousQuery` is the one it heard of before, the query the rows on screen were for.
   */
  onChange: (query: DataGridQuery, previousQuery: DataGridQuery) => void;
  /**
   * A setter changed the query: called in the same event with the new query, after `onChange` when
   * the query is the grid's own.
   */
  onQueryChange?: (query: DataGridQuery) => void;
  /** One of the setters changed the query; `replaceQuery` does not count. */
  onUserChange?: () => void;
}

/**
 * The shown query and its setters. The setters build on each other: one called after another in
 * the same event starts from the query the earlier one made, not from the one this render shows.
 */
export interface GridQuery {
  query: DataGridQuery;
  /**
   * The app has passed a controlled query that `onChange` has not heard of yet, as it will in this
   * commit's layout effects. Until then the rows on screen answer a query the grid has not acted on.
   */
  pendingChange: boolean;
  /** `countActiveCriteria(query)`. */
  activeCount: number;
  setSorting: (sorting: SortingState) => void;
  /** An empty value (after trimming) removes the filter. */
  setFilter: (columnId: string, value: DataGridFilterValue | undefined) => void;
  setMatchMode: (matchMode: DataGridQuery['matchMode']) => void;
  setSearch: (term: string) => void;
  /** Removes every filter and the search; keeps the sort and the match mode. */
  clearFilters: () => void;
  /** Puts a whole query in place, as saved settings do; it reports like a setter. */
  replaceQuery: (query: DataGridQuery) => void;
}

/**
 * The grid's query: its own, started from `initialQuery` and `initialSorting`, or the app's when
 * `query` is given. Either way it is normalised against `columns`, so it holds only what can
 * apply, and `onChange` hears of every change to it, whichever side made it.
 */
export function useGridQuery<Row extends RowData>({
  columns,
  initialQuery,
  initialSorting = [],
  query,
  onChange,
  onQueryChange,
  onUserChange,
}: UseGridQueryOptions<Row>): GridQuery {
  // The app's query when `query` is given, else the grid's own. It is kept while its contents
  // hold, so that a query object made afresh on every render, as an inline `query` is, does not
  // filter the rows again.
  const [shownQuery, setShownQuery] = useState(() =>
    normaliseQuery(
      query ?? { ...initialQuery, sorting: initialQuery?.sorting ?? initialSorting },
      columns,
    ),
  );
  const normalisedQuery = normaliseQuery(query ?? shownQuery, columns);
  if (!isSameQuery(normalisedQuery, shownQuery)) setShownQuery(normalisedQuery);
  // The query `onChange` last heard of. A setter of the grid's own query tells it at once; a
  // controlled query that differs from it is the app's change, answered before the next paint.
  const [actedOnQuery, setActedOnQuery] = useState(shownQuery);
  const pendingChange = !isSameQuery(shownQuery, actedOnQuery);
  // The same query, kept current within an event, where two setters can act one after the other.
  const actedOnQueryRef = useRef(actedOnQuery);
  const actOn = (nextQuery: DataGridQuery) => {
    const previousQuery = actedOnQueryRef.current;
    actedOnQueryRef.current = nextQuery;
    setActedOnQuery(nextQuery);
    onChange(nextQuery, previousQuery);
  };
  const actOnRef = useLatest(actOn);
  useLayoutEffect(() => {
    if (pendingChange) actOnRef.current(shownQuery);
  }, [pendingChange, shownQuery, actOnRef]);

  // What the next setter builds on: the shown query as of the last commit, then within an event
  // each setter's result. Two setters in one event, such as two filters' drafts committed as the
  // strip closes, then both apply; built on this render's query, the second would undo the first.
  const latestQueryRef = useLatest(shownQuery);

  const update = (change: Partial<DataGridQuery>, byUser = true) => {
    const latestQuery = latestQueryRef.current;
    const nextQuery = normaliseQuery({ ...latestQuery, ...change }, columns);
    if (isSameQuery(nextQuery, latestQuery)) return;
    latestQueryRef.current = nextQuery;
    if (byUser) onUserChange?.();
    // A controlled query changes when the app passes the new one.
    if (query === undefined) {
      setShownQuery(nextQuery);
      actOn(nextQuery);
    }
    onQueryChange?.(nextQuery);
  };

  return {
    query: shownQuery,
    pendingChange,
    activeCount: countActiveCriteria(shownQuery),
    setSorting: (sorting) => update({ sorting }),
    setFilter: (columnId, value) => {
      const { [columnId]: _replaced, ...otherFilters } = latestQueryRef.current.filters;
      update({
        filters: value === undefined ? otherFilters : { ...otherFilters, [columnId]: value },
      });
    },
    setMatchMode: (matchMode) => update({ matchMode }),
    setSearch: (term) => update({ search: term }),
    clearFilters: () => update({ filters: {}, search: '' }),
    replaceQuery: (nextQuery) => update(nextQuery, false),
  };
}
