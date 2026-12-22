import { heightAt } from '../automation'
import { effectiveSemi, noteLength, songBars, soundInfo, type Part, type Project, type ScaleId, type SoundId } from '../model'
import { arcPath, notePath, smoothPath, toothHeight, toothPath } from '../shape'

/** A small drawing of a cog. Given a real cog, it shows that cog's own shape. */
export function CogIcon({ sound, cog, scale = 'all' }: { sound: SoundId; cog?: Part; scale?: ScaleId }) {
  return (
    <svg className="cog-icon" viewBox="-50 -50 100 100" fill={soundInfo(sound).color} aria-hidden="true">
      {!cog
        ? Array.from({ length: 8 }, (_, i) => <path key={i} d={toothPath(i, 8, 0.34, 28)} />)
        : cog.glide
          ? <path opacity="0.6" d={smoothPath((turn) => heightAt(cog, turn * cog.bars), 28)} />
          : cog.teeth.map((t, i) => cog.ties?.[i] ? null : (
            <path key={i} d={notePath(i, noteLength(cog, i), cog.teeth.length, toothHeight(effectiveSemi(cog, t, scale)), 28)} />
          ))}
      <circle r="28" />
      <circle r="8" fill="var(--cream)" />
    </svg>
  )
}

/** The song cog: a wooden body with an arc for each section, in its colour. */
export function SongIcon({ project: { song, sections } }: { project: Project }) {
  const total = songBars(song)
  return (
    <svg className="cog-icon" viewBox="-50 -50 100 100" fill="#a4683a" aria-hidden="true">
      {song.map((t, i) => {
        const from = songBars(song.slice(0, i)) / total
        return <path key={t.id} d={arcPath(from + 0.006, from + t.bars / total - 0.006, 0.4, 28)} fill={sections.find((s) => s.id === t.section)!.color} />
      })}
      <circle r="28" />
      <circle r="8" fill="var(--cream)" />
    </svg>
  )
}
