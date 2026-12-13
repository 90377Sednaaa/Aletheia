import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import { Navigate } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Eye, EyeOff, Plus, Search, Trash2, Users } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { HelpHint } from "@/components/help-hint"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import type { Role, User } from "@/lib/types"

const ALL = "all"

const ROLE_VARIANT: Record<Role, "default" | "secondary" | "outline"> = {
  admin: "default",
  assessor: "secondary",
  viewer: "outline",
}

const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  assessor: "Assessor",
  viewer: "Viewer",
}

function CreateAccountForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient()
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Role>("assessor")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: () =>
      api<User>("/api/users", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          full_name: fullName.trim(),
          role,
          password,
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      toast.success(`Created ${ROLE_LABEL[created.role].toLowerCase()} account for ${created.email}`)
      onDone()
    },
    onError: (err: Error) => {
      setError(err.message || "Failed to create account")
    },
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!email.trim()) {
      setError("Email address is required.")
      return
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.")
      return
    }
    createMutation.mutate()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="account-full-name">Full name</Label>
        <Input
          id="account-full-name"
          placeholder="Jane Doe"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="account-email">Email</Label>
        <Input
          id="account-email"
          type="email"
          required
          placeholder="assessor@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="account-role">Role</Label>
        <Select value={role} onValueChange={(val) => setRole(val as Role)}>
          <SelectTrigger id="account-role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="assessor">Assessor (scans, triage, verify findings)</SelectItem>
              <SelectItem value="viewer">Viewer (read-only access to reports and findings)</SelectItem>
              <SelectItem value="admin">Admin (full control, user and AI settings)</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="account-password">Initial password</Label>
        <div className="relative">
          <Input
            id="account-password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-10"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
          >
            {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <DialogFooter className="gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Creating..." : "Create account"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AccountsPage() {
  const { user, hasRole } = useAuth()
  const queryClient = useQueryClient()
  const isAdmin = hasRole("admin")

  const [roleFilter, setRoleFilter] = useState<string>(ALL)
  const [search, setSearch] = useState("")
  const [createOpen, setCreateOpen] = useState(false)
  const [deleting, setDeleting] = useState<User | null>(null)

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => api<User[]>("/api/users"),
    enabled: isAdmin,
  })

  const deleteMutation = useMutation({
    mutationFn: (userId: number) => api<void>(`/api/users/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["users"] })
      void queryClient.invalidateQueries({ queryKey: ["assessments"] })
      void queryClient.invalidateQueries({ queryKey: ["findings"] })
      toast.success(deleting ? `Deleted account ${deleting.email}` : "Account deleted")
      setDeleting(null)
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to delete account")
    },
  })

  const counts = useMemo(() => {
    const list = usersQuery.data ?? []
    let admin = 0
    let assessor = 0
    let viewer = 0
    for (const u of list) {
      if (u.role === "admin") admin += 1
      else if (u.role === "assessor") assessor += 1
      else if (u.role === "viewer") viewer += 1
    }
    return { total: list.length, admin, assessor, viewer }
  }, [usersQuery.data])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (usersQuery.data ?? []).filter((u) => {
      if (roleFilter !== ALL && u.role !== roleFilter) return false
      if (!term) return true
      return (
        u.email.toLowerCase().includes(term) ||
        u.full_name.toLowerCase().includes(term) ||
        String(u.id) === term
      )
    })
  }, [usersQuery.data, roleFilter, search])

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Accounts</h1>
            <HelpHint label="Account provisioning" className="mt-1">
              Public self-registration is disabled by design. Only administrators can create new admin, assessor, or
              viewer accounts.
            </HelpHint>
          </div>
          <p className="text-sm text-muted-foreground">
            Manage platform users and provision new assessor or viewer accounts.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus data-icon="inline-start" />
          Create account
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
          <div className="flex flex-col gap-1">
            <CardTitle>Team accounts</CardTitle>
            <CardDescription>
              {usersQuery.isLoading
                ? "Loading accounts..."
                : `${counts.total} total (${counts.admin} admin, ${counts.assessor} assessor, ${counts.viewer} viewer)`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                aria-label="Search accounts"
                className="h-9 pl-8 text-sm"
              />
            </div>

            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="h-9 w-36 text-sm" aria-label="Filter by role">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={ALL}>All roles</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="assessor">Assessor</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {usersQuery.error && (
            <Alert variant="destructive">
              <AlertDescription>{usersQuery.error.message}</AlertDescription>
            </Alert>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="w-28">Role</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersQuery.isLoading &&
                [0, 1, 2, 3].map((index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!usersQuery.isLoading && filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center">
                    <EmptyState
                      icon={Users}
                      title="No accounts match your filter"
                      description="Clear the search or role filter, or create a new account."
                      className="py-4"
                    />
                  </TableCell>
                </TableRow>
              )}

              {filtered.map((account) => {
                const isSelf = account.id === user?.id
                return (
                  <TableRow key={account.id}>
                    <TableCell className="py-3 font-mono text-xs font-semibold">#{account.id}</TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span>{account.full_name || "-"}</span>
                        {isSelf && (
                          <Badge variant="outline" className="text-[11px]">
                            You
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{account.email}</TableCell>
                    <TableCell>
                      <Badge variant={ROLE_VARIANT[account.role]}>{ROLE_LABEL[account.role]}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {!isSelf && (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleting(account)}
                        >
                          <Trash2 className="size-3" />
                          Delete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create account</DialogTitle>
            <DialogDescription>
              Provision a new user account and assign their role. They can sign in immediately with these credentials.
            </DialogDescription>
          </DialogHeader>
          <CreateAccountForm onDone={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete account?</DialogTitle>
            <DialogDescription>
              {deleting?.email} will lose access immediately. Any assessments or findings handed off to this user will
              be unassigned. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
