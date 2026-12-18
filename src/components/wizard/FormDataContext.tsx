"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import type { FileType, PersistedFile, UploadingFile } from "@/types/upload";
import type { OriginSheet } from "@/types/originSheet";
import { clearDraft, startDraft, type Draft, type EditTarget } from "./drafts";
import { useWizard } from "./WizardContext";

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
export interface WizardData {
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
  formData: WizardData;
  userId: string;
  edit: EditTarget | null;
  lastSaved: Date | null;
  storageFailed: boolean;
  interrupted: string[];
  dismissInterrupted: () => void;
  finishDraft: () => void;
  updateOriginSheetInfo: (data: Partial<OriginSheetInfo>) => void;
  updatePreparacion: (data: Partial<PreparacionData>) => void;
  completeUpload: (id: string, file: PersistedFile) => void;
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

export function startEditing(userId: string, sheet: OriginSheet & { revision: string }) {
  const form = mapOriginSheetToFormData(sheet);
  startDraft(userId, {
    edit: {
      id: sheet.id,
      revision: sheet.revision,
      metadata: sheet.metadata,
      fileIds: form.diseno.persistedFiles.map((file) => file.id),
    },
    form,
    step: 0,
    interrupted: [],
    savedAt: Date.now(),
  });
}

// Maps a saved OriginSheet back into the shape FormDataContext expects. The
// sheet comes from JSON (older sheets may lack sections), so every field is
// optional and the option fields are narrowed back to the form's unions.
function mapOriginSheetToFormData(sheet: Partial<OriginSheet>): WizardData {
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

const initialFormData: WizardData = {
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

const FormDataContext = createContext<FormDataContextType | undefined>(undefined);

interface FormDataProviderProps {
  userId: string;
  draftKey: string;
  draft: Draft | null;
  children: ReactNode;
}

export function FormDataProvider({ userId, draftKey, draft, children }: FormDataProviderProps) {
  const { currentStep } = useWizard();
  const [formData, setFormData] = useState(draft?.form ?? initialFormData);
  const [edit, setEdit] = useState(draft?.edit ?? null);
  const [interrupted, setInterrupted] = useState(draft?.interrupted ?? []);
  const [lastSaved, setLastSaved] = useState<Date | null>(() => draft ? new Date(draft.savedAt) : null);
  const [storageFailed, setStorageFailed] = useState(false);
  const finished = useRef(false);
  const [uploads] = useState(() => new Map<string, UploadingFile>());

  const cancelUploads = useCallback(() => {
    for (const file of uploads.values()) {
      file.controller.abort();
      if (file.preview) URL.revokeObjectURL(file.preview);
    }
    uploads.clear();
  }, [uploads]);
  useEffect(() => cancelUploads, [cancelUploads]);

  const finishDraft = useCallback(() => {
    finished.current = true;
    clearDraft(userId, draftKey);
  }, [userId, draftKey]);

  // Header, step and target travel with the same snapshot. File objects
  // cannot survive reload, so require a decision about any unfinished files.
  useEffect(() => {
    if (finished.current || (formData === initialFormData && currentStep === 0)) return;
    const savedAt = Date.now();
    const snapshot: Draft = {
      form: { ...formData, diseno: { ...formData.diseno, uploadingFiles: [] } },
      step: currentStep,
      edit,
      interrupted: [...interrupted, ...formData.diseno.uploadingFiles.map((item) => item.file.name)],
      savedAt,
    };
    try {
      localStorage.setItem(draftKey, JSON.stringify(snapshot));
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- report browser storage failure
      setStorageFailed(true);
      return;
    }
    setStorageFailed(false);
    setLastSaved(new Date(savedAt));
  }, [formData, currentStep, edit, draftKey, interrupted]);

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

  const completeUpload = useCallback((id: string, file: PersistedFile) => {
    const pending = uploads.get(id);
    if (!pending) return;
    if (pending.preview) URL.revokeObjectURL(pending.preview);
    uploads.delete(id);
    setInterrupted((names) => {
      const index = names.indexOf(pending.file.name);
      return index < 0 ? names : names.filter((_, i) => i !== index);
    });
    setFormData((prev) => ({
      ...prev,
      diseno: {
        uploadingFiles: prev.diseno.uploadingFiles.filter((item) => item.id !== id),
        persistedFiles: [...prev.diseno.persistedFiles, file],
      },
    }));
  }, [uploads]);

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
    uploads.set(file.id, file);
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        uploadingFiles: [...prev.diseno.uploadingFiles, file],
      },
    }));
  }, [uploads]);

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
    const file = uploads.get(id);
    file?.controller.abort();
    if (file?.preview) URL.revokeObjectURL(file.preview);
    uploads.delete(id);
    setFormData((prev) => ({
      ...prev,
      diseno: {
        ...prev.diseno,
        uploadingFiles: prev.diseno.uploadingFiles.filter((item) => item.id !== id),
      },
    }));
  }, [uploads]);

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
    cancelUploads();
    localStorage.removeItem(draftKey);
    setFormData(initialFormData);
    setEdit(null);
    setInterrupted([]);
    setLastSaved(null);
    setStorageFailed(false);
  }, [cancelUploads, draftKey]);

  return (
    <FormDataContext.Provider
      value={{
        formData,
        updateOriginSheetInfo,
        updatePreparacion,
        userId,
        edit,
        lastSaved,
        storageFailed,
        interrupted,
        dismissInterrupted: () => setInterrupted([]),
        finishDraft,
        completeUpload,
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
  const context = useContext(FormDataContext);
  if (!context) throw new Error("useFormData requires FormDataProvider");
  return context;
}
