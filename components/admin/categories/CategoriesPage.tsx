"use client";

import CategoriesPanel from "./CategoriesPanel";
import { useAdmin } from "../../../features/admin/AdminProvider";

const newId = () => crypto.randomUUID().replaceAll("-", "");

export default function CategoriesPage({ protectedCategory }: { protectedCategory?: string }) {
  const { catalog, user, updateCatalog, clearNotice } = useAdmin();

  return (
    <CategoriesPanel
      categories={catalog.categories}
      items={catalog.items}
      protectedCategory={protectedCategory}
      editable={!!user}
      newId={newId}
      onChange={(categories) => {
        updateCatalog((current) => ({ ...current, categories }));
        clearNotice();
      }}
    />
  );
}
