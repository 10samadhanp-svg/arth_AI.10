import { Bell, ChevronDown, Search, Settings } from "lucide-react";
import { AppShell, AuthTopBar, PageHeader } from "@/components/layout";
import {
  Badge,
  Button,
  Card,
  PasswordField,
  ProgressBar,
  Select,
  TextField,
} from "@/components/ui";
import { StyleguideInteractiveDemos } from "./interactive-demos";

const colorTokens = [
  { name: "primary", hex: "#315FA8", className: "bg-primary" },
  { name: "primary-hover", hex: "#264C8A", className: "bg-primary-hover" },
  { name: "highlight", hex: "#EAF0FA", className: "bg-highlight" },
  { name: "on-highlight", hex: "#1D3D72", className: "bg-on-highlight" },
  { name: "sidebar", hex: "#101C35", className: "bg-sidebar" },
  { name: "navy-surface", hex: "#192945", className: "bg-navy-surface" },
  { name: "navy-border", hex: "#2B3F63", className: "bg-navy-border" },
  { name: "sidebar-muted", hex: "#94A3B8", className: "bg-sidebar-muted" },
  { name: "on-sidebar", hex: "#F1F5F9", className: "bg-on-sidebar" },
  { name: "surface", hex: "#F5F6F8", className: "bg-surface" },
  { name: "card", hex: "#FFFFFF", className: "bg-card" },
  { name: "surface-muted", hex: "#EDF0F5", className: "bg-surface-muted" },
  { name: "border-subtle", hex: "#E1E5EC", className: "bg-border-subtle" },
  { name: "border-strong", hex: "#C7D0DE", className: "bg-border-strong" },
  { name: "ink", hex: "#182337", className: "bg-ink" },
  { name: "ink-muted", hex: "#5D677A", className: "bg-ink-muted" },
  { name: "success", hex: "#15803D", className: "bg-success" },
  { name: "success-bg", hex: "#DCFCE7", className: "bg-success-bg" },
  { name: "warning", hex: "#B45309", className: "bg-warning" },
  { name: "warning-bg", hex: "#FEF3C7", className: "bg-warning-bg" },
  { name: "error", hex: "#B91C1C", className: "bg-error" },
  { name: "error-bg", hex: "#FEE2E2", className: "bg-error-bg" },
];

const languageOptions = [
  { value: "en", label: "English" },
  { value: "mr", label: "Marathi" },
  { value: "hi", label: "Hindi" },
  { value: "gu", label: "Gujarati (Beta)" },
  { value: "kn", label: "Kannada (Beta)" },
];

