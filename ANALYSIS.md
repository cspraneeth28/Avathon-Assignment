# Algorithm Comparison & Analysis

We implemented and compared three allocation strategies on Field Service dispatch scenarios:

1. **Greedy (Priority + Nearest)**
2. **Hungarian (Kuhn-Munkres Global Batch)**
3. **Regret-First (Custom Scarcity Heuristic)**

---

## Key Findings

### 1. Where Greedy Falls Short: Local Optima & Specialist Trapping
Greedy sorts requests by priority and deadline, then immediately assigns each to the lowest-cost feasible technician.
- **Weakness:** In our *Scarce Specialist* scenario, a multi-skilled technician (`HVAC + Plumbing`) is slightly closer to an urgent `Plumbing` job than a `Plumbing`-only generalist. Greedy assigns the specialist to the plumbing job, leaving a downstream `HVAC` job completely **unassigned** even though both could have been fulfilled.
- **Strength:** Predictable, easy to explain, and fast (`O(R · T)`), making it suitable for strict online/real-time single-request dispatch when future requests are unknown.

### 2. Where Hungarian Wins: Global Travel & Batch Optimality
The Hungarian algorithm (`scipy.optimize.linear_sum_assignment`) evaluates all technician–request pairings simultaneously using a cost matrix augmented with priority-weighted unassigned dummy columns.
- **Strength:** Never gets trapped by a single locally attractive pair. In 2-way and multi-way contention, it consistently achieves the lowest total travel distance and avoids stranding specialized requests.
- **Trade-off:** Higher computational complexity (`O(N³)` per wave) and requires batching requests rather than dispatching strictly one-by-one. For multi-stop shifts (`max_jobs > 1`), running Hungarian in sequential waves handles chained routes cleanly while preserving per-wave global optimality.

### 3. Where Regret-First Shines: Domain Scarcity Awareness
Our custom **Regret-First** heuristic ranks each unassigned request by the cost gap between its best and second-best feasible technician (assigning maximum regret when only 1 qualified technician exists).
- **Strength:** Directly models Field Service domain scarcity—rare certifications (`HVAC + Electrical`, `Networking`) are protected first, preventing generalists from being underutilized while specialists are tied up on routine jobs.
- **When to choose which:**
  - **Greedy:** Ultra-low latency online dispatch with homogeneous skills.
  - **Hungarian:** Best default for batch/shift planning when minimizing total fleet travel and maximizing fulfillment.
  - **Regret-First:** Best heuristic alternative when skill scarcity is the dominant bottleneck and full bipartite matrix construction is undesirable.
