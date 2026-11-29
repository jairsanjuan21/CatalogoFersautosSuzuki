import {
  pgTable,
  pgEnum,
  pgSequence,
  pgView,
  smallint,
  integer,
  bigint,
  bigserial,
  text,
  boolean,
  date,
  timestamp,
  uuid,
  inet,
  jsonb,
  check,
  index,
  uniqueIndex,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/* ============================================================================
   CONVENCIONES
   - Dinero en pesos colombianos como bigint (enteros). Nunca float: 0.1 + 0.2
     no da 0.3 en punto flotante, y en plata eso no se negocia.
   - Fechas con zona horaria (timestamptz).
   - Nombres en camelCase en TypeScript; Drizzle los convierte a snake_case.
   ========================================================================== */

const pesos = () => bigint({ mode: "number" });
const creadoEn = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const actualizadoEn = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ============================================================================
   ENUMS: la base de datos rechaza cualquier valor fuera de estas listas
   ========================================================================== */

export const estadoSolicitud = pgEnum("estado_solicitud", [
  "pendiente_valor",
  "lista_para_cargar",
  "en_estudio",
  "aprobada",
  "negada",
  "entregada",
  "desistio",
]);
export const origenSolicitud = pgEnum("origen_solicitud", [
  "instagram",
  "facebook",
  "whatsapp",
  "estados",
  "catalogo",
  "qr",
  "directo",
]);
export const tipoVehiculo = pgEnum("tipo_vehiculo", [
  "hatchback",
  "sedan",
  "suv",
  "todoterreno",
  "familiar",
]);
export const tipoIdentificacion = pgEnum("tipo_identificacion", ["cc", "ce"]);
export const genero = pgEnum("genero", ["f", "m"]);
export const estadoCivil = pgEnum("estado_civil", [
  "soltero",
  "casado",
  "union_libre",
  "separado",
  "divorciado",
  "viudo",
]);
export const tipoVivienda = pgEnum("tipo_vivienda", ["familiar", "propia", "arrendada"]);
export const actividadEconomica = pgEnum("actividad_economica", [
  "empleado",
  "independiente",
  "pensionado",
  "rentista",
]);
export const tipoContrato = pgEnum("tipo_contrato", ["fijo", "indefinido", "servicios"]);
export const tipoReferencia = pgEnum("tipo_referencia", ["familiar", "personal", "comercial"]);
export const claseInmueble = pgEnum("clase_inmueble", ["apartamento", "casa", "local", "finca"]);
export const tipoArchivo = pgEnum("tipo_archivo", [
  "cedula_frente",
  "cedula_reves",
  "firma",
  "pdf_formulario",
  "pdf_cedula",
  "cedula_pdf", // la cédula que subió el cliente en PDF (en vez de las dos fotos)
]);
// pdf_ia queda por el historial: así se cargaban antes los precios
export const origenPrecio = pgEnum("origen_precio", ["manual", "pdf_ia", "excel"]);
export const combustible = pgEnum("combustible", ["gasolina", "hibrido", "electrico"]);
export const transmision = pgEnum("transmision", ["mecanica", "automatica"]);
export const metodoComision = pgEnum("metodo_comision", ["proporcional", "millones_completos"]);
export const formaPago = pgEnum("forma_pago", ["contado", "credito"]);
export const seccionGaleria = pgEnum("seccion_galeria", ["familia", "clientes"]);
export const actor = pgEnum("actor", ["cliente", "asesora", "admin", "sistema"]);
export const tipoPeticion = pgEnum("tipo_peticion", ["consulta", "correccion", "eliminacion", "revocatoria"]);
export const estadoPeticion = pgEnum("estado_peticion", ["pendiente", "atendida", "rechazada"]);

/* ============================================================================
   AUTENTICACIÓN (Better Auth)
   Los nombres en inglés son los que espera la librería; así su documentación
   aplica tal cual. Solo hay dos cuentas: Natalia (asesora) y Jair (admin).
   ========================================================================== */

export const user = pgTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    role: text().notNull().default("asesora"),
    banned: boolean().default(false), // "desactivar cuenta" desde el panel de admin
    banReason: text(),
    banExpires: timestamp({ withTimezone: true }),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [check("user_rol_valido", sql`${t.role} in ('asesora', 'admin')`)],
);

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text(),
  },
  (t) => [index("session_usuario").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(), // hash, nunca la contraseña
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [index("account_usuario").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: creadoEn(),
    updatedAt: actualizadoEn(),
  },
  (t) => [index("verification_identificador").on(t.identifier)],
);

