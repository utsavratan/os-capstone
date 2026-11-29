import { useEffect, useState } from "react";
import {
  api,
  type DeadlockResult,
  type MemoryAlgorithm,
  type MemoryResult,
  type ModuleResults,
  type ScheduleResult,
  type SchedulingAlgorithm,
  type StorageAlgorithm,
  type StorageResult,
} from "./api";
import "./index.css";

type ModuleId = "overview" | "scheduling" | "memory" | "deadlock" | "storage";

const modules: Array<{ id: ModuleId; number: string; label: string }> = [
  { id: "overview", number: "00", label: "Overview" },
  { id: "scheduling", number: "01", label: "Process scheduling" },
  { id: "memory", number: "02", label: "Memory allocation" },
  { id: "deadlock", number: "03", label: "Deadlock safety" },
  { id: "storage", number: "04", label: "Disk scheduling" },
];

const scheduleSample = "P1, 0, 7, 2\nP2, 2, 4, 1\nP3, 4, 1, 3\nP4, 5, 4, 2";
const blockSample = "100, 500, 200, 300, 600";
const requestSample = "212, 417, 112, 426";
const allocationSample = "0, 1, 0\n2, 0, 0\n3, 0, 2\n2, 1, 1\n0, 0, 2";
const maximumSample = "7, 5, 3\n3, 2, 2\n9, 0, 2\n2, 2, 2\n4, 3, 3";
const diskSample = "98, 183, 37, 122, 14, 124, 65, 67";
const processColors = ["#d59b60", "#87aeb2", "#a99cbd", "#99ae82", "#c47d70"];

function parseNumbers(value: string, label: string): number[] {
  const values = value
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(Number);
  if (values.length === 0 || values.some((number) => !Number.isInteger(number))) {
    throw new Error(`${label} must be a comma-separated list of whole numbers.`);
  }
  return values;
}

function parseMatrix(value: string, label: string): number[][] {
  const rows = value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => parseNumbers(line, label));
  if (rows.length === 0 || rows.some((row) => row.length !== rows[0].length)) {
    throw new Error(`${label} needs the same number of values in every row.`);
  }
  return rows;
}

function parseProcesses(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [id, arrival, burst, priority = "0"] = line
        .split(",")
        .map((part) => part.trim());
      const process = {
        id,
        arrival: Number(arrival),
        burst: Number(burst),
        priority: Number(priority),
      };
      if (
        !id ||
        [process.arrival, process.burst, process.priority].some(
          (number) => !Number.isInteger(number),
        )
      ) {
        throw new Error(
          `Process row ${index + 1} needs: ID, arrival, burst, priority.`,
        );
      }
      return process;
    });
}

function downloadMarkdown(markdown: string) {
  const download = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([markdown], { type: "text/markdown" }),
  );
  download.href = url;
  download.download = "resource-simulation-report.md";
  document.body.append(download);
  download.click();
  download.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatAlgorithm(name: string): string {
  const labels: Record<string, string> = {
    fcfs: "First come, first served",
    sjf: "Shortest job first",
    priority: "Priority",
    rr: "Round robin",
    first_fit: "First fit",
    best_fit: "Best fit",
    worst_fit: "Worst fit",
    sstf: "Shortest seek first",
    scan: "SCAN",
    look: "LOOK",
  };
  return labels[name] ?? name;
}

