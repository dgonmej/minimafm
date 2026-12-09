// Copia de minimafm-api/api/src/contract: no se edita aquí, se actualiza con «npm run contrato» en minimafm-api.
/*
 * Cómo se valida lo que llega del panel para cada contenido y para la emisora (zod). Lo usa la API
 * (resources.ts) y de aquí salen los tipos del panel y de la web (types.ts). Parte del contrato (ver README.md).
 */
import { z } from 'zod';
import { categoriasEvento, categoriasNoticia, categoriasPrograma, iconosFormato, redesSociales } from './catalogs.ts';

const texto = (max: number) => z.string().trim().min(1, 'Este campo es obligatorio').max(max, `Máximo ${max} caracteres`);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha con formato AAAA-MM-DD');
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora con formato HH:MM');
const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones')
  .max(80);
const orden = z.number().int().default(0);
const publicado = z.boolean().default(true);
/** Publicación programada (RAD-18): fecha y hora ISO con zona; vacía, se publica al guardar */
const publicarEl = z.iso.datetime({ offset: true, message: 'Fecha y hora no válidas' }).nullable().default(null);
/** De dónde sale la información, si no es propia (RAD-82 y RAD-81): nombre y enlace */
const fuente = z.string().trim().max(120, 'Máximo 120 caracteres').default('');
const fuenteUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Dirección web no válida' }).max(500, 'Máximo 500 caracteres')]).default('');

/** Imagen de un contenido, tal como la envía el panel: la ya subida y su texto alternativo */
export const imagen = z
  .object({
    id: z.string().regex(/^[a-f0-9]{24}$/, 'Imagen no válida'),
    alt: z
      .string()
      .trim()
      .min(1, 'Describe la imagen para quien no puede verla')
      .max(300, 'Máximo 300 caracteres'),
  })
  .nullable()
  .default(null);

/** Horario semanal de un programa: días (0 lunes … 6 domingo) y horas HH:MM */
export const franja = z
  .object({
    dias: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día'),
    inicio: hora,
    fin: hora,
  })
  .refine((f) => f.inicio < f.fin, { message: 'La hora de fin debe ser posterior a la de inicio', path: ['fin'] });

/** Un esquema por contenido, con el nombre que lleva en la URL (/api/{nombre}) */
export const esquemas = {
  programas: z.object({
    id: slug.optional(),
    nombre: texto(120),
    presentador: texto(120),
    categoria: z.enum(categoriasPrograma),
    descripcion: texto(2000),
    /** Texto largo de su página, en Markdown (RAD-78) */
    cuerpo: z.string().max(20000).default(''),
    /** Presentación de quien lo conduce (RAD-78) */
    presentadorBio: z.string().trim().max(600).default(''),
    secciones: z.array(texto(120)).max(10),
    franjas: z.array(franja).min(1, 'Añade al menos un horario'),
    /** Lista de música del AutoDJ durante su horario (RAD-56); sin lista, suena la de por defecto */
    listaId: z.number().int().positive().nullable().default(null),
    orden,
    imagen,
    publicado,
  }),
  eventos: z.object({
    id: slug.optional(),
    titulo: texto(160),
    fecha,
    hora: texto(20),
    lugar: texto(160),
    categoria: z.enum(categoriasEvento),
    resumen: texto(400),
    cuerpo: z.string().max(20000).default(''),
    /** De dónde sale la información (RAD-82): nombre y enlace. Vacíos, es propia */
    fuente,
    fuenteUrl,
    imagen,
    publicado,
    publicarEl,
  }),
  noticias: z.object({
    id: slug.optional(),
    titulo: texto(160),
    fecha,
    categoria: z.enum(categoriasNoticia),
    autor: texto(120),
    resumen: texto(400),
    cuerpo: z.string().max(40000).default(''),
    /** De dónde sale la noticia (RAD-81), como en los eventos */
    fuente,
    fuenteUrl,
    imagen,
    publicado,
    publicarEl,
  }),
  paginas: z.object({
    id: slug.optional(),
    titulo: texto(160),
    resumen: texto(400),
    cuerpo: z.string().max(60000).default(''),
    orden,
    publicado,
  }),
  equipo: z.object({ nombre: texto(120), papel: texto(120), orden, imagen, publicado }),
  historia: z.object({ anio: texto(10), titulo: texto(120), texto: texto(600), orden, publicado }),
  tarifas: z.object({
    nombre: texto(80),
    horario: texto(160),
    precio20: z.number().int().min(0),
    precio30: z.number().int().min(0),
    destacada: z.boolean().default(false),
    orden,
    publicado,
  }),
  formatos: z.object({
    nombre: texto(80),
    precio: texto(40),
    unidad: texto(40),
    texto: texto(600),
    icono: z.enum(iconosFormato),
    orden,
    publicado,
  }),
};

