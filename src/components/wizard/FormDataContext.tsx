"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useSyncExternalStore, ReactNode } from "react";
import type { FileType, PersistedFile, UploadingFile } from "@/types/upload";
import type { OriginSheet } from "@/types/originSheet";
import { discardFiles } from "@/lib/upload/discard";

// Preparacion Step Data
type EspesorOption = "4" | "5" | "6" | "otro";
type OrigenOption = "original" | "plantilla" | "unidad" | "plano" | "otro";

interface PreparacionData {
  espesores: EspesorOption[];
  espesorCustom: string;
  tolerancia: string;
  origen: OrigenOption | "";
  origenCustom: string;
}

// Diseno Step Data: files saved with the sheet, and uploads in progress
interface DisenoData {
  persistedFiles: PersistedFile[];
  uploadingFiles: UploadingFile[];
}

// Corte Step Data
interface CorteData {
  ejeX: string;
  ejeY: string;
  area: string;
}

// Barrenos Step Data
interface Barreno {
  x: string;
  y: string;
  diametro: string;
}
interface BarrenosData {
  aplica: boolean;
  cantidadBarrenos: number;
  barrenos: Barreno[];
}

// Pulido Step Data
type TipoPulidoOption = "2" | "4" | "Mixto";

interface PulidoData {
  metrosLineales: string;
  tipoPulido: TipoPulidoOption | "";
}

// Templado Step Data
type TipoMoldeOption = "Plano" | "Cilíndrico" | "Esférico" | "Cónico" | "";
type TipoProcesoOption = "Maquila" | "Fábrica" | "";

interface TempladoData {
  tipoMolde: TipoMoldeOption;
  tipoProceso: TipoProcesoOption;
  radioCilindro: string;
}

// Serigrafia Step Data
interface SerigrafiaData {
  aplica: boolean;
  color: "negro" | "otro" | "";
  defroster_aplica: boolean;
  defroster_area: string;
}

// Marca Step Data
interface MarcaData {
  marca: string;
  colorMarca: string;
  numeroMain: string;
  coordenadasMain: string;
}

// Observaciones Step Data
interface ObservacionesData {
  notas: string;
}

// Origin Sheet Info (Header)
interface OriginSheetInfo {
  rhinoCode: string;
  descripcion: string;
  claveExterna: string;
}

// All Form Data
interface FormData {
  originSheetInfo: OriginSheetInfo;
  preparacion: PreparacionData;
  diseno: DisenoData;
  corte: CorteData;
  barrenos: BarrenosData;
  templado: TempladoData;
  pulido: PulidoData;
  serigrafia: SerigrafiaData;
  marca: MarcaData;
  observaciones: ObservacionesData;
}

interface FormDataContextType {
  formData: FormData;
  updateOriginSheetInfo: (data: Partial<OriginSheetInfo>) => void;
  updatePreparacion: (data: Partial<PreparacionData>) => void;
  addPersistedFile: (file: PersistedFile) => void;
  removePersistedFile: (id: string) => void;
  addUploadingFile: (file: UploadingFile) => void;
  updateUploadingFile: (id: string, updates: Partial<UploadingFile>) => void;
  removeUploadingFile: (id: string) => void;
  updateCorte: (data: Partial<CorteData>) => void;
  updateBarrenos: (data: Partial<BarrenosData>) => void;
  updateTemplado: (data: Partial<TempladoData>) => void;
  updatePulido: (data: Partial<PulidoData>) => void;
  updateSerigrafia: (data: Partial<SerigrafiaData>) => void;
  updateMarca: (data: Partial<MarcaData>) => void;
  updateObservaciones: (data: Partial<ObservacionesData>) => void;
  resetForm: () => void;
}

const DRAFT_STORAGE_KEY = "rhino-origin-wizard-draft";
const STEP_STORAGE_KEY = "rhino-origin-wizard-step";
const HEADER_STORAGE_KEY = "rhino-origin-sheet-info";
export const EDITING_SHEET_KEY = "rhino-origin-editing-sheet";
export const EDITING_ID_KEY = "rhino-origin-editing-id";
/** metadata of the sheet being edited: its creator and creation date stay. */
export const EDITING_META_KEY = "rhino-origin-editing-meta";

