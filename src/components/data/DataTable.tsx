"use client";

import {
  columnFilteringFeature,
  createColumnHelper,
  createExpandedRowModel,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type Row,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, SearchX } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingRows } from "@/components/common/LoadingRows";
import { SearchInput } from "@/components/common/SearchInput";
import { cn } from "cn";

/**
 * The feature set every Last Mile table shares (TanStack Table v9: features are registered once, at module scope).
 * Sorting, global text filter, client pagination and expandable rows.
 */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, basic: sortFn_basic, datetime: sortFn_datetime },
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
});
export type DataTableFeatures = typeof dataTableFeatures;

/** Column definition for <DataTable>. Build them with dataTableColumns<Row>() at module scope or in useMemo. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- TanStack's own column arrays are heterogeneous in TValue
export type DataTableColumn<TData extends RowData> = ColumnDef<DataTableFeatures, TData, any>;
export type DataTableRow<TData extends RowData> = Row<DataTableFeatures, TData>;

/** Typed column helper: `const col = dataTableColumns<Language>(); col.accessor("name", { header: "Language" })`. */
export function dataTableColumns<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}

/** Presentation hints read from `columnDef.meta`. */
export interface DataTableColumnMeta {
  /** Right-align numbers. */
  align?: "left" | "right";
  /** Geist Mono for ids, timestamps, counts. */
  mono?: boolean;
  /** Extra classes for both th and td (widths, hidden on small screens). */
  className?: string;
}

export interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[];
  /** Keep this array stable between renders (state, memo or module scope). */
  data: TData[];
  /** Accessible name for the table. */
  label: string;
  getRowId?: (row: TData, index: number) => string;
  /** Show a search box that filters across text and number columns. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Controlled search text. When set, the built-in box is hidden and you render your own. */
  search?: string;
  /** Extra filter controls, rendered next to the search box. Filter `data` yourself for those. */
  toolbar?: React.ReactNode;
  initialSort?: SortingState;
  /** Rows per page. Omit for no pagination. */
  pageSize?: number;
  /** Makes rows clickable (also by keyboard). */
  onRowClick?: (row: TData) => void;
  /** Id of the selected row, highlighted and marked aria-selected. */
  selectedRowId?: string | null;
  /** Renders a detail panel under a row; adds expand buttons. */
  renderExpanded?: (row: TData) => React.ReactNode;
  loading?: boolean;
  /** Shown when there are no rows at all. */
  empty?: React.ReactNode;
  density?: "compact" | "default";
  /** Keep the header visible while the table body scrolls inside a fixed-height parent. */
  stickyHeader?: boolean;
  className?: string;
}

const NO_SORT: SortingState = [];

/**
 * Compact, sortable, filterable table on TanStack Table. Numbers are tabular; sort state is announced with
 * aria-sort; empty and loading states are built in.
 */
