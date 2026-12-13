import { UserCheck } from "lucide-react"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { User } from "@/lib/types"

const UNASSIGNED = "__unassigned__"

interface AssessorAssignSelectProps {
  assignedToId?: number | null
  assignedToName?: string | null
  assessors: User[]
  isAdmin: boolean
  disabled?: boolean
  onAssign: (assessorId: number | null) => void
}

export function AssessorAssignSelect({
  assignedToId,
  assignedToName,
  assessors,
  isAdmin,
  disabled,
  onAssign,
}: AssessorAssignSelectProps) {
  if (!isAdmin) {
    if (!assignedToName) {
      return <span className="text-xs text-muted-foreground">Unassigned</span>
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
        <UserCheck className="size-3.5 shrink-0 text-primary" />
        <span className="truncate">{assignedToName}</span>
      </span>
    )
  }

  const value = assignedToId != null ? String(assignedToId) : UNASSIGNED

  return (
    <div
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(next) => onAssign(next === UNASSIGNED ? null : Number(next))}
      >
        <SelectTrigger
          className="h-8 w-36 text-xs"
          aria-label="Hand off to assessor"
        >
          <SelectValue placeholder="Unassigned" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
            {assessors.map((assessor) => (
              <SelectItem key={assessor.id} value={String(assessor.id)}>
                {assessor.full_name || assessor.email}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}
