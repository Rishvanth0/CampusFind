export const categories = ["Electronics", "Accessories", "Bags", "Stationery", "Other"] as const;
export type Category = (typeof categories)[number];
export type Status = "Lost" | "Found";

export const places = [
  { name: "Central Library", area: "North campus", note: "Study rooms, reading hall and the library help desk.", x: 27, y: 29 },
  { name: "Student Commons", area: "Campus center", note: "Student services, lounges and the main courtyard.", x: 57, y: 46 },
  { name: "Engineering Block", area: "East campus", note: "Teaching labs, lecture rooms and the east entrance.", x: 77, y: 23 },
  { name: "Recreation Center", area: "West campus", note: "Indoor courts, lockers and the athletics desk.", x: 22, y: 72 },
  { name: "Campus Café", area: "South campus", note: "The café counter and outdoor seating by the garden.", x: 72, y: 76 },
] as const;

export type CampusItem = {
  id: string;
  title: string;
  status: Status;
  availability: "open" | "claimed" | "recovered";
  category: Category;
  location: string;
  date: string;
  description: string;
  claimState: "own" | "unavailable" | "pending" | "eligible";
  ownerId: string;
  updatedAt: string;
  onBehalf: boolean;
  hasPhoto: boolean;
  image?: string;
  alt?: string;
};

export const photoLimit = 5 * 1024 * 1024;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export const locations: string[] = [...places.map(place => place.name), "Other campus location"];

export function photoError(file: File) {
  if (!photoTypes.includes(file.type)) return "Choose a JPEG, PNG or WebP photo.";
  if (!file.size || file.size > photoLimit) return "Choose a nonempty photo up to 5 MB.";
}

export function formatDate(date: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(date));
}

export function filterItems(items: CampusItem[], query: string, category: string, status: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const searchable = [item.title, item.description, item.category, item.location].join(" ").toLowerCase();
    return terms.every((term) => searchable.includes(term)) &&
      (category === "All categories" || item.category === category) &&
      (status === "All items" || item.status === status);
  });
}
