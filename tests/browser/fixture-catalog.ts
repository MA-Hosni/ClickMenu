import type { Catalog } from "../../lib/types";

export const catalog: Catalog = {
  revision: 1,
  settings: {
    name: "Synthetic Test Restaurant",
    tagline: "",
    description: "",
    address: "",
    hours: "",
    publicUrl: "",
  },
  categories: [{ id: "test-food", name: { en: "Test food", fr: "Test", ar: "اختبار" } }],
  items: [{
    id: "test-product",
    category: "test-food",
    name: { en: "Synthetic sandwich", fr: "Sandwich test", ar: "ساندويتش تجريبي" },
    description: { en: "", fr: "", ar: "" },
    price: 1800,
    image: null,
    tags: [],
    dietaryFlags: [],
    available: true,
    options: [],
  }],
};
