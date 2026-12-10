"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProjectFormDialog } from "@/features/projects/components/ProjectFormDialog";
import type { ProjectRow } from "@/types/app";

/** The project's estimator edits its details and dates (D-128). The CEO edits from ProjectActions. */
export function EditProjectButton({ project }: { project: ProjectRow }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button data-tour="project-edit" variant="outline" onClick={() => setOpen(true)}>Edit</Button>
      <ProjectFormDialog key={project.version} open={open} onOpenChange={setOpen} project={project} />
    </>
  );
}
