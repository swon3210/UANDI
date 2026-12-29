import type { ReactNode } from 'react';

export type AdminBarRow = {
  key: string;
  label: ReactNode;
  /** 막대 길이가 되는 값 */
  value: number;
  /** 막대 오른쪽 칸들(columns 와 같은 순서) */
  cells: ReactNode[];
};

type AdminBarTableProps = {
  testId?: string;
  labelHeader: string;
  columns: string[];
  rows: AdminBarRow[];
};

/** 이름 · 막대 · 숫자로 된 작은 표. 막대는 이 표의 가장 큰 값을 기준으로 그린다. */
export function AdminBarTable({ testId, labelHeader, columns, rows }: AdminBarTableProps) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <table data-testid={testId} className="w-full text-sm">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="pb-2 text-left font-normal">
            {labelHeader}
          </th>
          {columns.map((c) => (
            <th key={c} scope="col" className="whitespace-nowrap pb-2 pl-3 text-right font-normal">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row" className="w-full py-1.5 text-left font-normal">
              <span className="break-all">{row.label}</span>
              <span aria-hidden className="mt-1 block h-1.5">
                <span
                  className="block h-full rounded-r bg-primary"
                  style={{ width: `${(row.value / max) * 100}%` }}
                />
              </span>
            </th>
            {row.cells.map((cell, i) => (
              <td
                key={columns[i]}
                className="whitespace-nowrap py-1.5 pl-3 text-right align-top tabular-nums"
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
