import { cn } from '@/lib/cn';

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PENDING_CONFIRMATION: 'bg-amber-100 text-amber-800 border-amber-200',
    CONFIRMED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    REJECTED: 'bg-red-100 text-red-700 border-red-200',
    CANCELLED: 'bg-gray-100 text-gray-600 border-gray-200',
    COMPLETED: 'bg-green-100 text-green-800 border-green-200',
    VERIFIED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
    DEMO: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  };
  const labels: Record<string, string> = {
    PENDING_CONFIRMATION: 'Pending Confirmation',
    CONFIRMED: 'Confirmed',
    COMPLETED: 'Completed',
  };
  return (
    <span className={cn(
      'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
      styles[status] ?? 'bg-gray-100 text-gray-600 border-gray-200'
    )}>
      {labels[status] ?? status}
    </span>
  );
}

export function VegDot({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn(
        'inline-flex h-4 w-4 items-center justify-center rounded-sm border-2',
        isVeg ? 'border-green-600' : 'border-red-600'
      )}
    >
      <span className={cn('h-2 w-2 rounded-full', isVeg ? 'bg-green-600' : 'bg-red-600')} />
    </span>
  );
}

export function EmptyState({ icon, title, subtitle }: {
  icon: React.ReactNode; title: string; subtitle?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-14 text-center">
      <div className="text-stone-400">{icon}</div>
      <p className="font-semibold text-stone-700">{title}</p>
      {subtitle && <p className="max-w-sm text-sm text-stone-500">{subtitle}</p>}
    </div>
  );
}
