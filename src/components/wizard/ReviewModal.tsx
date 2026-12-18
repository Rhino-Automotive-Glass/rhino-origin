"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/app/lib/supabase/client";
import { useFormData } from "./FormDataContext";
import { SheetSummary } from "./SheetSummary";
import type { OriginSheet } from "@/types/originSheet";
import { useIsClient } from "@/lib/hooks/useIsClient";
import { discardFiles, sheetFileIds } from "@/lib/upload/discard";

interface ReviewModalProps {
  originSheet: OriginSheet;
  onClose: () => void;
}

export function ReviewModal({ originSheet, onClose }: ReviewModalProps) {
  const isClient = useIsClient();
  const { edit, userId, finishDraft } = useFormData();
  const saveLocked = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleGuardar = async () => {
    if (saveLocked.current) return;
    saveLocked.current = true;
    setIsSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { id, InformacionOrigen, ...sheetData } = originSheet;
      if (!user || user.id !== userId) {
        throw new Error("La sesión cambió. Vuelve a iniciar sesión antes de guardar.");
      }

      if (edit) {
        const { data: updated, error: updateError } = await supabase
          .from("origin_sheets")
          .update({
            rhino_code: InformacionOrigen.rhinoCode,
            descripcion: InformacionOrigen.descripcion,
            clave_externa: InformacionOrigen.claveExterna,
            data: sheetData,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("revision", edit.revision)
          .select("id");

        if (updateError) throw updateError;
        // RLS turns a forbidden update into zero rows, not an error. Stop
        // here so the draft is kept instead of being cleared as if saved.
        if (!updated || updated.length === 0) {
          throw new Error(
            "No se guardó. La hoja cambió, se eliminó o ya no tienes permiso. Conservamos tu borrador. Revisa la versión actual en la lista."
          );
        }

        const kept = new Set(sheetFileIds(sheetData));
        discardFiles(edit.fileIds.filter((fileId) => !kept.has(fileId)));
      } else {
        const { error: insertError } = await supabase
          .from("origin_sheets")
          .insert({
            id,
            user_id: user.id,
            rhino_code: InformacionOrigen.rhinoCode,
            descripcion: InformacionOrigen.descripcion,
            clave_externa: InformacionOrigen.claveExterna,
            data: sheetData,
          });

        if (insertError?.code === "23505") {
          throw new Error("No se pudo guardar porque ya existe una hoja con ese identificador. Revisa la lista en otra pestaña. Conservamos tu borrador.");
        }
        if (insertError) throw insertError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar");
      saveLocked.current = false;
      setIsSaving(false);
      return;
    }

    // Keep saving locked until this review unmounts. The database already
    // accepted the write, even if local storage is blocked.
    try {
      finishDraft();
    } catch (err) {
      console.warn("Could not clear the saved sheet's draft:", err);
    }
    router.push("/hojas-origen");
  };

  if (!isClient) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50" onClick={isSaving ? undefined : onClose} />
      <div className="relative bg-white dark:bg-gray-800 sm:rounded-xl shadow-xl w-full sm:max-w-3xl h-full sm:h-[70vh] overflow-hidden flex flex-col">

        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            Revisión — Hoja de Origen
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Revisa los datos antes de guardar
          </p>
        </div>

        {/* Scrollable summary */}
        <div className="flex-1 overflow-y-auto p-6">
          <SheetSummary originSheet={originSheet} />
        </div>

        {/* Error */}
        {error && (
          <div role="alert" className="mx-6 px-4 py-2 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 font-medium rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 transition-all"
          >
            Editar
          </button>
          <button
            type="button"
            onClick={handleGuardar}
            disabled={isSaving}
            className={`
              px-4 py-2 font-medium rounded-lg transition-all flex items-center gap-2
              ${
                isSaving
                  ? "bg-blue-400 cursor-not-allowed text-white"
                  : "bg-blue-600 text-white hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              }
            `}
          >
            {isSaving ? (
              <>
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Guardando...
              </>
            ) : (
              "Guardar"
            )}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
