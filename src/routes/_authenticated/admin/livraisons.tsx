import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { addDays, todayConakry } from "@/lib/admin";
import { DeliveryCalendar } from "./index";

export const Route = createFileRoute("/_authenticated/admin/livraisons")({ component: Page });

function Page() {
  const [from, setFrom] = useState(todayConakry());
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">Livraisons</h1>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm" />
        <button className="text-sm text-accent" onClick={() => setFrom(addDays(from, -7))}>← Semaine précédente</button>
        <button className="text-sm text-accent" onClick={() => setFrom(addDays(from, 7))}>Semaine suivante →</button>
      </div>
      <p className="text-sm text-muted-foreground">Cliquez sur une commande pour affecter le livreur et l’accompagnateur, confirmer ou reporter la date et suivre la livraison.</p>
      <DeliveryCalendar from={from} to={addDays(from, 6)} />
    </div>
  );
}
