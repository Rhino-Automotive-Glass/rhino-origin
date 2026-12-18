// Origin Sheet types - prepared for Supabase integration

export interface OriginSheetMetadata {
  creadoPor: string;
  fechaGuardado: string;
  fechaFormateada: string;
  verificadoPor: string | null;
}

export interface InformacionOrigen {
  rhinoCode: string | null;
  descripcion: string | null;
  claveExterna: string | null;
}

export interface PreparacionData {
  espesores: string[];
  espesorCustom: string | null;
  tolerancia: string | null;
  origen: string | null;
  origenCustom: string | null;
}

export interface DisenoArchivo {
  id: string;
  nombre: string;
  tipo: string;
  tamaño: number;
  url: string;
}

export interface DisenoData {
  archivos: DisenoArchivo[] | null;
}

export interface CorteData {
  ejeX: string | null;
  ejeY: string | null;
  area: string | null;
}

export interface BarrenoItem {
  numero: number;
  posicionX: string | null;
  posicionY: string | null;
  diametro: string | null;
}

export interface BarrenosData {
  aplica: boolean | null;
  cantidad: number | null;
  barrenos: BarrenoItem[];
}

export interface TempladoData {
  tipoMolde: string | null;
  tipoProceso: string | null;
  radioCilindro: string | null;
}

export interface PulidoData {
  metrosLineales: string | null;
  tipoPulido: string | null;
}

export interface SerigrafiaData {
  aplica: boolean | null;
  color: string | null;
  defroster: {
    aplica: boolean | null;
    area: string | null;
  };
}

export interface MarcaData {
  marca: string | null;
  colorMarca: string | null;
  numeroMain: string | null;
  coordenadasMain: string | null;
}

export interface ObservacionesData {
  notas: string | null;
}

export interface OriginSheet {
  id: string;
  metadata: OriginSheetMetadata;
  InformacionOrigen: InformacionOrigen;
  Preparacion: PreparacionData;
  Diseno: DisenoData;
  Corte: CorteData;
  Barrenos: BarrenosData;
  Templado: TempladoData;
  Pulido: PulidoData;
  Serigrafia: SerigrafiaData;
  Marca: MarcaData;
  Observaciones: ObservacionesData;
}

// Supabase row, including the revision used for conditional writes.
export interface OriginSheetRow {
  id: string;
  revision: string;
  user_id: string | null; // null once the creator's account is deleted
  rhino_code: string | null;
  descripcion: string | null;
  clave_externa: string | null;
  data: unknown; // Older JSON may omit entire sections or use different field types.
  created_at: string;
  updated_at: string;
}
