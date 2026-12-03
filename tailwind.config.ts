import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        brand: {
          black: "#050505",
          charcoal: "#211D18",
          gold: "#E7CC8B",
          goldLight: "#F5E9CE",
          bronze: "#76531E",
          bronzeHover: "#5F4217",
          ivory: "#FAF7EF",
          white: "#FFFFFF",
          stone: "#E5DED1",
          stoneLight: "#F2EDE4",
          taupe: "#6B6256",
        },
        status: {
          paid: "#166534",
          paidBg: "#DCFCE7",
          pending: "#B45309",
          pendingBg: "#FEF3C7",
          cancelled: "#991B1B",
          cancelledBg: "#FEE2E2",
          blocked: "#475569",
          blockedBg: "#F1F5F9",
          syncFailed: "#DC2626",
          syncFailedBg: "#FEE2E2",
        },
      },
      fontFamily: {
        serif: [
          '"Airbnb Cereal VF"',
          "Circular",
          "-apple-system",
          "BlinkMacSystemFont",
          "Roboto",
          '"Helvetica Neue"',
          "sans-serif",
        ],
        sans: [
          '"Airbnb Cereal VF"',
          "Circular",
          "-apple-system",
          "BlinkMacSystemFont",
          "Roboto",
          '"Helvetica Neue"',
          "sans-serif",
        ],
        arabic: ['"Noto Sans Arabic"', '"Airbnb Cereal VF"', "Tahoma", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
};

export default config;
