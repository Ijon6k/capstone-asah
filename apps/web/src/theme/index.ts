import { createTheme, MantineColorsTuple } from "@mantine/core";

// 10-shade scale for Codeva Emerald (official brand green)
const codeva: MantineColorsTuple = [
  "#ECFDF5", // 0: tint
  "#D1FAE5", // 1: subtle bg
  "#A7F3D0", // 2: light badge bg
  "#6EE7B7", // 3: border light
  "#34D399", // 4: active hover
  "#10B981", // 5: dark mode primary
  "#059669", // 6: light mode primary (main brand green)
  "#047857", // 7: hover dark
  "#065F46", // 8: deep green
  "#064E3B", // 9: darkest green
];

// Dark charcoal scale for elevated surfaces in dark mode
const charcoal: MantineColorsTuple = [
  "#F5F6F5",
  "#E5E8E6",
  "#C7CDC9",
  "#9BA39F",
  "#6E7672",
  "#4A514D",
  "#2C3430",
  "#222826",
  "#1A1E1D",
  "#121514",
];

export const theme = createTheme({
  colors: {
    codeva,
    charcoal,
  },
  primaryColor: "codeva",
  primaryShade: { light: 6, dark: 5 },
  defaultRadius: "md",
  fontFamily:
    "var(--font-plus-jakarta), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  headings: {
    fontFamily:
      "var(--font-plus-jakarta), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    fontWeight: "700",
  },
  components: {
    Button: {
      defaultProps: {
        radius: "md",
      },
    },
    TextInput: {
      defaultProps: {
        radius: "md",
      },
    },
    Select: {
      defaultProps: {
        radius: "md",
      },
    },
    Textarea: {
      defaultProps: {
        radius: "md",
      },
    },
    Card: {
      defaultProps: {
        radius: "md",
        withBorder: true,
      },
    },
    Paper: {
      defaultProps: {
        radius: "md",
      },
    },
    Badge: {
      defaultProps: {
        radius: "sm",
      },
    },
    Accordion: {
      defaultProps: {
        radius: "md",
      },
    },
    Modal: {
      defaultProps: {
        radius: "md",
      },
    },
  },
});
