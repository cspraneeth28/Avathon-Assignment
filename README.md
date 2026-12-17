# Gotcha! — Field Service Resource Allocation Engine

**Gotcha!** is an intuitive, full-stack dispatch and resource-allocation console built for field-service supervisors (Bengaluru Ops). It pairs real-time constraint-based optimization with an interactive map, SQLite persistence, Indian Rupee (`₹`) operating cost modeling, and an on-premises AI Copilot powered by **Ollama (`llama3.2`)** and **MCP (Model Context Protocol)**.

---

## Table of Contents
1. [What Gotcha! Does](#what-gotcha-does)
2. [Setup & Launching the Application (Automated & Manual)](#setup--launching-the-application-automated--manual)
3. [Step-by-Step Visual Tutorials (How to Use & Impact)](#step-by-step-visual-tutorials-how-to-use--impact)
   - [Tutorial 1: Dispatch Overview & Auto-Assigning Partners](#tutorial-1-dispatch-overview--auto-assigning-partners)
   - [Tutorial 2: Reading the Bengaluru Dispatch Map & Service Schedule](#tutorial-2-reading-the-bengaluru-dispatch-map--service-schedule)
   - [Tutorial 3: Understanding AI Strategy Insights](#tutorial-3-understanding-ai-strategy-insights)
   - [Tutorial 4: Tuning Dispatch Rules, INR Costs & Asking Copilot](#tutorial-4-tuning-dispatch-rules-inr-costs--asking-copilot)
   - [Tutorial 5: Managing Field Partners & Partner Copilot](#tutorial-5-managing-field-partners--partner-copilot)
   - [Tutorial 6: Tracking Service Orders & Booking New Requests](#tutorial-6-tracking-service-orders--booking-new-requests)
4. [System Architecture & Component Communication](#system-architecture--component-communication)
5. [Dispatch Strategies Explained: Differences & When to Use Which](#dispatch-strategies-explained-differences--when-to-use-which)
6. [Feature Reference](#how-to-use-every-feature)
7. [SQLite Database Schema](#sqlite-database-schema)
8. [Tech Stack (100% Open Source)](#tech-stack-100-open-source)
9. [Project Structure](#project-structure)

---

## What Gotcha! Does

Every day, field-service supervisors must assign mobile technicians (partners) to incoming customer repair requests across the city while balancing:
- **Hard constraints** that cannot be broken (exact skills, customer time windows, technician shift hours, daily job limits, and max travel distance).
- **Business & cost goals** in **INR (`₹`)** (petrol cost per km, skill-based hourly wages, emergency bonuses, consumables, and missed-SLA penalties).
- **Trade-offs between speed, global cost, and scarce specialist protection** across three optimization engines.

Gotcha! runs all three optimizers simultaneously, scores them on **coverage** and **net profit (`₹`)**, explains every decision in plain language, and lets the supervisor auto-assign partners to orders with a single click.

---

## Setup & Launching the Application (Automated & Manual)

### Option A: Automated One-Click / Double-Click Launch (Recommended)
**Just double-click the launcher for your OS and everything is taken care of automatically—no manual setup or terminal commands needed.**  
It completely avoids all manual steps (installing Python/Node.js/Ollama, creating virtual environments, running `pip install` or `npm install`, or starting servers manually).

- **macOS:** Double-click `Start Gotcha.command`
- **Windows:** Double-click `Start Gotcha.bat`
- **Linux:** Double-click `Start Gotcha.sh` (or run `./"Start Gotcha.sh"`)

**What the automated launcher handles for you:**
1. **Installs missing system runtimes automatically:**
   - **macOS:** Uses Homebrew (installing it if needed) to install `python`, `node`, and `ollama` if missing.
   - **Windows:** Uses `winget` to install `Python.Python.3.12`, `OpenJS.NodeJS.LTS`, and `Ollama.Ollama` if missing.
   - **Linux:** Uses `apt-get` / `dnf` / `pacman` for `python3`, `nodejs`, and `npm`, and installs Ollama via `https://ollama.com/install.sh` if missing.
2. **Opens the live setup & progress window (`start_gotcha.py`)** with real-time streaming logs:
   - Creates `backend/.venv` and installs `backend/requirements.txt` if needed.
   - Runs `npm install` in `frontend/` if `node_modules/` is missing.
   - Starts Ollama and ensures `llama3.2` is ready.
   - Starts the FastAPI backend (`127.0.0.1:8000`) and Vite frontend (`127.0.0.1:5173`).
   - Enables a **Finish** button that opens **Gotcha!** directly in your browser.

---

### Option B: Manual Setup (Step-by-Step)

If you prefer to set up and run each service manually (without the automated launcher):

**Prerequisites for Manual Setup:**
- **Python 3.10+**
- **Node.js 18+ (includes `npm`)**
- **Ollama** *(optional, for local `llama3.2` AI Copilot and strategy insights)*

#### 1. Clone the Repository & Enter the Project Root
```bash
git clone https://github.com/cspraneeth28/Avathon-Assignment.git
cd Avathon-Assignment
```

#### 2. (Optional) Install & Start Local AI (`Ollama + llama3.2`)
Install Ollama from `https://ollama.com/download` (or `brew install ollama` on macOS / `winget install Ollama.Ollama` on Windows), then pull and serve the model:
```bash
ollama pull llama3.2
ollama serve
```
*(Skip this step if you only want dispatch optimization without AI Copilot/insights.)*

#### 3. Create the Python Virtual Environment, Install Dependencies & Start Backend (FastAPI)
*(Note: `backend/.venv/` is excluded from Git, so you create it locally first.)*

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Windows (Command Prompt):**
```bat
cd backend
py -3 -m venv .venv
.venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Windows (PowerShell):**
```powershell
cd backend
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The backend API and interactive Swagger docs will be running at `http://127.0.0.1:8000/docs`.

#### 4. Install Frontend Dependencies & Start the UI (React + Vite)
Open a **second terminal** in the project root (`node_modules/` is excluded from Git, so `npm install` installs everything from `frontend/package.json`):
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser (Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`).

#### 5. Run Backend Tests (Optional Verification)
**macOS / Linux:**
```bash
cd backend
.venv/bin/pytest -v
```
**Windows:**
```bat
cd backend
.venv\Scripts\pytest -v
```

---

## Step-by-Step Visual Tutorials (How to Use & Impact)

### Tutorial 1: Dispatch Overview & Auto-Assigning Partners

![Dispatch Overview](docs/screenshots/01-dispatch-overview.png)

**How to use it:**
1. Choose your **Active Scenario** from the left sidebar (e.g., *Bengaluru Emergency Surge*).
2. Check the top **Partners** and **Orders** speedometer cards to see fleet readiness and order counts (`New`, `In Progress`, `Completed`). Click **Manage Partners →** or **Manage Orders →** to jump straight to those pages.
3. Review the three strategy cards (**Quick Nearest Plan**, **Smart Batch Plan**, **Specialist-First Plan**). Each card displays a **Coverage %** speedometer, a **Net Profit (`₹`)** speedometer, jobs covered, emergencies handled, driving distance (`km`), and total operating cost vs. revenue (`₹`).
4. Click **Auto-Assign Partners** on your chosen plan (usually the one marked **Recommended**).
5. Click **Sync** (top right) whenever you want to refresh incoming orders, partner statuses, and strategy insights manually (auto-sync also runs daily at 12:00 AM).

**What the impact will be:**
- All eligible `New` orders are immediately assigned to their optimal technicians and saved to SQLite.
- Partner availability counts and status dots update automatically (`Available` → `On Job`), and the **Service Schedule** and **Bengaluru Dispatch Map** reflect the new assignments in real time.

---

### Tutorial 2: Reading the Bengaluru Dispatch Map & Service Schedule

![Bengaluru Dispatch Map](docs/screenshots/02-dispatch-map.png)

**How to use it:**
1. Use the **Quick Nearest**, **Smart Batch**, and **Specialist-First** buttons above the map to switch which plan's routes are displayed.
2. **Read the pins:**
   - **Triangles (`▲`)** = **Technicians** (each technician has a unique color). Click any triangle to view skills, shift hours, and max daily jobs.
   - **Dots (`●`)** = **Customer Requests**, colored by urgency (**Red** = Emergency, **Orange** = High, **Teal** = Normal). Click any dot to see customer details, required skills, and time window.
   - **Faded dot with dashed black border** = **Unassigned Request** that needs manual attention or rule adjustments.
3. **Trace the colored lines:** Each line matches the color of the assigned technician's triangle and shows their travel path (`from_location` → `to_location`). Hover over a line to see distance (`km`), drive time (`min`), and scheduled slot.
4. Check the **Service Schedule** panel on the right for a chronological list of bookings, and click **Why?** on any job to read the exact constraint/cost reason behind that assignment (or why an unassigned job could not fit).

**What the impact will be:**
- Supervisors spot long cross-city detours, overloaded hubs, or missed emergency requests in seconds—and can switch plans or tune rules before dispatching technicians on the road.

---

### Tutorial 3: Understanding AI Strategy Insights

![Strategy Insight Tooltip](docs/screenshots/03-strategy-insight.png)

**How to use it:**
1. Click the **`i` (info) icon** next to any plan's title (**Quick Nearest Plan**, **Smart Batch Plan**, or **Specialist-First Plan**).
2. Read the summary metrics at the top (`DRIVE`, `ROAD TIME`, `SERVICE`, `FUEL / LABOR`) and the bullet-point explanation generated locally by **`llama3.2`**.

**What the impact will be:**
- Instead of guessing why one algorithm beat another, you get a plain-English report saved chronologically in SQLite explaining *why* the Recommended plan won (coverage, INR profit, SLA penalty avoidance, and workload distribution) or *why* the other two plans were not recommended.

---

### Tutorial 4: Tuning Dispatch Rules, INR Costs & Asking Copilot

![Dispatch Rules & Cost Optimizer](docs/screenshots/04-dispatch-rules.png)

**How to use it:**
1. Click **Dispatch Rules** in the sidebar (or the **Dispatch Rules** button at the top right of Dispatch Overview) to open the slide-over panel.
2. Review **Must-Follow Rules (Hard Constraints)** and adjust **Supervisor Priorities (Soft Constraints)** or **Operating Cost Parameters (`₹`)** such as petrol (`₹/km`), base hourly rate (`₹/hr`), skill premium (`₹/skill/hr`), emergency bonus, and SLA penalties.
3. Or click **Ask Copilot** inside Dispatch Rules, type a goal in plain English (e.g., *"Maximize profit and minimize petrol cost"*), and click **Apply Suggested Rules** when the AI returns a recommended strategy and parameter set.

**What the impact will be:**
- All three optimization algorithms immediately recalculate using your updated weights and INR cost parameters.
- Dispatch Overview speedometers, Recommended badges, map routes, and net profit (`₹`) figures update seamlessly, and an audit entry (`what`, `when`, `who`, and AI-generated `why`) is recorded in `dispatch_rule_audit`.

---

### Tutorial 5: Managing Field Partners & Partner Copilot

![Partners Management](docs/screenshots/05-partners.png)

**How to use it:**
1. Open **Partners** from the sidebar. Use the search bar, Hub/Status filters, and sortable columns to locate technicians (paginated at **6 records per page**).
2. Check the **colored status dot** next to each partner (**Green** = slots available, **Yellow** = assigned/on job, **Red** = unavailable/done for the day).
3. Hover over a partner row to view their stats, hub, and individual historical job performance notes & ratings.
4. Click **+ Add Partner** (top right) or use the **Edit** / **Delete** icons in the **Actions** column (far right of each row) to update your fleet.
5. **Ask Partner AI Copilot:** Click the **Copilot (robot) icon** in the **Actions** column on the far right of any partner row to open the on-prem `llama3.2` assistant preloaded with that technician's profile, INR hourly rate, today's assignments, and historical performance notes—making it effortless to ask about workload, skills, or past feedback.

**What the impact will be:**
- Adding, editing, or changing a partner's status (`Available` / `On Job` / `Not Available`) immediately persists to SQLite and updates dispatch feasibility across the entire app (new partners start with clean/empty stats).

---

### Tutorial 6: Tracking Service Orders & Booking New Requests

![Service Orders Management](docs/screenshots/06-orders.png)

**How to use it:**
1. Open **Orders** from the sidebar to view all customer requests with AWB-style IDs, priorities, time windows, statuses (`New`, `In Progress`, `Completed`, `Cancelled`), and assigned partners.
2. Hover over an order row to inspect customer contact details, address, problem description, rating, and feedback—or hover over an assigned partner's name to see that partner's live status.
3. Click **+ Book Service** in the bottom-left sidebar to add a new customer order, or use the **Edit** / **Delete** icons in the **Actions** column (far right of each row) to update status or details.
4. **Ask Order AI Copilot:** Click the **Copilot (robot) icon** in the **Actions** column on the far right of any order row to open the on-prem `llama3.2` assistant preloaded with that booking's customer details, problem description, rating/feedback, assigned partner, and estimated INR cost—giving supervisors instant answers without manually searching records.

**What the impact will be:**
- Every order creation, status update, or cancellation updates SQLite immediately. Completed orders retain their assigned partner even when **Sync** is clicked, ensuring historical dispatch records stay intact.

---

## How to Use Every Feature

### 1. Sidebar & Scenarios
Located on the left side of the screen (`Sidebar.jsx`):
- **Active Scenario selector:** Switch between operational scenarios (e.g., Morning Dispatch, Emergency Surge, Skill Bottleneck). Each scenario has its own partners, orders, rules, and database state.
- **Navigation tabs:** Jump between **Dispatch Overview**, **Partners**, **Orders**, and **Dispatch Rules**.
- **+ Book Service button:** Opens a quick drawer to create a new customer service order.

### 2. Dispatch Overview
Your main command center:
- **Partners & Orders Summary Cards:** Top-level speedometer cards showing fleet availability (`Available` vs `On Job`) and order pipeline (`New`, `In Progress`, `Completed`). Clicking either card takes you directly to **Partners** or **Orders**.
- **Three Plan Cards** (*Quick Nearest*, *Smart Batch*, *Specialist-First*):
  - **Coverage Speedometer:** Percentage of jobs covered.
  - **Profit (`₹`) Speedometer:** Net profit and profit margin after fuel, labor, bonuses, and consumables.
  - **Key Metrics:** Jobs covered, emergencies handled, total & average driving distance (`km`), operating cost (`₹`), and revenue (`₹`).
  - **Recommended Badge:** Highlights the best-performing plan based on current rules and constraints.
  - **AI Strategy Insight (`i` icon):** Hover or click to view a detailed, `llama3.2`-generated breakdown (travel time, road distance, service hours, fuel/labor split, and plain-English bullets explaining *why* this plan is Recommended or why it wasn't chosen).
  - **Auto-Assign Partners button:** Commits that plan's assignments directly to the SQLite database and updates partner statuses, order assignments, and summary speedometers immediately.
- **Service Schedule:** Chronological timeline of scheduled bookings for the selected plan, including a **Why?** toggle on each assignment explaining why that technician was chosen (or why a job remained unassigned).
- **Sync Button & Auto-Sync:** Click **Sync** (top right) to refresh/persist orders, partner states, and AI strategy insights and update the `Last synced` timestamp. Automatic sync runs once daily at **12:00 AM**.

### 3. Bengaluru Dispatch Map
An interactive **Leaflet + OpenStreetMap** visualization (`MapView.jsx`):
- **Plan Switcher (top right):** Toggle between **Quick Nearest**, **Smart Batch**, and **Specialist-First** to inspect each plan's routes.
- **Triangles (`▲`):** **Technicians** (each technician has a unique color with a white border). Click any triangle to view the technician's name, ID, skills, shift hours, and max daily job capacity.
- **Dots (`●`):** **Customer Service Requests**, colored by priority:
  - **Red:** Emergency
  - **Orange:** High priority
  - **Teal:** Normal priority
  - **Faded dot with dashed black border:** Unassigned request under the selected plan.
  - Click any dot to see the job title, ID, customer name, priority, required skills, time window, duration, and assignment status.
- **Colored Route Lines:** Connect a technician's starting location (or previous job) to each assigned customer job in that technician's color. Hover over any line to see `Technician → Job`, distance (`km`), travel time (`min`), and scheduled time slot.

### 4. Partners (Field Technicians)
Manage your technician roster in a clean, paginated table (**6 records per page**):
- **Sort & Filter:** Sort by columns and filter by hub, skills, or status (`Available`, `On Job`, `Not Available`).
- **Availability Indicator Dot:**
  - **Green dot:** Slots available
  - **Yellow dot:** Currently assigned / on job
  - **Red dot:** Done for the day / unavailable
- **Hover Details Popover:** Hover over a partner to view their profile, skills, hub, hourly rate (`₹`), today's assignments, and individual historical job performance notes & ratings.
- **CRUD Operations:** Add new partners (starting with clean/empty stats), edit existing partners, or delete partners—all persisted to SQLite.
- **Row AI Copilot Icon:** Open a contextual AI chat preloaded with that partner's exact database record and job history.

### 5. Orders (Customer Service Requests)
Track and manage customer bookings in a paginated table (**6 records per page**) with AWB-style tracking IDs:
- **Statuses:** `New`, `In Progress`, `Completed`, `Cancelled` (completed orders preserve their assigned partner across syncs).
- **Sort & Filter:** Filter by status, priority, or search query, and sort columns cleanly.
- **Hover Details Popover:** Hover over an order row for full customer details (name, phone, address, problem description, service rating, and feedback), or hover over an assigned partner's name to inspect that partner's status and profile.
- **CRUD Operations:** Create, edit, update status, or cancel orders—persisted to SQLite.
- **Row AI Copilot Icon:** Ask the AI anything about that specific order, customer feedback, or assignment cost.

### 6. Book Service
Click **+ Book Service** in the sidebar to open the booking drawer (`BookServiceDrawer.jsx`), enter customer details, area/coordinates, required skills, priority, duration, and time window, and save the order directly to SQLite.

### 7. Dispatch Rules & Cost Optimizer
Click **Dispatch Rules** in the sidebar to slide open the rules panel (`RulesPanel.jsx`) alongside Dispatch Overview:
- **Must-Follow Rules (Hard Constraints):**
  - Exact Skill Match, Customer Time Window, Technician Shift Hours, Daily Job Capacity, and Max Travel Distance (`km/trip`).
- **Supervisor Priorities (Soft Constraints):**
  - Sliders for **Travel Distance Weight**, **Priority / Emergency Weight**, and **Workload Balance Weight**, each with an info tooltip explaining what it controls.
- **Operating Cost Parameters (`₹` INR):**
  - **Fuel / Travel Rate (`₹/km`)** & **Average Speed (`km/h`)**
  - **Base Hourly Rate (`₹/hr`)** & **Skill Premium (`₹/skill/hr`)**
  - **Emergency Bonus (`₹/job`)** & **Consumables (`₹/job`)**
  - **Missed-SLA Penalties (`₹`)** for Emergency, High, and Normal requests
- **Ask Copilot (Dispatch Rules Optimizer):**
  - Describe your operational goal in plain English (e.g., *"Minimize petrol and driving distance"* or *"Maximize profit without overloading specialists"*).
  - The AI evaluates your scenario's partners, orders, and rules, recommends the best strategy and parameter values, and provides an **Apply Suggested Rules** button.
  - Applying changes updates the rules, recalculates all plans in **Dispatch Overview**, and logs the change (`what`, `when`, `who`, and AI-generated `why`) to `dispatch_rule_audit` in SQLite.

### 8. On-Prem AI Copilot & MCP Tools
Available on every **Partner** row, every **Order** row, and in **Dispatch Rules**:
- Runs locally via **Ollama (`llama3.2`)** with zero external LLM API calls.
- **Session & History Management:**
  - Every chat session and Q&A turn is stored in SQLite with GUID `session_id` and `conversation_id` plus timestamps.
  - Collapsing and reopening the drawer continues your active session seamlessly.
  - Click **New Session** to summarize and archive the current chat and start fresh, or click **History** to browse past summarized chats and resume any previous conversation.
- **Registered MCP Server Tools (`backend/app/mcp_server.py`):**
  - `get_partner_details` — Fetches partner profile, skills, INR hourly rate, today's assignments, and past job history.
  - `get_service_order_details` — Fetches order details, customer contact/address, rating/feedback, and INR cost.
  - `list_available_partners` — Lists partners in a scenario, optionally filtered by required skill.
  - `calculate_dispatch_cost_inr` — Computes exact fuel, skill-based labor, emergency bonus, and consumables in `₹`.

---

## System Architecture & Component Communication

![Gotcha! System Architecture & Data Flow](docs/architecture-infographic.jpg)

### Architectural Layers

1. **Launcher & Bootstrap (`Start Gotcha.*` → `start_gotcha.py`)**
   - Double-clicking `Start Gotcha.command` (macOS), `Start Gotcha.bat` (Windows), or `Start Gotcha.sh` (Linux) launches the cross-platform Python GUI installer (`start_gotcha.py`).
   - It prepares `backend/.venv` and `frontend/node_modules`, starts **Ollama (`:11434`)** if installed, boots **FastAPI (`:8000`)** and **Vite (`:5173`)**, and opens the browser.

2. **Presentation Layer (React 18 + Vite on `:5173`)**
   - Modular SPA composed of **Dispatch Overview & Speedometers**, **Bengaluru Dispatch Map** (`react-leaflet` + OpenStreetMap), **Partners & Orders Tables** (6/page pagination, CRUD, hover popovers), **Dispatch Rules & INR Cost Panel**, and **AI Copilot Drawer** (GUID sessions & history).
   - All API calls go through Vite's `/api/*` proxy directly to FastAPI (`127.0.0.1:8000`).

3. **API & Orchestration Layer (FastAPI + Uvicorn on `:8000`)**
   - Exposes REST endpoints (`/api/allocate/compare`, `/api/sync`, `/api/partners`, `/api/orders`, `/api/config`, `/api/copilot/*`) and coordinates database reads/writes, optimization runs, and AI tool execution.

4. **Optimization Engine & On-Prem AI/MCP Layer**
   - **Optimization Engine (`backend/app/algorithms/`):** Runs **Quick Nearest (Greedy)**, **Smart Batch (Hungarian / SciPy)**, and **Specialist-First (Regret)** against `constraints.py` and `geometry.py` (Haversine distance + INR fuel/labor/SLA cost model).
   - **On-Prem AI & MCP (`mcp_server.py` ↔ `Ollama llama3.2 :11434`):** FastAPI routes Copilot questions, Strategy Insight (`i`) generation, and Dispatch Rule suggestions to local `llama3.2`, which invokes registered MCP tools (`get_partner_details`, `get_service_order_details`, `list_available_partners`, `calculate_dispatch_cost_inr`) to query live SQLite state.

5. **Persistence Layer (SQLite Relational DB — `schema.sql`)**
   - Single-source-of-truth relational database with foreign keys (`scenarios`, `partners`, `service_orders`, `dispatch_configs`, `partner_job_history`, `copilot_sessions`, `copilot_conversations`, `dispatch_rule_audit`, `strategy_insights`).

### End-to-End Communication Flows
- **Dispatch & Auto-Assign Flow:** `React UI` → `POST /api/allocate/compare` → 3 Algorithms + Cost/Constraint Engine → Ranked Plans & `Recommended` badge → Supervisor clicks **Auto-Assign Partners** → Writes assignments & partner statuses to SQLite (`service_orders`, `partners`).
- **AI Copilot & Rule Tuning Flow:** `CopilotDrawer` / `RulesPanel` → `POST /api/copilot/*` → FastAPI builds DB context & passes MCP tool schemas to **Ollama (`llama3.2`)** → Tool calls execute via `mcp_server.py` against SQLite → Answer + optional `suggested_rules` returned → **Apply Suggested Rules** updates `dispatch_configs` and writes an audit record to `dispatch_rule_audit`.
- **Sync Flow (Manual & 12:00 AM Daily):** `React UI` → `POST /api/sync` → Refreshes orders/partners in SQLite while preserving completed assignments and regenerates `strategy_insights`.

---

## Dispatch Strategies Explained: Differences & When to Use Which

**Gotcha!** runs three distinct optimization strategies side-by-side on every dispatch scenario using your live **Dispatch Rules**, **Hard Constraints**, and **INR (`₹`) Operating Cost Parameters**. All three enforce the same hard rules (exact skill match, customer time windows, technician shift hours, daily job capacity, and max km/trip), but they make different trade-offs when deciding **who gets which job first**.

---

### 1. Quick Nearest Plan — *Greedy Sequential (`greedy.py`)*
- **How it works:** Sorts all eligible requests by priority (`emergency` → `high` → `normal`) and earliest deadline (`window_start_min`). One by one, it assigns each request to whichever feasible technician has the lowest immediate assignment cost (travel distance + INR fuel/labor + priority/balance weights).
- **Strengths:**
  - Extremely fast (`O(R · T)`) and easy to reason about.
  - Naturally picks the closest available technician for each high-priority job right away.
  - Works well when requests arrive one at a time in real time (online dispatch) or when most technicians share similar skills.
- **Weaknesses:**
  - **Specialist Trapping (Local Optima):** Because it never looks ahead at remaining jobs, it may send a rare multi-skilled technician (`HVAC + Plumbing`) to a nearby routine `Plumbing` job—leaving a downstream `HVAC` job completely **unassigned** even though a `Plumbing`-only generalist could have taken the first job.
- **When to use it:**
  - Live/immediate single-order dispatch where speed matters and most technicians have overlapping skills.
  - Emergency bursts when getting *any* nearby qualified partner moving immediately is more important than global route balancing.

---

### 2. Smart Batch Plan — *Hungarian Optimization (`hungarian.py`)*
- **How it works:** Uses SciPy's **Kuhn-Munkres (`linear_sum_assignment`)** algorithm on a global bipartite cost matrix. Instead of assigning one job at a time, it evaluates **all technician–request pairs simultaneously** (including priority-weighted dummy columns for unassigned penalties) in sequential shift waves so multi-stop routes (`max_jobs > 1`) are planned holistically.
- **Strengths:**
  - **Global Batch Optimality:** Never gets trapped by a single locally attractive pairing.
  - Consistently achieves the **lowest total fleet travel distance (`km`)** and **lowest petrol cost (`₹`)** across a full shift wave.
  - Avoids stranding specialized jobs when a simple 2-way or multi-way swap solves the conflict.
- **Weaknesses:**
  - Higher compute complexity (`O(N³)` per wave).
  - Requires a batch of known orders (not meant for strict single-order-at-a-time streaming without re-batching).
- **When to use it:**
  - **Default choice for morning / shift batch planning** when you have a queue of orders and want to minimize total driving distance, fuel (`₹/km`), and overall operating cost.
  - Dense city zones (e.g., Indiranagar, Koramangala, Rajajinagar, Whitefield) where multiple technicians and orders overlap.

---

### 3. Specialist-First Plan — *Regret-First Heuristic (`regret.py`)*
- **How it works:** Before assigning anything, it computes a **scarcity/regret score** for every unassigned request: the cost gap between its **best** feasible technician and its **second-best** feasible technician (with maximum regret if only **1** qualified technician exists). It locks in the highest-regret (hardest-to-staff) requests first so scarce specialists are protected from routine jobs.
- **Strengths:**
  - **Domain Scarcity Protection:** Directly protects rare certifications (e.g., `HVAC + Electrical`, `Networking`, `Chiller Repair`) so generalists handle routine work while specialists handle specialist jobs.
  - Often achieves **100% job coverage** and avoids heavy **Missed-SLA Penalties (`₹`)** in skill-bottlenecked scenarios where Greedy leaves jobs unassigned.
- **Weaknesses:**
  - Can incur slightly higher driving distance (`km`) than **Smart Batch** when scarcity is low, because it locks in scarce jobs before optimizing pure geographic clustering.
- **When to use it:**
  - **Skill-bottleneck scenarios** where only 1 or 2 technicians hold specialized certifications.
  - When avoiding missed-SLA penalties (`₹2,500` emergency / `₹1,000` high) and maximizing **coverage %** matters more than shaving a few kilometers off routine routes.

---

### Side-by-Side Strategy Comparison

| Dimension | Quick Nearest (*Greedy*) | Smart Batch (*Hungarian*) | Specialist-First (*Regret*) |
| :--- | :--- | :--- | :--- |
| **Algorithm** | Priority + Lowest-Cost Sequential | Kuhn-Munkres Global Bipartite Matrix | Scarcity / 2nd-Best Regret Heuristic |
| **Decision Scope** | Local (one order at a time) | Global (all orders in a wave together) | Look-ahead by technician scarcity |
| **Time Complexity** | `O(R · T)` (fastest) | `O(N³)` per wave | `O(R² · T)` |
| **Travel & Fuel (`₹`)** | Good for single trips; can detour globally | **Best** overall fleet km & fuel cost | Moderate (prioritizes coverage over pure distance) |
| **Specialist Protection** | Low (can trap specialists on routine jobs) | High (resolves multi-way contention) | **Highest** (locks scarce skills first) |
| **Best Scenario** | Urgent online dispatch, uniform skills | Morning/shift batch planning, dense areas | Scarce skills, strict SLAs, peak surges |

> **How Gotcha! Picks the `Recommended` Badge:**  
> After running all three algorithms with your current **Dispatch Rules** and **INR Cost Config**, Gotcha! automatically ranks the plans by **total jobs covered**, **emergencies handled**, **SLA penalties avoided**, and **net profit (`₹`)**, marking the top performer as **Recommended**. You can also open **Dispatch Rules → Ask Copilot** to let `llama3.2` recommend a strategy and tune weights for a specific operational goal.

*(See [ANALYSIS.md](file:///Users/praneethcs/Documents/Avathon/ANALYSIS.md) for additional algorithmic notes.)*

---

## SQLite Database Schema

Defined in [backend/app/schema.sql](file:///Users/praneethcs/Documents/Avathon/backend/app/schema.sql) with foreign keys enabled (`PRAGMA foreign_keys = ON`):
- `scenarios` — Dispatch scenarios (`id`, `name`, `description`).
- `partners` — Field technicians, hub coordinates, skills, shift hours, `max_jobs`, and status (`available`, `on_job`, `not_available`).
- `service_orders` — Customer requests, coordinates, required skills, time window, priority, status (`new`, `in_progress`, `completed`, `cancelled`), assigned partner, schedule, distance, and INR cost.
- `dispatch_configs` — Per-scenario soft weights, speed/distance limits, and INR cost/penalty parameters.
- `copilot_sessions` & `copilot_conversations` — GUID-keyed AI chat sessions, context snapshots, summaries, Q&A turns, and timestamps.
- `dispatch_rule_audit` — Full audit trail of Dispatch Rule updates (`who`, `when`, `recommended_strategy`, `previous_config`, `new_config`, `why_description`).
- `partner_job_history` — Per-order historical ratings, on-time status, earnings (`₹`), and supervisor notes for each partner.
- `strategy_insights` — Chronological cache of `llama3.2`-generated plan explanations linked to config and metric snapshots.

---

## Tech Stack (100% Open Source)

- **Backend:** Python 3.10+, FastAPI, Uvicorn, Pydantic, NumPy, SciPy, SQLite, Official MCP Python SDK (`mcp`), Pytest
- **Frontend:** React 18, Vite, Leaflet & `react-leaflet`, OpenStreetMap tiles, `lucide-react`
- **Local AI:** Ollama (`llama3.2`)

---

## Project Structure

```
├── Start Gotcha.command          # macOS double-click launcher
├── Start Gotcha.bat              # Windows double-click launcher
├── Start Gotcha.sh               # Linux double-click launcher
├── start_gotcha.py               # Cross-platform GUI installer & server runner
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI endpoints, Ollama/MCP integration, sync
│   │   ├── db.py                 # SQLite persistence & CRUD operations
│   │   ├── schema.sql            # Relational SQLite schema (9 tables)
│   │   ├── mcp_server.py         # MCPServer with 4 registered dispatch tools
│   │   ├── models.py             # Pydantic schemas
│   │   ├── geometry.py           # Haversine distance & travel time calculation
│   │   ├── constraints.py        # Hard/soft constraints & INR cost model
│   │   ├── scenarios.py          # Built-in Bengaluru dispatch scenarios
│   │   └── algorithms/
│   │       ├── base.py           # Shared metrics & state transitions
│   │       ├── greedy.py         # Quick Nearest (Greedy Sequential)
│   │       ├── hungarian.py      # Smart Batch (Kuhn-Munkres)
│   │       └── regret.py         # Specialist-First (Regret-First Heuristic)
│   ├── tests/
│   │   └── test_allocators.py    # Pytest verification suite
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx               # Main application state & daily auto-sync
│   │   ├── api.js                # Typed API client for FastAPI endpoints
│   │   └── components/           # Dispatch Overview, MapView, Partners, Orders, Rules, Copilot
│   └── package.json
├── ANALYSIS.md                   # Algorithm comparison & findings
└── README.md
```