/* ============================================================================
   CONFIGURACIÓN Y CLÁUSULAS
   ========================================================================== */

/** Fila única (id = 1) con los datos fijos del formulario y las reglas del sistema. */
export const configuracion = pgTable(
  "configuracion",
  {
    id: smallint().primaryKey().default(1),
    asesoraNombre: text().notNull(), // nombre completo, tal como va en el formato F-NS-01
    asesoraNombrePublico: text(), // como la conocen los clientes ("Natalia Sierra"); null = se arma del completo
    asesoraCc: text().notNull(),
    asesoraWhatsapp: text(),
    asesoraFrase: text().notNull().default("Te acompaño en todo el proceso para que estrenes tu Suzuki."),
    asesoraFoto: text(), // clave base de la foto pública (sin tamaño ni extensión)
    ciudad: text().notNull().default("Cúcuta"),
    sede: text().notNull(),
    marcaPorDefecto: text().notNull().default("Suzuki"),
    planFinanciacion: text().notNull().default("Tradicional"),
    plazosMeses: integer().array().notNull().default(sql`'{12,24,36,48,60,72,84}'`),
    diasVigenciaPrecio: smallint().notNull().default(7),
    // Comisión de Natalia: X pesos por cada millón del valor del vehículo
    comisionPorMillon: integer().notNull().default(5000),
    comisionMetodo: metodoComision().notNull().default("proporcional"),
    metaVentasMes: smallint(), // vehículos que Natalia quiere vender al mes; null = sin meta
    diasRetencionDocumentos: smallint().notNull().default(90),
    // Bot de Telegram: chat privado de Natalia donde llegan los PDF de las solicitudes
    telegramChatId: text(),
    telegramNombre: text(), // cómo se llama la cuenta vinculada, para que Natalia la reconozca
    telegramVinculadoEn: timestamp({ withTimezone: true }),
    telegramCodigo: text(), // código de un solo uso del enlace t.me/bot?start=...
    telegramCodigoExpira: timestamp({ withTimezone: true }),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check("configuracion_fila_unica", sql`${t.id} = 1`),
    check("configuracion_frase_corta", sql`char_length(${t.asesoraFrase}) <= 140`),
    check("configuracion_meta", sql`${t.metaVentasMes} is null or ${t.metaVentasMes} between 1 and 100`),
    check("configuracion_whatsapp", sql`${t.asesoraWhatsapp} is null or ${t.asesoraWhatsapp} ~ '^3[0-9]{9}$'`),
  ],
);

