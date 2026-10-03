export const formatGNF = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(n).replace(/\u202f/g, " ") + " FG";

export const GUILOVE_TEAM_PHONE = "+224 627 14 14 88";
