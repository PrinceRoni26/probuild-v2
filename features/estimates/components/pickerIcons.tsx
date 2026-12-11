import {
  AirVent, AppWindow, Armchair, Boxes, BrickWall, Cctv, ClipboardList, Cog, Construction, DoorOpen, Droplets, Fan, FileText,
  FireExtinguisher, Hammer, HardHat, History, House, LampCeiling, LayoutGrid, Lightbulb, Package, PaintRoller, PanelTop, Search,
  ShieldCheck, ShowerHead, Shovel, Signpost, Sparkles, Tag, Trees, Truck, Umbrella, Wallpaper, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";

/** Icon and colour per line type in "Add material": A. Material, B. Labor, C. Equipment. */
export const TYPE_LOOK: Record<string, { Icon: LucideIcon; tile: string }> = {
  materials: { Icon: Package, tile: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
  labor: { Icon: HardHat, tile: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  equipment: { Icon: Truck, tile: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
};

// Words in a category name and the icon that fits them, checked in order (the first match wins), so
// "FDAS and sprinkler works" is fire protection, not plumbing, and "Wall finish" is not "Finishing works".
const CATEGORY_ICONS: [RegExp, LucideIcon][] = [
  [/^used in/, History],
  [/^suggested/, Sparkles],
  [/match/, Search],
  [/fdas|fire|sprinkler|alarm/, FireExtinguisher],
  [/electronic|cctv|data|network|security system|audio|av\b/, Cctv],
  [/lighting|light|lamp/, Lightbulb],
  [/electric|power|wiring/, Zap],
  [/plumb|sanitary|drain|water supply|pipe/, ShowerHead],
  [/mechanical|hvac|aircon|air con/, Cog],
  [/ventil|exhaust/, Fan],
  [/air ?vent|duct/, AirVent],
  [/waterproof/, Droplets],
  [/door/, DoorOpen],
  [/window|glass|glazing/, AppWindow],
  [/ceiling/, LampCeiling],
  [/floor|tile/, LayoutGrid],
  [/wall finish|wall cover|wallpaper|cladding/, Wallpaper],
  [/masonry|wall|chb|brick|block/, BrickWall],
  [/paint|coating/, PaintRoller],
  [/finish/, PanelTop],
  [/canopy|awning|shed/, Umbrella],
  [/roof/, House],
  [/scaffold/, Construction],
  [/structur|steel|concrete|rebar|formwork/, Construction],
  [/carpent|wood|cabinet|millwork|furniture|fixture/, Armchair],
  [/demoli|hack/, Hammer],
  [/earth|excavat|backfill|site work/, Shovel],
  [/landscap|garden/, Trees],
  [/sign|banner/, Signpost],
  [/permit|plan|document|design/, FileText],
  [/safety|ppe/, ShieldCheck],
  [/general req|requirement|mobiliz/, ClipboardList],
  [/house|residential/, House],
  [/labor|manpower|supervision/, HardHat],
  [/equipment|tool|rental/, Wrench],
  [/haul|deliver|transport/, Truck],
  [/general|misc/, Boxes],
  [/material/, Package],
];

/** Icon for a category box or group heading: matched to what the category is about (D-151). */
export function groupIcon(title: string): LucideIcon {
  const text = title.toLowerCase();
  return CATEGORY_ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? Tag;
}
