"use client";
import useSWR from "swr";
import { getGmeaInputOptionsAction } from "@/actions/gmeaInputOptions";
import { defaultGmeaInputOptions } from "@/features/gmea-inputs/utils/gmeaInputOptions";

export function useGmeaInputOptions(enabled = true) {
  const { data = defaultGmeaInputOptions, error } = useSWR(enabled ? "gmea-input-options" : null, getGmeaInputOptionsAction,
    { fallbackData: defaultGmeaInputOptions, revalidateOnFocus: true, revalidateOnReconnect: true });
  return { options: data, error };
}
