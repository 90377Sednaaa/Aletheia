import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import type { Assessment, Finding, User } from "@/lib/types"

export function useAssessors() {
  const { hasRole } = useAuth()
  const isAdmin = hasRole("admin")

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => api<User[]>("/api/users"),
    enabled: isAdmin,
  })

  const assessors = useMemo(
    () => (usersQuery.data ?? []).filter((u) => u.role === "assessor"),
    [usersQuery.data],
  )

  return { isAdmin, assessors }
}

export function useAssignFinding() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ findingId, assessorId }: { findingId: number; assessorId: number | null }) =>
      api<Finding>(`/api/findings/${findingId}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ assigned_to_id: assessorId }),
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["findings"] })
      void queryClient.invalidateQueries({ queryKey: ["finding", updated.id] })
      toast.success(
        updated.assigned_to_name
          ? `Finding #${updated.id} handed off to ${updated.assigned_to_name}`
          : `Finding #${updated.id} unassigned`,
      )
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update assignment")
    },
  })
}

export function useAssignAssessment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      assessmentId,
      assessorId,
      includeFindings = false,
    }: {
      assessmentId: number
      assessorId: number | null
      includeFindings?: boolean
    }) =>
      api<Assessment>(`/api/assessments/${assessmentId}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ assigned_to_id: assessorId, include_findings: includeFindings }),
      }),
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["assessments"] })
      void queryClient.invalidateQueries({ queryKey: ["assessment", updated.id] })
      if (variables.includeFindings) {
        void queryClient.invalidateQueries({ queryKey: ["findings"] })
      }
      if (variables.includeFindings && updated.assigned_to_name) {
        toast.success(`Handed off Assessment #${updated.id} and all its findings to ${updated.assigned_to_name}`)
      } else {
        toast.success(
          updated.assigned_to_name
            ? `Assessment #${updated.id} handed off to ${updated.assigned_to_name}`
            : `Assessment #${updated.id} unassigned`,
        )
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to update assignment")
    },
  })
}
