import { getStaticFiles } from '@remotion/studio'
import { Composition, type CalculateMetadataFunction } from 'remotion'
import { Film, type FilmProps } from './Film'
import { LINES } from './lines'
import { FPS, times, type Heard } from './time'

/** Looks for recordings called 01, 02 and so on in public/voice, and makes the film fit them. */
const measure: CalculateMetadataFunction<FilmProps> = async ({ props }) => {
  const files = getStaticFiles()
  const voices = LINES.map((_, i) => files.find((f) => new RegExp(`^voice/0?${i + 1}\\.(mp3|wav|m4a|ogg)$`, 'i').test(f.name))?.name ?? null)
  const spoken = await Promise.all(voices.map((v) => (v ? seconds(files.find((f) => f.name === v)!.src) : null)))
  const words = files.find((f) => f.name === 'voice/words.json')
  const heard: Heard[] = words ? await (await fetch(words.src)).json() : []
  const recording = files.find((f) => f.name === 'recording.mp4')?.name ?? null
  return { props: { ...props, voices, spoken, heard, recording }, durationInFrames: Math.ceil(times(spoken, heard).length * FPS) }
}
const seconds = async (src: string) => {
  const audio = new OfflineAudioContext(1, 1, 48000)
  return (await audio.decodeAudioData(await (await fetch(src)).arrayBuffer())).duration
}

export const RemotionRoot: React.FC = () => (
  <Composition
    id="SignOS"
    component={Film}
    width={1920}
    height={1080}
    fps={FPS}
    durationInFrames={4200}
    defaultProps={{ spoken: LINES.map(() => null), voices: LINES.map(() => null), heard: [], recording: null, address: 'github.com/DxubleBTW/signos' }}
    calculateMetadata={measure}
  />
)