/** Versiones del texto de autorización. Cada solicitud guarda cuál aceptó el cliente. */
export const clausulas = pgTable("clausulas", {
  id: smallint().primaryKey().generatedAlwaysAsIdentity(),
  version: smallint().notNull().unique(),
  texto: text().notNull(),
  nota: text(),
  vigenteDesde: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/* ============================================================================
   CATÁLOGO
   ========================================================================== */

export const modelos = pgTable(
  "modelos",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull().unique(), // para la URL: /modelo/swift
    linea: text().notNull(),
    tipo: tipoVehiculo().notNull(),
    puestos: smallint().notNull(),
    motor: text(),
    transmision: text(),
    combustible: combustible(), // para los filtros del catálogo; null = sin definir
    // Ficha técnica (de la versión de entrada; puede variar en otras versiones)
    baul: text(), // "308 L (1.050 L con sillas abatidas)"
    seguridad: text().array().notNull().default(sql`'{}'::text[]`), // "6 airbags", "Cámara de reversa"...
    largoMm: smallint(),
    anchoMm: smallint(),
    altoMm: smallint(),
    entreEjesMm: smallint(),
    alturaPisoMm: smallint(),
    descripcion: text(),
    visible: boolean().notNull().default(false), // nace oculto hasta que esté completo
    archivado: boolean().notNull().default(false), // ya no se vende, pero solicitudes viejas lo usan
    videoYoutube: text(), // solo el identificador de 11 caracteres, no el enlace
    mostrarPrecio: boolean().notNull().default(true),
    precioBase: pesos(), // "Desde $..." del catálogo: lo define Natalia y casi no cambia
    precioBaseActualizado: timestamp({ withTimezone: true }),
    orden: smallint().notNull().default(0),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check("modelos_puestos", sql`${t.puestos} between 1 and 9`),
    check("modelos_video", sql`${t.videoYoutube} is null or ${t.videoYoutube} ~ '^[A-Za-z0-9_-]{11}$'`),
    check("modelos_slug_formato", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    // Tope amplio solo para frenar textos absurdos; la descripción puede ser larga y llamativa
    check("modelos_descripcion_larga", sql`char_length(${t.descripcion}) <= 1500`),
    check("modelos_baul_corto", sql`char_length(${t.baul}) <= 80`),
    check("modelos_seguridad_max", sql`coalesce(array_length(${t.seguridad}, 1), 0) <= 15`),
    check(
      "modelos_medidas",
      sql`(${t.largoMm} is null or ${t.largoMm} between 2000 and 7000) and (${t.anchoMm} is null or ${t.anchoMm} between 1000 and 3000)
        and (${t.altoMm} is null or ${t.altoMm} between 1000 and 3000) and (${t.entreEjesMm} is null or ${t.entreEjesMm} between 1500 and 4500)
        and (${t.alturaPisoMm} is null or ${t.alturaPisoMm} between 80 and 400)`,
    ),
  ],
);

export const fotosModelo = pgTable(
  "fotos_modelo",
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => modelos.id, { onDelete: "cascade" }),
    claveArchivo: text().notNull(), // ruta dentro del bucket de R2
    textoAlternativo: text(),
    orden: smallint().notNull().default(0), // 0 = portada
    creadoEn: creadoEn(),
  },
  (t) => [uniqueIndex("fotos_modelo_orden_unico").on(t.modeloId, t.orden)],
);

/** Colores en que se consigue cada modelo. Los define Natalia o el admin en el editor del modelo. */
export const coloresModelo = pgTable(
  "colores_modelo",
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => modelos.id, { onDelete: "cascade" }),
    nombre: text().notNull(), // "Rojo Fuego"
    hex: text().notNull(), // "#b3261e", para pintar la muestra
    orden: smallint().notNull().default(0),
    creadoEn: creadoEn(),
  },
  (t) => [
    unique("colores_modelo_nombre").on(t.modeloId, t.nombre),
    check("colores_modelo_hex", sql`${t.hex} ~ '^#[0-9a-f]{6}$'`),
    check("colores_modelo_nombre_corto", sql`char_length(${t.nombre}) between 1 and 30`),
    index("colores_modelo_orden").on(t.modeloId, t.orden),
  ],
);

/**
 * Versiones de cada modelo (ej: Fronx GL mecánica, Fronx GLX automática).
 * Cada versión tiene dos precios:
 *  - precio base: el "Precio Referencia" de la lista de Suzuki, antes del bono de marca. Cambia poco.
 *  - precio del día: el "Precio Venta Público" (ya con el bono), en la tabla precios con su historial.
 * El bono de marca es la diferencia entre los dos.
 */
