// GuiLove Music — Phase 2 DEMO lyrics engine. 100 % local: no API, no network, no cost.
import type { MusicDraft } from "./music";

type Theme = { intro: string; v1: string[]; v2: string[]; hooks: string[]; bridge: string[]; outro: string };

const FR: Record<string, Theme> = {
  amour: { intro: "Écoute bien, {n}, cette chanson vient du cœur", v1: ["Depuis le jour où tes yeux ont croisé les miens", "Ma vie a pris les couleurs d’un matin serein", "Ton sourire est la lumière de mes chemins"], v2: ["Quand la nuit tombe, c’est ton nom que je murmure", "Mon amour pour toi est la plus belle aventure", "Avec toi chaque promesse devient sûre"], hooks: ["{n}, tu illumines ma vie", "{n}, mon cœur bat pour toi", "Oh {n}, je t’aime pour toujours"], bridge: ["Si le monde s’arrête, je resterai là", "Ma main dans ta main, toujours avec toi"], outro: "{n}… mon amour, pour toujours." },
  anniversaire: { intro: "Aujourd’hui c’est ta fête, {n} !", v1: ["Une année de plus, une étoile qui brille", "Autour de toi les rires et toute la famille", "Que la joie t’accompagne et que ton cœur pétille"], v2: ["Que tes rêves s’envolent et deviennent réalité", "Bonheur, santé, réussite à volonté", "Cette chanson t’est offerte pour célébrer"], hooks: ["Joyeux anniversaire, {n}", "{n}, c’est ton jour, c’est ta fête", "Bonne fête {n}, longue vie à toi"], bridge: ["Souffle tes bougies, fais un vœu ce soir", "La vie t’appartient, garde l’espoir"], outro: "Joyeux anniversaire, {n} !" },
  mariage: { intro: "Pour l’union de {n}, que la fête commence", v1: ["Deux cœurs se sont trouvés, deux familles s’unissent", "Devant tous vos proches vos promesses s’accomplissent", "Que la paix et l’amour toujours vous bénissent"], v2: ["Main dans la main vous bâtirez votre maison", "Avec patience, respect et grande affection", "Votre amour sera notre plus belle chanson"], hooks: ["Vive les mariés, {n}", "{n}, pour la vie ensemble", "Oh {n}, un amour béni"], bridge: ["Que Dieu protège ce foyer qui commence", "Que vos enfants grandissent dans l’abondance"], outro: "Longue vie aux mariés, {n} !" },
  couple: { intro: "Encore une année d’amour avec toi, {n}", v1: ["Je me souviens de notre premier rendez-vous", "Le temps a passé mais je suis toujours fou de vous", "Chaque souvenir avec toi est un bijou"], v2: ["On a traversé les tempêtes et les beaux jours", "Construit ensemble pierre après pierre notre amour", "Et je choisirais encore toi, toujours"], hooks: ["{n}, on continue ensemble", "{n}, mon amour qui dure", "Oh {n}, toi et moi pour la vie"], bridge: ["Les années passent, notre flamme reste", "Tu es mon présent, mon futur, le reste"], outro: "{n}… à nous, pour toujours." },
  amitie: { intro: "Celle-ci est pour toi, mon ami {n}", v1: ["Dans les bons moments tu étais toujours là", "Dans les jours difficiles tu m’as tendu les bras", "Un ami comme toi, on n’en trouve pas"], v2: ["Les rires, les galères, on a tout partagé", "Ta fidélité m’a toujours protégé", "Notre amitié rien ne pourra la changer"], hooks: ["{n}, mon ami pour la vie", "Merci {n}, toujours fidèle", "{n}, frère de cœur"], bridge: ["Où que la vie nous mène", "Notre amitié reste la même"], outro: "Merci {n}, pour tout." },
  pardon: { intro: "{n}, laisse-moi te parler avec le cœur", v1: ["Mes mots ont blessé celle que j’aime le plus", "Je regrette chaque instant où je t’ai déçue", "Sans toi mes jours sont gris, je suis perdu"], v2: ["Donne-moi une chance de reconstruire la confiance", "Je veux réparer, effacer cette distance", "Mon cœur demande pardon en silence"], hooks: ["Pardonne-moi, {n}", "{n}, reviens vers moi", "Oh {n}, je tiens à toi"], bridge: ["Je ferai mieux, je te le promets", "Ton bonheur est tout ce que je souhaite"], outro: "Pardon, {n}… je t’aime." },
  merci: { intro: "{n}, cette chanson pour te dire merci", v1: ["Pour tous tes sacrifices, pour ton amour sans fin", "Pour chaque conseil qui a guidé mon chemin", "Tu m’as tenu la main jusqu’à demain"], v2: ["Ce que je suis aujourd’hui, je te le dois", "Ta patience et ta force, je les garde en moi", "Mille fois merci ne suffiront pas"], hooks: ["Merci {n}, du fond du cœur", "{n}, ma reconnaissance", "Oh {n}, merci pour tout"], bridge: ["Que Dieu te garde et te bénisse", "Que ta vie toujours s’embellisse"], outro: "Merci, {n}." },
  pub: { intro: "{n} ! {n} ! Écoutez bien…", v1: ["Vous cherchez la qualité, la confiance au quotidien", "{n} est là pour vous, on s’occupe de tout bien", "Le service qui vous ressemble, c’est le bon choix demain"], v2: ["Rapide, fiable, toujours à vos côtés", "Une équipe passionnée pour vous accompagner", "{n}, la référence en Guinée"], hooks: ["{n}, le bon choix", "Avec {n}, c’est mieux", "{n}, on y va !"], bridge: ["Rejoignez-nous aujourd’hui", "{n}, la différence est ici"], outro: "{n} — essayez-le dès aujourd’hui !" },
  autre: { intro: "Cette chanson est pour toi, {n}", v1: ["Chaque mot que j’écris porte ton prénom", "Un message sincère, une douce intention", "Pour toi aujourd’hui cette chanson"], v2: ["Ce moment précieux restera gravé", "Une mélodie pour tout te raconter", "Un souvenir qu’on pourra garder"], hooks: ["{n}, cette chanson est pour toi", "{n}, écoute mon cœur", "Oh {n}, pour toujours"], bridge: ["Que la musique dise ce que je ressens", "Pour toi, aujourd’hui et maintenant"], outro: "{n}… pour toi." },
};

