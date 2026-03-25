'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Scissors, AlertCircle, Loader2, Info } from 'lucide-react'
import { DropZone } from '@/components/DropZone'
import { VideoPreview } from '@/components/VideoPreview'
import { SettingsPanel, type Settings } from '@/components/SettingsPanel'
import { ResultPanel, type Result } from '@/components/ResultPanel'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { analyzeAudio, type AudioSegment } from '@/lib/audioAnalyzer'
import { loadFFmpeg, processVideo, terminateFFmpeg } from '@/lib/ffmpegProcessor'
import { formatDuration } from '@/lib/utils'

// ─── Types ───────────────────────────────────────────────────────────────────

type Phase =
  | 'idle'
  | 'ready'          // file loaded, awaiting process
  | 'loading-engine' // downloading ffmpeg.wasm
  | 'analyzing'      // Web Audio API pass
  | 'processing'     // FFmpeg encoding
  | 'done'
  | 'error'

interface AppState {
  phase: Phase
  file: File | null
  videoURL: string | null
  videoDuration: number
  progress: number     // 0–100
  statusText: string
  segments: AudioSegment[] | null
  result: Result | null
  error: string | null
}

const DEFAULT_SETTINGS: Settings = {
  silenceThreshold: -40,
  minSilenceDuration: 500,
  padding: 100,
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Home() {
  const [state, setState] = useState<AppState>({
    phase: 'idle',
    file: null,
    videoURL: null,
    videoDuration: 0,
    progress: 0,
    statusText: '',
    segments: null,
    result: null,
    error: null,
  })

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const previousVideoURL = useRef<string | null>(null)
  const previousResultURL = useRef<string | null>(null)
  const cancelledRef = useRef(false)

  // Revoke object URLs when they're replaced or component unmounts
  useEffect(() => {
    return () => {
      if (previousVideoURL.current) URL.revokeObjectURL(previousVideoURL.current)
      if (previousResultURL.current) URL.revokeObjectURL(previousResultURL.current)
    }
  }, [])

  // Elapsed time counter while processing
  const isProcessing = ['loading-engine', 'analyzing', 'processing'].includes(state.phase)
  useEffect(() => {
    if (!isProcessing) {
      setElapsedSeconds(0)
      return
    }
    setElapsedSeconds(0)
    const id = setInterval(() => setElapsedSeconds(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [isProcessing])

  const setPhase = (phase: Phase, extra: Partial<AppState> = {}) =>
    setState(s => ({ ...s, phase, ...extra }))

  // ── File handling ──────────────────────────────────────────────────────────

  const handleFile = useCallback((file: File) => {
    // Clean up previous URLs
    if (previousVideoURL.current) {
      URL.revokeObjectURL(previousVideoURL.current)
    }
    if (previousResultURL.current) {
      URL.revokeObjectURL(previousResultURL.current)
      previousResultURL.current = null
    }

    const url = URL.createObjectURL(file)
    previousVideoURL.current = url

    setState(s => ({
      ...s,
      phase: 'ready',
      file,
      videoURL: url,
      videoDuration: 0,
      progress: 0,
      statusText: '',
      segments: null,
      result: null,
      error: null,
    }))
  }, [])

  const handleRemove = useCallback(() => {
    if (previousVideoURL.current) {
      URL.revokeObjectURL(previousVideoURL.current)
      previousVideoURL.current = null
    }
    if (previousResultURL.current) {
      URL.revokeObjectURL(previousResultURL.current)
      previousResultURL.current = null
    }
    setState(s => ({
      ...s,
      phase: 'idle',
      file: null,
      videoURL: null,
      videoDuration: 0,
      segments: null,
      result: null,
      error: null,
    }))
  }, [])

  const handleDurationLoad = useCallback((duration: number) => {
    setState(s => ({ ...s, videoDuration: duration }))
  }, [])

  const handleCancel = useCallback(() => {
    cancelledRef.current = true
    terminateFFmpeg()
    // UI reset happens in the catch block of handleProcess
  }, [])

  // ── Main processing pipeline ───────────────────────────────────────────────

  const handleProcess = useCallback(async () => {
    const { file } = state
    if (!file) return

    try {
      // ── Step 1: Load FFmpeg engine ──────────────────────────────────────
      setPhase('loading-engine', {
        progress: 0,
        statusText: 'Loading DEADCUT engine…',
        error: null,
      })

      await loadFFmpeg()

      // ── Step 2: Analyze audio ───────────────────────────────────────────
      setPhase('analyzing', {
        progress: 0,
        statusText: 'Analyzing audio track…',
      })

      const analysis = await analyzeAudio(
        file,
        settings.silenceThreshold,
        settings.minSilenceDuration,
        settings.padding,
        pct => setState(s => ({ ...s, progress: pct }))
      )

      if (analysis.segments.length === 0) {
        throw new Error('No audio segments found to keep. Try adjusting the silence threshold.')
      }

      // Warn if nothing was cut
      const nothingCut =
        analysis.segments.length === 1 &&
        analysis.segments[0].start < 0.01 &&
        Math.abs(analysis.segments[0].end - analysis.totalDuration) < 0.1

      if (nothingCut) {
        // Still process (re-mux), just inform user
        setPhase('processing', {
          progress: 0,
          statusText: 'No silence found — re-muxing video…',
          segments: analysis.segments,
        })
      } else {
        setPhase('processing', {
          progress: 0,
          statusText: `Processing — removing ${analysis.silenceCount} silence segment${analysis.silenceCount !== 1 ? 's' : ''}…`,
          segments: analysis.segments,
        })
      }

      // ── Step 3: Process with FFmpeg ─────────────────────────────────────
      const { data, outputDuration } = await processVideo(
        file,
        analysis.segments,
        pct => setState(s => ({ ...s, progress: pct }))
      )

      // ── Step 4: Build result ────────────────────────────────────────────
      const blob = new Blob([data.buffer as ArrayBuffer], { type: 'video/mp4' })
      const outputURL = URL.createObjectURL(blob)

      if (previousResultURL.current) {
        URL.revokeObjectURL(previousResultURL.current)
      }
      previousResultURL.current = outputURL

      const ext = file.name.lastIndexOf('.')
      const baseName = ext !== -1 ? file.name.slice(0, ext) : file.name
      const outputFilename = `${baseName}_deadcut.mp4`

      const result: Result = {
        outputURL,
        outputFilename,
        outputSize: blob.size,
        originalDuration: analysis.totalDuration,
        outputDuration,
        originalSize: file.size,
        segmentsKept: analysis.segments.length,
        silenceCuts: analysis.silenceCount,
      }

      setPhase('done', { progress: 100, result, statusText: '' })
    } catch (err) {
      if (cancelledRef.current) {
        cancelledRef.current = false
        setPhase('ready', { progress: 0, statusText: '', error: null })
        return
      }
      const message =
        err instanceof Error ? err.message : 'An unknown error occurred.'
      setPhase('error', { error: message, progress: 0 })
    }
  }, [state, settings])

  const handleReset = useCallback(() => {
    handleRemove()
  }, [handleRemove])

  // ─── Derived ───────────────────────────────────────────────────────────────

  const showProgress = isProcessing
  const showIndeterminate = state.phase === 'loading-engine' || state.phase === 'analyzing'

  const progressValue = showIndeterminate
    ? undefined
    : state.progress

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-zinc-950">
      <div className="mx-auto max-w-2xl px-4 py-10 pb-20">

        {/* Header */}
        <header className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600/10 ring-1 ring-red-600/20">
              <Scissors className="h-5 w-5 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              DEAD<span className="text-red-500">CUT</span>
            </h1>
          </div>
          <p className="text-sm text-zinc-500 ml-12">
            Automatically remove silence and dead space from video — 100% in-browser
          </p>
        </header>

        <div className="space-y-4">

          {/* Drop zone or video preview */}
          {state.phase === 'idle' ? (
            <DropZone onFile={handleFile} />
          ) : state.file && state.videoURL ? (
            <VideoPreview
              file={state.file}
              videoURL={state.videoURL}
              onDurationLoad={handleDurationLoad}
              onRemove={handleRemove}
              disabled={isProcessing}
            />
          ) : null}

          {/* Duration hint after file loaded */}
          {state.phase === 'ready' && state.videoDuration > 0 && (
            <div className="flex items-center gap-2 text-xs text-zinc-500 px-1">
              <Info className="h-3 w-3 shrink-0" />
              <span>
                Duration: <span className="text-zinc-400">{formatDuration(state.videoDuration)}</span>
                {' · '}
                Size: <span className="text-zinc-400">{(state.file!.size / (1024 * 1024)).toFixed(1)} MB</span>
                {state.file!.size > 500 * 1024 * 1024 && (
                  <span className="text-amber-500"> · Large file — processing may take several minutes</span>
                )}
              </span>
            </div>
          )}

          {/* Settings */}
          {(state.phase === 'ready' || state.phase === 'done') && (
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              disabled={isProcessing}
            />
          )}

          {/* Process button */}
          {state.phase === 'ready' && (
            <Button
              size="lg"
              className="w-full gap-2 text-base"
              onClick={handleProcess}
            >
              <Scissors className="h-4 w-4" />
              Remove Silence
            </Button>
          )}

          {/* Progress */}
          {showProgress && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <Loader2 className="h-4 w-4 text-red-500 animate-spin shrink-0" />
                <span className="text-sm font-medium text-zinc-300">
                  {state.statusText}
                </span>
                {!showIndeterminate && (
                  <span className="ml-auto font-mono text-sm text-red-400 tabular-nums">
                    {state.progress}%
                  </span>
                )}
                {showIndeterminate && elapsedSeconds > 0 && (
                  <span className="ml-auto font-mono text-xs text-zinc-600 tabular-nums">
                    {elapsedSeconds}s
                  </span>
                )}
              </div>
              <Progress value={showIndeterminate ? undefined : progressValue} className={showIndeterminate ? 'animate-pulse' : ''} />
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-zinc-600">
                  {state.phase === 'loading-engine' && (
                    <>First load downloads ~30 MB of WebAssembly — cached for future sessions</>
                  )}
                  {state.phase === 'processing' && (
                    <>
                      Re-encoding video — this may take several minutes for large files
                      {elapsedSeconds >= 10 && (
                        <span className="text-zinc-700"> ({elapsedSeconds}s elapsed)</span>
                      )}
                    </>
                  )}
                  {state.phase === 'analyzing' && elapsedSeconds >= 5 && (
                    <>Analysis running… ({elapsedSeconds}s)</>
                  )}
                </div>
                <button
                  onClick={handleCancel}
                  className="shrink-0 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-400 hover:border-red-700 hover:bg-red-950/40 hover:text-red-400 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Error */}
          {state.phase === 'error' && state.error && (
            <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4">
              <div className="flex gap-3">
                <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="text-sm font-medium text-red-300">Processing failed</p>
                  <p className="text-sm text-red-400/80">{state.error}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPhase('ready', { error: null })}
                    className="mt-2"
                  >
                    Try again
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Result */}
          {state.phase === 'done' && state.result && (
            <ResultPanel result={state.result} onReset={handleReset} />
          )}

        </div>
      </div>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 border-t border-zinc-900 bg-zinc-950/80 backdrop-blur-sm">
        <div className="mx-auto max-w-2xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-zinc-700">
            DEADCUT · 100% client-side · no files uploaded
          </span>
          <span className="text-xs text-zinc-700">
            Powered by FFmpeg.wasm
          </span>
        </div>
      </footer>
    </div>
  )
}
