import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Identidad Arburt (M2): tinta oscura, papel cálido y violeta de marca.
        tinta: "#0F0B2E",
        papel: "#FAF8F5",
        linea: "#E7E3DC",
        gris: "#5B5870",
        marca: { DEFAULT: "#6D28D9", oscuro: "#5B21B6", tinte: "#F3EEFF" },
        // Acento de la categoría en pantalla: se activa con data-cat="<color>" (ver globals.css).
        cat: {
          base: "var(--cat-base)",
          sobre: "var(--cat-sobre)",
          tinte: "var(--cat-tinte)",
          texto: "var(--cat-texto)",
          claro: "var(--cat-claro)",
        },
      },
      fontFamily: { sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
