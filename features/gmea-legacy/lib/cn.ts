import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// The old app's cn() (clsx + tailwind-merge), kept so GMEA class merging behaves the same.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