function ModuleHeading({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="module-heading">
      <span className="module-number">Module {number}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  rows = 2,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  hint?: string;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        spellCheck={false}
      />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option value={option.value} key={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function RunButton({
  children,
  onClick,
  disabled,
  quiet = false,
}: {
  children: string;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <button
      className={`button ${quiet ? "button-quiet" : "button-primary"}`}
      onClick={onClick}
      disabled={disabled}
      type="button"
    >
      {children}
    </button>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function ComparisonTable({
  title,
  columns,
  rows,
}: {
  title: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}) {
  return (
    <section className="panel comparison-panel">
      <div className="panel-title-row">
        <h2>{title}</h2>
        <span className="quiet-note">{rows.length} rows</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Trace({ lines }: { lines: string[] }) {
  return (
    <section className="panel trace-panel">
      <div className="panel-title-row">
        <h2>Run trace</h2>
        <span className="quiet-note">Step by step</span>
      </div>
      <ol className="trace-list">
        {lines.map((line, index) => (
          <li key={`${index}-${line}`}>
            <span className="trace-index">{String(index + 1).padStart(2, "0")}</span>
            <span>{line}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ScheduleOutput({ result }: { result: ScheduleResult }) {
  const total = Math.max(1, result.total_time);
  return (
    <div className="output-stack">
      <section className="panel">
        <div className="panel-title-row">
          <div>
            <span className="eyebrow">Selected strategy</span>
            <h2>{formatAlgorithm(result.algorithm)}</h2>
          </div>
          <span className="quiet-note">{result.total_time} time units</span>
        </div>
        <div
          className="gantt"
          aria-label="CPU schedule timeline"
          role="img"
        >
          {result.timeline.map((segment, index) => {
            const processIndex = result.metrics.findIndex(
              (process) => process.id === segment.process,
            );
            return (
              <div
                className={`gantt-segment ${segment.process ? "" : "gantt-idle"}`}
                key={`${segment.start}-${index}`}
                style={{
                  width: `${((segment.end - segment.start) / total) * 100}%`,
                  backgroundColor: segment.process
                    ? processColors[processIndex % processColors.length]
                    : undefined,
                }}
                title={`${segment.process ?? "Idle"}: ${segment.start}–${segment.end}`}
              >
                {segment.end - segment.start >= 2 && (
                  <span>{segment.process ?? "Idle"}</span>
                )}
              </div>
            );
          })}
        </div>
        <div className="gantt-ticks">
          {result.timeline.map((segment, index) => (
            <span key={`${segment.start}-${index}`}>{segment.start}</span>
          ))}
          <span>{result.total_time}</span>
        </div>
        <div className="stats-grid three">
          <Stat label="Average waiting" value={`${result.averages.waiting}`} note="time units" />
          <Stat label="Average turnaround" value={`${result.averages.turnaround}`} note="time units" />
          <Stat label="Average response" value={`${result.averages.response}`} note="time units" />
        </div>
      </section>
      <ComparisonTable
        title="Algorithm comparison"
        columns={["Strategy", "Waiting", "Turnaround", "Response"]}
        rows={result.comparisons.map((row) => [
          formatAlgorithm(row.algorithm),
          row.waiting,
          row.turnaround,
          row.response,
        ])}
      />
      <ComparisonTable
        title="Per-process metrics"
        columns={["Process", "Arrival", "Burst", "Finish", "Waiting", "Turnaround"]}
        rows={result.metrics.map((row) => [
          row.id,
          row.arrival,
          row.burst,
          row.completion,
          row.waiting,
          row.turnaround,
        ])}
      />
      <Trace lines={result.trace} />
    </div>
  );
}

function MemoryOutput({ result }: { result: MemoryResult }) {
  const totalMemory = Math.max(
    1,
    result.memory_map.reduce((total, block) => total + block.size, 0),
  );
  return (
    <div className="output-stack">
      <section className="panel">
        <div className="panel-title-row">
          <div>
            <span className="eyebrow">Selected strategy</span>
            <h2>{formatAlgorithm(result.algorithm)}</h2>
          </div>
          <span className="quiet-note">{totalMemory} KB total</span>
        </div>
        <div className="memory-map" aria-label="Memory allocation map">
          {result.memory_map.map((block, index) => (
            <div
              className={`memory-block ${block.allocated ? "memory-used" : "memory-free"}`}
              key={`${block.start}-${index}`}
              style={{ width: `${(block.size / totalMemory) * 100}%` }}
              title={`${block.process}: ${block.size} KB at ${block.start} KB`}
            >
              {block.size / totalMemory > 0.09 && (
                <>
                  <strong>{block.process}</strong>
                  <span>{block.size} KB</span>
                </>
              )}
            </div>
          ))}
        </div>
        <div className="stats-grid three">
          <Stat
            label="Allocated"
            value={`${result.placements.filter((item) => item.allocated).length}/${result.placements.length}`}
            note="requests"
          />
          <Stat label="Free memory" value={`${result.free_total} KB`} note="across all holes" />
          <Stat label="External fragmentation" value={`${result.external_fragmentation} KB`} note="free space outside largest hole" />
        </div>
      </section>
      <ComparisonTable
        title="Fit strategy comparison"
        columns={["Strategy", "Allocated", "Free", "Largest hole", "Fragmentation"]}
        rows={result.comparisons.map((row) => [
          formatAlgorithm(row.algorithm),
          row.allocated_count,
          `${row.free_total} KB`,
          `${row.largest_hole} KB`,
          `${row.external_fragmentation} KB`,
        ])}
      />
      <ComparisonTable
        title="Allocation requests"
        columns={["Process", "Request", "Status", "Start", "Block"]}
        rows={result.placements.map((row) => [
          row.process,
          `${row.size} KB`,
          row.allocated ? "Allocated" : "Does not fit",
          row.start === null ? "—" : `${row.start} KB`,
          row.block === null ? "—" : row.block,
        ])}
      />
      <Trace lines={result.trace} />
    </div>
  );
}

function DeadlockOutput({ result }: { result: DeadlockResult }) {
  return (
    <div className="output-stack">
      <section className="panel safety-panel">
        <span className="eyebrow">Banker’s safety check</span>
        <h2 className={result.safe ? "safety-safe" : "safety-unsafe"}>
          {result.safe ? "Safe state" : "Unsafe state"}
        </h2>
        <p>
          {result.safe
            ? "Every process can finish with the resources currently available."
            : `${result.blocked.join(", ")} cannot proceed with the resources currently available.`}
        </p>
        {result.safe && (
          <div className="sequence">
            {result.sequence.map((process, index) => (
              <span className="sequence-step" key={process}>
                {index > 0 && <span className="sequence-arrow">→</span>}
                <strong>{process}</strong>
              </span>
            ))}
          </div>
        )}
      </section>
      <ComparisonTable
        title="Remaining resource need"
        columns={["Process", ...result.available.map((_, index) => `R${index}`)]}
        rows={result.need.map((row, index) => [`P${index}`, ...row])}
      />
      <section className="panel">
        <div className="panel-title-row">
          <h2>Available resources</h2>
          <span className="quiet-note">R0 · R1 · R2 …</span>
        </div>
        <div className="resource-chips">
          {result.available.map((count, index) => (
            <div className="resource-chip" key={index}>
              <span>R{index}</span>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      </section>
      <Trace lines={result.trace} />
    </div>
  );
}

function StorageOutput({ result }: { result: StorageResult }) {
  const largest = Math.max(
    1,
    ...result.comparisons.map((row) => row.total_movement),
  );
  return (
    <div className="output-stack">
      <section className="panel">
        <div className="panel-title-row">
          <div>
            <span className="eyebrow">Selected strategy</span>
            <h2>{formatAlgorithm(result.algorithm)}</h2>
          </div>
          <span className="quiet-note">{result.direction}ward sweep</span>
        </div>
        <div className="seek-path">
          {result.path.map((track, index) => (
            <span className="seek-node" key={`${track}-${index}`}>
              {index > 0 && <span className="sequence-arrow">→</span>}
              <strong>{track}</strong>
            </span>
          ))}
        </div>
        <div className="stats-grid two">
          <Stat label="Total head movement" value={`${result.total_movement}`} note="tracks" />
          <Stat label="Average seek" value={`${result.average_movement}`} note="tracks per request" />
        </div>
      </section>
      <section className="panel">
        <div className="panel-title-row">
          <h2>Movement by strategy</h2>
          <span className="quiet-note">Lower is less head travel</span>
        </div>
        <div className="bar-list">
          {result.comparisons.map((row) => (
            <div className="bar-row" key={row.algorithm}>
              <span>{formatAlgorithm(row.algorithm)}</span>
              <div className="bar-track">
                <div
                  className={`bar-fill ${row.algorithm === result.algorithm ? "bar-selected" : ""}`}
                  style={{ width: `${(row.total_movement / largest) * 100}%` }}
                />
              </div>
              <strong>{row.total_movement}</strong>
            </div>
          ))}
        </div>
      </section>
      <Trace lines={result.trace} />
    </div>
  );
}

function Overview({
  results,
  running,
  onRunDemo,
  onNavigate,
  onReport,
  reportReady,
}: {
  results: ModuleResults;
  running: boolean;
  onRunDemo: () => void;
  onNavigate: (module: ModuleId) => void;
  onReport: () => void;
  reportReady: boolean;
}) {
  const schedule = results.scheduling;
  const memory = results.memory;
  const deadlock = results.deadlock;
  const storage = results.storage;
  const timeline = schedule?.timeline ?? [];
  const duration = Math.max(1, schedule?.total_time ?? 1);
  const rulerMarks = [0, 0.25, 0.5, 0.75, 1].map((fraction) =>
    Math.round(duration * fraction),
  );
  return (
    <>
      <section className="overview-hero">
        <div className="hero-copy">
          <span className="eyebrow">Operating systems · Interactive lab</span>
          <h1>See how resources move</h1>
          <p>
            Run classic scheduling, memory, deadlock, and disk algorithms on
            shared sample workloads. Change an input to see what changes.
          </p>
          <div className="hero-actions">
            <RunButton onClick={onRunDemo} disabled={running}>
              {running ? "Running simulations…" : "Run all sample workloads"}
            </RunButton>
            {reportReady && (
              <RunButton onClick={onReport} quiet>
                Download report
              </RunButton>
            )}
          </div>
          <span className="safety-note">
            Simulations use sample data only; your operating system is not changed.
          </span>
        </div>
        <div className="hero-visual" aria-label="Sample CPU schedule">
          <div className="visual-topline">
            <span>CPU schedule</span>
            <span>{schedule ? "Round robin · quantum 2" : "Waiting for sample run"}</span>
          </div>
          <div className="visual-ruler">
            {rulerMarks.map((mark, index) => <span key={`${mark}-${index}`}>{mark}</span>)}
          </div>
          <div className="visual-process">
            <span>Time</span>
            <div className="visual-track">
              {timeline.map((segment, index) => {
                const processIndex = schedule?.metrics.findIndex(
                  (process) => process.id === segment.process,
                ) ?? -1;
                return (
                  <i
                    key={`${segment.start}-${index}`}
                    className={segment.process ? "" : "visual-idle"}
                    style={{
                      width: `${((segment.end - segment.start) / duration) * 100}%`,
                      backgroundColor: segment.process
                        ? processColors[processIndex % processColors.length]
                        : undefined,
                    }}
                    title={`${segment.process ?? "Idle"}: ${segment.start}–${segment.end}`}
                  />
                );
              })}
            </div>
          </div>
          <div className="visual-foot">
            <span><i className="legend-dot dot-copper" /> Each segment is one CPU turn</span>
            <span>{schedule ? `${schedule.total_time} time units` : "Run sample workloads to begin"}</span>
          </div>
        </div>
      </section>
      <div className="section-title-row">
        <div>
          <span className="eyebrow">The workbench</span>
          <h2>Four resource questions</h2>
        </div>
        <span className="quiet-note">
          {schedule ? "Sample run complete" : "Choose a module to begin"}
        </span>
      </div>
      <section className="overview-grid">
        <button className="overview-card card-wide" onClick={() => onNavigate("scheduling")}>
          <span className="card-index">01 / CPU</span>
          <strong>Process scheduling</strong>
          <span>Compare waiting and response time across four policies.</span>
          <span className="card-result">
            {schedule
              ? `Round-robin wait · ${schedule.averages.waiting} time units`
              : "FCFS · SJF · Priority · Round robin"}
          </span>
        </button>
        <button className="overview-card" onClick={() => onNavigate("memory")}>
          <span className="card-index">02 / RAM</span>
          <strong>Memory allocation</strong>
          <span>Place variable-sized requests and see external fragmentation.</span>
          <span className="card-result">
            {memory ? `${memory.free_total} KB free after allocation` : "First · best · worst fit"}
          </span>
        </button>
        <button className="overview-card" onClick={() => onNavigate("deadlock")}>
          <span className="card-index">03 / LOCKS</span>
          <strong>Deadlock safety</strong>
          <span>Use the Banker’s algorithm to find a safe execution sequence.</span>
          <span className="card-result">
            {deadlock ? (deadlock.safe ? `${deadlock.sequence.length} processes in safe order` : "Unsafe resource state") : "Allocation · max · available"}
          </span>
        </button>
        <button className="overview-card card-wide" onClick={() => onNavigate("storage")}>
          <span className="card-index">04 / DISK</span>
          <strong>Disk scheduling</strong>
          <span>Compare head movement for common seek strategies.</span>
          <span className="card-result">
            {storage ? `${storage.total_movement} tracks · ${formatAlgorithm(storage.algorithm)}` : "FCFS · SSTF · SCAN · LOOK"}
          </span>
        </button>
      </section>
    </>
  );
}

function App() {
  const [active, setActive] = useState<ModuleId>("overview");
  const [apiOnline, setApiOnline] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reportText, setReportText] = useState("");
  const [results, setResults] = useState<ModuleResults>({});
  const [scheduleInput, setScheduleInput] = useState(scheduleSample);
  const [scheduleAlgorithm, setScheduleAlgorithm] = useState<SchedulingAlgorithm>("rr");
  const [quantum, setQuantum] = useState("2");
  const [blocksInput, setBlocksInput] = useState(blockSample);
  const [memoryInput, setMemoryInput] = useState(requestSample);
  const [memoryAlgorithm, setMemoryAlgorithm] = useState<MemoryAlgorithm>("best_fit");
  const [allocationInput, setAllocationInput] = useState(allocationSample);
  const [maximumInput, setMaximumInput] = useState(maximumSample);
  const [availableInput, setAvailableInput] = useState("3, 3, 2");
  const [diskInput, setDiskInput] = useState(diskSample);
  const [headInput, setHeadInput] = useState("53");
  const [trackInput, setTrackInput] = useState("200");
  const [direction, setDirection] = useState<"left" | "right">("right");
  const [storageAlgorithm, setStorageAlgorithm] = useState<StorageAlgorithm>("sstf");

  useEffect(() => {
    let activeEffect = true;
    Promise.all([api.health(), api.demo()])
      .then(([, demo]) => {
        if (activeEffect) {
          setApiOnline(true);
          setResults(demo);
        }
      })
      .catch(() => activeEffect && setApiOnline(false));
    return () => {
      activeEffect = false;
    };
  }, []);

  async function runAction(action: () => Promise<ModuleResults>, target?: ModuleId) {
    setRunning(true);
    setError("");
    setNotice("");
    setReportText("");
    try {
      const next = await action();
      setResults((previous) => ({ ...previous, ...next }));
      if (target) setActive(target);
      setApiOnline(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setApiOnline(false);
    } finally {
      setRunning(false);
    }
  }

  function runDemo() {
    return runAction(async () => api.demo(), "overview");
  }

  function runSchedule() {
    return runAction(async () => ({
      scheduling: await api.schedule({
        algorithm: scheduleAlgorithm,
        quantum: Number(quantum),
        processes: parseProcesses(scheduleInput),
      }),
    }));
  }

  function runMemory() {
    return runAction(async () => ({
      memory: await api.allocate({
        algorithm: memoryAlgorithm,
        blocks: parseNumbers(blocksInput, "Memory blocks"),
        requests: parseNumbers(memoryInput, "Process requests"),
      }),
    }));
  }

  function runDeadlock() {
    return runAction(async () => ({
      deadlock: await api.deadlock({
        allocation: parseMatrix(allocationInput, "Allocation matrix"),
        maximum: parseMatrix(maximumInput, "Maximum matrix"),
        available: parseNumbers(availableInput, "Available resources"),
      }),
    }));
  }

  function runStorage() {
    return runAction(async () => ({
      storage: await api.storage({
        algorithm: storageAlgorithm,
        requests: parseNumbers(diskInput, "Disk requests"),
        head: Number(headInput),
        track_count: Number(trackInput),
        direction,
      }),
    }));
  }

  function runReport() {
    return runAction(async () => {
      const report = await api.report(results);
      setReportText(report.markdown);
      downloadMarkdown(report.markdown);
      setNotice("Report generated; the Markdown download has started.");
      return {};
    });
  }

  const selectedModule = modules.find((item) => item.id === active);
  const moduleHeading = selectedModule?.label ?? "Overview";
  const reportReady = Object.keys(results).length > 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#overview"
          onClick={(event) => {
            event.preventDefault();
            setActive("overview");
          }}
        >
          <span className="brand-mark">T</span>
          <span>
            <strong>THRYLOSOS</strong>
            <small>Resource lab</small>
          </span>
        </a>
        <div className="nav-caption">Workspace</div>
        <nav className="side-nav" aria-label="Simulation modules">
          {modules.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${active === item.id ? "nav-active" : ""}`}
              onClick={() => setActive(item.id)}
            >
              <span className="nav-number">{item.number}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className={`service-dot ${apiOnline ? "service-up" : ""}`} />
          <span>{apiOnline ? "Python engine connected" : "Connecting to Python…"}</span>
          <small>Local simulation service</small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Resource lab</span>
            <span className="crumb-slash">/</span>
            <strong>{moduleHeading}</strong>
          </div>
          <div className="topbar-actions">
            <span className={`connection ${apiOnline ? "connected" : "disconnected"}`}>
              <span className="service-dot" />
              {apiOnline ? "Engine ready" : "Engine offline"}
            </span>
            {reportReady && (
              <RunButton onClick={runReport} quiet disabled={running}>
                Export report
              </RunButton>
            )}
          </div>
        </header>

        <div className="page-content">
          {error && (
            <div className="error-banner" role="alert">
              <strong>Could not complete the run</strong>
              <span>{error}</span>
              <button onClick={() => setError("")} aria-label="Dismiss error">×</button>
            </div>
          )}
          {notice && (
            <div className="success-banner" role="status">
              <span>{notice}</span>
              <button onClick={() => setNotice("")} aria-label="Dismiss message">×</button>
            </div>
          )}

          {active === "overview" && (
            <Overview
              results={results}
              running={running}
              onRunDemo={runDemo}
              onNavigate={setActive}
              onReport={runReport}
              reportReady={reportReady}
            />
          )}

          {active === "scheduling" && (
            <>
              <ModuleHeading
                number="01"
                title="Process scheduling"
                description="Compare CPU policies using a shared process queue and transparent timing metrics."
              />
              <div className="module-layout">
                <section className="panel controls-panel">
                  <div className="panel-title-row">
                    <h2>Workload</h2>
                    <button className="text-button" onClick={() => setScheduleInput(scheduleSample)}>Restore sample</button>
                  </div>
                  <TextField
                    label="Process rows"
                    value={scheduleInput}
                    onChange={setScheduleInput}
                    rows={6}
                    hint="One process per line: ID, arrival, burst, priority"
                  />
                  <div className="form-grid">
                    <SelectField
                      label="Scheduling policy"
                      value={scheduleAlgorithm}
                      onChange={(value) => setScheduleAlgorithm(value as SchedulingAlgorithm)}
                      options={[
                        { value: "fcfs", label: "First come, first served" },
                        { value: "sjf", label: "Shortest job first" },
                        { value: "priority", label: "Priority (lower number first)" },
                        { value: "rr", label: "Round robin" },
                      ]}
                    />
                    <label className="field">
                      <span className="field-label">Time quantum</span>
                      <input type="number" min="1" value={quantum} onChange={(event) => setQuantum(event.target.value)} />
                    </label>
                  </div>
                  <p className="method-note">All four policies use the same arrivals and burst times for a fair comparison.</p>
                  <RunButton onClick={runSchedule} disabled={running}>
                    {running ? "Running…" : "Run scheduler"}
                  </RunButton>
                </section>
                {results.scheduling ? (
                  <ScheduleOutput result={results.scheduling} />
                ) : (
                  <EmptyResult title="Scheduling output" detail="Run the sample workload to see a Gantt timeline, per-process wait times, and a four-policy comparison." />
                )}
              </div>
            </>
          )}

          {active === "memory" && (
            <>
              <ModuleHeading
                number="02"
                title="Memory allocation"
                description="Place variable-sized process requests into free memory and compare fragmentation."
              />
              <div className="module-layout">
                <section className="panel controls-panel">
                  <div className="panel-title-row">
                    <h2>Memory layout</h2>
                    <button className="text-button" onClick={() => { setBlocksInput(blockSample); setMemoryInput(requestSample); }}>Restore sample</button>
                  </div>
                  <TextField label="Initial free blocks (KB)" value={blocksInput} onChange={setBlocksInput} hint="Comma-separated block sizes" />
                  <TextField label="Process requests (KB)" value={memoryInput} onChange={setMemoryInput} hint="Allocation order is left to right" />
                  <SelectField
                    label="Allocation policy"
                    value={memoryAlgorithm}
                    onChange={(value) => setMemoryAlgorithm(value as MemoryAlgorithm)}
                    options={[
                      { value: "first_fit", label: "First fit" },
                      { value: "best_fit", label: "Best fit" },
                      { value: "worst_fit", label: "Worst fit" },
                    ]}
                  />
                  <p className="method-note">Successful requests split a free block. Adjacent free areas stay separate so external fragmentation remains visible.</p>
                  <RunButton onClick={runMemory} disabled={running}>{running ? "Running…" : "Allocate memory"}</RunButton>
                </section>
                {results.memory ? (
                  <MemoryOutput result={results.memory} />
                ) : (
                  <EmptyResult title="Memory output" detail="Run a fit policy to see placements, remaining holes, and the fragmentation comparison." />
                )}
              </div>
            </>
          )}

          {active === "deadlock" && (
            <>
              <ModuleHeading
                number="03"
                title="Deadlock safety"
                description="Check whether a resource allocation state has a complete safe sequence."
              />
              <div className="module-layout">
                <section className="panel controls-panel">
                  <div className="panel-title-row">
                    <h2>Banker’s algorithm input</h2>
                    <button className="text-button" onClick={() => { setAllocationInput(allocationSample); setMaximumInput(maximumSample); setAvailableInput("3, 3, 2"); }}>Restore sample</button>
                  </div>
                  <TextField label="Current allocation" value={allocationInput} onChange={setAllocationInput} rows={5} hint="One process per row; one resource type per column" />
                  <TextField label="Maximum claim" value={maximumInput} onChange={setMaximumInput} rows={5} hint="Must have the same shape as allocation" />
                  <TextField label="Available resources" value={availableInput} onChange={setAvailableInput} hint="One count per resource type" />
                  <p className="method-note">Need = maximum claim − current allocation. P0 is the first process row.</p>
                  <RunButton onClick={runDeadlock} disabled={running}>{running ? "Checking…" : "Check safety"}</RunButton>
                </section>
                {results.deadlock ? (
                  <DeadlockOutput result={results.deadlock} />
                ) : (
                  <EmptyResult title="Safety result" detail="Enter allocation, maximum claim, and available counts to calculate needs and check for a safe order." />
                )}
              </div>
            </>
          )}

          {active === "storage" && (
            <>
              <ModuleHeading
                number="04"
                title="Disk scheduling"
                description="Trace disk-head movement and compare the distance traveled by four seek policies."
              />
              <div className="module-layout">
                <section className="panel controls-panel">
                  <div className="panel-title-row">
                    <h2>Disk workload</h2>
                    <button className="text-button" onClick={() => { setDiskInput(diskSample); setHeadInput("53"); setTrackInput("200"); setDirection("right"); }}>Restore sample</button>
                  </div>
                  <TextField label="Track requests" value={diskInput} onChange={setDiskInput} hint="Comma-separated track numbers" />
                  <div className="form-grid">
                    <label className="field">
                      <span className="field-label">Initial head position</span>
                      <input type="number" min="0" value={headInput} onChange={(event) => setHeadInput(event.target.value)} />
                    </label>
                    <label className="field">
                      <span className="field-label">Track count</span>
                      <input type="number" min="2" value={trackInput} onChange={(event) => setTrackInput(event.target.value)} />
                    </label>
                  </div>
                  <div className="form-grid">
                    <SelectField
                      label="Seek policy"
                      value={storageAlgorithm}
                      onChange={(value) => setStorageAlgorithm(value as StorageAlgorithm)}
                      options={[
                        { value: "fcfs", label: "First come, first served" },
                        { value: "sstf", label: "Shortest seek first" },
                        { value: "scan", label: "SCAN" },
                        { value: "look", label: "LOOK" },
                      ]}
                    />
                    <SelectField
                      label="Sweep direction"
                      value={direction}
                      onChange={(value) => setDirection(value as "left" | "right")}
                      options={[
                        { value: "right", label: "Right" },
                        { value: "left", label: "Left" },
                      ]}
                    />
                  </div>
                  <p className="method-note">SCAN reaches the disk edge when it must reverse; LOOK reverses at the last pending request.</p>
                  <RunButton onClick={runStorage} disabled={running}>{running ? "Running…" : "Run disk scheduler"}</RunButton>
                </section>
                {results.storage ? (
                  <StorageOutput result={results.storage} />
                ) : (
                  <EmptyResult title="Seek analysis" detail="Run a policy to see the head path, total seek distance, and an algorithm comparison." />
                )}
              </div>
            </>
          )}

          {reportText && (
            <section className="panel report-preview">
              <div className="panel-title-row">
                <div>
                  <span className="eyebrow">Export</span>
                  <h2>Simulation report</h2>
                </div>
                <RunButton onClick={() => downloadMarkdown(reportText)} quiet>
                  Download Markdown
                </RunButton>
              </div>
              <pre>{reportText}</pre>
            </section>
          )}

          <footer className="page-footer">
            <span>THRYLOSOS · Resource-management simulator</span>
            <span>Python algorithms · Local-only data</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

function EmptyResult({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="panel empty-result">
      <span className="empty-index">READY WHEN YOU ARE</span>
      <h2>{title}</h2>
      <p>{detail}</p>
    </section>
  );
}

export default App;
