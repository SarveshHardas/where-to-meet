export default function RoomLoading() {
  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background">
      <div className="h-16 border-b border-border bg-background" />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="h-20 animate-pulse rounded-lg border border-border bg-background" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-[460px] animate-pulse rounded-lg border border-border bg-surface lg:col-span-7 xl:col-span-8" />
          <div className="space-y-4 lg:col-span-5 xl:col-span-4">
            <div className="h-36 animate-pulse rounded-lg border border-border bg-background" />
            <div className="h-44 animate-pulse rounded-lg border border-border bg-background" />
            <div className="h-44 animate-pulse rounded-lg border border-border bg-background" />
          </div>
        </div>
      </main>
    </div>
  )
}
