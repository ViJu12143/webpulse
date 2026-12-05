---
name: WebPulse Telemetry
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#434655'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0053db'
  primary: '#004ac6'
  on-primary: '#ffffff'
  primary-container: '#2563eb'
  on-primary-container: '#eeefff'
  inverse-primary: '#b4c5ff'
  secondary: '#712ae2'
  on-secondary: '#ffffff'
  secondary-container: '#8a4cfc'
  on-secondary-container: '#fffbff'
  tertiary: '#006242'
  on-tertiary: '#ffffff'
  tertiary-container: '#007d55'
  on-tertiary-container: '#bdffdb'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dbe1ff'
  primary-fixed-dim: '#b4c5ff'
  on-primary-fixed: '#00174b'
  on-primary-fixed-variant: '#003ea8'
  secondary-fixed: '#eaddff'
  secondary-fixed-dim: '#d2bbff'
  on-secondary-fixed: '#25005a'
  on-secondary-fixed-variant: '#5a00c6'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  metric-xl:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.03em
  metric-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.02em
  label-code:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.06em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system delivers an ultra-clean, mission-critical SaaS interface engineered for deep network intelligence, dynamic edge telemetry, and predictive autonomy. The aesthetic communicates calm authority, precision, and technological foresight. It balances analytical density with breathing room, allowing engineers and network architects to digest high-frequency data streams without cognitive exhaustion.

### Visual Style
The aesthetic is Modern Technical Precision—characterized by:
- Pure white and subtle slate-tinted canvas structures.
- Micro-fine boundary lines (`1px`) replacing heavy shadows to convey architectural crispness.
- Dual-accent color telemetry: authoritative electric blue for network state and telemetry, coupled with predictive violet for autonomous forecasts and AI interventions.
- Tactile feedback loops: breathing pulse nodes, live status beacons, and luminous analytical charts that feel responsive and alive.

## Colors

The palette uses a crisp, high-clarity structure. Primary electric blues anchor navigational flow, system infrastructure, and network data paths. The predictive purple/violet accents denote autonomous decisions, future forecasting, and machine learning telemetry models. Semantic tones are precisely calibrated for diagnostic speed.

### Color Tokens & Roles
- **Canvas Base (`#F8FAFC`):** System background providing a cool, glare-free architectural canvas.
- **Surface Elevation (`#FFFFFF`):** High-priority card panels, modal sheets, and data tables.
- **Borders & Dividers (`#E2E8F0`):** Subtle structural boundaries ensuring data isolation without visual weight.
- **Primary Electric Blue (`#2563EB` to `#3B82F6`):** Active network pipelines, selected states, and core action targets.
- **Predictive Violet (`#7C3AED` to `#8B5CF6`):** Forecasting intervals, autonomous threshold shifting, and telemetry trend vectors.
- **System States:**
  - **Nominal / Optimal (`#10B981`):** Sub-millisecond latency, zero-packet drop, synchronized edge nodes.
  - **Predictive Warning (`#F59E0B`):** Anticipated jitter, edge load anomalies, throttling detection.
  - **Degraded / Critical (`#EF4444`):** Link severance, catastrophic packet loss, routing timeout.
- **Neutral Stack:** Dark slate (`#0F172A`) for dominant headlines and metric readouts; muted slate (`#64748B`) for metric labels, secondary context, and inactive indicators.

## Typography

Typography bridges executive clarity with raw diagnostic speed. 

- **Display & Headings (Plus Jakarta Sans):** Selected for its contemporary geometry and confident presence. Used for major KPI headers, operational titles, and navigation structures.
- **System Body & Telemetry Data (Inter):** Highly legible, neutral workhorse. All tabular numeric features (`font-variant-numeric: tabular-nums;`) must be enabled on body and metric levels to prevent column jitter when real-time values fluctuate.
- **Monospace & Trace Telemetry (JetBrains Mono):** Applied to IP addresses, hash keys, raw network packets, millisecond timings, and console outputs.

## Layout & Spacing

The layout is built on an adaptive 12-column responsive fluid grid designed to display multi-pane telemetry without viewport clutter.

### Breakpoints & Adaptability
- **Desktop (1280px+):** 12-column grid, `margin: 2.5rem`, `gutter: 1.5rem`. Side-by-side live topology canvas and streaming metric stacks.
- **Tablet (768px – 1279px):** 8-column grid, `margin: 1.5rem`, `gutter: 1rem`. Telemetry streams reflow below dynamic maps; charts collapse into tabbed interfaces.
- **Mobile (< 768px):** 4-column grid, `margin: 1rem`, `gutter: 0.75rem`. Full-width modular cards, sticky mini-health pulses in the persistent app bar.

