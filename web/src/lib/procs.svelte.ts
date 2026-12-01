import type { Proc } from './types'

export const sortKeys = ['cpu', 'mem', 'pid', 'name', 'user', 'threads'] as const
export type SortKey = (typeof sortKeys)[number]

export const table = $state({
  sort: 'cpu' as SortKey,
  desc: true,
  filter: '',
  selected: null as number | null,
  tree: false,
  all: false,
})

export function sortBy(key: SortKey) {
  if (table.sort === key) table.desc = !table.desc
  else Object.assign(table, { sort: key, desc: key !== 'name' && key !== 'user' })
}

const compare = (a: Proc, b: Proc) => {
  const x = a[table.sort]
  const y = b[table.sort]
  const order = typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)
  return (table.desc ? -order : order) || a.pid - b.pid
}

export type Row = Proc & { depth: number }

// builds the visible rows, as a flat sorted list or as a tree with children under parents
export function rows(list: Proc[], showKernel: boolean): Row[] {
  const needle = table.filter.trim().toLowerCase()
  const visible = list.filter(
    (p) =>
      (showKernel || !p.kernel) &&
      (!needle || `${p.pid} ${p.name} ${p.user} ${p.cmd ?? ''}`.toLowerCase().includes(needle)),
  )
  if (!table.tree || needle) return visible.sort(compare).map((p) => ({ ...p, depth: 0 }))

  const byPid = new Map(visible.map((p) => [p.pid, p]))
  const children = new Map<number, Proc[]>()
  for (const p of visible) {
    const mum = byPid.get(p.ppid)
    // Windows keeps a dead parent's pid, which a newer process can pick up
    const parent = mum && mum !== p && mum.started <= p.started ? mum.pid : 0
    const siblings = children.get(parent)
    if (siblings) siblings.push(p)
    else children.set(parent, [p])
  }
  const out: Row[] = []
  const walk = (parent: number, depth: number) => {
    for (const p of (children.get(parent) ?? []).sort(compare)) {
      out.push({ ...p, depth })
      walk(p.pid, depth + 1)
    }
  }
  walk(0, 0)
  return out
}
