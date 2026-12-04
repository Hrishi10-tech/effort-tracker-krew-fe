export type PageItem = number | "gap-start" | "gap-end";

// The page buttons to draw: the first and last page, the pages around the
// current one, and a gap marker wherever pages are skipped, so 43 pages read
// as 1 … 4 5 6 … 43 instead of 43 buttons. The count stays the same on every
// page, so Prev/Next do not shift under the pointer.
export const pageNumbers = (current: number, total: number, siblings = 1): PageItem[] => {
  const slots = siblings * 2 + 5;
  if (total <= slots) return Array.from({ length: total }, (_, i) => i + 1);

  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);

  const left = Math.max(current - siblings, 2);
  const right = Math.min(current + siblings, total - 1);
  const edge = slots - 2;

  if (left <= 3) return [...range(1, edge), "gap-end", total];
  if (right >= total - 2) return [1, "gap-start", ...range(total - edge + 1, total)];
  return [1, "gap-start", ...range(left, right), "gap-end", total];
};
