import { Suspense, lazy } from "react"
import type { ReactNode } from "react"
import { Navigate, Route, Routes, useLocation } from "react-router-dom"

import { AppShell } from "@/components/layout/app-shell"
import { Spinner } from "@/components/ui/spinner"
import { Toaster } from "@/components/ui/sonner"
import { useAuth } from "@/lib/auth"

const AccountsPage = lazy(() => import("@/pages/accounts").then((m) => ({ default: m.AccountsPage })))
const DashboardPage = lazy(() => import("@/pages/dashboard").then((m) => ({ default: m.DashboardPage })))
const LoginPage = lazy(() => import("@/pages/login").then((m) => ({ default: m.LoginPage })))
const AssessmentsPage = lazy(() => import("@/pages/assessments").then((m) => ({ default: m.AssessmentsPage })))
const AssessmentRunPage = lazy(() => import("@/pages/assessment-run").then((m) => ({ default: m.AssessmentRunPage })))
const FindingsPage = lazy(() => import("@/pages/findings").then((m) => ({ default: m.FindingsPage })))
const FindingDetailPage = lazy(() => import("@/pages/finding-detail-page").then((m) => ({ default: m.FindingDetailPage })))
const SettingsPage = lazy(() => import("@/pages/settings").then((m) => ({ default: m.SettingsPage })))
const TargetsPage = lazy(() => import("@/pages/targets").then((m) => ({ default: m.TargetsPage })))
const UserGuidePage = lazy(() => import("@/pages/user-guide").then((m) => ({ default: m.UserGuidePage })))

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="size-6" />
    </div>
  )
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="size-6" />
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return children
}

export default function App() {
  return (
    <>
      <Toaster />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/targets" element={<TargetsPage />} />
            <Route path="/assessments" element={<AssessmentsPage />} />
            <Route path="/assessments/:id" element={<AssessmentRunPage />} />
            <Route path="/findings" element={<FindingsPage />} />
            <Route path="/findings/:id" element={<FindingDetailPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="/guide" element={<UserGuidePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
