import type { Catalog, LocalizedText, MenuItem } from "../../lib/types"

const label = (en: string, fr: string, ar: string): LocalizedText => ({ en, fr, ar })

export function discoveryCatalog(mode: string): Catalog {
  const names = [
    label("Breakfast", "Petit déjeuner", "فطور"),
    label("Lunch", "Déjeuner", "غداء"),
    label("Coffee", "Cafés", "قهوة"),
    label("From the bakery", "Pains et viennoiseries du jour", "مخبوزات اليوم · Maison"),
    label("Tea", "Thés", "شاي"),
    label("Desserts", "Desserts", "حلويات"),
    label("Empty", "Vide", "فارغ"),
  ]
  const categories = names.map((name, i) => ({ id: "group-" + i, name }))
  const dish = (
    id: string,
    group: number,
    name: LocalizedText,
    price: number,
    photo: number,
    description = label("", "", ""),
  ): MenuItem => ({
    id,
    category: categories[group].id,
    name,
    price,
    description,
    available: true,
    options: [],
    tags: [],
    dietaryFlags: [],
    image: photo ? { kind: "uploaded", imageId: String(photo).repeat(32) } : null,
  })
  const eggs = dish(
    "eggs",
    0,
    label("Shakshuka", "Chakchouka", "شكشوكة"),
    12000,
    1,
    label(
      "Eggs, tomatoes, peppers and fresh herbs.",
      "Œufs, tomates, poivrons et herbes fraîches.",
      "بيض وطماطم وفلفل وأعشاب طازجة.",
    ),
  )
  eggs.options = [
    { id: "egg", price: 1500, label: label("Extra egg", "Œuf en plus", "بيضة إضافية") },
    { id: "bread", price: 750, label: label("Olive bread", "Pain aux olives", "خبز بالزيتون") },
    { id: "herbs", price: 0, label: label("Fresh parsley", "Persil frais", "بقدونس طازج") },
  ]
  if (mode === "long")
    for (let i = 1; i <= 12; i++)
      eggs.options.push({
        id: "extra-" + i,
        price: 500,
        label: label(
          "Toasted wholegrain bread with rosemary",
          "Pain complet grillé au romarin",
          "خبز كامل الحبوب مع إكليل الجبل " + i,
        ),
      })
  if (mode === "repriced") {
    eggs.price = 13000
    eggs.options[1] = { id: "bread", price: 900, label: label("House bread", "Pain maison", "خبز الدار") }
  }
  const items: MenuItem[] = [
    eggs,
    {
      ...dish(
        "toast",
        0,
        label("Avocado toast", "Tartine à l’avocat", "توست بالأفوكادو"),
        10500,
        2,
        label("Sourdough, lemon and chilli.", "Pain au levain, citron et piment.", "خبز مخمّر وليمون وفلفل."),
      ),
      dietaryFlags: ["vegetarian"],
    },
    dish("coffee", 2, label("Iced latte", "Latte glacé", "لاتيه مثلج"), 6500, 3),
    {
      ...dish("cake", 5, label("Lemon cheesecake", "Cheesecake au citron", "تشيز كيك بالليمون"), 8500, 4),
      available: false,
    },
    dish("water", 1, label("Water", "Eau", "ماء"), 0, 0),
    {
      ...dish(
        "salad",
        1,
        label(
          "Roasted vegetable salad with toasted almonds, orange and pomegranate",
          "Salade de légumes rôtis aux amandes grillées, orange et grenade",
          "سلطة الخضار المشوية مع اللوز والبرتقال والرمان · Maison",
        ),
        18500,
        5,
        label(
          "Seasonal greens, carrots and herbs with an olive oil dressing, citrus and toasted seeds.",
          "Carottes, herbes fraîches et verdure de saison, huile d’olive, agrumes et graines grillées.",
          "جزر وأعشاب طازجة وخضار موسمية مع زيت الزيتون والحمضيات والبذور المحمصة.",
        ),
      ),
      dietaryFlags: ["vegan", "gluten_free"],
    },
    dish("pastry", 3, label("Pastry", "Viennoiserie", "معجّنات"), 4500, 6),
    dish("tea", 4, label("Mint tea", "Thé à la menthe", "شاي بالنعناع"), 3500, 7),
    dish("dessert", 5, label("Orange cake", "Gâteau à l’orange", "كعكة البرتقال"), 7500, 8),
  ]
  if (mode === "maximum" || mode === "home-owner") {
    items[4].options = [
      { id: "lemon", price: 1500, label: label("Fresh lemon", "Citron frais", "ليمون طازج") },
      { id: "ice", price: 0, label: label("Ice", "Glaçons", "ثلج") },
    ]
  }
  if (mode === "maximum") {
    while (categories.length < 20) {
      const n = categories.length
      categories.push({ id: "group-" + n, name: label("Specials " + n, "Spécialités " + n, "أطباق " + n) })
    }
    for (let n = items.length; n < 100; n++)
      items.push(dish("dish-" + n, n % 20, label("Plate " + n, "Assiette " + n, "طبق " + n), 7500, 1 + n % 8))
  }
  if (mode === "sold-out") for (const item of items) item.available = false
  if (mode === "no-photos") for (const item of items) item.image = null
  if (mode === "empty-menu") items.length = 0
  if (mode === "stress")
    items.unshift(dish("long", 0, label("A".repeat(68), "B".repeat(68), "س".repeat(68)), 1000000, 9))
  return {
    revision: 1,
    settings: {
      name: mode === "arabic" ? "مطعم الزيتونة في قلب المدينة العتيقة للمأكولات التونسية التقليدية" :
        mode === "unbroken" ? "Maison".repeat(16) :
        mode === "french" ? "La Maison des Oliviers et des saveurs du jardin de la vieille ville de Tunis" :
        mode === "identity" ? "La Maison des Oliviers · مطعم الزيتونة في المدينة العتيقة" : "Café Olive",
      hours: mode === "arabic" ? "يوميًا 08:00 – 12:00، مساءً 17:00 - 22:00" : "08:00 – 22:00",
      address: mode === "french" ? "12 rue des Oliviers, 1000 Tunis" :
        mode === "arabic" ? "المبنى 12، شارع الزيتون في المدينة العتيقة بتونس (+216 00 000 000)." :
        mode === "identity" ? "12 rue des Oliviers، تونس · +216 00 000 000" : "Tunis",
      description: "",
      tagline: mode === "blank" ? "   " : mode === "custom" ? "Café du matin" :
        mode === "lines" ? "Café\nقهوة" : mode.startsWith("home") ? "Good food. Slow mornings." : "",
      publicUrl: "",
      ...(mode === "maximum" ? {
        facebook: "https://www.facebook.com/ClickMenuDemo00000",
        instagram: "https://www.instagram.com/clickmenu_demo_00000/",
        tiktok: "https://www.tiktok.com/@clickmenu_demo_00000",
        phone: "+1 202 555 0147",
      } : {}),
    },
    categories: mode === "single" ? categories.slice(0, 1) : categories,
    items: mode === "single" ? [eggs] : items,
  }
}