export const versiones = pgTable(
  "versiones",
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => modelos.id, { onDelete: "cascade" }),
    nombre: text().notNull(), // "GL 1.2", "GLX 1.5 Hybrid"
    transmision: transmision(), // null = no aplica o no se especifica
    precioBase: pesos(), // "Precio Referencia" de Suzuki; null = aún no se ha cargado
    precioBaseActualizado: timestamp({ withTimezone: true }),
    // Texto exacto de la fila en el Excel de Suzuki ("JIMNY 5P GLX MT"). Con él, las
    // siguientes listas se emparejan solas. No se usa el código del modelo porque Suzuki lo repite.
    nombreLista: text(),
    anioModelo: smallint(),
    visible: boolean().notNull().default(true),
    orden: smallint().notNull().default(0),
    creadoEn: creadoEn(),
  },
  (t) => [
    check("versiones_precio_base_positivo", sql`${t.precioBase} is null or ${t.precioBase} > 0`),
    // NULLS NOT DISTINCT: sin esto, dos versiones con el mismo nombre y sin transmisión no chocarían
    unique("versiones_unica").on(t.modeloId, t.nombre, t.transmision).nullsNotDistinct(),
    uniqueIndex("versiones_nombre_lista").on(t.nombreLista),
    check("versiones_anio_modelo", sql`${t.anioModelo} is null or ${t.anioModelo} between 2000 and 2100`),
    index("versiones_modelo").on(t.modeloId, t.orden),
  ],
);

/**
 * Historial de precios POR VERSIÓN: cada actualización es una fila nueva, nunca se sobrescribe.
 * El precio vigente de una versión es su fila más reciente (ver la vista precios_vigentes).
 */
export const precios = pgTable(
  "precios",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    precioLista: pesos().notNull(),
    vigenteDesde: timestamp({ withTimezone: true }).notNull().defaultNow(),
    origen: origenPrecio().notNull().default("manual"),
    versionId: uuid()
      .notNull()
      .references(() => versiones.id, { onDelete: "cascade" }),
    loteId: uuid(), // agrupa los precios de una misma carga; si vino de un Excel, es el id de listas_precios
    nuevoPrecio: boolean().notNull().default(false), // la lista de Suzuki lo marca como "Nuevo precio"
    usuarioId: text().references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [
    check("precios_positivo", sql`${t.precioLista} > 0`),
    index("precios_version_reciente").on(t.versionId, t.vigenteDesde.desc()),
  ],
);

/**
 * Cada lista de precios de Suzuki que se cargó desde Excel.
 * Su "vigente hasta" manda sobre los días de vigencia de la configuración:
 * al día siguiente, el catálogo muestra esos precios "a consultar".
 */
export const listasPrecios = pgTable(
  "listas_precios",
  {
    id: uuid().primaryKey().defaultRandom(),
    numero: text(), // "41"
    fecha: date(), // fecha de la lista
    vigenteHasta: date(),
    archivo: text().notNull(),
    versiones: smallint().notNull(), // cuántos precios se publicaron
    usuarioId: text().references(() => user.id, { onDelete: "set null" }),
    creadoEn: creadoEn(),
  },
  (t) => [check("listas_precios_vigencia", sql`${t.vigenteHasta} is null or ${t.fecha} is null or ${t.vigenteHasta} >= ${t.fecha}`)],
);

export const promociones = pgTable(
  "promociones",
  {
    id: uuid().primaryKey().defaultRandom(),
    modeloId: uuid()
      .notNull()
      .references(() => modelos.id, { onDelete: "cascade" }),
    descripcion: text().notNull(),
    valorBono: pesos(),
    hasta: date().notNull(),
    creadoEn: creadoEn(),
  },
  (t) => [
    check("promociones_bono_no_negativo", sql`${t.valorBono} is null or ${t.valorBono} >= 0`),
    index("promociones_modelo_hasta").on(t.modeloId, t.hasta),
  ],
);

