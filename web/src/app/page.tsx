import { apiFetch } from '@/lib/api-client';
import { env } from '@/lib/env';

// Trang gọi api mỗi lần request, không cache — nếu để Next prerender lúc build
// thì `npm run build` sẽ fail khi api chưa chạy.
export const dynamic = 'force-dynamic';

interface Liveness {
  status: string;
  environment: string;
  uptimeSeconds: number;
}

async function checkApi(): Promise<Liveness | null> {
  try {
    return await apiFetch<Liveness>('/health', { cache: 'no-store' });
  } catch {
    return null;
  }
}

export default async function Home() {
  const health = await checkApi();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">WeGo — Web</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Sửa file <code className="font-mono text-[0.9em]">src/app/page.tsx</code> để bắt đầu.
        </p>
      </div>

      <section className="rounded-lg border border-black/10 p-5 dark:border-white/15">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Kết nối API</h2>
        <p className="mt-3 flex items-center gap-2 text-lg">
          <span
            aria-hidden
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              health ? 'bg-green-500' : 'bg-red-500'
            }`}
          />
          {health ? 'Đã kết nối' : 'Không kết nối được'}
        </p>
        <dl className="mt-4 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
          <div className="flex gap-2">
            <dt>API URL:</dt>
            <dd className="font-mono">{env.apiUrl}</dd>
          </div>
          {health && (
            <>
              <div className="flex gap-2">
                <dt>Environment:</dt>
                <dd className="font-mono">{health.environment}</dd>
              </div>
              <div className="flex gap-2">
                <dt>Uptime:</dt>
                <dd className="font-mono">{health.uptimeSeconds}s</dd>
              </div>
            </>
          )}
        </dl>
        {!health && (
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
            Chạy <code className="font-mono">npm run dev:api</code> ở root, rồi tải lại trang.
          </p>
        )}
      </section>
    </main>
  );
}
