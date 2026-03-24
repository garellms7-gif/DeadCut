import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'DEADCUT — Remove silence from video',
  description:
    'Browser-based tool that automatically detects and removes dead space and silence from video files. 100% client-side, no uploads.',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>✂️</text></svg>",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 antialiased font-sans">
        {children}
      </body>
    </html>
  )
}
