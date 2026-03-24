'use client'

import React from 'react'
import { Slider } from '@/components/ui/slider'

export interface Settings {
  silenceThreshold: number  // dB, e.g. -40
  minSilenceDuration: number // ms, e.g. 500
  padding: number            // ms, e.g. 100
}

interface SettingRowProps {
  label: string
  description: string
  value: string
  children: React.ReactNode
}

function SettingRow({ label, description, value, children }: SettingRowProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <div>
          <span className="text-sm font-medium text-zinc-200">{label}</span>
          <span className="ml-2 text-xs text-zinc-500">{description}</span>
        </div>
        <span className="font-mono text-sm text-red-400 tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  )
}

interface SettingsPanelProps {
  settings: Settings
  onChange: (s: Settings) => void
  disabled?: boolean
}

export function SettingsPanel({ settings, onChange, disabled }: SettingsPanelProps) {
  const set = <K extends keyof Settings>(key: K, val: Settings[K]) =>
    onChange({ ...settings, [key]: val })

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
      <h2 className="mb-5 text-xs font-semibold uppercase tracking-widest text-zinc-500">
        Settings
      </h2>

      <div className="space-y-6">
        <SettingRow
          label="Silence Threshold"
          description="Cut audio below this level"
          value={`${settings.silenceThreshold} dB`}
        >
          <Slider
            min={-80}
            max={-10}
            step={1}
            value={[settings.silenceThreshold]}
            onValueChange={([v]) => set('silenceThreshold', v)}
            disabled={disabled}
          />
          <div className="flex justify-between text-xs text-zinc-600">
            <span>−80 dB</span>
            <span>−10 dB</span>
          </div>
        </SettingRow>

        <SettingRow
          label="Min. Silence Duration"
          description="Shorter silences are ignored"
          value={`${settings.minSilenceDuration} ms`}
        >
          <Slider
            min={100}
            max={3000}
            step={50}
            value={[settings.minSilenceDuration]}
            onValueChange={([v]) => set('minSilenceDuration', v)}
            disabled={disabled}
          />
          <div className="flex justify-between text-xs text-zinc-600">
            <span>100 ms</span>
            <span>3000 ms</span>
          </div>
        </SettingRow>

        <SettingRow
          label="Padding"
          description="Keep this much silence at cut edges"
          value={`${settings.padding} ms`}
        >
          <Slider
            min={0}
            max={500}
            step={10}
            value={[settings.padding]}
            onValueChange={([v]) => set('padding', v)}
            disabled={disabled}
          />
          <div className="flex justify-between text-xs text-zinc-600">
            <span>0 ms</span>
            <span>500 ms</span>
          </div>
        </SettingRow>
      </div>
    </div>
  )
}
