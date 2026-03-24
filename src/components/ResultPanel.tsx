'use client'

import React from 'react'
import { Download, RotateCcw, CheckCircle2, TrendingDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDuration, formatFileSize, pct } from '@/lib/utils'

export interface Result {
  outputURL: string
  outputFilename: string
  outputSize: number
  originalDuration: number
  outputDuration: number
  originalSize: number
  segmentsKept: number
  silenceCuts: number
}

interface StatProps {
  label: string
  before: string
  after: string
  saved: string
  savePct: number
}

function StatRow({ label, before, after, saved, savePct }: StatProps) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-800 last:border-0">
      <span className="text-sm text-zinc-500">{label}</span>
      <div className="text-right">
        <span className="text-sm text-zinc-400 line-through mr-2">{before}</span>
        <span className="text-sm font-medium text-zinc-200">{after}</span>
        {savePct > 0 && (
          <span className="ml-2 text-xs font-mono text-emerald-500">−{savePct}%</span>
        )}
      </div>
    </div>
  )
}

interface ResultPanelProps {
  result: Result
  onReset: () => void
}

export function ResultPanel({ result, onReset }: ResultPanelProps) {
  const durationSaved = pct(result.outputDuration, result.originalDuration)
  const sizeSaved = pct(result.outputSize, result.originalSize)

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/10">
          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
        </div>
        <div>
          <p className="font-semibold text-zinc-100">Processing complete</p>
          <p className="text-xs text-zinc-500">
            {result.silenceCuts} silence segment{result.silenceCuts !== 1 ? 's' : ''} removed
          </p>
        </div>
        {durationSaved > 0 && (
          <div className="ml-auto flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1">
            <TrendingDown className="h-3 w-3 text-emerald-400" />
            <span className="text-xs font-semibold text-emerald-400">
              Saved {durationSaved}%
            </span>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="rounded-lg bg-zinc-950/50 px-4">
        <StatRow
          label="Duration"
          before={formatDuration(result.originalDuration)}
          after={formatDuration(result.outputDuration)}
          saved={formatDuration(result.originalDuration - result.outputDuration)}
          savePct={durationSaved}
        />
        <StatRow
          label="File size"
          before={formatFileSize(result.originalSize)}
          after={formatFileSize(result.outputSize)}
          saved={formatFileSize(result.originalSize - result.outputSize)}
          savePct={sizeSaved}
        />
        <StatRow
          label="Segments kept"
          before={`${result.segmentsKept + result.silenceCuts}`}
          after={`${result.segmentsKept}`}
          saved=""
          savePct={0}
        />
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={result.outputURL}
          download={result.outputFilename}
          className="flex-1"
        >
          <Button size="lg" className="w-full gap-2">
            <Download className="h-4 w-4" />
            Download Processed Video
          </Button>
        </a>
        <Button
          variant="outline"
          size="lg"
          onClick={onReset}
          className="gap-2 sm:w-auto"
        >
          <RotateCcw className="h-4 w-4" />
          Process Another
        </Button>
      </div>
    </div>
  )
}
