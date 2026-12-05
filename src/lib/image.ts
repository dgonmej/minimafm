/*
 * Imágenes subidas desde el panel. La API devuelve { id, alt, ancho, alto, anchos } y cada ancho
 * está en /media/{id}-{ancho}.webp (lo sirve nginx en el mismo dominio que la web).
 */
import type { Imagen } from '../contract/types';

export type { Imagen };

/** Ruta del ancho más cercano por encima del pedido (o el mayor que haya) */
export const imageUrl = (img: Imagen, width: number) =>
  `/media/${img.id}-${img.anchos.find((a) => a >= width) ?? img.anchos[img.anchos.length - 1]}.webp`;

/** srcset con todos los anchos generados */
export const imageSrcset = (img: Imagen) => img.anchos.map((a) => `/media/${img.id}-${a}.webp ${a}w`).join(', ');

/** Alto proporcional a un ancho dado (para reservar el hueco y que la página no salte) */
export const heightFor = (img: Imagen, width: number) => Math.round((img.alto * width) / img.ancho);

/** Imagen para compartir en redes (RAD-69): 1200 x 630 en JPEG, la genera la API al subir la foto */
export const shareImageUrl = (img: Imagen) => `/media/${img.id}-og.jpg`;
