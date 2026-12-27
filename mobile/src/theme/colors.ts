export interface ThemePalette {
  canvas: string;
  surface: string;
  pine: string;
  pineLight: string;
  emerald: string;
  emeraldSoft: string;
  saffron: string;
  saffronSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  violet: string;
  violetSoft: string;
  indigo: string;
  indigoSoft: string;
  text: string;
  muted: string;
  border: string;
  white: string;
}

export const LIGHT_COLORS: ThemePalette = {
  canvas: "#F4EFE6",
  surface: "#FCFBF7",
  pine: "#10201B",
  pineLight: "#1D3B32",
  emerald: "#0D7A62",
  emeraldSoft: "#E3F4EE",
  saffron: "#C84323",
  saffronSoft: "#FBEAE5",
  amber: "#B57D24",
  amberSoft: "#F9F0DC",
  rose: "#BE123C",
  roseSoft: "#FFF1F2",
  violet: "#6D28D9",
  violetSoft: "#F5F3FF",
  indigo: "#3F3D9E",
  indigoSoft: "#EEF2FF",
  text: "#181614",
  muted: "#766F65",
  border: "#DCD3C3",
  white: "#FFFFFF",
};

export const DARK_COLORS: ThemePalette = {
  canvas: "#0D1110",
  surface: "#141A18",
  pine: "#0A1612",
  pineLight: "#1A2B24",
  emerald: "#34C79B",
  emeraldSoft: "#122B23",
  saffron: "#EF6746",
  saffronSoft: "#2D1814",
  amber: "#E5AF56",
  amberSoft: "#2A2315",
  rose: "#FB7185",
  roseSoft: "#2D151B",
  violet: "#A78BFA",
  violetSoft: "#1F1A2E",
  indigo: "#8D8FF7",
  indigoSoft: "#1A1C33",
  text: "#F2EDE3",
  muted: "#958E82",
  border: "#25302C",
  white: "#FFFFFF",
};

export const COLORS = LIGHT_COLORS;
