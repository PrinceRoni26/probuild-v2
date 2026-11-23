"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectFormDialog } from "@/features/projects/components/ProjectFormDialog";
import type { PersonOption } from "@/types/app";

export function NewProjectButton({ engineers }: { engineers: PersonOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> New project
      </Button>
      <ProjectFormDialog open={open} onOpenChange={setOpen} engineers={engineers} />
    </>
  );
}
