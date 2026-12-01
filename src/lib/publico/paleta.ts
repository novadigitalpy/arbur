/** Paleta "Un color por oficio". Fuente única para el código; el CSS equivalente vive en globals.css. */
export const COLORES_CATEGORIA = {
  hogar: { base: "#C2410C", sobre: "#FFFFFF", tinte: "#F9ECE7", texto: "#B23C0B", claro: "#DA8D6D" },
  construccion: { base: "#B45309", sobre: "#FFFFFF", tinte: "#F8EEE6", texto: "#A64C08", claro: "#D2986B" },
  electricidad: { base: "#EAB308", sobre: "#0F0B2E", tinte: "#FDF7E6", texto: "#8E6D06", claro: "#F0CA52" },
  jardineria: { base: "#4D7C0F", sobre: "#FFFFFF", tinte: "#EDF2E7", texto: "#47720E", claro: "#8BAA63" },
  limpieza: { base: "#047857", sobre: "#FFFFFF", tinte: "#E6F2EE", texto: "#047857", claro: "#68AE9A" },
  mascotas: { base: "#0E7490", sobre: "#FFFFFF", tinte: "#E7F1F4", texto: "#0E7490", claro: "#6EACBC" },
  plomeria: { base: "#0369A1", sobre: "#FFFFFF", tinte: "#E6F0F6", texto: "#0369A1", claro: "#68A5C7" },
  tecnologia: { base: "#1D4ED8", sobre: "#FFFFFF", tinte: "#E8EDFB", texto: "#1D4ED8", claro: "#839EEA" },
  clases: { base: "#4338CA", sobre: "#FFFFFF", tinte: "#ECEBFA", texto: "#4338CA", claro: "#A19CE4" },
  automotriz: { base: "#6D28D9", sobre: "#FFFFFF", tinte: "#F0EAFB", texto: "#6D28D9", claro: "#B694EC" },
  belleza: { base: "#A21CAF", sobre: "#FFFFFF", tinte: "#F6E8F7", texto: "#A21CAF", claro: "#D08ED7" },
  pintura: { base: "#BE185D", sobre: "#FFFFFF", tinte: "#F8E8EF", texto: "#BE185D", claro: "#DE8CAE" },
  eventos: { base: "#BE123C", sobre: "#FFFFFF", tinte: "#F8E7EC", texto: "#BE123C", claro: "#DE889E" },
  otros: { base: "#475569", sobre: "#FFFFFF", tinte: "#EDEEF0", texto: "#475569", claro: "#9AA2AC" },
} as const;
export type ColorClave = keyof typeof COLORES_CATEGORIA;
export const COLOR_POR_DEFECTO: ColorClave = "otros";
/** Devuelve una clave de color válida (las categorías nuevas del admin eligen una de la paleta). */
export function colorDe(clave: string | null | undefined): ColorClave {
  return clave && clave in COLORES_CATEGORIA ? (clave as ColorClave) : COLOR_POR_DEFECTO;
}
export const TINTA = "#0F0B2E";
export const MARCA = "#6D28D9";
