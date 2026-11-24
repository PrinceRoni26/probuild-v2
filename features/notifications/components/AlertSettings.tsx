"use client";

import { useEffect, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isMuted, playChime, setMuted, unlockAudio } from "@/features/notifications/utils/alert";
import { currentPushEndpoint, disablePush, enablePush, pushSupported } from "@/features/notifications/utils/pushClient";

/** Sound on/off (per device) and phone pop-ups when the app is closed. */
export function AlertSettings({ phone }: { phone?: string }) {
  const [muted, setMutedState] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- read device settings once */
    setMutedState(isMuted());
    setSupported(pushSupported());
    /* eslint-enable react-hooks/set-state-in-effect */
    currentPushEndpoint().then((endpoint) => setPushOn(Boolean(endpoint))).catch(() => undefined);
  }, []);

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) {
      unlockAudio();
      playChime();
    }
  }

  async function togglePush() {
    setBusy(true);
    try {
      if (pushOn) {
        await disablePush();
        setPushOn(false);
        toast.success("Phone alerts turned off on this device.");
      } else {
        const error = await enablePush(phone);
        if (error) toast.error(error);
        else {
          setPushOn(true);
          toast.success("Phone alerts are on. You'll get pop-ups even when ProBuild is closed.");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Button variant="outline" className="h-11 justify-start" onClick={toggleSound} aria-pressed={!muted}>
        {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />} {muted ? "Sound off" : "Sound on"}
      </Button>
      {supported ? (
        <Button variant={pushOn ? "outline" : "default"} className="h-11 justify-start" loading={busy} onClick={togglePush} aria-pressed={pushOn}>
          {busy ? null : <BellRing aria-hidden />} {pushOn ? "Phone alerts on" : "Turn on phone alerts"}
        </Button>
      ) : null}
    </div>
  );
}
