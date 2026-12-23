/**
 * Where the overlay's <video> elements meet the media code.
 * The UI binds its elements; the session sets the streams. Either can happen first.
 */

export type StreamName = 'camera' | 'avatar'

const streams: Record<StreamName, MediaStream | null> = { camera: null, avatar: null }
const elements: Record<StreamName, Set<HTMLVideoElement>> = { camera: new Set(), avatar: new Set() }

function show(el: HTMLVideoElement, stream: MediaStream | null): void {
  if (el.srcObject === stream) return
  el.srcObject = stream
  if (stream) void el.play().catch(() => undefined)
}

/** Shows a stream in a muted <video>. Returns a function that lets go of it. */
export function bindVideo(name: StreamName, el: HTMLVideoElement): () => void {
  elements[name].add(el)
  show(el, streams[name])
  return () => {
    elements[name].delete(el)
    el.srcObject = null
  }
}

export function setStream(name: StreamName, stream: MediaStream | null): void {
  streams[name] = stream
  for (const el of elements[name]) show(el, stream)
}
