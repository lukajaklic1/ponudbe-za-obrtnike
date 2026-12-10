import { useEffect, useState } from 'react'
import ErrorBoundary from './components/ErrorBoundary'
import { watchForErrors } from './lib/report'
import BetaBar from './components/ui/BetaBar'
import FeaturesPage from './pages/FeaturesPage'
import StartPage from './pages/StartPage'
import SuperAdminErrorsPage from './pages/SuperAdminErrorsPage'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './hooks/useAuth'
import { LanguageProvider } from './hooks/useLanguage'
import { Toaster } from './components/ui/Toast'
import AppLayout from './components/layout/AppLayout'
import SuperAdminLayout from './components/layout/SuperAdminLayout'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import OnboardingPage from './pages/OnboardingPage'
import ConfiguratorSetupPage from './pages/ConfiguratorSetupPage'
import DashboardPage from './pages/DashboardPage'
import CustomersPage from './pages/CustomersPage'
import ConfiguratorSettingsPage from './pages/ConfiguratorSettingsPage'
import HomePage from './pages/HomePage'
import PriceListSetupPage from './pages/PriceListSetupPage'
import DemoConfiguratorPage from './pages/DemoConfiguratorPage'
import ConfiguratorPage from './pages/ConfiguratorPage'
import QuotesPage from './pages/QuotesPage'
import QuoteFormPage from './pages/QuoteFormPage'
import SettingsPage from './pages/SettingsPage'
import TranslationsPage from './pages/TranslationsPage'
import UsersPage from './pages/UsersPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'
import PricingPage from './pages/PricingPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import AcceptInvitePage from './pages/AcceptInvitePage'
import SuperAdminDashboardPage from './pages/SuperAdminDashboardPage'
import SuperAdminCompaniesPage from './pages/SuperAdminCompaniesPage'
import SuperAdminCompanyPage from './pages/SuperAdminCompanyPage'
import SuperAdminBillingPage from './pages/SuperAdminBillingPage'
import SuperAdminUsersPage from './pages/SuperAdminUsersPage'

const queryClient = new QueryClient()

function App({ children }: { children: React.ReactNode }) {
  return <AppLayout>{children}</AppLayout>
}

function SA({ children }: { children: React.ReactNode }) {
  return <SuperAdminLayout>{children}</SuperAdminLayout>
}

/**
  * The move from one page to another.
  *
  * React Router swaps the page the instant a link is clicked, which leaves a blink of empty white
  * before the new page has anything on screen. So the page that is leaving is faded out first and
  * only then replaced: the address changes at once, the rendered page a breath later. The new page
  * mounts while the view is still down, scrolls itself to the top, and comes up.
  */
function PageFade({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const [shown, setShown] = useState(location)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (location.pathname === shown.pathname) { setShown(location); return }
    setLeaving(true)
    const t = setTimeout(() => { setShown(location); setLeaving(false) }, 150)
    return () => clearTimeout(t)
  }, [location, shown.pathname])
  return (
    <div style={{ opacity: leaving ? 0 : 1, transition: `opacity ${leaving ? 150 : 260}ms ease` }}>
      <Routes location={shown}>{children}</Routes>
    </div>
  )
}

export default function Root() {
  useEffect(() => { watchForErrors() }, [])
  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <LanguageProvider>
          <Toaster />
          <BetaBar />
          <PageFade>
            {/* Public */}
            <Route path="/"                 element={<LandingPage />} />
            <Route path="/login"            element={<LoginPage />} />
            <Route path="/register"         element={<RegisterPage />} />
            <Route path="/onboarding"       element={<OnboardingPage />} />
            <Route path="/setup/configurator" element={<ConfiguratorSetupPage />} />
            <Route path="/privacy"          element={<PrivacyPage />} />
            <Route path="/terms"            element={<TermsPage />} />
            <Route path="/cenik"            element={<PricingPage />} />
            <Route path="/funkcionalnosti"  element={<FeaturesPage />} />
            <Route path="/kako-zaceti"      element={<StartPage />} />
            <Route path="/forgot-password"  element={<ForgotPasswordPage />} />
            <Route path="/reset-password"   element={<ResetPasswordPage />} />
            <Route path="/accept-invite"    element={<AcceptInvitePage />} />
            <Route path="/k/:slug"          element={<ConfiguratorPage />} />
            <Route path="/demo/konfigurator" element={<DemoConfiguratorPage />} />

            {/* Super admin — own layout, no company sidebar */}
            <Route path="/super-admin"           element={<SA><SuperAdminDashboardPage /></SA>} />
            <Route path="/super-admin/companies" element={<SA><SuperAdminCompaniesPage /></SA>} />
            <Route path="/super-admin/companies/:id" element={<SA><SuperAdminCompanyPage /></SA>} />
            <Route path="/super-admin/users"     element={<SA><SuperAdminUsersPage /></SA>} />
            <Route path="/super-admin/billing"   element={<SA><SuperAdminBillingPage /></SA>} />
            <Route path="/super-admin/errors"    element={<SA><SuperAdminErrorsPage /></SA>} />

            {/* Protected company app */}
            <Route path="/home"                  element={<App><HomePage /></App>} />
            <Route path="/dashboard"             element={<App><DashboardPage /></App>} />
            <Route path="/quotes"                element={<App><QuotesPage /></App>} />
            <Route path="/quotes/new"            element={<App><QuoteFormPage /></App>} />
            <Route path="/quotes/:id/edit"       element={<App><QuoteFormPage /></App>} />
            <Route path="/quotes/:id"            element={<App><QuoteFormPage readOnly /></App>} />
            <Route path="/customers"             element={<App><CustomersPage /></App>} />
            {/* Konfigurator = the price list of the configurator, Objava = publishing it (older addresses lead to them) */}
            <Route path="/configurator"          element={<App><PriceListSetupPage /></App>} />
            <Route path="/publish"               element={<App><ConfiguratorSettingsPage /></App>} />
            <Route path="/price-list"            element={<Navigate to="/configurator" replace />} />
            <Route path="/windows"               element={<Navigate to="/configurator" replace />} />
            <Route path="/windows/advanced"      element={<Navigate to="/publish" replace />} />
            {/* Old links to hidden / removed modules */}
            {['/jobs', '/calendar', '/invoices/*', '/invoices', '/bills'].map(p =>
              <Route key={p} path={p} element={<Navigate to="/quotes" replace />} />)}
            <Route path="/users"                 element={<App><UsersPage /></App>} />
            <Route path="/settings"             element={<App><SettingsPage /></App>} />
            <Route path="/settings/translations" element={<App><TranslationsPage /></App>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </PageFade>
          </LanguageProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
    </ErrorBoundary>
  )
}
