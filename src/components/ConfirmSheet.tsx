import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";

/** Bottom-sheet confirmation used for sensitive actions (slides up from the bottom). */
export function ConfirmSheet({ open, onOpenChange, title, description, confirmLabel, cancelLabel = "Annuler", danger, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string | undefined;
  confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-xl rounded-t-3xl border-border bg-popover">
        <DrawerHeader className="text-center">
          <DrawerTitle className="font-display text-xl">{title}</DrawerTitle>
          {description && <DrawerDescription>{description}</DrawerDescription>}
        </DrawerHeader>
        <DrawerFooter className="pb-8">
          <Button variant={danger ? "destructive" : "default"} size="lg" onClick={() => { onConfirm(); onOpenChange(false); }}>{confirmLabel}</Button>
          <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)}>{cancelLabel}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
