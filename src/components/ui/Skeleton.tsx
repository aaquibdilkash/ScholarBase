import type { HTMLAttributes } from "react";

export function Skeleton({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded border border-slate-300/80 bg-slate-300/80 dark:border-slate-600/80 dark:bg-slate-700/80 ${className}`}
      {...props}
    />
  );
}

export function ShieldLoadingSkeleton() {
  return (
    <div className="space-y-6 p-2 sm:p-4" role="status" aria-label="Loading Scholar Shield">
      <div className="space-y-3"><Skeleton className="h-8 w-56 sm:h-9 sm:w-64" /><Skeleton className="h-4 w-full max-w-2xl" /></div>
      <div className="flex gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"><Skeleton className="h-9 w-24 rounded-xl" /><Skeleton className="h-9 w-24 rounded-xl" /></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="sb-card space-y-4 p-5 sm:p-6"><Skeleton className="h-5 w-40" /><Skeleton className="h-40 w-full rounded-xl" /><div className="flex justify-end gap-3"><Skeleton className="h-10 w-24 rounded-xl" /><Skeleton className="h-10 w-32 rounded-xl" /></div></div>
        <div className="sb-card hidden space-y-4 p-5 lg:block"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-24 w-full rounded-xl" /></div>
      </div>
    </div>
  );
}

export function ConversationLoadingSkeleton() {
  return (
    <div role="status" aria-label="Loading conversation">
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="space-y-4 px-4 pt-5 sm:px-6">
        <Skeleton className="h-12 w-3/5 rounded-2xl" />
        <Skeleton className="ml-auto h-16 w-3/4 rounded-2xl" />
        <Skeleton className="h-10 w-2/5 rounded-2xl" />
      </div>
    </div>
  );
}

export function EditorLoadingSkeleton() {
  return <div className="space-y-4" role="status" aria-label="Loading editor"><Skeleton className="h-10 w-full rounded-xl" /><Skeleton className="h-56 w-full rounded-xl" /></div>;
}

export function LoginLoadingSkeleton() {
  return <div className="mx-auto w-full max-w-md space-y-4 p-6" role="status" aria-label="Loading sign in"><Skeleton className="mx-auto h-8 w-40" /><Skeleton className="h-11 w-full rounded-xl" /><Skeleton className="h-11 w-full rounded-xl" /><Skeleton className="h-11 w-full rounded-xl" /></div>;
}
