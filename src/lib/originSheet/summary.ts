import type { OriginSheet } from "@/types/originSheet";

interface SummarySection {
  title?: string;
  lines: string[];
}

const field = (label: string, value: string | null | undefined) =>
  `${label}: ${value || "—"}`;

export function sheetSummarySections(sheet: OriginSheet): SummarySection[] {
  const {
    metadata, InformacionOrigen: info, Preparacion: prep, Diseno: design,
    Corte: cut, Pulido: polish, Barrenos: holes, Marca: mark,
    Serigrafia: print, Templado: temper, Observaciones: notes,
  } = sheet;
  const thicknesses = prep.espesores.filter((value) => value !== "otro");
  if (prep.espesorCustom) thicknesses.push(prep.espesorCustom);
  const origin = prep.origen === "otro"
    ? prep.origenCustom
    : prep.origen && prep.origen.charAt(0).toUpperCase() + prep.origen.slice(1);

  let holeLines = [holes.aplica === false ? "No aplica" : "Sin datos"];
  if (holes.aplica !== false && (holes.aplica || holes.barrenos.length || holes.cantidad !== null)) {
    holeLines = [
      ...(holes.aplica === null ? ["Aplicación: Sin datos"] : []),
      field("Cantidad", holes.cantidad?.toString()),
      ...holes.barrenos.map((hole) =>
        `Barreno ${hole.numero}: X ${hole.posicionX || "—"}, Y ${hole.posicionY || "—"}, D ${hole.diametro || "—"} mm`
      ),
    ];
  }

  const { defroster } = print;
  let printLines = [print.aplica === false ? "No aplica" : "Sin datos"];
  if (print.aplica !== false && (print.aplica || print.color || defroster.aplica !== null || defroster.area)) {
    const status = defroster.aplica === null ? "Sin datos" : defroster.aplica ? "Aplica" : "No aplica";
    const area = defroster.aplica !== false && defroster.area ? ` — Área: ${defroster.area}` : "";
    printLines = [
      ...(print.aplica === null ? ["Aplicación: Sin datos"] : []),
      field("Color", print.color),
      `Defroster: ${status}${area}`,
    ];
  }

  return [
    {
      lines: [
        field("Fecha", metadata.fechaFormateada),
        field("Creado Por", metadata.creadoPor),
        field("Verificado Por", metadata.verificadoPor),
      ],
    },
    {
      title: "Información de Origen",
      lines: [
        field("Código Rhino", info.rhinoCode),
        field("Descripción", info.descripcion),
        field("Clave Externa", info.claveExterna),
      ],
    },
    {
      title: "Preparación",
      lines: [
        field("Espesores", thicknesses.map((value) => `${value} mm`).join(", ")),
        field("Tolerancia", prep.tolerancia),
        field("Origen", origin),
      ],
    },
    {
      title: "Diseño",
      lines: design.archivos === null ? ["Sin datos"] : design.archivos.length === 0 ? ["Sin archivos"]
        : design.archivos.map((file) => (file.nombre || "Archivo sin nombre") + (file.tipo ? ` (${file.tipo})` : "")),
    },
    {
      title: "Corte",
      lines: [field("Eje X", cut.ejeX), field("Eje Y", cut.ejeY), field("Área", cut.area)],
    },
    {
      title: "Pulido",
      lines: [field("Metros lineales", polish.metrosLineales), field("Tipo de pulido", polish.tipoPulido)],
    },
    { title: "Barrenos", lines: holeLines },
    {
      title: "Marca",
      lines: [
        field("Marca", mark.marca),
        field("Color", mark.colorMarca),
        field("Número Main", mark.numeroMain),
        field("Coordenadas Main", mark.coordenadasMain),
      ],
    },
    { title: "Serigrafía", lines: printLines },
    {
      title: "Templado",
      lines: [
        field("Tipo de molde", temper.tipoMolde),
        field("Tipo de proceso", temper.tipoProceso),
        field("Radio cilindro", temper.radioCilindro),
      ],
    },
    { title: "Observaciones", lines: [notes.notas || "Sin observaciones"] },
  ];
}
