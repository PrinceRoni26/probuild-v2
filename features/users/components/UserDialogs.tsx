"use client";

import { useState } from "react";
import { createUserAction, resetPasswordAction, updateUserAction } from "@/actions/users";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField, NativeSelect } from "@/components/app/FormField";
import { useRunAction } from "@/components/app/useRunAction";
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/auth/routeAccess";
import type { UserItem } from "@/features/users/server/getUsers";

/** Roles an admin can give. "engineer" is the legacy umbrella role (D-054). */
export const ASSIGNABLE_ROLES = ALL_ROLES.filter((role) => role !== "engineer");

function RoleSelect({ value, onChange, disabled }: { value: AppRole; onChange: (role: AppRole) => void; disabled?: boolean }) {
  return (
    <NativeSelect id="user-role" name="role" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as AppRole)}>
      {(value === "engineer" ? [...ASSIGNABLE_ROLES, "engineer" as AppRole] : ASSIGNABLE_ROLES).map((role) => (
        <option key={role} value={role}>{ROLE_LABELS[role]}</option>
      ))}
    </NativeSelect>
  );
}

function Shell({ title, description, onClose, children, footer }: {
  title: string; description: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        {children}
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Add an account: username (to sign in), full name, role, starting password. */
export function AddUserDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ username: "", fullName: "", role: "employee" as AppRole, password: "" });
  const { pending, run } = useRunAction();
  return (
    <Shell title="Add account" description="They sign in with the username and this password, and can change the password in Settings." onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="add-user" loading={pending}>Add account</Button></>}>
      <form id="add-user" className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        run(() => createUserAction(form), { success: `Account ${form.username.trim().toLowerCase()} added.`, onSuccess: onClose });
      }}>
        <FormField label="Full name" htmlFor="user-name">
          <Input id="user-name" name="fullName" required maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        </FormField>
        <FormField label="Username" htmlFor="user-username" hint="Letters, numbers, dots or dashes. Used to sign in.">
          <Input id="user-username" name="username" required autoCapitalize="none" autoComplete="off" maxLength={32}
            value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </FormField>
        <FormField label="Role" htmlFor="user-role"><RoleSelect value={form.role} onChange={(role) => setForm({ ...form, role })} /></FormField>
        <FormField label="Starting password" htmlFor="user-password" hint="At least 6 characters. Tell them in person.">
          <Input id="user-password" name="password" type="text" required minLength={6} autoComplete="new-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </FormField>
      </form>
    </Shell>
  );
}

/** Change name, role, or active status. An admin cannot change their own role or deactivate themselves. */
export function EditUserDialog({ user, isSelf, onClose }: { user: UserItem; isSelf: boolean; onClose: () => void }) {
  const [form, setForm] = useState({ fullName: user.full_name, role: user.role, isActive: user.is_active });
  const { pending, run } = useRunAction();
  return (
    <Shell title={`Edit ${user.username}`} description="Deactivated people cannot sign in. Nothing they did is deleted." onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="edit-user" loading={pending}>Save</Button></>}>
      <form id="edit-user" className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        run(() => updateUserAction({ id: user.id, version: user.version, ...form }), { success: "Account saved.", onSuccess: onClose });
      }}>
        <FormField label="Full name" htmlFor="user-name">
          <Input id="user-name" name="fullName" required maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        </FormField>
        <FormField label="Role" htmlFor="user-role" hint={isSelf ? "You cannot change your own role." : undefined}>
          <RoleSelect value={form.role} disabled={isSelf} onChange={(role) => setForm({ ...form, role })} />
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={form.isActive} disabled={isSelf}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
          Active (can sign in)
        </label>
      </form>
    </Shell>
  );
}

/** Set a new password for someone who forgot theirs. */
export function ResetPasswordDialog({ user, onClose }: { user: UserItem; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const { pending, run } = useRunAction();
  return (
    <Shell title={`Reset password for ${user.username}`} description="They sign in with the new password and can change it in Settings." onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="reset-password" loading={pending}>Set password</Button></>}>
      <form id="reset-password" className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        run(() => resetPasswordAction({ id: user.id, password }), { success: "Password changed.", onSuccess: onClose });
      }}>
        <FormField label="New password" htmlFor="new-password" hint="At least 6 characters. Tell them in person.">
          <Input id="new-password" name="password" type="text" required minLength={6} autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </FormField>
      </form>
    </Shell>
  );
}
