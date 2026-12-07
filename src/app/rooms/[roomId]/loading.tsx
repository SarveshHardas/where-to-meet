export default function RoomLoading() {
  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background">
      <div className="h-16 border-b border-border bg-background" />
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-10 sm:px-6">
        <div className="h-52 animate-pulse rounded-lg border border-border bg-background" />
        <div className="h-[400px] animate-pulse rounded-lg border border-border bg-surface" />
        <div className="h-36 animate-pulse rounded-lg border border-border bg-background" />
        <div className="h-48 animate-pulse rounded-lg border border-border bg-background" />
      </main>
    </div>
  )
}