const EDITING_CHANGE_EVENT = "rhino-origin-editing-change";

export function clearWizardDraft() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem(STEP_STORAGE_KEY);
    localStorage.removeItem(HEADER_STORAGE_KEY);
    localStorage.removeItem(EDITING_SHEET_KEY);
    localStorage.removeItem(EDITING_ID_KEY);
    localStorage.removeItem(EDITING_META_KEY);
    window.dispatchEvent(new Event(EDITING_CHANGE_EVENT));
  }
}

/** Ids of the files in the saved draft (uploaded, not yet in a sheet). */
export function draftFileIds(): string[] {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || "null");
    const files: unknown = draft?.diseno?.persistedFiles;
    return Array.isArray(files)
      ? files.map((f) => f?.id).filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Clears a pending edit before a new sheet is started, so the new sheet is
 * not saved over the one that was being edited. A draft of a new sheet is
 * kept. Files uploaded during the dropped edit are deleted; the sheet's own
 * files stay (the delete route keeps files a saved sheet links to).
 */
export function startNewSheet() {
  if (typeof window !== "undefined" && localStorage.getItem(EDITING_ID_KEY)) {
    discardFiles(draftFileIds());
    clearWizardDraft();
  }
}

function subscribeEditing(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EDITING_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EDITING_CHANGE_EVENT, onChange);
  };
}

/** Id of the saved sheet the wizard is editing, or null for a new sheet. */
export function useEditingSheetId(): string | null {
  return useSyncExternalStore(
    subscribeEditing,
    () => localStorage.getItem(EDITING_ID_KEY),
    () => null
  );
}

// Maps a saved OriginSheet back into the shape FormDataContext expects. The
// sheet comes from JSON (older sheets may lack sections), so every field is
// optional and the option fields are narrowed back to the form's unions.
function mapOriginSheetToFormData(sheet: Partial<OriginSheet>): FormData {
  return {
    originSheetInfo: {
      rhinoCode: sheet.InformacionOrigen?.rhinoCode || "",
      descripcion: sheet.InformacionOrigen?.descripcion || "",
      claveExterna: sheet.InformacionOrigen?.claveExterna || "",
    },
    preparacion: {
      espesores: (sheet.Preparacion?.espesores || []) as EspesorOption[],
      espesorCustom: sheet.Preparacion?.espesorCustom || "",
      tolerancia: sheet.Preparacion?.tolerancia || "",
      origen: (sheet.Preparacion?.origen || "") as OrigenOption | "",
      origenCustom: sheet.Preparacion?.origenCustom || "",
    },
    corte: {
      ejeX: sheet.Corte?.ejeX || "",
      ejeY: sheet.Corte?.ejeY || "",
      area: sheet.Corte?.area || "",
    },
    barrenos: {
      aplica: sheet.Barrenos?.aplica ?? false,
      cantidadBarrenos: sheet.Barrenos?.cantidad ?? 0,
      barrenos: (sheet.Barrenos?.barrenos || []).map((b) => ({
        x: b.posicionX || "",
        y: b.posicionY || "",
        diametro: b.diametro || "",
      })),
    },
    templado: {
      tipoMolde: (sheet.Templado?.tipoMolde || "") as TipoMoldeOption,
      tipoProceso: (sheet.Templado?.tipoProceso || "") as TipoProcesoOption,
      radioCilindro: sheet.Templado?.radioCilindro || "",
    },
    pulido: {
      metrosLineales: sheet.Pulido?.metrosLineales || "",
      tipoPulido: (sheet.Pulido?.tipoPulido || "") as TipoPulidoOption | "",
    },
    serigrafia: {
      aplica: sheet.Serigrafia?.aplica ?? false,
      color: (sheet.Serigrafia?.color || "") as SerigrafiaData["color"],
      defroster_aplica: sheet.Serigrafia?.defroster?.aplica ?? false,
      defroster_area: sheet.Serigrafia?.defroster?.area || "",
    },
    marca: {
      marca: sheet.Marca?.marca || "",
      colorMarca: sheet.Marca?.colorMarca || "Negro",
      numeroMain: sheet.Marca?.numeroMain || "",
      coordenadasMain: sheet.Marca?.coordenadasMain || "",
    },
    observaciones: {
      notas: sheet.Observaciones?.notas || "",
    },
    // The sheet's own files. Without this, editing a sheet replaced its files
    // with whatever the design step loaded.
    diseno: {
      persistedFiles: (sheet.Diseno?.archivos || []).map(
        (a): PersistedFile => ({
          id: a.id,
          blob_url: a.url || "",
          blob_pathname: "",
          filename: a.nombre || "",
          file_size: a["tamaño"] ?? 0,
          content_type: "",
          file_type: a.tipo as FileType,
          created_at: "",
        })
      ),
      uploadingFiles: [],
    },
  };
}

