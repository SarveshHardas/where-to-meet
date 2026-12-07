export default function ProfileLoading() {
  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background">
      <div className="h-16 border-b border-border bg-background" />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full space-y-6">
          <div className="space-y-2">
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="h-8 w-44 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-72 animate-pulse rounded-lg border border-border bg-background" />
          <div className="h-64 animate-pulse rounded-lg border border-border bg-background" />
        </div>
      </main>
    </div>
  )
}
