# ASFS Global: Mobile App Style & Architecture Specification

This comprehensive handbook outlines the exact design parameters, visual assets, font types, color schemes, page layout, and page sequences for implementing the **ASFS Global** Smart Farm Simulator on actual target mobile platforms.

---

## 1. Visual Foundation: Colors, Icons & Fonts

### A. Font Type
- **Primary Typography Family**: **`Inter`** (via Google Fonts).
- **Secondary Display Family**: **`Inter Tight`** or standard bold variant to project professional alignment with engineering digital twins. No vintage or handwriting styles.
- **Visual Weight Guidelines**:
  - Main Display Metric Values: `Inter Bold` (700) with tracking set slightly tight.
  - Text Labels and Descriptions: `Inter Regular` (400) or `Inter Medium` (500).
  - Status Indicators and Time Signatures: `Inter SemiBold` (600) set in uppercase with tracking stretched to `1.2px` (Wide Mono-style letter spacing).

### B. Color Map Specification
The application uses a customized **Agricultural Deep Forest** theme contrasted with **Neutral Slate** offsets to depict organic wellness coupled with high-tech intelligence.

| Constant Name | Hex Value | Primary Application Context |
| :--- | :--- | :--- |
| `forest50` | `#F0FDF4` | Application-wide backdrop fill (light, soothing green) |
| `forest100` | `#DCFCE7` | Container grouping boxes and backdrop of subtle warnings |
| `forest200` | `#BBF7D0` | Interactive border, focused field margins, custom outlines |
| `forest600` | `#16A34A` | Interactive toggles, primary leaf logos, brand call-to-action buttons |
| `forest700` | `#15803D` | Active menu links, text titles representing functional states |
| `forest800` | `#166534` | Large primary titles, main display section headers |
| `forest900` | `#14532D` | Drawer panels background, primary overlays, extreme dark mode contrast |
| `slate50` | `#F8FAFC` | Surface card component containers |
| `slate200` | `#E2E8F0` | Subtle separating dividers, inactive borders, layout rails |
| `slate500` | `#64748B` | Secondary descriptive text paragraphs and inactive buttons |
| `slate900` | `#0F172A` | Core content body fonts requiring high-contrast readability |

### C. Branding Icon Vector Shape (Master Icon)
The **Master Icon** is the iconic centerpiece of ASFS Global:
1. **Background**: Smooth linear gradient departing from bottom-left `#14532D` (Forest 900) to top-right `#16A34A` (Forest 600).
2. **Foreground Asset**: Clean, solid white Minimalist **Leaf (🌿)** silhouette centered inside the vector block.
3. **Container**: Perfect square with modern rounded corners (`border-radius: 12dp` / `12px`).
4. **Outer Outline**: High contrast border using `forest100` at `0.5` opacity.
5. **Backdrop Glow**: A subtle high-gaussian radial blur matching `forest600` behind the icon.

---

## 2. Page Hierarchy & App Flow

Below is the definitive sequence of navigation and screens when the application runs on a smartphone.

```
[ App Launch & Splash Screen ]
              │
              ▼
[ Dashboard (Core Page) ] ───⚙️ Settings ───► [ Settings Screen ]
   │          │          │
   ├─ Drawer  ├─ Drawer  ├─ Drawer
   ▼          ▼          ▼
   Monitor    Control    Data Network
   Section    Section    & Systems
   │          │          │
   ├─ Twin    ├─ Mission ├─ Logs
   ├─ Health  ├─ Fleet   └─ Support
   └─ Charts  └─ Hydrate (All available pages always in drawer)
```

### A. Screen Sequence Map

#### 1. Splash Screen & Initialization
- **Components**: Centers the **Master Icon** (animated pulse) with the title **`ASFS GLOBAL`** below it.
- **Action**: Loads local simulation database caches.

#### 2. Main Terminal Dashboard (Primary Landing Page)
- **Visual Grid**:
  - **Upper Row**: Ambient Weather Cluster (Sinusoidal Temperature metric + Current Day tick details).
  - **Grid Cards**: Soil moisture sensor ratio, Solar irradiance (W/m²), Wind metrics.
  - **Middle Row**: High fidelity quick actionable shortcuts (Live Scan, Fleet Dispatch, Irrigation Stream).
  - **Bottom Card**: System health indicators showing live connectivity statuses.

#### 3. Side Navigation Drawer Panel (The Core Router)
Accessible from any screen using standard touch swipe-in gestures from the edge or the floating menu bar.

*   📂 **Section I: Monitor / المراقبة**
    1.  **Dashboard / لوحة التحكم**: The current ambient metrics summaries.
    2.  **Digital Twin / التوأم الرقمي**: A multi-dimensional layout showing real-time mapping of crop states.
    3.  **Crop Health / صحة المحاصيل**: Analytical summary showing percentage of crop statuses (Infection vs. Healthy).
    4.  **AI Predictions / التنبؤات الذكية**: Predictive growth forecast vectors and water-saving targets.
    5.  **Analytics / التحليلات**: Deep historiography graphs.
*   🔧 **Section II: Control / التحكم**
    6.  **Mission Control / التحكم بالمهام**: Launching, scheduling, and suspending agricultural missions.
    7.  **Drones / أسطول الطائرات**: Remote quadcopter tracking, status checks, and battery level metrics.
    8.  **Smart Irrigation / الري الذكي**: Manual override valving with smart automated shutoffs.
    9.  **Sensors / الحساسات**: Standalone sensor logs and chemical attributes (Soil pH, Solar output).
    10. **Smart Tasks / المهام الذكية**: Heat-stress mitigations suggested dynamically by the AI system.
*   💾 **Section III: Data & System Settings / البيانات والنظام**
    11. **Live Ops / سجل العمليات**: Constant operations log streaming background simulation output.
    12. **Settings / الإعدادات**: Profile settings, app layout adjustment parameters, and toggle choices.

#### 4. The Interactive Bottom Floating Dock
Always present on mobile viewport screens to enable near-instant physical thumb targets:
- **Left**: **Primary Dashboard** quick trigger.
- **Center-Left**: **Digital Twin** quick trigger.
- **Center-Right**: **Immediate AR Camera Scan** trigger.
- **Right**: **Voice Navigation & Command** trigger.

---

## 3. Screen Layout Guides

### A. Screen Overrides & Dynamic Components
1. **Interactive Cards**: High contrast margins with subtle border offsets using `slate200` to guarantee high depth on organic backdrops.
2. **Buttons**: Solid primary actions must use `--forest-600` with white labels. Danger metrics (i.e. Disconnects or Infected states) must use warm shades of Amber or Soft Orange to maintain premium aesthetics without evoking extreme alert states.