export default function StyleguidePage() {
  return (
    <AppShell activeHref="/dashboard">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <PageHeader
          title="Welcome back, Aarav"
          badge="Stage 1B · AppShell"
          subtitle="Design tokens, UI primitives, and shared layout components shown inside AppShell."
          actions={
            <>
              <Button variant="icon" aria-label="Notifications">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </Button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-control border border-border-subtle bg-card px-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">
                  AK
                </span>
                <span>Aarav K.</span>
                <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              </button>
            </>
          }
        />

        <StyleguideInteractiveDemos />

        <Card className="flex flex-col gap-3 overflow-hidden p-0">
          <div className="px-6 pt-5">
            <h2 className="text-lg font-semibold text-ink">AuthTopBar Preview</h2>
          </div>
          <AuthTopBar
            backHref="/"
            backLabel="Back to Role Selection"
            badgeLabel="Student Portal"
          />
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Colors</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {colorTokens.map((token) => (
              <div
                key={token.name}
                className="flex flex-col overflow-hidden rounded-control border border-border-subtle bg-card"
              >
                <div
                  className={`h-12 w-full border-b border-border-subtle ${token.className}`}
                />
                <div className="p-2">
                  <p className="truncate text-xs font-medium text-ink">
                    {token.name}
                  </p>
                  <p className="font-mono text-[11px] text-ink-muted">
                    {token.hex}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Typography</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-control border border-border-subtle bg-surface p-4">
              <p className="mb-1 text-xs font-medium text-ink-muted">
                Heading — Mona Sans
              </p>
              <p className="font-heading text-2xl font-semibold text-ink">
                Welcome back
              </p>
            </div>
            <div className="rounded-control border border-border-subtle bg-surface p-4">
              <p className="mb-1 text-xs font-medium text-ink-muted">
                Body — Commissioner
              </p>
              <p className="font-sans text-sm text-ink">
                Sign in to your student account to continue your visual lessons.
              </p>
            </div>
            <div className="rounded-control border border-border-subtle bg-surface p-4">
              <p className="mb-1 text-xs font-medium text-ink-muted">
                Code — Source Code Pro
              </p>
              <p className="font-mono text-sm text-ink">
                bbox: &#123; x: 0.35, y: 0.40 &#125;
              </p>
            </div>
          </div>
          <div className="grid gap-3 border-t border-border-subtle pt-4 text-sm text-ink sm:grid-cols-3">
            <p>
              <span className="mr-2 text-xs text-ink-muted">Devanagari:</span>
              अर्थAI संगणक अभियांत्रिकी
            </p>
            <p>
              <span className="mr-2 text-xs text-ink-muted">Gujarati:</span>
              અર્થAI કોમ્પ્યુટર એન્જિનિયરિંગ
            </p>
            <p>
              <span className="mr-2 text-xs text-ink-muted">Kannada:</span>
              ಅರ್ಥAI ಕಂಪ್ಯೂಟರ್ ಎಂಜಿನಿಯರಿಂಗ್
            </p>
          </div>
        </Card>

        <Card className="flex flex-col gap-5">
          <h2 className="text-lg font-semibold text-ink">Buttons</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Sign in</Button>
            <Button variant="navy">Teacher Portal</Button>
            <Button variant="outline">Continue with Google</Button>
            <Button variant="icon" aria-label="Search">
              <Search className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="icon" aria-label="Settings">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
            <Button variant="primary" disabled>
              Disabled primary
            </Button>
            <Button variant="navy" disabled>
              Disabled navy
            </Button>
            <Button variant="outline" disabled>
              Disabled outline
            </Button>
            <Button variant="icon" disabled aria-label="Disabled icon">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
            <Button variant="primary" loading>
              Signing in...
            </Button>
            <Button variant="navy" loading>
              Loading...
            </Button>
            <Button variant="outline" loading>
              Checking...
            </Button>
            <Button variant="icon" loading aria-label="Loading" />
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink">Badges</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="neutral">Draft</Badge>
            <Badge variant="primary">Computer Engineering</Badge>
            <Badge variant="navy">Student Portal</Badge>
            <Badge variant="success">Ready</Badge>
            <Badge variant="warning">Beta</Badge>
            <Badge variant="error">Failed</Badge>
          </div>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-ink">
              Form Fields &amp; Select
            </h2>
            <TextField
              label="Email address"
              type="email"
              required
              autoComplete="email"
              placeholder="student@college.edu"
              defaultValue="aarav.kulkarni@eng.edu"
            />
            <TextField
              label="Topic name"
              placeholder="Arithmetic Logic Unit"
              helperText="Keep technical terms in English."
            />
            <TextField
              label="Invalid example"
              defaultValue="not-an-email"
              error="Please enter a valid email address."
            />
            <PasswordField
              label="Password"
              required
              autoComplete="current-password"
              defaultValue="password123"
            />
            <Select
              label="Preferred language"
              options={languageOptions}
              defaultValue="en"
              helperText="You can switch language later without re-uploading."
            />
          </Card>

          <div className="flex flex-col gap-6">
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold text-ink">Progress Bar</h2>
              <ProgressBar
                label="Lesson progress"
                value={68}
                showValue
                tone="primary"
              />
              <ProgressBar
                label="Completed"
                value={100}
                showValue
                tone="success"
              />
              <ProgressBar
                label="Quota warning"
                value={82}
                showValue
                tone="warning"
              />
              <ProgressBar
                label="Upload error"
                value={30}
                showValue
                tone="error"
              />
            </Card>

            <Card floating className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold text-ink">
                Card (Floating Shadow)
              </h2>
              <p className="text-sm text-ink-muted">
                Uses <code className="font-mono text-xs">rounded-card</code>{" "}
                (12px) and{" "}
                <code className="font-mono text-xs">shadow-float</code>{" "}
                (<code className="font-mono text-xs">0 2px 8px rgba(16,28,53,.06)</code>).
              </p>
              <div className="flex gap-2">
                <span className="rounded-badge border border-border-subtle bg-surface-muted px-2.5 py-1 font-mono text-xs text-ink-muted">
                  badge: 6px
                </span>
                <span className="rounded-control border border-border-subtle bg-surface-muted px-2.5 py-1 font-mono text-xs text-ink-muted">
                  control: 8px
                </span>
                <span className="rounded-card border border-border-subtle bg-surface-muted px-2.5 py-1 font-mono text-xs text-ink-muted">
                  card: 12px
                </span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
