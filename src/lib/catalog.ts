import { useEffect } from "react";
import { useQueryClient, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price_gnf: number;
  stock_physical: number;
  stock_reserved: number;
  low_stock_threshold: number;
  images: string[];
  thumbnails?: string[];
  main_image_index?: number;
  is_featured: boolean;
  category_id: string;
  created_at: string;
};
export type Category = { id: string; slug: string; name: string; emoji: string | null };

const PRODUCT_COLS =
  "id,name,slug,description,price_gnf,stock_physical,stock_reserved,low_stock_threshold,images,thumbnails,main_image_index,is_featured,category_id,created_at";

export const mainIndex = (p: Pick<Product, "images" | "main_image_index">) => {
  const i = p.main_image_index ?? 0;
  return i >= 0 && i < p.images.length ? i : 0;
};

export const available = (p: Pick<Product, "stock_physical" | "stock_reserved">) =>
  Math.max(0, p.stock_physical - p.stock_reserved);

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<Category[]> => {
    const { data, error } = await supabase
      .from("gift_categories")
      .select("id,slug,name,emoji")
      .eq("is_active", true)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  },
});

export const productsQuery = queryOptions({
  queryKey: ["products", "published"],
  staleTime: 30_000,
  queryFn: async (): Promise<Product[]> => {
    const { data, error } = await supabase
      .from("gift_products")
      .select(PRODUCT_COLS)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as Product[];
  },
});

export const productBySlugQuery = (slug: string) =>
  queryOptions({
    queryKey: ["products", "slug", slug],
    queryFn: async (): Promise<Product | null> => {
      const { data, error } = await supabase
        .from("gift_products")
        .select(PRODUCT_COLS)
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();
      if (error) throw error;
      return data as Product | null;
    },
  });

/** Subscribes to stock changes only on pages that show stock. */
export function useLiveStock() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel("gift-products-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "gift_products" }, () =>
        qc.invalidateQueries({ queryKey: ["products"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);
}
