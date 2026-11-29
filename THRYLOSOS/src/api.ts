const API_BASE = "http://127.0.0.1:8765/api";

export type SchedulingAlgorithm = "fcfs" | "sjf" | "priority" | "rr";
export type MemoryAlgorithm = "first_fit" | "best_fit" | "worst_fit";
export type StorageAlgorithm = "fcfs" | "sstf" | "scan" | "look";

export interface ScheduleProcess {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
}

export interface TimelineSegment {
  process: string | null;
  start: number;
  end: number;
}

export interface ScheduleResult {
  algorithm: SchedulingAlgorithm;
  timeline: TimelineSegment[];
  metrics: Array<{
    id: string;
    arrival: number;
    burst: number;
    priority: number;
    completion: number;
    turnaround: number;
    waiting: number;
    response: number;
  }>;
  averages: {
    waiting: number;
    turnaround: number;
    response: number;
  };
  total_time: number;
  trace: string[];
  comparisons: Array<{
    algorithm: SchedulingAlgorithm;
    waiting: number;
    turnaround: number;
    response: number;
  }>;
}

export interface MemoryResult {
  algorithm: MemoryAlgorithm;
  placements: Array<{
    process: string;
    size: number;
    allocated: boolean;
    start: number | null;
    block: number | null;
    fragment: number;
  }>;
  memory_map: Array<{
    start: number;
    size: number;
    process: string;
    allocated: boolean;
  }>;
  free_total: number;
  largest_hole: number;
  external_fragmentation: number;
  trace: string[];
  comparisons: Array<{
    algorithm: MemoryAlgorithm;
    allocated_count: number;
    free_total: number;
    largest_hole: number;
    external_fragmentation: number;
  }>;
}

export interface DeadlockResult {
  safe: boolean;
  sequence: string[];
  partial_sequence: string[];
  blocked: string[];
  available: number[];
  need: number[][];
  trace: string[];
}

export interface StorageResult {
  algorithm: StorageAlgorithm;
  direction: "left" | "right";
  path: number[];
  service_order: number[];
  total_movement: number;
  average_movement: number;
  trace: string[];
  comparisons: Array<{
    algorithm: StorageAlgorithm;
    total_movement: number;
    average_movement: number;
  }>;
}

export interface DemoResult {
  scheduling: ScheduleResult;
  memory: MemoryResult;
  deadlock: DeadlockResult;
  storage: StorageResult;
}

export type ModuleResults = Partial<DemoResult>;

async function request<T>(path: string, payload?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: payload === undefined ? "GET" : "POST",
      headers: payload === undefined ? undefined : { "Content-Type": "application/json" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Python service is not running. Start the app with bash scripts/run.sh.",
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status})`;
    throw new Error(error);
  }
  return body as T;
}

export const api = {
  health: () => request<{ ok: boolean; service: string }>("/health"),
  schedule: (payload: unknown) =>
    request<ScheduleResult>("/scheduling", payload),
  allocate: (payload: unknown) => request<MemoryResult>("/memory", payload),
  deadlock: (payload: unknown) =>
    request<DeadlockResult>("/deadlock", payload),
  storage: (payload: unknown) =>
    request<StorageResult>("/storage", payload),
  demo: () => request<DemoResult>("/demo", {}),
  report: (results: ModuleResults) =>
    request<{ markdown: string }>("/report", results),
};
