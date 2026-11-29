"use client";

import { useState } from "react";
import { ARCHIVOS } from "@/validacion/solicitud";

export interface PdfCedula {
  archivo: Blob;
  nombre: string;
  tamano: number;
}

const legible = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(/\.0$/, "").replace(".", ",")} MB`);

/**
 * Opción para clientes que ya tienen la cédula en PDF (escaneada o la cédula digital).
 * Aquí solo se revisa lo básico (que sea PDF y el peso); el servidor revisa las páginas,
 * la contraseña y lo copia limpio.
 */
export function CedulaPdf({ pdf, alCambiar, error }: { pdf?: PdfCedula; alCambiar: (p: PdfCedula | undefined) => void; error?: string }) {
  const [errorLectura, setErrorLectura] = useState<string>();
  const mensajeError = errorLectura ?? error;

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = ""; // permite elegir el mismo archivo otra vez
    if (!archivo) return;
    setErrorLectura(undefined);
    // Algunos celulares no dicen el tipo: se mira el comienzo del archivo ("%PDF-")
    const cabecera = new TextDecoder().decode(await archivo.slice(0, 5).arrayBuffer());
    if (cabecera !== "%PDF-") return setErrorLectura("Ese archivo no es un PDF. Elige otro o usa las fotos.");
    if (archivo.size > ARCHIVOS.maxBytesPdf) return setErrorLectura(`El PDF pesa ${legible(archivo.size)}; el máximo es ${legible(ARCHIVOS.maxBytesPdf)}.`);
    alCambiar({ archivo: new Blob([archivo], { type: "application/pdf" }), nombre: archivo.name || "cedula.pdf", tamano: archivo.size });
  }

  const boton = "flex min-h-12 min-w-36 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 font-semibold focus-within:ring-2 focus-within:ring-azul";

  return (
    <section className="col-span-2">
      <h3 className="font-display text-xl font-semibold">Cédula en PDF</h3>
      <p className="mb-2 text-[15px] text-texto-2">
        Un solo archivo con el frente y el respaldo, sin contraseña. Máximo {ARCHIVOS.maxPaginasPdf} páginas y {legible(ARCHIVOS.maxBytesPdf)}.
      </p>
      {pdf ? (
        <div className="flex items-center gap-3 rounded-2xl border border-linea-2 bg-superficie p-4">
          <svg viewBox="0 0 24 24" aria-hidden className="size-10 flex-none fill-none stroke-azul stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
            <path d="M14 3v5h5M9 14l2 2 4-4" />
          </svg>
          <div className="min-w-0">
            <p className="truncate font-semibold">{pdf.nombre}</p>
            <p className="text-sm text-texto-2">{legible(pdf.tamano)}, listo para enviar</p>
          </div>
        </div>
      ) : (
        <div
          className={`grid min-h-36 w-full place-items-center rounded-2xl border-2 border-dashed bg-superficie p-4 text-center text-texto-2 ${mensajeError ? "border-senal" : "border-linea-2"}`}
        >
          Elige el PDF de tu cédula
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2.5">
        <label className={`${boton} ${pdf ? "border-linea-2 bg-superficie" : "border-azul bg-azul text-white"}`}>
          <input type="file" accept="application/pdf,.pdf" onChange={elegir} className="sr-only" />
          {pdf ? "Cambiar archivo" : "Subir PDF"}
        </label>
        {pdf && (
          <button type="button" onClick={() => alCambiar(undefined)} className={`${boton} border-linea-2 bg-superficie`}>
            Quitar
          </button>
        )}
      </div>
      {mensajeError && <p className="mt-1.5 text-sm text-senal">{mensajeError}</p>}
    </section>
  );
}
