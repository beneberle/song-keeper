import { parseLyrics } from '../model/lyrics.ts'

/** Spaces at the edges of a segment would collapse in HTML; keep them as no-break spaces. */
const keepEdgeSpaces = (t: string) => t.replace(/^ +| +$/g, (m) => ' '.repeat(m.length))

/** Lyrics with chord names sitting above the syllable they start on. */
export function Lyrics({ text, steps, showChords }: { text: string; steps: number; showChords: boolean }) {
  return (
    <div className="lyrics">
      {parseLyrics(text, steps, showChords).map((line, i) => {
        if (line.kind === 'blank') return <div key={i} className="ln blank" />
        if (line.kind === 'plain')
          return (
            <div key={i} className="ln plain">
              {line.text}
            </div>
          )
        return (
          <div key={i} className="ln">
            {line.segments.map((seg, j) => (
              <span key={j} className="seg">
                <span className="ch">{seg.chord}</span>
                <span className="tx">{keepEdgeSpaces(seg.text)}</span>
              </span>
            ))}
          </div>
        )
      })}
    </div>
  )
}
