'use client'

import React, { useEffect, useRef } from 'react'
import { X, Film } from 'lucide-react'
import { formatDuration, formatFileSize } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface VideoPreviewProps {
  file: File
  videoURL: string
  onDurationLoad: (duration: number) => void
  onRemove: () => void
  disabled?: boolean
}

export function VideoPreview({
  file,
  videoURL,
  onDurationLoad,
  onRemove,
  disabled,
}: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    const handler = () => onDurationLoad(el.duration)
    el.addEventListener('loadedmetadata', handler)
    return () => el.removeEventListener('loadedmetadata', handler)
  }, [videoURL, onDurationLoad])

  return (
    <div className="w-full rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
      {/* Video player */}
      <div className="relative bg-black aspect-video">
        <video
          ref={videoRef}
          src={videoURL}
          controls
          className="w-full h-full object-contain"
          preload="metadata"
        />
      </div>

      {/* File info bar */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-800">
          <Film className="h-4 w-4 text-zinc-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-200">{file.name}</p>
          <p className="text-xs text-zinc-500">
            {formatFileSize(file.size)}
            {videoRef.current?.duration
              ? ` · ${formatDuration(videoRef.current.duration)}`
              : ''}
          </p>
        </div>
        {!disabled && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="shrink-0 text-zinc-500 hover:text-zinc-200"
            title="Remove file"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
