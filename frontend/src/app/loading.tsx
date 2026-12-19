export default function Loading() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto" role="status" aria-label="Loading page">
      {/* Stat cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-5 rounded-card bg-surface border border-line space-y-3">
            <div className="h-3 w-24 rounded bg-well" />
            <div className="h-7 w-16 rounded bg-well" />
          </div>
        ))}
      </div>

      {/* Main split skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-64 rounded-card bg-surface border border-line p-5">
          <div className="h-3 w-36 rounded bg-well" />
        </div>
        <div className="h-64 rounded-card bg-surface border border-line p-5 space-y-4">
          <div className="h-3 w-28 rounded bg-well" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-4 w-full rounded bg-well" />
          ))}
        </div>
      </div>

      {/* Table skeleton */}
      <div className="rounded-card bg-surface border border-line p-5 space-y-3">
        <div className="h-3 w-32 rounded bg-well" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-8 w-full rounded bg-well" />
        ))}
      </div>
    </div>
  );
}