export function DataTable<TData extends RowData>({
  columns,
  data,
  label,
  getRowId,
  searchable = false,
  searchPlaceholder = "Filter rows",
  search,
  toolbar,
  initialSort = NO_SORT,
  pageSize,
  onRowClick,
  selectedRowId,
  renderExpanded,
  loading = false,
  empty,
  density = "compact",
  stickyHeader = false,
  className,
}: DataTableProps<TData>) {
  const [localSearch, setLocalSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>(initialSort);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: pageSize ?? 1_000_000 });
  const globalFilter = search ?? localSearch;
  const hasExpand = Boolean(renderExpanded);

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting, pagination, globalFilter },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    globalFilterFn: "includesString",
    getRowCanExpand: () => hasExpand,
    enableSortingRemoval: true,
  });

  const rows = table.getRowModel().rows;
  const totalFiltered = table.getPrePaginatedRowModel().rows.length;
  const pageCount = table.getPageCount();
  const colCount = columns.length + (hasExpand ? 1 : 0);
  const cellPad = density === "compact" ? "px-3 py-2" : "px-4 py-3";
  const showToolbar = (searchable && search === undefined) || Boolean(toolbar);
  const range = useMemo(() => {
    if (!pageSize || totalFiltered === 0) return null;
    const start = pagination.pageIndex * pagination.pageSize + 1;
    return { start, end: Math.min(totalFiltered, start + pagination.pageSize - 1) };
  }, [pageSize, totalFiltered, pagination]);

  return (
    <div data-slot="data-table" className={cn("flex min-w-0 flex-col", className)}>
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-hairline px-3 py-2">
          {searchable && search === undefined ? (
            <SearchInput
              value={localSearch}
              onChange={(v) => {
                setLocalSearch(v);
                setPagination((p) => ({ ...p, pageIndex: 0 }));
              }}
              placeholder={searchPlaceholder}
              label={`${searchPlaceholder}: ${label}`}
              className="w-full sm:w-64"
            />
          ) : null}
          {toolbar}
          <p className="mono ml-auto text-[0.6875rem] text-steel" aria-live="polite">
            {totalFiltered} of {data.length}
          </p>
        </div>
      ) : null}
      <div className="min-w-0 overflow-x-auto">
        <table aria-label={label} aria-busy={loading} className="w-full border-collapse text-left text-[0.8125rem]">
          <thead className={cn(stickyHeader && "sticky top-0 z-sticky bg-panel")}>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-hairline">
                {hasExpand ? <th scope="col" className="w-8 px-1 py-2"><span className="sr-only">Details</span></th> : null}
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta as DataTableColumnMeta | undefined;
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined}
                      className={cn("h-8 px-3 text-xs font-medium whitespace-nowrap text-steel", meta?.align === "right" && "text-right", meta?.className)}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn("group/sort -mx-1 inline-flex h-6 items-center gap-1 rounded px-1 hover:text-ink", sorted && "text-ink", meta?.align === "right" && "flex-row-reverse")}
                        >
                          <table.FlexRender header={header} />
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden className="size-3" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden className="size-3" />
                          ) : (
                            <ChevronsUpDown aria-hidden className="size-3 opacity-40 group-hover/sort:opacity-100" />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colCount} className="p-0">
                  <LoadingRows rows={5} label={`Loading ${label}`} />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={colCount}>
                  {data.length === 0 ? (
                    (empty ?? <EmptyState compact title="Nothing to show yet" />)
                  ) : (
                    <EmptyState compact icon={SearchX} title="No rows match">
                      Change or clear the filter.
                    </EmptyState>
                  )}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const selected = selectedRowId != null && row.id === selectedRowId;
                const expanded = hasExpand && row.getIsExpanded();
                return (
                  <Fragment key={row.id}>
                    <tr
                      data-row-id={row.id}
                      aria-selected={selectedRowId !== undefined ? selected : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                      onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                onRowClick(row.original);
                              }
                            }
                          : undefined
                      }
                      className={cn(
                        "border-b border-hairline/70 transition-colors last:border-b-0",
                        onRowClick && "cursor-pointer hover:bg-well/50 focus-visible:outline-offset-[-2px]",
                        selected && "bg-well/70 shadow-[inset_2px_0_0_var(--lm-signal)]",
                      )}
                    >
                      {hasExpand ? (
                        <td className="w-8 px-1 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              row.toggleExpanded();
                            }}
                            aria-expanded={expanded}
                            aria-label={expanded ? "Hide details" : "Show details"}
                            className="mt-1.5 flex size-6 items-center justify-center rounded text-steel hover:bg-well hover:text-ink"
                          >
                            <ChevronRight aria-hidden className={cn("size-3.5 transition-transform duration-fast", expanded && "rotate-90")} />
                          </button>
                        </td>
                      ) : null}
                      {row.getAllCells().map((cell) => {
                        const meta = cell.column.columnDef.meta as DataTableColumnMeta | undefined;
                        return (
                          <td key={cell.id} className={cn(cellPad, "align-top text-ink", meta?.align === "right" && "tabular text-right", meta?.mono && "mono text-xs", meta?.className)}>
                            <table.FlexRender cell={cell} />
                          </td>
                        );
                      })}
                    </tr>
                    {expanded && renderExpanded ? (
                      <tr className="border-b border-hairline/70 bg-canvas/60">
                        <td colSpan={colCount} className="px-4 py-3">
                          {renderExpanded(row.original)}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pageSize && pageCount > 1 ? (
        <div className="flex items-center justify-between gap-2 border-t border-hairline px-3 py-1.5">
          <p className="mono text-[0.6875rem] text-steel" aria-live="polite">
            {range ? `${range.start}–${range.end} of ${totalFiltered}` : "0"}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
              className="flex size-7 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <span className="mono text-[0.6875rem] text-steel">
              {pagination.pageIndex + 1} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="Next page"
              className="flex size-7 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
