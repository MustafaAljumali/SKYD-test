# ASFS Global - Smart Farm Simulation Specification

This document provides a complete mathematical, stateful, and algorithmic specification of the **ASFS Global Dev Simulation Engine** to enable the **Open Code AI Assistant** (or any other mobile/backend platform developer) to replicate the identical real-time simulation logic directly inside the actual production/mobile implementation.

---

## 1. Engine Core Characteristics
The simulation runs asynchronously, advancing by **1 Simulation Hour** per step (default interval: every **3 real-world seconds**). 

The state tracks a global time matrix (Ticks, Days, Hours), ambient conditions (Temperature, Humidity, Wind speed, Sun solar radiation), and dynamic soil conditions mapped to specific agricultural zones.

---

## 2. Mathematical Equations

### A. Climate and Atmospheric System
1. **Seasonal Temperature Baseline Offset**:
   Determined by a 90-day seasonal rotation:
   $$\text{SeasonOffset} = \begin{cases} 
     0^\circ\text{C} & \text{if } \lfloor\text{Day} / 90\rfloor \pmod 4 = 0 \quad \text{(Spring)} \\ 
     10^\circ\text{C} & \text{if } \lfloor\text{Day} / 90\rfloor \pmod 4 = 1 \quad \text{(Summer)} \\ 
     5^\circ\text{C} & \text{if } \lfloor\text{Day} / 90\rfloor \pmod 4 = 2 \quad \text{(Autumn)} \\ 
     -10^\circ\text{C} & \text{if } \lfloor\text{Day} / 90\rfloor \pmod 4 = 3 \quad \text{(Winter)}
   \end{cases}$$

2. **Ambient Temperature Diurnal Cycle**:
   Based on a sinusoidal daytime heating loop with standard random variance:
   $$\text{Temperature}(T) = 25.0 + \text{SeasonOffset} + 8.0 \cdot \sin\left(\frac{(H - 6) \cdot \pi}{12}\right) + \text{Rand}(-1.5, 1.5)$$

3. **Relative Humidity**:
   Inversely related to temperature solar peaks (bottoming out in late afternoon around 14:00):
   $$\text{Humidity}(H) = \text{Clamp}\left[20, 98, \; 55.0 + 18.0 \cdot \sin\left(\frac{(H - 14) \cdot \pi}{12}\right) + \text{Rand}(-2.5, 2.5)\right]$$

4. **Solar Radiation (W/m²)**:
   Active strictly during daylight hours (6:00 to 18:00):
   $$\text{Solar}(H) = \begin{cases}
     \max\left(0, \; 750.0 \cdot \sin\left(\frac{(H - 6) \cdot \pi}{12}\right) + \text{Rand}(0, 50)\right) & \text{if } 6 \le H \le 18 \\
     \text{Rand}(0, 10) & \text{otherwise}
   \end{cases}$$

---

## 3. Sector & Zone Mechanics
Each zone handles unique localized behavior that interacts directly with ambient atmosphere and irrigation cycles.

### A. Soil Moisture Absorption and Drainage
- **When Active Irrigation is TRUE**:
  Moisture increases by $2.5\%$ per step.
  $$\text{Moisture}_{t+1} = \min(100.0, \; \text{Moisture}_t + 2.5)$$
  Irrigation automatically cuts off once moisture surpasses $65\%$:
  $$\text{if } \text{Moisture} > 65.0 \implies \text{Irrigation} = \text{FALSE}$$

- **When Active Irrigation is FALSE**:
  Moisture slowly depletes due to evaporation:
  $$\text{Moisture}_{t+1} = \max(5.0, \; \text{Moisture}_t - \text{Rand}(0, 0.6))$$
  Irrigation automatically triggers to active if moisture levels drop below $30\%$ (safety check: requires healthy crop yield count > 1):
  $$\text{if } \text{Moisture} < 30.0 \text{ and } \text{Healthy} > 1 \implies \text{Irrigation} = \text{TRUE}$$

### B. Disease Spreading and Infestation Logic
Crops have a natural high temperature and high humidity disease vector vulnerability. At each step, if a zone has at least one healthy crops and one infected crop, there is a probability of disease transmission:

- **Multiplier Definition**:
  $$M = (\text{if Temperature} > 32^\circ\text{C} \text{ then } 1.5 \text{ else } 1.0) \times (\text{if Humidity} > 70\% \text{ then } 1.3 \text{ else } 1.0)$$

- **Spreading Trigger**:
  $$\text{Probability of Spread per Cycle} = 0.02 \times M$$
  If random value $<\text{Probability of Spread}$:
  $$\text{Healthy} = \text{Healthy} - 1, \quad \text{Infected} = \text{Infected} + 1$$

---

## 4. User Interaction Methods
The mobile dashboard permits two real-time action overrides:

1. **AI Treatment Command (`treatZone`)**:
   Sends a medical drone or micro-treatment response curing $60\%$ of infected crops in that sector:
   $$\text{Cured} = \text{Round}(\text{Infected} \times 0.6)$$
   $$\text{Healthy} = \text{Healthy} + \text{Cured}$$
   $$\text{Infected} = \text{Infected} - \text{Cured}$$

2. **Irrigation Toggle Override (`toggleIrrigation`)**:
   Toggles the physical water stream bypass.
   $$\text{Irrigation} = \neg \text{Irrigation}$$

---

## 5. Dart / Flutter Simulator Implementation
The file **`smart_farm_simulator.dart`** has been fully exported to the root directory. It contains:
- Complete standalone models (`Zone`, `SimLog`).
- The reactive `SmartFarmSimulator` engine operating over an asynchronous `StreamController` block.
- Absolute parity with React's state transition algorithm.

This code can be copied into any mobile codebase to render high-fidelity dashboards without relying on backend services.