/* ============================================================================
   SOLICITUDES
   Una solicitud es una "foto" de lo que el cliente declaró ese día. Por eso los
   datos personales viven aquí y no en una tabla de clientes: si alguien vuelve
   en seis meses con otro salario, la solicitud vieja debe seguir diciendo lo
   mismo que el PDF que se radicó. Desnormalización a propósito.
   ========================================================================== */

export const secuenciaRadicado = pgSequence("radicado_seq", { startWith: 1000 });

export const solicitudes = pgTable(
  "solicitudes",
  {
    id: uuid().primaryKey().defaultRandom(),
    radicado: text()
      .notNull()
      .unique()
      .default(
        sql`'FS-' || to_char(now() at time zone 'America/Bogota', 'YYMMDD') || '-' || lpad(nextval('radicado_seq')::text, 4, '0')`,
      ),
    estado: estadoSolicitud().notNull().default("pendiente_valor"),
    origen: origenSolicitud().notNull().default("directo"),
    vistaEn: timestamp({ withTimezone: true }), // null = Natalia no la ha abierto
    financiera: text(),

    // Vehículo y financiación
    lineaInteres: text(),
    modeloId: uuid().references(() => modelos.id, { onDelete: "set null" }),
    versionId: uuid().references(() => versiones.id, { onDelete: "set null" }),
    valorVehiculo: pesos(), // lo pone Natalia
    cuotaInicial: pesos().notNull(),
    valorAFinanciar: pesos().generatedAlwaysAs(
      sql`case when valor_vehiculo is null then null else valor_vehiculo - cuota_inicial end`,
    ),
    plazoMeses: smallint().notNull(),

    // Datos personales
    primerApellido: text().notNull(),
    segundoApellido: text(),
    nombres: text().notNull(),
    tipoIdentificacion: tipoIdentificacion().notNull(),
    numeroIdentificacion: text().notNull(),
    fechaExpedicion: date().notNull(),
    lugarExpedicion: text().notNull(),
    fechaNacimiento: date().notNull(),
    lugarNacimiento: text().notNull(),
    genero: genero().notNull(),
    estadoCivil: estadoCivil().notNull(),
    personasACargo: smallint().notNull().default(0),
    profesion: text().notNull(),

    // Contacto y vivienda
    celular: text().notNull(),
    telefonoFijo: text(),
    correo: text().notNull(),
    direccion: text().notNull(),
    barrio: text().notNull(),
    ciudad: text().notNull(),
    estrato: smallint().notNull(),
    tipoVivienda: tipoVivienda().notNull(),
    tiempoVivienda: text().notNull(),
    arrendadorNombre: text(),
    arrendadorTelefono: text(),
    valorArriendo: pesos(),

    // Actividad económica
    actividad: actividadEconomica().notNull(),
    empresa: text(),
    direccionEmpresa: text(),
    telefonoEmpresa: text(),
    cargo: text(),
    antiguedad: text(),
    tipoContrato: tipoContrato(),
    anteriorEmpresa: text(),
    anteriorCargo: text(),
    anteriorAntiguedad: text(),
    anteriorTelefono: text(),
    anteriorTipoContrato: tipoContrato(),

    // Información financiera
    ingresosMensuales: pesos().notNull(),
    egresosMensuales: pesos().notNull(),
    declaraRenta: boolean().notNull(),
    monedaExtranjera: boolean().notNull(),

    // Consentimiento y evidencia de la firma
    clausulaId: smallint()
      .notNull()
      .references(() => clausulas.id),
    aceptaAutorizacionEn: timestamp({ withTimezone: true }).notNull(),
    aceptaDatosEn: timestamp({ withTimezone: true }).notNull(),
    ipFirma: inet(),
    agenteUsuario: text(),

    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
    cerradaEn: timestamp({ withTimezone: true }), // desde aquí cuentan los días de retención
  },
  (t) => [
    check("solicitudes_cuota_no_negativa", sql`${t.cuotaInicial} >= 0`), // 0 = sin cuota inicial
    check(
      "solicitudes_cuota_menor_valor",
      sql`${t.valorVehiculo} is null or ${t.cuotaInicial} <= ${t.valorVehiculo}`,
    ),
    // Rango y no lista fija: los plazos disponibles se configuran en el panel de administración
    check("solicitudes_plazo", sql`${t.plazoMeses} between 6 and 120`),
    check("solicitudes_estrato", sql`${t.estrato} between 1 and 6`),
    check("solicitudes_celular", sql`${t.celular} ~ '^3[0-9]{9}$'`),
    check("solicitudes_identificacion", sql`${t.numeroIdentificacion} ~ '^[0-9]{5,11}$'`),
    check("solicitudes_ingresos", sql`${t.ingresosMensuales} > 0 and ${t.egresosMensuales} >= 0`),
    check(
      "solicitudes_valor_requerido",
      sql`${t.estado} in ('pendiente_valor', 'desistio') or ${t.valorVehiculo} is not null`,
    ),
    index("solicitudes_estado_fecha").on(t.estado, t.creadoEn.desc()),
    index("solicitudes_identificacion").on(t.numeroIdentificacion),
    index("solicitudes_creado").on(t.creadoEn.desc()),
    index("solicitudes_cerrada").on(t.cerradaEn),
  ],
);

