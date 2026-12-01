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
        uc: {
          coral: "#E16956",
          coralLight: "#F08C7B",
          coralSoft: "#FDEEEB",
          tile: "#F6F6F7",
          ink: "#161616",
          muted: "#6E6E73",
          emerald: "#0F7B53",
          purple: "#6E42E5",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
