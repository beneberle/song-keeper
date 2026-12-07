import { layoutRows } from '../model/layout.ts'
import { blockChars, namesLine, tabLines, type TabBlock as Block } from '../model/tab.ts'

/** One bar of tab: chord names over the fret columns, then one line per string. */
export function TabBlock({ block, labels }: { block: Block; labels: readonly string[] }) {
  const head = block.names ? namesLine(block.names) : (block.title ?? '')
  return (
    <div className="tm">
      <div className="tc" aria-hidden={!head}>
        {head || ' '}
      </div>
      <pre>{tabLines(block.cols, labels).join('\n')}</pre>
      {block.missing.length > 0 && <div className="nodg">no shape: {block.missing.join(', ')}</div>}
    </div>
  )
}

const ROW_GAP = 14

/** A section's tab bars wrapped into balanced rows that fit `width`. */
export function TabRows({
  blocks,
  labels,
  width,
  charWidth,
}: {
  blocks: Block[]
  labels: readonly string[]
  width: number
  charWidth: number
}) {
  if (!blocks.length) return null
  const bw = blockChars(blocks[0].cols.length) * charWidth + 6
  const rows = layoutRows(
    blocks.map(() => bw),
    width,
    ROW_GAP,
    4,
  )
  return (
    <div className="tabs">
      {rows.map((r) => (
        <div className="trow" key={r[0]}>
          {r.map((i) => (
            <TabBlock key={i} block={blocks[i]} labels={labels} />
          ))}
        </div>
      ))}
    </div>
  )
}
