export default function DashboardLoading() {
  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background">
      <div className="h-16 border-b border-border bg-background" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="h-4 w-36 animate-pulse rounded bg-muted" />
            <div className="h-12 w-full animate-pulse rounded bg-muted" />
            <div className="h-20 w-5/6 animate-pulse rounded bg-muted" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 w-36 animate-pulse rounded-md bg-muted" />
              <div className="h-11 w-32 animate-pulse rounded-md bg-muted" />
            </div>
          </div>
          <div className="h-80 animate-pulse rounded-lg border border-border bg-surface lg:col-span-6" />
        </div>
      </main>
    </div>
  )
}
