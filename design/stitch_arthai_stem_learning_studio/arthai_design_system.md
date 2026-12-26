---
name: "ArthAI STEM Visual Learning Studio"
description: "An academic, technologically sophisticated design system pairing deep midnight navy navigation with a crisp off-white engineering workspace and restrained blue accents."
---

# ArthAI — Design System

## Overview

ArthAI is an AI-powered STEM and engineering visual learning studio designed for university and senior secondary engineering students. The interface combines the precision of professional engineering CAD/analysis software with an intelligent AI tutor and structured academic workspace.

The visual direction is **Academic Precision & Technical Clarity**:
- **Fixed Dark Navy Shell:** Deep midnight navy (`#101C35`) and secondary navy (`#192945`) anchor the persistent navigation rail and flagship hero panels, establishing focus and authority.
- **Spacious Light Workspace:** Soft off-white (`#F5F6F8`) workspace canvas with pure white (`#FFFFFF`) elevated content cards, separated by crisp 1px neutral borders (`#E1E5EC`).
- **Restrained Accent Discipline:** A single refined cobalt blue (`#315FA8`) and soft ice-blue highlight (`#EAF0FA`) guide primary actions, active states, and technical diagram selections without visual noise or decorative gradients.

## Colors

ArthAI uses one unified brand identity across all six screens. Color is never decorative; it encodes structural hierarchy (dark navy shell vs. light study workspace), interactive focus (`primary`), and semantic status (`success`, `warning`, `error`).

- **Sidebar & Hero Navy:** `#101C35` (`sidebar`) and `#192945` (`navy-surface`) provide high-contrast framing for navigation and flagship diagram upload/preview surfaces.
- **Primary Accent:** `#315FA8` (`primary`) with `#FFFFFF` (`on-primary`) for primary buttons, active progress bars, and selected diagram nodes.
- **Workspace & Cards:** `#F5F6F8` (`surface`) for the main canvas and `#FFFFFF` (`card`) for structured cards, bordered by `#E1E5EC` (`border-subtle`).
- **Typography Ink:** `#182337` (`on-surface`) for primary headings and body, `#687386` (`on-surface-variant`) for metadata, captions, and secondary labels.

```yaml
colors:
  primary: "#315FA8"
  on-primary: "#FFFFFF"
  primary-hover: "#264C8A"
  highlight: "#EAF0FA"
  on-highlight: "#1D3D72"
  sidebar: "#101C35"
  on-sidebar: "#F1F5F9"
  sidebar-muted: "#94A3B8"
  navy-surface: "#192945"
  on-navy-surface: "#F8FAFC"
  navy-border: "#2B3F63"
  surface: "#F5F6F8"
  on-surface: "#182337"
  on-surface-variant: "#5D677A"
  card: "#FFFFFF"
  on-card: "#182337"
  surface-muted: "#EDF0F5"
  border-subtle: "#E1E5EC"
  border-strong: "#C7D0DE"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-bg: "#DCFCE7"
  on-success-bg: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-bg: "#FEF3C7"
  on-warning-bg: "#78350F"
  error: "#B91C1C"
  on-error: "#FFFFFF"
  error-bg: "#FEE2E2"
  on-error-bg: "#7F1D1D"
```

## Typography

ArthAI pairs **Mona Sans** for crisp geometric headings with **Commissioner** for high-legibility academic prose and **Source Code Pro** for technical register names, memory addresses, equations, and circuit values. Icons use `Material Symbols Outlined` at weight `300`–`400` for a clean, thin-stroke technical aesthetic.

```yaml
typography:
  display-md:
    fontFamily: "Mona Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Mona Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Mona Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Mona Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Mona Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 15px
    letterSpacing: 0.2px
```

## Layout & Spacing

The application shell uses a fixed `248px` left navigation sidebar on desktop (`>=1024px`), collapsible on tablet, and accessible via a slide-over drawer on mobile (`<768px`). The main workspace uses a fluid grid with generous `24px`–`32px` page padding and `16px`–`24px` grid gutters on a strict `4px` / `8px` base scale.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 28px
  sidebar-w: 248px
```

## Elevation & Depth

Hierarchy is achieved through **surface contrast and crisp 1px borders** (`#E1E5EC`) rather than heavy drop shadows. Cards rest on `#F5F6F8` with a `#FFFFFF` background and `1px solid #E1E5EC`. Subtle ambient elevation (`0 2px 8px rgba(16, 28, 53, 0.06)`) is reserved for floating toolbars, hover tooltips, and active popovers. Glassmorphism and heavy blur effects are avoided.

## Shapes

Corners are structured and architectural: crisp `8px`–`12px` radii for cards and panels, `8px` for buttons and inputs, `6px` for badges and tooltips, and `9999px` for status pills and progress bars.

```yaml
rounded:
  xs: 4px
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, purposeful, and restrained. Button and nav hover states transition in `120ms ease-out`; tooltips and dropdowns appear in `150ms cubic-bezier(0.2, 0, 0, 1)`. Diagram node selection highlights connecting SVG paths smoothly without layout shift.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  tooltip-enter:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel-slide:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Academic, clear, encouraging, and technically accurate. Avoids marketing fluff ("Reimagine", "Supercharge") and speaks directly to engineering concepts.
- **Capitalisation:** Title Case for screen titles, navigation items, and feature headings; Sentence case for descriptions, tooltips, and explanations.
- **Action Labels:** Verb-first and specific (`Explain My Diagram`, `Generate Lesson`, `Connect Concepts`, `Ask for a simpler explanation`).
- **Technical Formatting:** Percentages and completion metrics use `tabular-nums`; register codes, bus names, and mathematical formulas use `mono-md` or `mono-sm`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Tooltip** → `@components/tooltip.html` — `tooltip-standard`, `tooltip-dismissible`
