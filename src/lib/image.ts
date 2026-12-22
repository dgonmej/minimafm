/*
 * Imágenes subidas desde el panel. La API devuelve { id, alt, ancho, alto, anchos } y cada ancho
 * está en /media/{id}-{ancho}.webp (lo sirve nginx en el mismo dominio que la web).
 */
import type { Image } from '../contract/types';

export type { Image };

/** Ruta del ancho más cercano por encima del pedido (o el mayor que haya) */
export const imageUrl = (img: Image, width: number) =>
  `/media/${img.id}-${img.widths.find((a) => a >= width) ?? img.widths[img.widths.length - 1]}.webp`;

/** srcset con todos los anchos generados */
export const imageSrcset = (img: Image) => img.widths.map((a) => `/media/${img.id}-${a}.webp ${a}w`).join(', ');

/** Alto proporcional a un ancho dado (para reservar el hueco y que la página no salte) */
export const heightFor = (img: Image, width: number) => Math.round((img.height * width) / img.width);

/** Imagen para compartir en redes (RAD-69): 1200 x 630 en JPEG, la genera la API al subir la foto */
export const shareImageUrl = (img: Image) => `/media/${img.id}-og.jpg`;