### Spacing Philosophy
Rhythm follows strict 4px/8px increments. Dense telemetry modules leverage `space-xs` and `space-sm` internal padding for data density, while surface containers use `space-lg` to create clear conceptual boundaries.

## Elevation & Depth

To maintain a sharp visual baseline, elevation relies on crisp `1px` structural borders (`#E2E8F0`) combined with ultra-diffused, ambient micro-shadows rather than dark dropshadows.

### Layer Stack
- **Base Layer (Elevation 0):** Canvas `#F8FAFC`, flat.
- **Card Tier (Elevation 1):** `#FFFFFF` fill with `1px solid #E2E8F0` and `box-shadow: 0 1px 3px 0 rgba(15, 23, 42, 0.03), 0 1px 2px -1px rgba(15, 23, 42, 0.03)`.
- **Floating Overlays & Controls (Elevation 2):** Floating telemetry controls and active filters use `#FFFFFF` with `box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.05), 0 2px 4px -2px rgba(15, 23, 42, 0.03)`.
- **Modals & Drawers (Elevation 3):** Deep inspect trays use `box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)`.
- **Predictive Glows:** Autonomous alerts and predictive indicators use faint ambient glows tinted to their respective hex values (e.g., `0 0 12px rgba(124, 58, 237, 0.15)` for predictive purple).

## Shapes

The design uses an approachable yet disciplined curvature scale. Standard interactive modules utilize 8px (`0.5rem`) radiuses to match data-dense expectations, while structural panels and macro metric cards use 16px (`1rem`) to soften high-density analytical dashboards.

- **Base Components (Inputs, Micro-badges, Buttons):** `0.5rem` (`rounded-md`).
- **Telemetry Cards & Chart Containers:** `1rem` (`rounded-xl` via the token scale).
- **Control Pills & Status Beacons:** Fully circular/pill geometry (`9999px`) for simulation selectors, active filters, and live condition tags.

## Components

### Buttons & Interactive Controls
- **Primary Action (Predictive/Autonomy Trigger):** Solid vibrant blue (`#2563EB`) or violet (`#7C3AED`) background, text `#FFFFFF`, font weight 600, `0.5rem` border radius, subtle hover lift with matched ambient hue glow.
- **Secondary / Utility Button:** Crisp `#FFFFFF` surface, `1px solid #E2E8F0`, slate text (`#0F172A`), hover state shifts background to `#F8FAFC` and border to `#CBD5E1`.
- **Simulation Control Pills:** Toggle-based grouping encapsulated in `#F1F5F9` tracks. Active simulation pills pop in `#FFFFFF` with Elevation 1 and high-contrast text.

### Live Status Pulse Indicators
- Circular 8px core surrounded by a matching animated concentric ping ring.
- **Optimal:** `#10B981` core with `rgba(16, 185, 129, 0.2)` ring.
- **Predictive Shift:** `#F59E0B` core with periodic pulse.
- **Degraded:** `#EF4444` core with rapid ping rate.

### Micro-Badges & Telemetry Tags
- Pill geometry with `label-code` typography.
- Low-saturation background tint (10% opacity of state color) bordered by a matching 20% opacity hairline stroke, containing high-contrast status text (e.g., `#7C3AED` text on `#F5F3FF` base for predictive AI telemetry).

### Telemetry & Metric Cards
- Background `#FFFFFF`, border `1px solid #E2E8F0`, padding `space-lg`, corner radius `1rem`.
- Header houses the metric category in uppercase tracking (`label-caps`), paired with the live pulse indicator or a Sparkline micro-graph.
- Body displays `metric-xl` values with strict `tabular-nums` formatting, paired with comparative indicators (`+2.4ms vs base`).

### Input Fields & Search Bars
- Background `#FFFFFF`, border `1px solid #E2E8F0`, `0.5rem` radius.
- Placeholder text in `#94A3B8`. Active focus triggers a sharp dual-ring effect: `border-color: #2563EB` with an outer ring `0 0 0 3px rgba(37, 99, 235, 0.12)`.
- Telemetry filter inputs feature leading monospace icons or shortcut tags (e.g., `⌘K`).

### Checkboxes & Segmented Selectors
- Checkbox elements use `0.25rem` corners, `#FFFFFF` fill, `#CBD5E1` border; selected state fills with `#2563EB` bearing a crisp white check vector.
- Radio buttons feature a concentric dot format with vibrant blue fill and soft ambient ring on focus.

design/            Google Stitch UI export (design reference only; sample values in it are placeholders)