export const referencias = pgTable(
  "referencias",
  {
    id: uuid().primaryKey().defaultRandom(),
    solicitudId: uuid()
      .notNull()
      .references(() => solicitudes.id, { onDelete: "cascade" }),
    tipo: tipoReferencia().notNull(),
    nombre: text().notNull(),
    parentesco: text(),
    celular: text().notNull(),
  },
  (t) => [
    uniqueIndex("referencias_una_por_tipo").on(t.solicitudId, t.tipo),
    check("referencias_celular", sql`${t.celular} ~ '^3[0-9]{9}$'`),
  ],
);

/** Relación 1 a 1: la llave primaria es la misma de la solicitud. */
export const conyuges = pgTable("conyuges", {
  solicitudId: uuid()
    .primaryKey()
    .references(() => solicitudes.id, { onDelete: "cascade" }),
  primerApellido: text().notNull(),
  segundoApellido: text(),
  nombres: text().notNull(),
  tipoIdentificacion: tipoIdentificacion().notNull(),
  numeroIdentificacion: text().notNull(),
  fechaNacimiento: date(),
  celular: text().notNull(),
  profesion: text(),
  actividad: actividadEconomica(),
  empresa: text(),
  ingresoMensual: pesos(),
});

export const inmuebles = pgTable("inmuebles", {
  id: uuid().primaryKey().defaultRandom(),
  solicitudId: uuid()
    .notNull()
    .references(() => solicitudes.id, { onDelete: "cascade" }),
  clase: claseInmueble().notNull(),
  direccion: text().notNull(),
  ciudad: text().notNull(),
  matricula: text(),
  valor: pesos().notNull(),
  saldoHipoteca: pesos(),
});

export const vehiculosCliente = pgTable("vehiculos_cliente", {
  id: uuid().primaryKey().defaultRandom(),
  solicitudId: uuid()
    .notNull()
    .references(() => solicitudes.id, { onDelete: "cascade" }),
  marca: text().notNull(),
  placa: text().notNull(),
  modeloAnio: smallint(),
  valor: pesos(),
  pignoradoA: text(),
  saldoObligacion: pesos(),
});

/**
 * Archivos de cada solicitud (fotos de cédula, firma y PDF generados).
 * El archivo vive en R2; aquí solo queda la referencia y su huella SHA-256.
 * Cuando se aplica la retención se borra el archivo y se marca eliminadoEn,
 * pero la fila queda como constancia.
 */
