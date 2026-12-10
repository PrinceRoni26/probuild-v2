"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectFormDialog } from "@/features/projects/components/ProjectFormDialog";
import { useTour } from "@/features/tutorial/hooks/useTour";

/** Estimators create projects and become their estimator (D-128). */
export function NewProjectButton() {
  const [open, setOpen] = useState(false);
  // Lesson 1 of the tutorial makes a practice project (D-139).
  const practice = useTour()?.lesson === "project";
  return (
    <>
      <Button data-tour="new-project" onClick={() => setOpen(true)}>
        <Plus /> New project
      </Button>
      <ProjectFormDialog open={open} onOpenChange={setOpen} practice={practice} />
    </>
  );
}
