# ASFS Global Design System Transfer Guide

This document provides a portable specification for the **ASFS Global** frontend interface, allowing for precise replication across different platforms.

## 1. Visual Foundation

### Color Palette (Tailwind / CSS Variables)
The interface uses a specialized **Agricultural Forest** palette paired with **Neutral Slate**.

| Category | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Forest** | `--forest-50` | `#f0fdf4` | Application Background |
| **Forest** | `--forest-100` | `#dcfce7` | Subtle Glows / Secondary BG |
| **Forest** | `--forest-200` | `#bbf7d0` | Hover Borders |
| **Forest** | `--forest-600` | `#16a34a` | Primary Brand / Links |
| **Forest** | `--forest-700` | `#15803d` | Dark Text / Icons |
| **Forest** | `--forest-800` | `#166534` | Headings |
| **Forest** | `--forest-900` | `#14532d` | High Contrast BG |
| **Slate** | `--slate-50` | `#f8fafc` | Card Backgrounds |
| **Slate** | `--slate-900` | `#0f172a` | Primary Typography |

### Typography
- **Primary Font**: `Inter` (Sans-Serif)
- **Vibe**: Clean, Swiss-style, technical precision.
- **Headings**: `font-bold tracking-tight text-slate-900`
- **Sub-headers**: `text-[10px] uppercase font-bold tracking-widest text-slate-400`

---

## 2. Layout Architecture

### Container
- **Mode**: Mobile-First / Max Width
- **Dimensions**: `max-w-md` (448px) centered (`mx-auto`).
- **Background**: `--forest-50` with `shadow-2xl`.

### Navigation Drawer
- **Width**: `280px`
- **Positioning**: Slides from Right (RTL) or Left (LTR).
- **Z-Index**: `101`
- **Overlay**: `--forest-900/60` backdrop blur.

### Floating Dock
- **Style**: Glassmorphism (`bg-white/80 backdrop-blur-xl`).
- **Position**: `fixed bottom-6 left-6 right-6`.
- **Interaction**: Active items use `--forest-600` background with `--forest-200` shadow.

---

## 3. Product Icon (MasterIcon)
The brand identity is encapsulated in a specific "Leaf Node" design:
- **Inner Square**: `bg-gradient-to-br from-forest-600 to-forest-800`
- **Border**: `border-forest-500/50`
- **Shadow**: `shadow-xl`
- **Glow**: `absolute inset-0 bg-forest-600 blur-lg opacity-20 animate-pulse`
- **Icon**: `Leaf` from Lucide-React, `w-8 h-8 text-white`.

---

## 4. Technical Blueprint (Data Model)

These interfaces must match the server implementation for seamless synchronization.

```typescript
export interface Zone {
  id: number;
  nameAr: string;
  nameEn: string;
  total: number;
  healthy: number;
  infected: number;
  dead: number;
  moisture: number;
  temp: number;
  irrigation: boolean;
}

export interface SimData {
  tick: number;
  day: number;
  hour: number;
  temp: number;
  humidity: number;
  wind: number;
  solar: number;
  rain: number;
  soilMoisture: number;
  soilPH: number;
  zones: Zone[];
  logs: { msg: string; color: string; timestamp: string }[];
}
```

---

## 5. Implementation Strategy
1. **Apply the `@theme` block** from `index.css` to your global stylesheet.
2. **Replicate the component components** (`MetricCard`, `NavItem`, `MasterIcon`) using the Tailwind classes provided in `App.tsx`.
3. **Connect the `SimData` type** to your backend API or WebSocket feed.
4. **Export full source** from the "Settings" menu in AI Studio (Download ZIP) to get the logic if needed.
