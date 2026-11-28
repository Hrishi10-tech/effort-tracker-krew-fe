import type React from "react";

export type Column<T> = {
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  width?: string | number;
};

export interface TableListProps<T> {
  columns: {
    key: string;
    header: React.ReactNode;
    render: (row: T) => React.ReactNode;
    width?: string | number;
  }[];

  data: T[];
  itemsPerPage?: number;
  emptyMessage?: string;
  title?: string;
  headerAction?: React.ReactNode;
  onRowClick?: (row: T) => void;

  pagination?: {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };

  expandable?: {
    renderExpandedRow: (row: T) => React.ReactNode;
    accordion?: boolean;
    expandedIndex?: number | null;
    onExpandChange?: (index: number | null) => void;
  };
}
