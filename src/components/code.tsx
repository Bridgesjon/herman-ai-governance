import { cx } from './ui'

export interface CodeLine { sign?: '+' | '-' | '~' | ' '; text: string }

export function CodeBlock({ lines, className }: { lines: CodeLine[]; className?: string }) {
  return (
    <pre className={cx('overflow-x-auto rounded-md bg-slate-950 p-3 text-[11.5px] leading-5 font-mono ring-1 ring-slate-800', className)}>
      {lines.map((l, i) => (
        <div key={i} className={cx(l.sign === '+' && 'text-emerald-300 bg-emerald-500/5', l.sign === '-' && 'text-rose-300 bg-rose-500/5', l.sign === '~' && 'text-amber-200 bg-amber-500/5', (!l.sign || l.sign === ' ') && 'text-slate-300')}>
          {l.sign !== undefined && <span className="select-none text-slate-600 pr-2">{l.sign}</span>}{l.text || ' '}
        </div>
      ))}
    </pre>
  )
}

export function lineDiff(a: string[], b: string[]): CodeLine[] {
  const m = a.length, n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: CodeLine[] = []
  let i = 0, j = 0
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) { out.push({ sign: ' ', text: a[i] }); i++; j++ }
    else if (j < n && (i >= m || dp[i][j + 1] >= dp[i + 1][j])) { out.push({ sign: '+', text: b[j] }); j++ }
    else { out.push({ sign: '-', text: a[i] }); i++ }
  }
  return out
}