const initialFormData: FormData = {
  originSheetInfo: {
    rhinoCode: "",
    descripcion: "",
    claveExterna: "",
  },
  preparacion: {
    espesores: [],
    espesorCustom: "",
    tolerancia: "",
    origen: "",
    origenCustom: "",
  },
  diseno: {
    persistedFiles: [],
    uploadingFiles: [],
  },
  corte: {
    ejeX: "",
    ejeY: "",
    area: "",
  },
  barrenos: {
    aplica: false,
    cantidadBarrenos: 0,
    barrenos: [],
  },
  templado: {
    tipoMolde: "",
    tipoProceso: "",
    radioCilindro: "",
  },
  pulido: {
    metrosLineales: "",
    tipoPulido: "",
  },
  serigrafia: {
    aplica: false,
    color: "",
    defroster_aplica: false,
    defroster_area: "",
  },
  marca: {
    marca: "",
    colorMarca: "Negro", // Default value
    numeroMain: "",
    coordenadasMain: "",
  },
  observaciones: {
    notas: "",
  },
};

const FormDataContext = createContext<FormDataContextType>({
  formData: initialFormData,
  updateOriginSheetInfo: () => {},
  updatePreparacion: () => {},
  addPersistedFile: () => {},
  removePersistedFile: () => {},
  addUploadingFile: () => {},
  updateUploadingFile: () => {},
  removeUploadingFile: () => {},
  updateCorte: () => {},
  updateBarrenos: () => {},
  updateTemplado: () => {},
  updatePulido: () => {},
  updateSerigrafia: () => {},
  updateMarca: () => {},
  updateObservaciones: () => {},
  resetForm: () => {},
});

