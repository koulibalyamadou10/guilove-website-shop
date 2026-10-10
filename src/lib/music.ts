// GuiLove Music — Phase 1 (interface only, demo data, no paid API, no payment).
export const MUSIC_PRICE_GNF = 45000;
export const MAX_LYRICS_PROPOSALS = 3;

export const OCCASIONS = [
  { id: "amour", label: "Déclaration d’amour", icon: "💖", example: "Exemple : Je souhaite une chanson romantique pour Mariama. Depuis notre rencontre, elle rend ma vie plus belle. Je veux lui dire combien je l’aime." },
  { id: "anniversaire", label: "Anniversaire", icon: "🎂", example: "Exemple : Joyeux anniversaire à Aissatou ! Je lui souhaite beaucoup de bonheur, une longue vie et la réussite dans tous ses projets." },
  { id: "mariage", label: "Mariage", icon: "💍", example: "Exemple : Une chanson pour le mariage d’Alpha et Fatoumata. Célébrer leur union, leur famille et un avenir rempli d’amour." },
  { id: "couple", label: "Anniversaire de couple", icon: "🥂", example: "Exemple : Cinq ans d’amour avec Kadiatou. Rappeler notre premier rendez-vous et tout ce que nous avons construit ensemble." },
  { id: "amitie", label: "Amitié", icon: "🤝", example: "Exemple : Une chanson pour mon ami Ibrahima, toujours présent dans les bons et les mauvais moments. Merci pour ta fidélité." },
  { id: "pardon", label: "Demande de pardon", icon: "🕊️", example: "Exemple : Je veux demander pardon à Hawa. Je regrette mes mots, je tiens à elle et je veux reconstruire notre confiance." },
  { id: "merci", label: "Remerciement", icon: "🙏", example: "Exemple : Merci à ma mère, Mariama, pour tous ses sacrifices, son amour et ses conseils qui m’ont guidé toute ma vie." },
  { id: "pub", label: "Publicité entreprise", icon: "📣", example: "Exemple : Je veux une musique publicitaire pour GuiLove, une application de rencontre en Guinée. Présenter ses services et son slogan : Rencontrer, Connecter, Aimer." },
  { id: "autre", label: "Autre occasion", icon: "✨", example: "Exemple : Décrivez l’occasion, la personne concernée et le message que vous souhaitez faire entendre dans la chanson." },
] as const;

export const STYLES = [
  { id: "afrobeat", label: "Afrobeat romantique", icon: "🥁" },
  { id: "rnb", label: "RnB", icon: "🎙️" },
  { id: "rap", label: "Rap", icon: "🎤" },
  { id: "amapiano", label: "Amapiano", icon: "🎹" },
  { id: "zouk", label: "Zouk", icon: "🌴" },
  { id: "pop", label: "Pop", icon: "🎧" },
  { id: "acoustique", label: "Acoustique romantique", icon: "🎸" },
  { id: "douce", label: "Musique douce", icon: "🌙" },
  { id: "autre", label: "Autre style", icon: "🎼" },
] as const;

export const VOICES = [
  { id: "m", label: "Masculine", icon: "👨" },
  { id: "f", label: "Féminine", icon: "👩" },
  { id: "duo", label: "Duo homme et femme", icon: "👫" },
] as const;

export const LANGUAGES = [
  { id: "fr", label: "Français", icon: "🇫🇷" },
  { id: "en", label: "Anglais", icon: "🇬🇧" },
] as const;

export type MusicDraft = {
  occasion: string; name: string; text: string; style: string; customStyle: string;
  voice: string; language: string; lyrics: string; validatedLyrics: string | null;
  proposals: number; accepted: boolean; versions?: string[];
};

export const emptyDraft: MusicDraft = {
  occasion: "", name: "", text: "", style: "", customStyle: "", voice: "", language: "",
  lyrics: "", validatedLyrics: null, proposals: 0, accepted: false, versions: [],
};

export const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? "—";

/** Detects text already written as lyrics (several short lines or section tags). */
export function looksLikeLyrics(t: string) {
  const lines = t.split("\n").filter((l) => l.trim());
  return /\[(couplet|refrain|verse|chorus|intro|outro)/i.test(t) || lines.length >= 6;
}

/** DEMO ONLY — local template lyrics; replaced by a real text AI in Phase 2. */
export function demoLyrics(d: MusicDraft, version: number): string {
  const n = d.name.trim() || "toi";
  if (d.language === "en") {
    const hooks = [`${n}, you light up my world`, `${n}, this song is for you`, `Oh ${n}, forever and always`];
    const h = hooks[(version - 1) % 3];
    return `[Intro]\nThis one is for ${n}...\n\n[Verse 1]\nEvery single day I think of you\nEvery word I say is something true\n\n[Chorus]\n${h}\n${h}\nWith every beat my heart is yours\n\n[Verse 2]\nThrough the sun and through the rain\nYou're the reason I sing again\n\n[Chorus]\n${h}\n${h}\n\n[Outro]\n${n}... always.`;
  }
  const hooks = [`${n}, tu illumines ma vie`, `${n}, cette chanson est pour toi`, `Oh ${n}, pour toujours et à jamais`];
  const h = hooks[(version - 1) % 3];
  return `[Intro]\nCelle-ci est pour ${n}...\n\n[Couplet 1]\nChaque jour je pense à toi\nChaque mot que je dis vient du cœur\n\n[Refrain]\n${h}\n${h}\nÀ chaque battement mon cœur est à toi\n\n[Couplet 2]\nSous le soleil ou sous la pluie\nTu es la raison de ma mélodie\n\n[Refrain]\n${h}\n${h}\n\n[Outro]\n${n}... pour toujours.`;
}

export type DemoSong = {
  id: string; reference: string; title: string; occasion: string; created_at: string;
  price_gnf: number; payment_status: "demo"; generation_status: "completed";
  style: string; voice: string; language: string; lyrics: string;
};

const SONGS_KEY = "guilove-music-demo-songs";
export function loadDemoSongs(): DemoSong[] {
  try { return JSON.parse(localStorage.getItem(SONGS_KEY) ?? "[]"); } catch { return []; }
}
export function saveDemoSong(s: DemoSong) {
  localStorage.setItem(SONGS_KEY, JSON.stringify([s, ...loadDemoSongs()].slice(0, 20)));
}
