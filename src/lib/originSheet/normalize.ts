import type { OriginSheet } from "@/types/originSheet";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

// Some older dimensions are JSON numbers, including zero.
function measurement(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : text(value);
}

function integer(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function flag(value: unknown) {
  return typeof value === "boolean" ? value : null;
}

// Only for display and initializing the editor. Verification must use the original JSON.
export function normalizeSheetData(value: unknown): Omit<OriginSheet, "id" | "InformacionOrigen"> {
  const data = object(value);
  const metadata = object(data.metadata);
  const prep = object(data.Preparacion);
  const files = object(data.Diseno).archivos;
  const corte = object(data.Corte);
  const pulido = object(data.Pulido);
  const holes = object(data.Barrenos);
  const marca = object(data.Marca);
  const print = object(data.Serigrafia);
  const defroster = object(print.defroster);
  const templado = object(data.Templado);

  return {
    metadata: {
      creadoPor: text(metadata.creadoPor) ?? "",
      fechaGuardado: text(metadata.fechaGuardado) ?? "",
      fechaFormateada: text(metadata.fechaFormateada) ?? "",
      verificadoPor: text(metadata.verificadoPor),
    },
    Preparacion: {
      espesores: Array.isArray(prep.espesores)
        ? prep.espesores.map(measurement).filter((v): v is string => !!v)
        : [],
      espesorCustom: measurement(prep.espesorCustom),
      tolerancia: measurement(prep.tolerancia),
      origen: text(prep.origen),
      origenCustom: text(prep.origenCustom),
    },
    Diseno: {
      archivos: Array.isArray(files) ? files.map(object).flatMap((file) => {
        const id = text(file.id);
        if (!id) return [];
        return [{
          id,
          nombre: text(file.nombre) ?? "",
          tipo: text(file.tipo) ?? "",
          tamaño: integer(file.tamaño) ?? 0,
          url: text(file.url) ?? "",
        }];
      }) : null,
    },
    Corte: {
      ejeX: measurement(corte.ejeX),
      ejeY: measurement(corte.ejeY),
      area: measurement(corte.area),
    },
    Pulido: {
      metrosLineales: measurement(pulido.metrosLineales),
      tipoPulido: measurement(pulido.tipoPulido),
    },
    Barrenos: {
      aplica: flag(holes.aplica),
      cantidad: integer(holes.cantidad),
      barrenos: Array.isArray(holes.barrenos) ? holes.barrenos.map(object).map((hole, index) => ({
        numero: integer(hole.numero) ?? index + 1,
        posicionX: measurement(hole.posicionX),
        posicionY: measurement(hole.posicionY),
        diametro: measurement(hole.diametro),
      })) : [],
    },
    Marca: {
      marca: text(marca.marca),
      colorMarca: text(marca.colorMarca),
      numeroMain: measurement(marca.numeroMain),
      coordenadasMain: text(marca.coordenadasMain),
    },
    Serigrafia: {
      aplica: flag(print.aplica),
      color: text(print.color),
      defroster: { aplica: flag(defroster.aplica), area: measurement(defroster.area) },
    },
    Templado: {
      tipoMolde: text(templado.tipoMolde),
      tipoProceso: text(templado.tipoProceso),
      radioCilindro: measurement(templado.radioCilindro),
    },
    Observaciones: { notas: text(object(data.Observaciones).notas) },
  };
}
