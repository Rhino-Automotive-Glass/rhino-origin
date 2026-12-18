"use client";

import { useCallback } from "react";
import { useFormData } from "./wizard/FormDataContext";
import { ProductCodeSearch } from "./ProductCodeSearch";
import { useRole } from "@/contexts/RoleContext";

export function OriginSheetInfoSection() {
  const { formData, updateOriginSheetInfo, lastSaved, storageFailed } = useFormData();
  const originSheetInfo = formData.originSheetInfo;
  const { user } = useRole();

  const handleInputChange = useCallback(
    (field: "rhinoCode" | "descripcion" | "claveExterna") =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        updateOriginSheetInfo({ [field]: e.target.value });
      },
    [updateOriginSheetInfo]
  );

  const handleProductCodeChange = useCallback(
    (code: string, description?: string) => {
      updateOriginSheetInfo({
        rhinoCode: code,
        ...(description !== undefined && { descripcion: description }),
      });
    },
    [updateOriginSheetInfo]
  );

  const formatDateTime = (date: Date) => {
    return date.toLocaleString("es-MX", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <div className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="border border-gray-200 dark:border-gray-600 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">
            Información de Origen
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="codigoRhino"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Código Rhino/NAGS
              </label>
              <ProductCodeSearch
                value={originSheetInfo.rhinoCode}
                onChange={handleProductCodeChange}
              />
            </div>
            <div>
              <label
                htmlFor="descripcion"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Descripción
              </label>
              <input
                type="text"
                id="descripcion"
                name="descripcion"
                value={originSheetInfo.descripcion}
                onChange={handleInputChange("descripcion")}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Descripción de la orden"
              />
            </div>
            <div>
              <label
                htmlFor="claveExterna"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Clave Externa
              </label>
              <input
                type="text"
                id="claveExterna"
                name="claveExterna"
                value={originSheetInfo.claveExterna}
                onChange={handleInputChange("claveExterna")}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Clave externa"
              />
            </div>
          </div>
          {/* Autosave Status */}
          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
            <div className="flex items-center justify-end text-sm text-gray-500 dark:text-gray-400">
              {storageFailed ? (
                <span role="alert" className="text-red-600">
                  No se pudo guardar el borrador en este navegador.
                </span>
              ) : lastSaved ? (
                <div className="flex items-center gap-2">
                  <svg
                    className="w-4 h-4 text-green-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  <span>
                    Guardado automáticamente: {formatDateTime(lastSaved)}
                    {user?.email && ` por ${user.email}`}
                  </span>
                </div>
              ) : (
                <span className="text-gray-400 dark:text-gray-500">
                  Los cambios se guardarán automáticamente
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