export const documentos = pgTable(
  "documentos",
  {
    id: uuid().primaryKey().defaultRandom(),
    solicitudId: uuid()
      .notNull()
      .references(() => solicitudes.id, { onDelete: "cascade" }),
    tipo: tipoArchivo().notNull(),
    claveArchivo: text().notNull(),
    tipoMime: text().notNull(),
    tamanoBytes: integer().notNull(),
    sha256: text().notNull(),
    creadoEn: creadoEn(),
    eliminadoEn: timestamp({ withTimezone: true }),
  },
  (t) => [uniqueIndex("documentos_uno_por_tipo").on(t.solicitudId, t.tipo)],
);

export const historial = pgTable(
  "historial",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    solicitudId: uuid()
      .notNull()
      .references(() => solicitudes.id, { onDelete: "cascade" }),
    actor: actor().notNull(),
    usuarioId: text().references(() => user.id, { onDelete: "set null" }),
    descripcion: text().notNull(),
    datos: jsonb().$type<{ campo?: string; antes?: unknown; despues?: unknown }>(),
    creadoEn: creadoEn(),
  },
  (t) => [index("historial_solicitud_fecha").on(t.solicitudId, t.creadoEn)],
);

export const notas = pgTable(
  "notas",
  {
    id: uuid().primaryKey().defaultRandom(),
    solicitudId: uuid()
      .notNull()
      .references(() => solicitudes.id, { onDelete: "cascade" }),
    texto: text().notNull(),
    usuarioId: text().references(() => user.id, { onDelete: "set null" }),
    creadoEn: creadoEn(),
  },
  (t) => [index("notas_solicitud_fecha").on(t.solicitudId, t.creadoEn)],
);

/** Mensajes que el bot envió con PDF, para borrarlos del chat a las 24 horas. */
export const enviosTelegram = pgTable(
  "envios_telegram",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    solicitudId: uuid().references(() => solicitudes.id, { onDelete: "set null" }),
    tipo: tipoArchivo().notNull(),
    chatId: bigint({ mode: "number" }).notNull(),
    mensajeId: integer().notNull(),
    enviadoEn: creadoEn(),
    borrarDespuesDe: timestamp({ withTimezone: true }).notNull(),
    borradoEn: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("envios_telegram_pendientes")
      .on(t.borrarDespuesDe)
      .where(sql`${t.borradoEn} is null`),
  ],
);

/* ============================================================================
   VENTAS MANUALES
   Las ventas que NO pasaron por el formulario (cliente que llegó a la sede, de
   contado...). Las del formulario se cuentan desde las solicitudes entregadas.
   "vehiculo" guarda el nombre como texto: si el modelo se borra o se renombra,
   la venta histórica sigue diciendo qué se vendió.
   ========================================================================== */

export const ventas = pgTable(
  "ventas",
  {
    id: uuid().primaryKey().defaultRandom(),
    fecha: date({ mode: "string" }).notNull(),
    modeloId: uuid().references(() => modelos.id, { onDelete: "set null" }),
    versionId: uuid().references(() => versiones.id, { onDelete: "set null" }),
    vehiculo: text().notNull(), // "Swift GL 1.2 mecánica"
    valor: pesos().notNull(),
    formaPago: formaPago(),
    cliente: text(), // opcional: solo el nombre, para que Natalia la reconozca
    nota: text(),
    usuarioId: text(),
    creadoEn: creadoEn(),
  },
  (t) => [
    index("ventas_fecha").on(t.fecha),
    check("ventas_valor", sql`${t.valor} between 1000000 and 2000000000`),
  ],
);

