import { useState } from "react";
import { ChevronDown, Gift, Heart, MessageSquareHeart, PhoneCall, CreditCard, Truck, UserRound, MapPinOff, ListChecks, ShieldQuestion } from "lucide-react";

const STEPS = [
  { icon: Gift, t: "Choisissez votre cadeau", d: "Sélectionnez les articles que vous souhaitez offrir et ajoutez-les à votre composition." },
  { icon: UserRound, t: "Indiquez le destinataire", d: "Entrez simplement son nom et son numéro de téléphone. Vous n’avez pas besoin de connaître son adresse." },
  { icon: MessageSquareHeart, t: "Ajoutez votre message", d: "Écrivez un message personnel et choisissez si vous souhaitez révéler votre identité immédiatement, après la remise, ou rester anonyme." },
  { icon: Truck, t: "Choisissez la livraison", d: "Sélectionnez une livraison simple ou romantique, puis choisissez la date et le créneau souhaités." },
  { icon: CreditCard, t: "Vérifiez et payez", d: "Contrôlez votre commande, le montant total et les informations saisies, puis effectuez le paiement." },
  { icon: PhoneCall, t: "GuiLove Team contacte le destinataire", d: "Une fois le paiement confirmé, notre équipe appelle le destinataire pour lui annoncer qu’un cadeau lui est destiné et vérifier s’il accepte de le recevoir." },
  { icon: MapPinOff, t: "Nous organisons la remise", d: "Si le destinataire accepte, GuiLove Team lui demande directement son adresse et les informations nécessaires pour la livraison. Ces informations restent privées et ne sont pas communiquées à l’expéditeur." },
  { icon: Heart, t: "Le cadeau est livré", d: "Notre équipe organise la remise selon le type de livraison choisi. Pour une livraison romantique, la présentation spéciale prévue est réalisée au moment de la remise." },
  { icon: ListChecks, t: "Vous suivez tout depuis “Mes cadeaux”", d: "Vous pouvez voir l’avancement de votre commande, les messages de GuiLove Team et le statut de la livraison." },
];

export function HowItWorks() {
  const [open, setOpen] = useState(false);
  return (
    <section className="mx-auto max-w-2xl px-4 pt-8">
      <div className="rounded-3xl border border-border bg-card p-5 shadow-card sm:p-7">
        <h2 className="text-2xl">Comment ça marche ?</h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="pressable mt-3 inline-flex items-center gap-2 rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-secondary-foreground">
          {open ? "Réduire" : "Voir comment ça marche"}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="fade-up mt-6">
            <div className="mb-6 aspect-video w-full overflow-hidden rounded-2xl border border-border bg-muted">
              <iframe
                className="h-full w-full"
                src="https://www.youtube-nocookie.com/embed/qYHpuExb4RY?rel=0"
                title="Comment ça marche ? — GuiLove Gifts"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
            <ol className="relative space-y-5">
              {STEPS.map(({ icon: Icon, t, d }, i) => (
                <li key={t} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-gradient text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]">{i + 1}</span>
                    {i < STEPS.length - 1 && <span className="mt-1 w-px flex-1 bg-border" />}
                  </div>
                  <div className="pb-1">
                    <p className="flex items-center gap-2 font-semibold"><Icon className="h-4 w-4 shrink-0 text-accent" />{t}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-6 rounded-2xl bg-secondary p-4">
              <p className="flex items-center gap-2 font-semibold text-secondary-foreground"><ShieldQuestion className="h-4 w-4" />Et si le destinataire refuse ?</p>
              <p className="mt-2 text-sm text-muted-foreground">Si le destinataire refuse le cadeau, la commande passe en remboursement selon les conditions prévues.</p>
              <p className="mt-2 text-sm text-muted-foreground">Si nous n’arrivons simplement pas à le joindre, cela n’est pas considéré comme un refus : GuiLove Team peut réessayer de le contacter ou organiser une nouvelle tentative.</p>
            </div>
            <p className="mt-6 text-center font-display text-lg italic">Vous choisissez le cadeau. GuiLove Team s’occupe de créer l’émotion. ❤️</p>
          </div>
        )}
      </div>
    </section>
  );
}
