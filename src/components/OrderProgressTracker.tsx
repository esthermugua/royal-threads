import { Check, XCircle } from 'lucide-react';
import {
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from '../types/store';

interface OrderProgressTrackerProps {
  status: OrderStatus;
  compact?: boolean;
}

export function OrderProgressTracker({ status, compact = false }: OrderProgressTrackerProps) {
  if (status === 'cancelled') {
    return (
      <div className="flex items-center gap-3 border border-red-200 bg-red-50 px-4 py-3 text-red-700">
        <XCircle className="h-4 w-4 shrink-0" />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em]">Order Cancelled</p>
          <p className="mt-0.5 text-xs text-red-600">
            This order has been cancelled. Contact our boutique concierge if you need assistance.
          </p>
        </div>
      </div>
    );
  }

  const activeIndex = Math.max(0, ORDER_PROGRESS_STEPS.indexOf(status));

  return (
    <div className="w-full">
      <div className={`grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'}`}>
        {ORDER_PROGRESS_STEPS.map((step, index) => {
          const isCompleted = index < activeIndex;
          const isCurrent = index === activeIndex;
          return (
            <div key={step} className="relative flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center border text-[10px] font-semibold transition-colors ${
                    isCompleted
                      ? 'border-[#D8B66D] bg-[#D8B66D] text-[#080808]'
                      : isCurrent
                      ? 'border-[#101010] bg-[#101010] text-[#D8B66D]'
                      : 'border-black/15 bg-white text-[#777777]'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </div>
                <div
                  className={`hidden h-px flex-1 lg:block ${
                    index === ORDER_PROGRESS_STEPS.length - 1
                      ? 'bg-transparent'
                      : isCompleted
                      ? 'bg-[#D8B66D]'
                      : 'bg-black/10'
                  }`}
                />
              </div>
              <p
                className={`text-[10px] uppercase tracking-[0.14em] leading-snug ${
                  isCurrent
                    ? 'font-semibold text-[#101010]'
                    : isCompleted
                    ? 'font-medium text-[#101010]/80'
                    : 'text-[#777777]'
                }`}
              >
                {ORDER_STATUS_LABELS[step]}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
