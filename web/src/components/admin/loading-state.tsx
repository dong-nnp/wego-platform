type LoadingVariant = 'table' | 'cards' | 'detail' | 'chart' | 'statistics';

function Block({ className = '' }: { className?: string }) {
  return <div className={`rounded-md bg-slate-200/80 ${className}`} />;
}

function Cards() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4" key={index}>
          <div className="flex justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-3">
              <Block className="h-3 w-3/4" />
              <Block className="h-8 w-16" />
            </div>
            <Block className="size-9 shrink-0" />
          </div>
          <Block className="mt-3 h-3 w-5/6" />
        </div>
      ))}
    </div>
  );
}

function Rows() {
  return (
    <div className="min-w-0 space-y-5 p-4 md:p-5">
      <div className="flex gap-5 border-b border-slate-100 pb-4">
        <Block className="h-3 w-2/5" />
        <Block className="h-3 w-1/4" />
        <Block className="ml-auto h-3 w-1/6" />
      </div>
      {Array.from({ length: 5 }, (_, index) => (
        <div className="flex items-center gap-4" key={index}>
          <Block className="size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Block className={`h-3 ${index % 2 === 0 ? 'w-3/4' : 'w-1/2'}`} />
            <Block className="h-2.5 w-2/5" />
          </div>
          <Block className="h-6 w-16 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function Chart() {
  return (
    <div className="flex min-h-80 flex-col justify-between gap-6 p-5">
      <div className="space-y-2">
        <Block className="h-4 w-2/5" />
        <Block className="h-3 w-3/5" />
      </div>
      <div className="flex h-44 items-end gap-3 border-b border-slate-200 pb-1">
        {['h-2/5', 'h-3/5', 'h-1/2', 'h-4/5', 'h-3/5', 'h-full', 'h-4/5'].map((height, index) => (
          <Block key={index} className={`min-w-0 flex-1 ${height}`} />
        ))}
      </div>
      <Block className="h-3 w-1/3" />
    </div>
  );
}

export function LoadingState({
  label = 'Đang tải dữ liệu…',
  variant = 'table',
}: {
  label?: string;
  variant?: LoadingVariant;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="min-w-0 space-y-5 motion-safe:animate-pulse">
        {variant === 'table' && <Rows />}
        {variant === 'cards' && <Cards />}
        {variant === 'chart' && <Chart />}
        {variant === 'detail' && (
          <>
            <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5">
              <div className="flex items-center gap-4">
                <Block className="size-16 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-3">
                  <Block className="h-5 w-1/2" />
                  <Block className="h-3 w-2/3" />
                </div>
              </div>
              <Block className="h-3 w-3/4" />
            </div>
            <Cards />
            <div className="rounded-xl border border-slate-200/80 bg-white">
              <Rows />
            </div>
          </>
        )}
        {variant === 'statistics' && (
          <>
            <Cards />
            <div className="grid gap-5 xl:grid-cols-2">
              {[0, 1].map((index) => (
                <div key={index} className="min-w-0 rounded-xl border border-slate-200/80 bg-white">
                  <Chart />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white">
              <Rows />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