/** Lo que suena ahora en la emisión (/api/ahora) */
export const ahoraSchema = z.object({
  /** La emisión funciona: si es false, el resto no dice nada */
  emitiendo: z.boolean(),
  /** Hay un locutor conectado en directo */
  directo: z.boolean(),
  /** Nombre de quien está en directo (su cuenta del panel), si lo hay */
  locutor: z.string().nullable(),
  titulo: z.string().nullable(),
  artista: z.string().nullable(),
});

/** Datos de la emisora (una sola fila) */
export const radioSchema = z.object({
  nombre: texto(80),
  frecuencia: texto(10),
  lema: texto(120),
  zona: texto(120),
  descripcion: texto(600),
  stream: z.url('Dirección web no válida'),
  telefono: texto(30),
  whatsapp: texto(30),
  correo: z.email('Correo no válido'),
  direccion: texto(255),
  redes: z
    .array(z.object({ red: z.enum(redesSociales, 'Elige una red'), url: z.url('Dirección web no válida') }))
    .max(12, 'Máximo 12 redes')
    .default([]),
});

// ---------- Emisión: biblioteca de música y listas (RAD-55) ----------

/** Lo que se puede corregir de una canción ya subida */
export const cancionSchema = z.object({
  titulo: texto(200),
  artista: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
  activa: z.boolean().default(true),
});

export const modosLista = ['aleatoria', 'orden'] as const;

/** Una lista: su nombre, si suena en orden o al azar, y sus canciones (ids) en orden */
export const listaSchema = z.object({
  nombre: texto(80),
  modo: z.enum(modosLista, 'Elige un modo').default('aleatoria'),
  canciones: z
    .array(z.number().int().positive())
    .max(2000, 'Máximo 2000 canciones por lista')
    .refine((ids) => new Set(ids).size === ids.length, 'Hay canciones repetidas')
    .default([]),
});

const idLista = z.number().int().positive().nullable().default(null);

/** Qué suena: la lista del AutoDJ, la de cuñas (cada cuántas canciones) y la de reserva */
export const emisionSchema = z.object({
  listaId: idLista,
  cunasListaId: idLista,
  cunasCada: z.number().int().min(0, 'Mínimo 0 (sin cuñas)').max(20, 'Máximo 20').default(4),
  reservaListaId: idLista,
});

// ---------- Mensajes de la web (RAD-21) ----------

const opcional = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`).default('');

/** Mensaje del formulario de la web (POST /api/mensajes) */
export const mensajeSchema = z
  .object({
    nombre: texto(120),
    correo: z.union([z.literal(''), z.email('Correo no válido').max(191)]).default(''),
    telefono: opcional(30),
    negocio: opcional(160),
    tipo: opcional(80),
    texto: z.string().trim().min(1, 'Cuéntanos qué necesitas').max(4000, 'Máximo 4000 caracteres'),
    origen: z.enum(['anunciate']).default('anunciate'),
  })
  .refine((m) => m.correo || m.telefono, { message: 'Déjanos un correo o un teléfono para poder responderte', path: ['correo'] });
