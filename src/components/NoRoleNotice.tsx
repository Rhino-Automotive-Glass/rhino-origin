'use client';

import AppHeader from '@/components/AppHeader';

// Shown to signed-in users without a role (RoleContext noRole): self-signed-up
// accounts and accounts whose access was removed in Rhino Access. The database
// already gives them no sheets (origin_sheets SELECT needs hierarchy >= 10).
export default function NoRoleNotice() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300">
      <AppHeader />
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-12 text-center">
          <svg className="w-16 h-16 text-amber-400 dark:text-amber-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            Sin rol asignado
          </h2>
          <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            Tu cuenta todavía no tiene un rol. Pide a un administrador que te
            asigne uno en Rhino Access. Hasta entonces no puedes ver ni crear
            hojas de origen.
          </p>
        </div>
      </main>
    </div>
  );
}