const STYLE_TAG: Record<string, string> = {
  afrobeat: "Oh oh oh, bouge doucement", rnb: "Yeah, baby…", rap: "Yo, écoute le flow", amapiano: "Ah yeah, log drum", zouk: "Doucement, collé-serré", pop: "Na na na", acoustique: "Juste ma guitare et ma voix", douce: "Tout doux…",
};

const fill = (s: string, n: string) => s.split("{n}").join(n);

/** Extracts a meaningful short phrase from the client's description to weave into the lyrics. */
function keyPhrase(text: string): string | null {
  const s = text.split(/[.!?\n]/).map((x) => x.trim()).filter((x) => x.length >= 12 && x.length <= 90 && !/^exemple/i.test(x));
  return s[1] ?? s[0] ?? null;
}

export function demoLyricsV2(d: MusicDraft, version: number): string {
  const n = d.name.trim() || "toi";
  const t = FR[d.occasion] ?? FR.autre;
  const i = (version - 1) % 3;
  const h = fill(t.hooks[i], n);
  const tag = STYLE_TAG[d.style] ?? (d.customStyle.trim() ? `Style ${d.customStyle.trim()}` : "");
  const phrase = keyPhrase(d.text);
  const rot = <T,>(a: T[]) => [...a.slice(i % a.length), ...a.slice(0, i % a.length)];
  const v1 = rot(t.v1).map((l) => fill(l, n));
  const v2 = rot(t.v2).map((l) => fill(l, n));
  if (phrase && version !== 3) v2.push(phrase.charAt(0).toUpperCase() + phrase.slice(1));
  const duo = d.voice === "duo";
  const parts = [
    `[Intro]${duo ? " (Duo)" : ""}`, tag, fill(t.intro, n), "",
    `[Couplet 1]${duo ? " (Voix 1)" : ""}`, ...v1, "",
    "[Refrain]", h, h, i === 1 ? "Ce soir je chante juste pour toi" : "À chaque battement mon cœur est là", "",
    `[Couplet 2]${duo ? " (Voix 2)" : ""}`, ...v2, "",
    "[Refrain]", h, h, "",
  ];
  if (version >= 2) parts.push("[Pont]", ...t.bridge.map((l) => fill(l, n)), "");
  parts.push("[Outro]", fill(t.outro, n));
  const out = parts.filter((l, k) => !(l === "" && parts[k - 1] === "") && !(l === "" && k === 1)).join("\n").replace(/\n{3,}/g, "\n\n");
  return d.language === "en" ? `[Note démo : version anglaise simulée, paroles en français pour l’aperçu]\n\n${out}` : out;
}
