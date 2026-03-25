import type { AudioSegment } from './audioAnalyzer'

// Singleton FFmpeg instance — loaded once per page session
let ffmpegInstance: import('@ffmpeg/ffmpeg').FFmpeg | null = null
let loadPromise: Promise<void> | null = null

export function terminateFFmpeg(): void {
  if (ffmpegInstance) {
    try { ffmpegInstance.terminate() } catch { /* ignore */ }
    ffmpegInstance = null
    loadPromise = null
  }
}

export async function loadFFmpeg(
  onLog?: (msg: string) => void
): Promise<void> {
  if (ffmpegInstance && loadPromise) {
    return loadPromise
  }

  loadPromise = (async () => {
    const { FFmpeg } = await import('@ffmpeg/ffmpeg')
    const { toBlobURL } = await import('@ffmpeg/util')

    ffmpegInstance = new FFmpeg()

    if (onLog) {
      ffmpegInstance.on('log', ({ message }) => onLog(message))
    }

    // Load single-threaded core from CDN
    // No COOP/COEP headers required for single-threaded mode
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd'

    await ffmpegInstance.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    })
  })()

  return loadPromise
}

export interface ProcessResult {
  data: Uint8Array
  outputDuration: number
}

export async function processVideo(
  file: File,
  segments: AudioSegment[],
  onProgress?: (pct: number) => void
): Promise<ProcessResult> {
  if (!ffmpegInstance) {
    throw new Error('FFmpeg not loaded. Call loadFFmpeg() first.')
  }

  const ffmpeg = ffmpegInstance

  // Wire up progress events
  const progressHandler = ({ progress }: { progress: number }) => {
    if (onProgress) onProgress(Math.min(99, Math.round(progress * 100)))
  }
  ffmpeg.on('progress', progressHandler)

  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'mp4'
  const inputName = `input.${ext}`
  const outputName = 'output.mp4'

  try {
    const { fetchFile } = await import('@ffmpeg/util')
    await ffmpeg.writeFile(inputName, await fetchFile(file))

    if (segments.length === 0) {
      throw new Error('No segments to keep — all audio is silent.')
    }

    const isTrivial =
      segments.length === 1 &&
      segments[0].start < 0.01 &&
      Math.abs(segments[0].end - segments[0].start - file.size) < 1

    if (isTrivial) {
      // Nothing to cut — just re-mux
      await ffmpeg.exec(['-i', inputName, '-c', 'copy', outputName])
    } else {
      // Build filter_complex with trim/atrim per segment then concat
      const filterParts: string[] = []
      const concatIn: string[] = []

      for (let i = 0; i < segments.length; i++) {
        const { start, end } = segments[i]
        const s = start.toFixed(6)
        const e = end.toFixed(6)
        filterParts.push(
          `[0:v]trim=start=${s}:end=${e},setpts=PTS-STARTPTS[v${i}]`,
          `[0:a]atrim=start=${s}:end=${e},asetpts=PTS-STARTPTS[a${i}]`
        )
        concatIn.push(`[v${i}][a${i}]`)
      }

      const n = segments.length
      filterParts.push(
        `${concatIn.join('')}concat=n=${n}:v=1:a=1[vout][aout]`
      )

      const filterComplex = filterParts.join(';')

      await ffmpeg.exec([
        '-i', inputName,
        '-filter_complex', filterComplex,
        '-map', '[vout]',
        '-map', '[aout]',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '23',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        '-y',
        outputName,
      ])
    }

    const raw = await ffmpeg.readFile(outputName)
    const data = raw instanceof Uint8Array ? raw : new TextEncoder().encode(raw)

    // Estimate output duration
    const outputDuration = segments.reduce((sum, s) => sum + (s.end - s.start), 0)

    return { data, outputDuration }
  } finally {
    ffmpeg.off('progress', progressHandler)

    // Clean up virtual FS
    try { await ffmpeg.deleteFile(inputName) } catch { /* ignore */ }
    try { await ffmpeg.deleteFile(outputName) } catch { /* ignore */ }
  }
}
