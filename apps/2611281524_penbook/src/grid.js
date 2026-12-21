function integer(value, min = 1, max = 100) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function gridPlacement(child, index, parent) {
  const columns = parent.columns ?? 2;
  return child.placement?.grid ?? {
    row: Math.min(Math.floor(index / columns) + 1, parent.rows ?? 2),
    column: index % columns + 1, rows: 1, columns: 1,
  };
}

export const gridLayout = {
  validate(block) {
    if (!integer(block.columns ?? 2) || !integer(block.rows ?? 2)) throw new Error("Invalid grid dimensions.");
    for (const child of block.children) {
      const area = child.placement?.grid;
      if (!area) continue;
      const { column, row, columns, rows } = area;
      if (![column, row, columns, rows].every(value => integer(value))
          || column + columns - 1 > (block.columns ?? 2) || row + rows - 1 > (block.rows ?? 2)) {
        throw new Error("A grid placement exceeds the defined tracks.");
      }
    }
  },
  arrange(host, block) {
    host.classList.add("grid-layout");
    host.style.gridTemplateColumns = "repeat(" + (block.columns ?? 2) + ", minmax(0, 1fr))";
    host.style.gridTemplateRows = "repeat(" + (block.rows ?? 2) + ", minmax(0, 1fr))";
  },
  place(host, child, index, block) {
    const area = gridPlacement(child, index, block);
    host.style.gridColumn = area.column + " / span " + area.columns;
    host.style.gridRow = area.row + " / span " + area.rows;
  },
};
