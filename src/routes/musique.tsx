import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Download, Music2, RefreshCw, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { SiteHeader } from "@/components/SiteHeader";
import { formatGNF } from "@/lib/format";
import {
  LANGUAGES, MAX_LYRICS_PROPOSALS, MUSIC_PRICE_GNF, OCCASIONS, STYLES, VOICES,
  demoLyrics, emptyDraft, labelOf, looksLikeLyrics, saveDemoSong, type MusicDraft,
} from "@/lib/music";
import { demoLyricsV2 } from "@/lib/music-lyrics-demo";
import { useServerFn } from "@tanstack/react-start";
import { useAuthUser } from "@/hooks/use-auth";
import { createMusicOrder, initiateMusicPayment } from "@/lib/music.functions";

export const Route = createFileRoute("/musique")({
  head: () => ({
    meta: [
      { title: "GuiLove Music — Chanson personnalisée par IA" },
      { name: "description", content: "Transformez vos émotions en musique : une chanson personnalisée pour 45 000 FG." },
      { property: "og:title", content: "GuiLove Music — Transformez vos émotions en musique" },
      { property: "og:description", content: "Offrez une chanson personnalisée créée avec l’intelligence artificielle." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MusicPage,
});

const DRAFT_KEY = "guilove-music-draft";
const STEPS = ["Occasion", "Personnalisation", "Style", "Voix & langue", "Paroles", "Paiement"];

/** Returns a plain-French problem description, or null when lyrics are valid. */
function checkLyrics(raw: string): string | null {
  const t = raw.trim();
  if (!t) return "Les paroles sont vides : écrivez quelques lignes ou rétablissez la proposition.";
  if (t.replace(/\s/g, "").length < 20) return "Les paroles sont trop courtes : ajoutez au moins une ou deux phrases.";
  const lines = t.split("\n").filter((l) => l.trim());
  if (lines.length < 2) return "Écrivez vos paroles sur au moins deux lignes (allez à la ligne entre les phrases).";
  if (t.length > 3000) return "Les paroles sont trop longues : 3 000 caractères maximum.";
  return null;
}
/** Suggested tidy-up (applied only when the client clicks). */
function fixLyrics(raw: string): string {
  let t = raw.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  if (t.split("\n").filter((l) => l.trim()).length < 2) t = t.split(/(?<=[.!?,;])\s+/).join("\n");
  return t.slice(0, 3000);
}

function OptionCard({ selected, onClick, icon, label }: { selected: boolean; onClick: () => void; icon: string; label: string }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onClick}
      className={`pressable relative flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center text-sm font-medium transition ${selected ? "border-success bg-success/10 text-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"}`}>
      {selected && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-success text-success-foreground"><Check className="h-3 w-3" /></span>}
      <span className="text-2xl" aria-hidden>{icon}</span>{label}
    </button>
  );
}

function MusicPage() {
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [d, setD] = useState<MusicDraft>(emptyDraft);
  const [phase, setPhase] = useState<"form" | "generating" | "done">("form");
  const [elapsed, setElapsed] = useState(0);
  const loaded = useRef(false);
  const { user } = useAuthUser();
  const createOrder = useServerFn(createMusicOrder);
  const initPay = useServerFn(initiateMusicPayment);
  const [payer, setPayer] = useState("+224");
  const [email, setEmail] = useState("");
  useEffect(() => { if (user?.email && !email) setEmail(user.email); }, [user, email]);
  const emailOk = /^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(email.trim());
  const [testBusy, setTestBusy] = useState(false);
  const payerOk = /^\+?[0-9]{8,15}$/.test(payer.replace(/\s/g, "")) && payer.replace(/\D/g, "").length >= 9;

  async function payDjomy() {
    if (testBusy || !d.validatedLyrics) return;
    if (!payerOk) { toast.error("Indiquez le numéro Mobile Money qui va payer."); return; }
    if (!emailOk) { toast.error("Indiquez une adresse e-mail valide pour recevoir votre musique."); return; }
    setTestBusy(true);
    try {
      const o = await createOrder({ data: { occasion: occ?.label ?? "", name: d.name.trim(), style: styleLabel, voice: labelOf(VOICES, d.voice), language: labelOf(LANGUAGES, d.language), lyrics: d.validatedLyrics, email: email.trim() } });
      sessionStorage.setItem(`guilove-music-token:${o.reference}`, o.accessToken);
      const r = await initPay({ data: { reference: o.reference, token: o.accessToken, payerPhone: payer.replace(/\s/g, "") } });
      sessionStorage.removeItem(DRAFT_KEY);
      window.location.assign(r.redirectUrl);
    } catch (e) { toast.error((e as Error).message); } finally { setTestBusy(false); }
  }

  useEffect(() => {
    try { const s = sessionStorage.getItem(DRAFT_KEY); if (s) { setD({ ...emptyDraft, ...JSON.parse(s) }); } } catch { /* ignore */ }
    loaded.current = true;
  }, []);
  useEffect(() => { if (loaded.current) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); }, [d]);

  const set = (p: Partial<MusicDraft>) => setD((x) => ({ ...x, ...p }));
  const occ = OCCASIONS.find((o) => o.id === d.occasion);
  const styleLabel = d.style === "autre" ? (d.customStyle.trim() || "Autre style") : labelOf(STYLES, d.style);

  // Automatic lyrics check: same rules for generated and edited lyrics.
  const lyricsIssue = checkLyrics(d.lyrics);
  const [checkedText, setCheckedText] = useState<string | null>(null);
  const checking = !!d.lyrics && checkedText !== d.lyrics && d.validatedLyrics !== d.lyrics;
  useEffect(() => {
    if (!d.lyrics || d.validatedLyrics === d.lyrics) return;
    const t = setTimeout(() => {
      setCheckedText(d.lyrics);
      setD((x) => checkLyrics(x.lyrics) ? { ...x, validatedLyrics: null, accepted: false } : { ...x, validatedLyrics: x.lyrics, accepted: true });
    }, 700);
    return () => clearTimeout(t);
  }, [d.lyrics, d.validatedLyrics]);
  const lyricsOk = !checking && !!d.validatedLyrics && d.validatedLyrics === d.lyrics;

  const canNext = [
    !!d.occasion,
    d.name.trim().length >= 2 && d.text.trim().length >= 10,
    !!d.style && (d.style !== "autre" || d.customStyle.trim().length >= 2),
    !!d.voice && !!d.language,
    lyricsOk && d.accepted,
    true,
  ][step];

  function go(n: number) { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); }

  function generateLyrics() {
    if (d.proposals >= MAX_LYRICS_PROPOSALS) return;
    if (d.lyrics && d.lyrics !== d.validatedLyrics && d.proposals > 0 &&
      !window.confirm("Remplacer vos paroles modifiées par une nouvelle proposition ?")) return;
    const v = d.proposals + 1;
    const lyrics = v === 1 && looksLikeLyrics(d.text) ? d.text : d.language === "en" ? demoLyrics(d, v) : demoLyricsV2(d, v);
    set({ lyrics, proposals: v, versions: [...(d.versions ?? []), lyrics], validatedLyrics: null, accepted: false });
  }

  function pay() {
    setPhase("generating"); setElapsed(0);
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    setTimeout(() => {
      clearInterval(t);
      saveDemoSong({
        id: crypto.randomUUID(), reference: `DEMO-${Date.now().toString(36).toUpperCase()}`,
        title: `Chanson pour ${d.name.trim()}`, occasion: occ?.label ?? "", created_at: new Date().toISOString(),
        price_gnf: MUSIC_PRICE_GNF, payment_status: "demo", generation_status: "completed",
        style: styleLabel, voice: labelOf(VOICES, d.voice), language: labelOf(LANGUAGES, d.language), lyrics: d.validatedLyrics ?? "",
      });
      sessionStorage.removeItem(DRAFT_KEY);
      setPhase("done");
    }, 6000);
  }

  const demoToast = () => toast.info("Aperçu de démonstration : aucun fichier MP3 réel n’est encore généré.");

  if (!started) {
    return (
      <div className="min-h-screen pb-16"><SiteHeader />
        <section className="mx-auto max-w-2xl px-4 pt-12 text-center">
          <div className="fade-up mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-rose-gradient text-primary-foreground shadow-[var(--shadow-glow)]"><Music2 className="h-9 w-9" /></div>
          <h1 className="fade-up mt-6 text-4xl sm:text-5xl">GuiLove <em className="text-primary">Music</em></h1>
          <p className="mt-3 text-lg text-accent">« Transformez vos émotions en musique. »</p>
          <p className="mx-auto mt-5 max-w-xl text-muted-foreground">Offrez une chanson personnalisée pour déclarer votre amour, célébrer un anniversaire, remercier une personne spéciale ou promouvoir votre entreprise. Grâce à l’intelligence artificielle, GuiLove Music transforme vos messages et vos idées en musique.</p>
          <div className="mx-auto mt-6 inline-flex flex-col rounded-2xl border border-primary/30 bg-card px-6 py-3">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">Prix unique</span>
            <span className="font-display text-2xl">{formatGNF(MUSIC_PRICE_GNF)}</span>
            <span className="text-xs text-muted-foreground">par chanson personnalisée</span>
          </div>
          <div><button type="button" onClick={() => setStarted(true)} data-testid="music-start"
            className="pressable mt-8 inline-flex items-center gap-2 rounded-full bg-rose-gradient px-7 py-3.5 font-bold text-primary-foreground shadow-[var(--shadow-glow)]">
            Créer ma musique <ArrowRight className="h-4 w-4" /></button></div>
          <p className="mt-4 text-xs text-muted-foreground">Version de démonstration — aucun paiement ni génération réelle.</p>
        </section>
      </div>
    );
  }

  if (phase !== "form") {
    return (
      <div className="min-h-screen pb-16"><SiteHeader />
        <section className="mx-auto max-w-xl px-4 pt-12 text-center">
          {phase === "generating" ? (<>
            <div className="mx-auto flex h-20 items-end justify-center gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => <span key={i} className="w-2.5 animate-pulse rounded-full bg-rose-gradient" style={{ height: `${30 + ((i * 37) % 50)}%`, animationDelay: `${i * 150}ms` }} />)}
            </div>
            <h1 className="mt-6 text-3xl">🎵 Musique en cours de création…</h1>
            <p className="mt-3 text-muted-foreground">Votre musique personnalisée est en cours de préparation par notre intelligence artificielle. Temps estimé : jusqu’à 3 minutes. Veuillez rester sur cette page.</p>
            <p className="mt-4 font-mono text-sm">Temps écoulé : {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</p>
            <div className="mx-auto mt-3 h-1.5 max-w-xs overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-rose-gradient transition-all" style={{ width: `${Math.min(95, elapsed * 16)}%` }} /></div>
            <p className="mt-2 text-xs text-muted-foreground">{elapsed < 2 ? "Paiement confirmé (démo)" : elapsed < 4 ? "En file d’attente" : "Composition en cours"}</p>
          </>) : (<>
            <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-success/15 text-success"><Check className="h-10 w-10" /></div>
            <h1 className="mt-6 text-3xl">Félicitations ! Votre musique personnalisée est prête !</h1>
            <p className="mt-2 text-sm text-muted-foreground">Aperçu de démonstration — aucun fichier réel n’a été généré.</p>
            <div className="mt-6 rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-3"><button type="button" onClick={demoToast} aria-label="Écouter" className="pressable grid h-12 w-12 place-items-center rounded-full bg-rose-gradient text-primary-foreground"><Music2 className="h-5 w-5" /></button>
                <div className="h-1.5 flex-1 rounded-full bg-secondary" /><span className="text-xs text-muted-foreground">0:00</span></div>
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
              <button type="button" onClick={demoToast} className="pressable inline-flex items-center gap-1.5 rounded-full bg-rose-gradient px-4 py-2 text-primary-foreground"><Music2 className="h-4 w-4" /> Écouter</button>
              <button type="button" onClick={demoToast} className="pressable inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-2"><Download className="h-4 w-4" /> Télécharger MP3</button>
              <button type="button" onClick={demoToast} className="pressable inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-2"><Share2 className="h-4 w-4" /> Partager</button>
              <Link to="/mes-musiques" className="pressable inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2">Mes musiques</Link>
            </div>
          </>)}
        </section>
      </div>
    );
  }

  let body: ReactNode = null;
  if (step === 0) body = (
    <div role="radiogroup" aria-label="Occasion" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {OCCASIONS.map((o) => <OptionCard key={o.id} selected={d.occasion === o.id} onClick={() => set({ occasion: o.id })} icon={o.icon} label={o.label} />)}
    </div>);
  if (step === 1) body = (
    <div className="space-y-4">
      <label className="block space-y-1.5"><span className="text-sm font-medium">Nom de la personne ou de l’entreprise *</span>
        <input value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} placeholder="Exemple : Mariama Diallo, GuiLove, Sokogate…"
          className={`h-12 w-full rounded-xl border bg-card px-4 outline-none focus:border-primary ${d.name.trim().length >= 2 ? "border-success" : "border-border"}`} /></label>
      <label className="block space-y-1.5"><span className="text-sm font-medium">Texte de la musique *</span>
        <textarea value={d.text} onChange={(e) => set({ text: e.target.value })} maxLength={3000} rows={8} placeholder={occ?.example}
          className={`w-full rounded-xl border bg-card p-4 outline-none focus:border-primary ${d.text.trim().length >= 10 ? "border-success" : "border-border"}`} />
        <span className="text-xs text-muted-foreground">Décrivez ce que vous souhaitez entendre ou écrivez directement vos paroles.</span></label>
    </div>);
  if (step === 2) body = (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Style musical" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {STYLES.map((s) => <OptionCard key={s.id} selected={d.style === s.id} onClick={() => set({ style: s.id })} icon={s.icon} label={s.label} />)}
      </div>
      {d.style === "autre" && <input value={d.customStyle} onChange={(e) => set({ customStyle: e.target.value })} maxLength={60} placeholder="Indiquez votre style (ex. Highlife, Gospel…)"
        className={`h-12 w-full rounded-xl border bg-card px-4 outline-none focus:border-primary ${d.customStyle.trim().length >= 2 ? "border-success" : "border-border"}`} />}
    </div>);
  if (step === 3) body = (
    <div className="space-y-6">
      <div><h3 className="mb-3 font-medium">Voix souhaitée</h3>
        <div role="radiogroup" aria-label="Voix" className="grid grid-cols-3 gap-3">{VOICES.map((v) => <OptionCard key={v.id} selected={d.voice === v.id} onClick={() => set({ voice: v.id })} icon={v.icon} label={v.label} />)}</div>
        <p className="mt-2 text-xs text-muted-foreground">La voix est une préférence transmise à l’IA ; le rendu exact peut varier.</p></div>
      <div><h3 className="mb-3 font-medium">Langue</h3>
        <div role="radiogroup" aria-label="Langue" className="grid grid-cols-2 gap-3">{LANGUAGES.map((l) => <OptionCard key={l.id} selected={d.language === l.id} onClick={() => set({ language: l.id })} icon={l.icon} label={l.label} />)}</div></div>
    </div>);
  if (step === 4) {
    const fixed = lyricsIssue ? fixLyrics(d.lyrics) : null;
    const canFix = !!fixed && fixed !== d.lyrics && !checkLyrics(fixed);
    const lastProposal = d.versions?.[d.versions.length - 1];
    body = (
      <div className="space-y-5">
        <p role="note" data-testid="music-demo-banner" className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm"><strong>Mode démonstration :</strong> les paroles sont des propositions simulées, créées localement sans intelligence artificielle payante. Aucun véritable fichier audio n’est encore généré.</p>
        {!d.lyrics ? (
          <button type="button" onClick={generateLyrics} className="pressable flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-gradient py-4 font-bold text-primary-foreground shadow-[var(--shadow-glow)]">
            <Sparkles className="h-5 w-5" /> Générer les paroles de ma chanson</button>
        ) : (<>
          <div className="sticky top-2 z-10 space-y-2 rounded-2xl border border-border bg-background/95 p-3 backdrop-blur" aria-live="polite">
            {checking ? (
              <p data-testid="lyrics-status" className="flex items-center gap-2 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" /> Vérification automatique…</p>
            ) : lyricsOk ? (
              <p data-testid="lyrics-status" className="flex items-center gap-2 text-sm font-semibold text-success"><Check className="h-4 w-4" /> Paroles validées — Paroles prêtes ! Vous pouvez continuer.</p>
            ) : (
              <p data-testid="lyrics-status" className="text-sm text-destructive">{lyricsIssue}</p>
            )}
            <button type="button" disabled={!canNext} onClick={() => go(step + 1)} data-testid="music-next-top"
              className="pressable inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-success font-semibold text-success-foreground disabled:opacity-40">Suivant <ArrowRight className="h-4 w-4" /></button>
            {!checking && lyricsIssue && (
              <div className="flex flex-wrap gap-2 text-xs">
                {canFix && <button type="button" onClick={() => set({ lyrics: fixed! })} className="pressable rounded-full border border-success px-3 py-1.5 text-success">Corriger automatiquement</button>}
                {lastProposal && lastProposal !== d.lyrics && <button type="button" onClick={() => set({ lyrics: lastProposal })} className="pressable rounded-full border border-border px-3 py-1.5">Rétablir la proposition</button>}
              </div>)}
          </div>
          <p className="text-sm text-muted-foreground">Voici les paroles proposées. Vous pouvez les modifier librement : elles sont vérifiées automatiquement.</p>
          <div className="flex items-center justify-between text-xs"><span className="rounded-full bg-secondary px-3 py-1">Proposition {d.proposals} sur {MAX_LYRICS_PROPOSALS}</span>
            <button type="button" onClick={generateLyrics} disabled={d.proposals >= MAX_LYRICS_PROPOSALS} className="pressable inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 disabled:opacity-40"><RefreshCw className="h-3.5 w-3.5" /> {d.proposals >= MAX_LYRICS_PROPOSALS ? "3 propositions utilisées" : "Proposer une autre version"}</button></div>
          {(d.versions?.length ?? 0) > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Versions">
            {d.versions!.map((v, k) => <button key={k} type="button" onClick={() => set({ lyrics: v })}
              className={`pressable rounded-full border px-3 py-1 text-xs ${d.lyrics === v ? "border-primary bg-primary/10" : "border-border"}`}>Version {k + 1}</button>)}
            {d.versions!.includes(d.lyrics) ? null : <span className="rounded-full bg-secondary px-3 py-1 text-xs">Version modifiée</span>}</div>}
          <textarea value={d.lyrics} onChange={(e) => set({ lyrics: e.target.value })} rows={16} aria-label="Paroles" maxLength={3000}
            className={`w-full rounded-xl border bg-card p-4 font-mono text-sm leading-relaxed outline-none focus:border-primary ${lyricsOk ? "border-success" : lyricsIssue && !checking ? "border-destructive" : "border-border"}`} />
          {lyricsOk && (
            <div className="rounded-2xl border border-border bg-card p-4 text-sm">
              <h3 className="mb-2 font-display text-lg">Récapitulatif</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                <dt className="text-muted-foreground">Occasion</dt><dd>{occ?.label}</dd>
                <dt className="text-muted-foreground">Nom</dt><dd>{d.name}</dd>
                <dt className="text-muted-foreground">Style</dt><dd>{styleLabel}</dd>
                <dt className="text-muted-foreground">Voix</dt><dd>{labelOf(VOICES, d.voice)}</dd>
                <dt className="text-muted-foreground">Langue</dt><dd>{labelOf(LANGUAGES, d.language)}</dd>
                <dt className="text-muted-foreground">Prix total</dt><dd className="font-semibold">{formatGNF(MUSIC_PRICE_GNF)}</dd>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">En cliquant sur « Suivant », vous confirmez vos informations et vos paroles, et acceptez les conditions de création. L’IA musicale peut présenter des variations de prononciation, d’interprétation et de rendu vocal.</p>
            </div>)}
        </>)}
      </div>);
  }
  if (step === 5) body = (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5 text-center">
        <p className="text-sm text-muted-foreground">Montant à payer</p><p className="font-display text-3xl">{formatGNF(MUSIC_PRICE_GNF)}</p>
        <p className="mt-1 text-xs text-muted-foreground">Paiement mobile via Djomy (Orange Money, MTN MoMo…)</p>
      </div>
      <p className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm"><strong>Important :</strong> après votre paiement, veuillez rester sur cette page jusqu’à la confirmation de votre commande et au lancement de la création de votre musique.</p>
      <label className="block space-y-1.5"><span className="text-sm font-medium">Adresse e-mail pour recevoir votre musique *</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" placeholder="vous@exemple.com" data-testid="music-email"
          className={`h-12 w-full rounded-xl border bg-card px-4 outline-none focus:border-primary ${emailOk ? "border-success" : "border-border"}`} />
        <span className="text-xs text-muted-foreground">Aucun compte n’est nécessaire : vous recevrez un lien privé pour écouter et télécharger votre chanson.</span></label>
      <label className="block space-y-1.5"><span className="text-sm font-medium">Numéro Mobile Money qui paie *</span>
        <input type="tel" value={payer} onChange={(e) => setPayer(e.target.value)} autoComplete="tel" placeholder="+224 6XX XX XX XX" data-testid="music-payer"
          className={`h-12 w-full rounded-xl border bg-card px-4 outline-none focus:border-primary ${payerOk ? "border-success" : "border-border"}`} /></label>
      <button type="button" onClick={payDjomy} disabled={testBusy || !emailOk || !payerOk} data-testid="music-pay"
        className="pressable w-full rounded-2xl bg-rose-gradient py-4 font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:opacity-50">{testBusy ? "Connexion sécurisée à Djomy…" : `Payer ${formatGNF(MUSIC_PRICE_GNF)} avec Djomy`}</button>
    </div>);

  return (
    <div className="min-h-screen pb-28"><SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <ol className="mb-6 flex gap-1.5" aria-label="Progression">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i < step ? "bg-success" : i === step ? "bg-rose-gradient" : "bg-secondary"}`} />
              <span className={`mt-1.5 hidden text-[11px] sm:block ${i === step ? "text-foreground" : "text-muted-foreground"}`}>{i < step ? "✓ " : ""}{s}</span>
            </li>))}
        </ol>
        <p className="text-xs uppercase tracking-widest text-accent">Étape {step + 1} sur 6</p>
        <h1 className="mb-5 mt-1 text-3xl">{["Choisissez l’occasion", "Personnalisez votre chanson", "Style musical", "Voix et langue", "Vos paroles", "Paiement et création"][step]}</h1>
        <div key={step} className="fade-up">{body}</div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl gap-3 px-4 py-3">
          <button type="button" onClick={() => step === 0 ? setStarted(false) : go(step - 1)} className="pressable inline-flex h-12 items-center gap-1.5 rounded-full border border-border px-5"><ArrowLeft className="h-4 w-4" /> Retour</button>
          {step < 5 && <button type="button" disabled={!canNext} onClick={() => go(step + 1)} data-testid="music-next"
            className="pressable inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-gradient font-semibold text-primary-foreground disabled:opacity-40">Suivant <ArrowRight className="h-4 w-4" /></button>}
        </div>
      </div>
    </div>
  );
}
