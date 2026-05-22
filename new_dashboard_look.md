# Design System Specification: Atmospheric Precision

## 1. Overview & Creative North Star
The Creative North Star for this system is **"The Digital Observatory."** 

Meteorological data is inherently chaotic, but its interpretation must be surgical. This design system moves away from the "data-heavy spreadsheet" aesthetic toward a high-end editorial experience. We achieve this through **Organic Precision**: combining the structural authority of Navy Blue with the airy, breathable qualities of "Glassmorphism" and wide-open whitespace. 

The layout should feel like a sophisticated cockpit. By utilizing intentional asymmetry—where large-scale data visualizations are balanced by compact, high-density telemetry—the UI breaks the monotonous "box-grid" pattern. We prioritize "Glanceability," ensuring the most critical atmospheric shifts are felt through color and scale before they are even read.

---

## 2. Colors & Surface Philosophy

### Tonal Strategy
We rely on a "Navy-to-Slate" spectrum to establish a professional, institutional foundation, punctuated by high-vibrancy "Signal Colors" for alerts and active statuses.

*   **Primary Hierarchy:** Use `primary` (#3b5c8f) for brand presence and `on_primary_fixed` (#002957) for high-authority text.
*   **Alert & Urgent:** Use `secondary` (#ba0012) and `error` (#b31b25) for warnings. These must stand out against the calm navy/slate backdrop.
*   **The "No-Line" Rule:** 1px solid borders are strictly prohibited for sectioning. Use background shifts (e.g., a `surface_container_lowest` card sitting on a `surface` background) to define boundaries.
*   **Surface Hierarchy & Nesting:**
    *   **Level 0 (Base):** `background` (#f5f7f9)
    *   **Level 1 (Sectioning):** `surface_container_low` (#eef1f3)
    *   **Level 2 (Active Cards):** `surface_container_lowest` (#ffffff)
*   **The Glass & Gradient Rule:** For floating headers or sidebars, use `surface_container_lowest` at 70% opacity with a `backdrop-blur` of 20px. main CTAs should utilize a subtle linear gradient from `primary` to `primary_dim` to add depth and "soul."

---

## 3. Typography: Editorial Authority

The typographic system balances the approachability of a modern UI with the technical rigor of a scientific instrument.

*   **Display & Headline (Manrope):** High-end sans-serif used for data "hero" numbers and section titles. Its geometric nature evokes precision.
*   **Body & Title (Inter):** The workhorse. Inter provides maximum legibility for dense weather reports and administrative logs.
*   **Labels (Space Grotesk - Monospaced):** Reserved for clocks, coordinates, and sensor telemetry. The monospaced nature ensures that fluctuating numbers don't cause "layout jitter."

| Level | Token | Font | Size | Note |
| :--- | :--- | :--- | :--- | :--- |
| **Clock/Data** | `display-lg` | Manrope | 3.5rem | Bold, high-impact telemetry. |
| **Section Header** | `headline-sm` | Manrope | 1.5rem | Semi-bold, Navy Primary. |
| **Primary UI** | `title-md` | Inter | 1.125rem | Default text for card titles. |
| **Telemetry** | `label-md` | Space Grotesk | 0.75rem | Uppercase, tracking +5% for tech-feel. |

---

## 4. Elevation & Depth

### The Layering Principle
Depth is achieved through **Tonal Layering**. Avoid stacking shadows on every element. Instead, elevate the most critical data by placing a pure white card (`surface_container_lowest`) onto a soft slate background (`surface`).

*   **Ambient Shadows:** When an element must "float" (e.g., a critical alert modal), use an ultra-diffused shadow:
    *   `box-shadow: 0 20px 40px -10px rgba(0, 45, 94, 0.08);`
    *   *Note: The shadow uses a Navy tint, not black, to maintain tonal harmony.*
*   **The "Ghost Border" Fallback:** If accessibility requires a border, use `outline_variant` at 15% opacity. It should be felt, not seen.
*   **Modern Scaling:** On hover, cards should subtly scale (`scale-102`) and increase shadow depth to provide tactile feedback to the operator.

---

## 5. Components

### Cards (The "Atmos" Card)
*   **Style:** `rounded-3xl` (2rem), `surface_container_lowest` background.
*   **Constraint:** No dividers. Separate content using `4rem` vertical spacing or a `surface_variant` sub-background for headers.

### Buttons (The "Action" Set)
*   **Primary:** Solid `primary` background, `on_primary` text. `rounded-full` (pill shape).
*   **Secondary:** `surface_container_high` background. No border.
*   **Vibrant Quick Links:** For non-critical shortcuts, use low-opacity vibrant tints (e.g., `tertiary_container`) to distinguish from primary operational actions.

### Telemetry Inputs
*   **Style:** `surface_container_low` fills with `outline` indicators only on focus.
*   **Clocks/Timers:** Always use `label-md` (Space Grotesk) to ensure "88:88:88" character widths remain constant.

### Status Chips
*   **Active Weather:** Use `tertiary` for "Clear," `secondary` for "Storm," and `error` for "Extreme." Chips should be semi-transparent with high-saturation text to leverage the Glassmorphism theme.

---

## 6. Do’s and Don’ts

### Do
*   **DO** use whitespace as a separator. If you think you need a line, try adding 16px of padding instead.
*   **DO** use Lucide-React icons with a `stroke-width` of 1.5px for a light, airy feel.
*   **DO** use high-contrast Typography Scales. A `display-lg` telemetry value next to a `label-sm` unit creates an authoritative hierarchy.
*   **DO** lean into "Deep Blue" gradients for background containers to give the dashboard a sense of "night/day" atmosphere.

### Don't
*   **DON’T** use pure black (#000000) for anything. Use `on_surface` or `on_primary_fixed`.
*   **DON’T** use standard 4px or 8px border radii. This system demands the "Liquid" feel of `rounded-3xl`.
*   **DON’T** crowd the dashboard. If an operator can't identify the primary alert within 2 seconds of a page load, the hierarchy has failed.
*   **DON’T** use high-opacity borders. They create "visual noise" that competes with technical data.