/* ============================================================================
   GALERÍA DE ENTREGAS: "Familia Suzuki" y "Clientes felices"
   Las fotos de personas son datos personales (Ley 1581): cada una guarda la
   constancia de que el cliente autorizó publicarla, y si aparecen menores,
   de que sus padres o acudientes también lo autorizaron.
   ========================================================================== */

export const fotosGaleria = pgTable(
  "fotos_galeria",
  {
    id: uuid().primaryKey().defaultRandom(),
    seccion: seccionGaleria().notNull(),
    claveArchivo: text().notNull(),
    pie: text(), // "La familia Peña estrenó su Ertiga"
    modeloId: uuid().references(() => modelos.id, { onDelete: "set null" }),
    visible: boolean().notNull().default(true),
    // Constancia de autorización
    autorizada: boolean().notNull(),
    hayMenores: boolean().notNull().default(false),
    autorizacionMenores: boolean().notNull().default(false),
    autorizadaPor: text().notNull(), // usuario que confirmó la autorización
    creadoEn: creadoEn(),
  },
  (t) => [
    index("galeria_seccion").on(t.seccion, t.creadoEn.desc()),
    // La base de datos tampoco acepta una foto sin autorización (ni con menores sin la de sus padres)
    check("galeria_autorizada", sql`${t.autorizada}`),
    check("galeria_menores", sql`not ${t.hayMenores} or ${t.autorizacionMenores}`),
  ],
);

/* ============================================================================
   PETICIONES DE TITULARES (Ley 1581 de 2012)
   Cuando un cliente pide consultar, corregir o borrar sus datos. La ley da 10
   días hábiles para consultas y 15 para reclamos. Al cerrarse, el documento
   se guarda enmascarado: ya no hace falta completo.
   ========================================================================== */

export const peticionesTitulares = pgTable(
  "peticiones_titulares",
  {
    id: uuid().primaryKey().defaultRandom(),
    tipo: tipoPeticion().notNull(),
    estado: estadoPeticion().notNull().default("pendiente"),
    nombre: text().notNull(),
    numeroIdentificacion: text().notNull(),
    canal: text().notNull(), // WhatsApp, correo, presencial...
    detalle: text(),
    recibidaEn: timestamp({ withTimezone: true }).notNull().defaultNow(),
    atendidaEn: timestamp({ withTimezone: true }),
    respuesta: text(),
  },
  (t) => [index("peticiones_estado").on(t.estado, t.recibidaEn)],
);

/* ============================================================================
   AUDITORÍA
   Solo se puede insertar. Un trigger (migración de reglas) bloquea UPDATE y
   DELETE, salvo borrar registros con más de un año.
   usuarioId NO es llave foránea a propósito: el registro debe sobrevivir
   aunque algún día se borre el usuario, y el trigger impediría ponerlo en null.
   ========================================================================== */

export const auditoria = pgTable(
  "auditoria",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    creadoEn: creadoEn(),
    actor: actor().notNull(),
    usuarioId: text(),
    accion: text().notNull(),
    entidad: text(),
    entidadId: text(),
    ip: inet(),
    detalle: jsonb(),
  },
  (t) => [
    index("auditoria_fecha").on(t.creadoEn.desc()),
    index("auditoria_entidad").on(t.entidad, t.entidadId),
  ],
);

/* ============================================================================
   VISTA: precio vigente de cada versión
   La crea la migración de reglas a mano (SQL); aquí solo se declara para poder
   consultarla con tipos. .existing() le dice a Drizzle que no la administre.
   ========================================================================== */

export const preciosVigentes = pgView("precios_vigentes", {
  versionId: uuid().notNull(),
  modeloId: uuid().notNull(),
  precioLista: pesos().notNull(),
  vigenteDesde: timestamp({ withTimezone: true }).notNull(),
  origen: origenPrecio().notNull(),
  nuevoPrecio: boolean().notNull(),
  vigenteHasta: date(), // de la lista de Excel; null si se cargó a mano
  desactualizado: boolean().notNull(),
}).existing();
