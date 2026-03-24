'use client'

import React, { useCallback, useRef, useState } from 'react'
import { UploadCloud } from 'lucide-react'
import { cn } from '@/lib/utils'

const ACCEPTED = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo']
const ACCEPTED_EXT = ['.mp4', '.mov', '.webm', '.avi']

interface DropZoneProps {
  onFile: (file: File) => void
}

export function DropZone({ onFile }: DropZoneProps) {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback(
    (file: File) => {
      const ok =
        ACCEPTED.includes(file.type) ||
        ACCEPTED_EXT.some(ext => file.name.toLowerCase().endsWith(ext))
      if (!ok) {
        setError(`Unsupported format. Please use MP4, MOV, or WebM.`)
        return
      }
      setError(null)
      onFile(file)
    },
    [onFile]
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const file = e.dataTransfer.files[0]
      if (file) handleFile(file)
    },
    [handleFile]
  )

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(true)
  }

  const onDragLeave = () => setDragging(false)

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        className={cn(
          'w-full rounded-xl border-2 border-dashed px-8 py-16 text-center transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50',
          dragging
            ? 'border-red-500 bg-red-500/5 scale-[1.01]'
            : 'border-zinc-700 bg-zinc-900/50 hover:border-zinc-500 hover:bg-zinc-900'
        )}
      >
        <div className="flex flex-col items-center gap-4 pointer-events-none">
          <div
            className={cn(
              'rounded-full p-4 transition-colors',
              dragging ? 'bg-red-500/20 text-red-400' : 'bg-zinc-800 text-zinc-400'
            )}
          >
            <UploadCloud className="h-8 w-8" />
          </div>
          <div>
            <p className="text-base font-medium text-zinc-200">
              {dragging ? 'Drop it!' : 'Drop a video file here'}
            </p>
            <p className="mt-1 text-sm text-zinc-500">or click to browse</p>
          </div>
          <p className="text-xs font-mono text-zinc-600 tracking-wider">
            MP4 · MOV · WEBM
          </p>
        </div>
      </button>

      {error && (
        <p className="mt-2 text-sm text-red-400">{error}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_EXT.join(',')}
        className="hidden"
        onChange={onInputChange}
      />
    </div>
  )
}
