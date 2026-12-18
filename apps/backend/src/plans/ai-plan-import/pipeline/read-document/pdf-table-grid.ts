import { getResolvedPDFJS } from 'unpdf';
import type {
  DocumentLocation,
  DocumentTableCell,
} from '../document/document-page';

type Rect = NonNullable<DocumentLocation['rect']>;
type Cell = { rect: Rect; ids: number[] };

/** Les exports bureautiques peuvent peindre plusieurs fois le fond de chaque cellule.
 * On ne retient que les rectangles horizontaux, dans le repère du texte PDF. */
export async function readCellRectangles(operators: {
  fnArray: number[];
  argsArray: unknown[][];
}): Promise<Rect[]> {
  const { OPS, Util } = await getResolvedPDFJS();
  const stack: number[][] = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  const cells = new Map<string, Rect>();
  for (const [i, op] of operators.fnArray.entries()) {
    const args = operators.argsArray[i];
    if (op === OPS.save) stack.push(matrix);
    if (op === OPS.restore) matrix = stack.pop() ?? matrix;
    if (op === OPS.transform) matrix = Util.transform(matrix, args as number[]);
    if (
      op !== OPS.constructPath ||
      (args[0] !== OPS.fill && args[0] !== OPS.eoFill)
    )
      continue;
    // Dans la liste de dessin PDF.js, les bornes seules incluent aussi les
    // courbes et les logos. Vérifier les quatre sommets du tracé fermé.
    const path = Array.isArray(args[1]) ? args[1][0] : undefined;
    if (
      !(path instanceof Float32Array) ||
      path.length !== 13 ||
      path[1] !== path[10] ||
      path[2] !== path[5] ||
      path[4] !== path[7] ||
      path[8] !== path[11]
    )
      continue;
    const bounds = args[2];
    if (!(bounds instanceof Float32Array) || bounds.length !== 4) continue;
    const [a, b, c, d, e, f] = matrix;
    if (b || c) continue;
    const [x, y, r, t] = bounds;
    const x1 = a * x + e,
      x2 = a * r + e,
      y1 = d * y + f,
      y2 = d * t + f;
    // Les filets des bordures ne délimitent pas une cellule à eux seuls.
    if (Math.abs(x1 - x2) < 3 || Math.abs(y1 - y2) < 3) continue;
    const rect: Rect = [
      Math.min(x1, x2),
      Math.min(y1, y2),
      Math.max(x1, x2),
      Math.max(y1, y2),
    ];
    cells.set(rect.map((v) => Math.round(v * 10)).join(','), rect);
    if (cells.size > 2000) return [];
  }
  return [...cells.values()];
}

type PdfRow = { top: number; cells: number[][] };

/** Une grille n'est exploitable que si chaque fragment a une position unique.
 * Un texte hors grille reste une ligne isolée, à interpréter par le profil. */
export function readGridRows(
  rectangles: Rect[],
  fragments: DocumentTableCell[]
): PdfRow[] | null {
  if (!rectangles.length || !fragments.length) return null;
  const cells: Cell[] = rectangles.map((rect) => ({ rect, ids: [] }));
  const rows: PdfRow[] = [];
  for (const [id, fragment] of fragments.entries()) {
    const rect = fragment.location.rect;
    if (!rect) return null;
    const [x, y, right, top] = rect;
    const matches = cells.filter(
      ({ rect: [l, b, r, t] }) =>
        (x + right) / 2 >= l &&
        (x + right) / 2 <= r &&
        (y + top) / 2 >= b &&
        (y + top) / 2 <= t
    );
    if (matches.length > 1) return null;
    if (!matches.length) rows.push({ top, cells: [[id]] });
    else matches[0].ids.push(id);
  }
  const lines = new Map<number, Cell[]>();
  for (const cell of cells) {
    const key = Math.round(cell.rect[3] * 10);
    const line = lines.get(key) ?? [];
    line.push(cell);
    lines.set(key, line);
  }
  const ordered = [...lines.values()].sort(
    (a, b) => b[0].rect[3] - a[0].rect[3]
  );
  const tolerance = 2;
  let spanning: Cell[] = [];
  for (const [index, starting] of ordered.entries()) {
    const top = starting[0].rect[3];
    const line = [...spanning, ...starting].sort(
      (a, b) => a.rect[0] - b.rect[0]
    );
    // Le premier bord inférieur clôt la rangée. Une cellule plus haute se
    // prolonge seulement si la rangée suivante commence à ce même bord.
    const bottom = Math.max(...line.map(({ rect }) => rect[1]));
    const nextTop = ordered[index + 1]?.[0].rect[3];
    spanning = line.filter(({ rect }) => bottom - rect[1] > tolerance);
    if (nextTop !== undefined && nextTop > bottom + tolerance) return null;
    if (
      spanning.length &&
      (nextTop === undefined || bottom - nextTop > tolerance)
    )
      return null;
    if (!line.some((cell) => cell.ids.length)) continue;
    // Un fond décoratif ou deux grilles côte à côte ne forment pas une rangée.
    if (
      line.some(
        ({ rect }, i) =>
          i && Math.abs(line[i - 1].rect[2] - rect[0]) > tolerance
      )
    )
      return null;
    rows.push({ top, cells: line.map((cell) => cell.ids) });
  }
  return rows.sort((a, b) => b.top - a.top);
}
