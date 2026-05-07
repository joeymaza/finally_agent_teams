"use client";

import { useEffect } from "react";

type ErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: ErrorProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("FinAlly runtime error:", error);
    }
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0d1117] text-[#d6dde6] p-6">
      <div className="max-w-md text-center space-y-3 border border-[#2a3340] rounded-lg p-6 bg-[#131a23]">
        <div className="text-[#ecad0a] text-2xl font-bold">FinAlly</div>
        <h1 className="text-lg">Live data unavailable</h1>
        <p className="text-sm text-[#8a96a3]">
          The trading workstation hit an unexpected error. The backend may still
          be starting up. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-2 px-4 py-2 rounded bg-[#209dd7] hover:bg-[#1b87b8] text-white text-sm font-medium"
        >
          Retry
        </button>
      </div>
    </main>
  );
}
