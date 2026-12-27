import React from 'react';
import { Link } from 'react-router-dom';

export function NotFoundPage(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 text-center">
      <h1 className="text-4xl font-bold tracking-tight text-ink">404</h1>
      <p className="mt-2 text-base text-slate">The page you are looking for does not exist.</p>
      <div className="mt-6">
        <Link
          to="/dashboard"
          className="rounded-btn bg-blue px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-hover focus-visible:outline-2 focus-visible:outline-blue"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