export function FormDataProvider({ children }: { children: ReactNode }) {
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [initialized, setInitialized] = useState(false);

  // Restore from localStorage on mount: editing sheet takes priority over draft.
  // This has to run after hydration (the server has no localStorage), and the
  // restored data then becomes ordinary editable state, so it is set here
  // rather than read through useSyncExternalStore.
  useEffect(() => {
    try {
      const editing = localStorage.getItem(EDITING_SHEET_KEY);
      if (editing) {
        const sheet = JSON.parse(editing);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-time restore, see above
        setFormData((prev) => ({ ...prev, ...mapOriginSheetToFormData(sheet) }));
        localStorage.removeItem(EDITING_SHEET_KEY);
      } else {
        const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (saved) {
          const draft = JSON.parse(saved);
          setFormData((prev) => ({
            ...prev,
            ...draft,
            diseno: {
              ...prev.diseno,
              persistedFiles: draft.diseno?.persistedFiles ?? prev.diseno.persistedFiles,
            },
          }));
        }
      }
    } catch {}
    setInitialized(true);
  }, []);

  // Persist draft to localStorage whenever form data changes
  useEffect(() => {
    if (!initialized) return;
    // The header (originSheetInfo) has its own storage key; uploads in
    // progress cannot be restored.
    const draft = {
      ...formData,
      originSheetInfo: undefined,
      diseno: { persistedFiles: formData.diseno.persistedFiles },
    };
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  }, [formData, initialized]);

  const updateOriginSheetInfo = useCallback((data: Partial<OriginSheetInfo>) => {
    setFormData((prev) => ({
      ...prev,
      originSheetInfo: {
        ...prev.originSheetInfo,
        ...data,
      },
    }));
  }, []);

  const updatePreparacion = useCallback((data: Partial<PreparacionData>) => {
    setFormData((prev) => ({
      ...prev,
      preparacion: {
        ...prev.preparacion,
        ...data,
      },
    }));
  }, []);

  const addPersistedFile = useCallback((file: PersistedFile) => {
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        persistedFiles: [...prev.diseno.persistedFiles, file],
      },
    }));
  }, []);

  const removePersistedFile = useCallback((id: string) => {
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        persistedFiles: prev.diseno.persistedFiles.filter((f) => f.id !== id),
      },
    }));
  }, []);

  const addUploadingFile = useCallback((file: UploadingFile) => {
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        uploadingFiles: [...prev.diseno.uploadingFiles, file],
      },
    }));
  }, []);

  const updateUploadingFile = useCallback((id: string, updates: Partial<UploadingFile>) => {
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        uploadingFiles: prev.diseno.uploadingFiles.map((f) =>
          f.id === id ? { ...f, ...updates } : f
        ),
      },
    }));
  }, []);

  const removeUploadingFile = useCallback((id: string) => {
    setFormData((prev) => {
      const fileToRemove = prev.diseno.uploadingFiles.find((f) => f.id === id);
      if (fileToRemove?.preview) {
        URL.revokeObjectURL(fileToRemove.preview);
      }
      return {
        ...prev,
        diseno: {
          ...prev.diseno,
          uploadingFiles: prev.diseno.uploadingFiles.filter((f) => f.id !== id),
        },
      };
    });
  }, []);

  const updatePulido = useCallback((data: Partial<PulidoData>) => {
    setFormData((prev) => ({
      ...prev,
      pulido: {
        ...prev.pulido,
        ...data,
      },
    }));
  }, []);

  const updateCorte = useCallback((data: Partial<CorteData>) => {
    setFormData((prev) => ({
      ...prev,
      corte: {
        ...prev.corte,
        ...data,
      },
    }));
  }, []);

  const updateBarrenos = useCallback((data: Partial<BarrenosData>) => {
    setFormData((prev) => ({
      ...prev,
      barrenos: {
        ...prev.barrenos,
        ...data,
      },
    }));
  }, []);

  const updateTemplado = useCallback((data: Partial<TempladoData>) => {
    setFormData((prev) => ({
      ...prev,
      templado: {
        ...prev.templado,
        ...data,
      },
    }));
  }, []);

  const updateSerigrafia = useCallback((data: Partial<SerigrafiaData>) => {
    setFormData((prev) => ({
      ...prev,
      serigrafia: {
        ...prev.serigrafia,
        ...data,
      },
    }));
  }, []);

  const updateMarca = useCallback((data: Partial<MarcaData>) => {
    setFormData((prev) => ({
      ...prev,
      marca: {
        ...prev.marca,
        ...data,
      },
    }));
  }, []);

  const updateObservaciones = useCallback((data: Partial<ObservacionesData>) => {
    setFormData((prev) => ({
      ...prev,
      observaciones: {
        ...prev.observaciones,
        ...data,
      },
    }));
  }, []);

  const resetForm = useCallback(() => {
    setFormData(initialFormData);
  }, []);

  return (
    <FormDataContext.Provider
      value={{
        formData,
        updateOriginSheetInfo,
        updatePreparacion,
        addPersistedFile,
        removePersistedFile,
        addUploadingFile,
        updateUploadingFile,
        removeUploadingFile,
        updateCorte,
        updateBarrenos,
        updateTemplado,
        updatePulido,
        updateSerigrafia,
        updateMarca,
        updateObservaciones,
        resetForm,
      }}
    >
      {children}
    </FormDataContext.Provider>
  );
}

export function useFormData() {
  return useContext(FormDataContext);
}
