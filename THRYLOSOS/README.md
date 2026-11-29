# THRYLOSOS Resource Lab

An interactive operating-systems lab for exploring process scheduling, memory allocation, deadlock safety, and disk scheduling. The React interface calls a local Python standard-library API; Bash scripts run the complete stack and its checks.

The simulator processes only the sample or user-entered numbers in the browser. It does not inspect or change the host operating system, run user-provided shell commands, or need an external service.

## Requirements

- Python 3.9 or newer
- Node.js 20.19+ or 22.12+
- npm

## Start the application

From this directory, install the JavaScript dependencies once, then start both local services:

```bash
npm ci
npm start
```

Open [http://127.0.0.1:1420](http://127.0.0.1:1420). `npm start` starts the Python API on `127.0.0.1:8765` and Vite on `127.0.0.1:1420`; press `Ctrl+C` to stop both. The browser reports a clear connection error if the Python service is unavailable.

To run only the API:

```bash
python3 -m simulator.server
```

## Modules

### Process scheduling

FCFS, non-preemptive SJF, non-preemptive priority, and round robin. Lower priority numbers run first; equal choices use arrival order and then input order. Enter one process per line:

```text
ID, arrival, burst, priority
P1, 0, 7, 2
P2, 2, 4, 1
```

The result includes a CPU timeline, completion/waiting/turnaround/response metrics, a policy comparison, and the decision trace. The time quantum applies to round robin.

### Memory allocation

First fit, best fit, and worst fit on variable-sized free holes. Requests are considered in the order entered and split the selected hole. Adjacent free areas are not coalesced. The view shows the resulting memory map, failed requests, free space, largest hole, external fragmentation (`free space − largest hole`), and a policy comparison.

### Deadlock safety

Banker's safety algorithm using an allocation matrix, maximum-claim matrix, and available-resource vector. Matrix rows correspond to P0, P1, and so on. Results show the remaining need matrix, a safe sequence or blocked processes, and the resource-work trace. An unsafe state means the supplied snapshot has no complete safe sequence; it is not a prediction about the host OS.

### Disk scheduling

FCFS, SSTF, SCAN, and LOOK with a selectable sweep direction. Requests and the initial head must fall within the selected disk range. SCAN reaches the end of the disk when it needs to reverse; LOOK reverses at the last pending request. Results show the head path, total and average movement, and the strategy comparison.

## Sample input and expected output

The overview's **Run all sample workloads** button runs the same built-in input set against all four modules. A few checked results from that sample:

| Module | Example result |
| --- | --- |
| Scheduling | Round robin, quantum 2; average waiting time 5.0 |
| Memory | Best fit; all 4 requests allocated; 533 KB free |
| Deadlock | Safe sequence P1 → P3 → P4 → P0 → P2 |
| Disk | SSTF path 53 → 65 → 67 → 37 → 14 → 98 → 122 → 124 → 183; 236 tracks moved |

Use **Export report** to download a concise Markdown report for the completed runs. It contains the selected strategies, key metrics, execution order, and interpretation notes.

## Project layout

```text
simulator/       Python algorithms, report builder, and local HTTP API
src/             React dashboard and typed API client
scripts/run.sh   Starts Python and Vite together; stops both on exit
scripts/test.sh  Runs Python tests and the production TypeScript/Vite build
tests/           Focused algorithm and HTTP API tests
src-tauri/       Tauri desktop wrapper
```

## Tests and build

Run the complete project checks:

```bash
npm test
```

This runs Python's built-in `unittest` suite and then TypeScript type-checking plus the Vite production build. No Python packages or database are required.

## API

The loopback-only service exposes JSON endpoints:

```text
GET  /api/health
POST /api/scheduling
POST /api/memory
POST /api/deadlock
POST /api/storage
POST /api/demo
POST /api/report
```

Invalid input returns HTTP 400 with a readable `error`; unknown paths return HTTP 404. The service binds only to `127.0.0.1`.
