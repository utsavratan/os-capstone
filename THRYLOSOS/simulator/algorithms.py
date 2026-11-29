"""Deterministic, input-validated operating-system resource simulations."""

from collections import deque


def _integer(value, label, minimum=None):
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("{} must be an integer".format(label))
    if minimum is not None and value < minimum:
        raise ValueError("{} must be at least {}".format(label, minimum))
    return value


def _mapping(value, label):
    if not isinstance(value, dict):
        raise ValueError("{} must be an object".format(label))
    return value


def _list(value, label, minimum_length=1, maximum_length=100):
    if not isinstance(value, list) or not minimum_length <= len(value) <= maximum_length:
        raise ValueError(
            "{} must contain between {} and {} items".format(
                label, minimum_length, maximum_length
            )
        )
    return value


def _processes(values):
    raw = _list(values, "processes", maximum_length=50)
    processes = []
    seen = set()
    for index, value in enumerate(raw):
        item = _mapping(value, "processes[{}]".format(index))
        process_id = item.get("id")
        if not isinstance(process_id, str) or not process_id.strip():
            raise ValueError("processes[{}].id must be a non-empty string".format(index))
        process_id = process_id.strip()
        if process_id in seen:
            raise ValueError("Process IDs must be unique")
        seen.add(process_id)
        processes.append(
            {
                "id": process_id,
                "arrival": _integer(item.get("arrival"), "arrival time", 0),
                "burst": _integer(item.get("burst"), "burst time", 1),
                "priority": _integer(item.get("priority", 0), "priority"),
                "index": index,
            }
        )
    return processes


def _push_segment(timeline, process_id, start, end):
    if end <= start:
        return
    if (
        timeline
        and timeline[-1]["process"] == process_id
        and timeline[-1]["end"] == start
    ):
        timeline[-1]["end"] = end
        return
    timeline.append({"process": process_id, "start": start, "end": end})


def _schedule_once(processes, algorithm, quantum):
    remaining = {process["id"]: process["burst"] for process in processes}
    first_start = {}
    completion = {}
    timeline = []
    trace = []
    time = 0

    if algorithm == "rr":
        pending = sorted(processes, key=lambda p: (p["arrival"], p["index"]))
        ready = deque()
        position = 0
        while len(completion) < len(processes):
            while position < len(pending) and pending[position]["arrival"] <= time:
                ready.append(pending[position])
                position += 1
            if not ready:
                next_time = pending[position]["arrival"]
                _push_segment(timeline, None, time, next_time)
                trace.append("CPU idle from {} to {}".format(time, next_time))
                time = next_time
                continue

            process = ready.popleft()
            first_start.setdefault(process["id"], time)
            run_for = min(quantum, remaining[process["id"]])
            end = time + run_for
            _push_segment(timeline, process["id"], time, end)
            trace.append(
                "{} runs from {} to {}".format(process["id"], time, end)
            )
            time = end
            remaining[process["id"]] -= run_for

            while position < len(pending) and pending[position]["arrival"] <= time:
                ready.append(pending[position])
                position += 1

            if remaining[process["id"]] == 0:
                completion[process["id"]] = time
            else:
                ready.append(process)
    else:
        pending = sorted(processes, key=lambda p: (p["arrival"], p["index"]))
        ready = []
        position = 0
        while len(completion) < len(processes):
            while position < len(pending) and pending[position]["arrival"] <= time:
                ready.append(pending[position])
                position += 1
            if not ready:
                next_time = pending[position]["arrival"]
                _push_segment(timeline, None, time, next_time)
                trace.append("CPU idle from {} to {}".format(time, next_time))
                time = next_time
                continue

            if algorithm == "fcfs":
                process = min(ready, key=lambda p: (p["arrival"], p["index"]))
            elif algorithm == "sjf":
                process = min(
                    ready, key=lambda p: (p["burst"], p["arrival"], p["index"])
                )
            else:
                process = min(
                    ready,
                    key=lambda p: (p["priority"], p["arrival"], p["index"]),
                )
            ready.remove(process)
            first_start[process["id"]] = time
            end = time + process["burst"]
            _push_segment(timeline, process["id"], time, end)
            trace.append(
                "{} runs from {} to {}".format(process["id"], time, end)
            )
            time = end
            completion[process["id"]] = time

    metrics = []
    for process in processes:
        finish = completion[process["id"]]
        turnaround = finish - process["arrival"]
        metrics.append(
            {
                "id": process["id"],
                "arrival": process["arrival"],
                "burst": process["burst"],
                "priority": process["priority"],
                "completion": finish,
                "turnaround": turnaround,
                "waiting": turnaround - process["burst"],
                "response": first_start[process["id"]] - process["arrival"],
            }
        )

    count = len(metrics)
    averages = {
        key: round(sum(row[key] for row in metrics) / count, 2)
        for key in ("waiting", "turnaround", "response")
    }
    return {
        "algorithm": algorithm,
        "timeline": timeline,
        "metrics": metrics,
        "averages": averages,
        "total_time": time,
        "trace": trace,
    }


def schedule(payload):
    data = _mapping(payload, "request")
    processes = _processes(data.get("processes"))
    algorithm = data.get("algorithm", "fcfs")
    algorithms = ("fcfs", "sjf", "priority", "rr")
    if algorithm not in algorithms:
        raise ValueError("algorithm must be one of: {}".format(", ".join(algorithms)))
    quantum = _integer(data.get("quantum", 2), "quantum", 1)

    selected = _schedule_once(processes, algorithm, quantum)
    comparisons = [
        _schedule_once(processes, name, quantum)["averages"]
        | {"algorithm": name}
        for name in algorithms
    ]
    selected["comparisons"] = comparisons
    return selected


def _sizes(values, label, maximum_length=50):
    raw = _list(values, label, maximum_length=maximum_length)
    return [_integer(value, label, 1) for value in raw]


def _allocate_once(blocks, requests, algorithm):
    holes = []
    next_start = 0
    for block_index, size in enumerate(blocks):
        holes.append({"start": next_start, "size": size, "block": block_index + 1})
        next_start += size
    placements = []
    trace = []

    for process_index, request_size in enumerate(requests):
        fitting = [
            (index, hole)
            for index, hole in enumerate(holes)
            if hole["size"] >= request_size
        ]
        if not fitting:
            placements.append(
                {
                    "process": "P{}".format(process_index + 1),
                    "size": request_size,
                    "allocated": False,
                    "start": None,
                    "block": None,
                    "fragment": 0,
                }
            )
            trace.append(
                "P{} ({} KB) cannot fit in any remaining block".format(
                    process_index + 1, request_size
                )
            )
            continue

        if algorithm == "first_fit":
            hole_index, hole = fitting[0]
        elif algorithm == "best_fit":
            hole_index, hole = min(fitting, key=lambda pair: pair[1]["size"])
        else:
            hole_index, hole = max(fitting, key=lambda pair: pair[1]["size"])

        start = hole["start"]
        original_size = hole["size"]
        remainder = original_size - request_size
        placements.append(
            {
                "process": "P{}".format(process_index + 1),
                "size": request_size,
                "allocated": True,
                "start": start,
                "block": hole["block"],
                "fragment": 0,
            }
        )
        trace.append(
            "P{} ({} KB) allocated at {} KB; {} KB remains".format(
                process_index + 1, request_size, start, remainder
            )
        )
        if remainder:
            holes[hole_index] = {
                "start": start + request_size,
                "size": remainder,
                "block": hole["block"],
            }
        else:
            holes.pop(hole_index)

    free_total = sum(hole["size"] for hole in holes)
    largest_hole = max((hole["size"] for hole in holes), default=0)
    return {
        "algorithm": algorithm,
        "placements": placements,
        "memory_map": [
            {
                "start": hole["start"],
                "size": hole["size"],
                "process": "Free",
                "allocated": False,
            }
            for hole in holes
        ]
        + [
            {
                "start": placement["start"],
                "size": placement["size"],
                "process": placement["process"],
                "allocated": True,
            }
            for placement in placements
            if placement["allocated"]
        ],
        "free_total": free_total,
        "largest_hole": largest_hole,
        "external_fragmentation": free_total - largest_hole,
        "trace": trace,
    }


def allocate_memory(payload):
    data = _mapping(payload, "request")
    blocks = _sizes(data.get("blocks"), "blocks")
    requests = _sizes(data.get("requests"), "requests")
    algorithm = data.get("algorithm", "first_fit")
    algorithms = ("first_fit", "best_fit", "worst_fit")
    if algorithm not in algorithms:
        raise ValueError("algorithm must be one of: {}".format(", ".join(algorithms)))

    selected = _allocate_once(blocks, requests, algorithm)
    selected["memory_map"].sort(key=lambda block: block["start"])
    comparison_results = []
    for name in algorithms:
        result = _allocate_once(blocks, requests, name)
        comparison_results.append({
            "algorithm": name,
            "allocated_count": sum(
                1 for row in result["placements"] if row["allocated"]
            ),
            "free_total": result["free_total"],
            "largest_hole": result["largest_hole"],
            "external_fragmentation": result["external_fragmentation"],
        })
    selected["comparisons"] = comparison_results
    return selected


def _matrix(values, label, row_count, column_count):
    if not isinstance(values, list) or len(values) != row_count:
        raise ValueError("{} must have {} rows".format(label, row_count))
    rows = []
    for row_index, row in enumerate(values):
        if not isinstance(row, list) or len(row) != column_count:
            raise ValueError(
                "{} row {} must have {} values".format(
                    label, row_index + 1, column_count
                )
            )
        rows.append(
            [
                _integer(value, "{} value".format(label), 0)
                for value in row
            ]
        )
    return rows


def check_deadlock(payload):
    data = _mapping(payload, "request")
    allocation_raw = _list(data.get("allocation"), "allocation", maximum_length=20)
    process_count = len(allocation_raw)
    first_row = allocation_raw[0]
    if not isinstance(first_row, list):
        raise ValueError("allocation must be a matrix")
    resource_count = len(first_row)
    _integer(resource_count, "resource count", 1)
    if resource_count > 20:
        raise ValueError("resource count cannot exceed 20")
    allocation = _matrix(
        allocation_raw, "allocation", process_count, resource_count
    )
    maximum = _matrix(
        data.get("maximum"), "maximum", process_count, resource_count
    )
    available_raw = _list(data.get("available"), "available", maximum_length=20)
    if len(available_raw) != resource_count:
        raise ValueError("available must have {} values".format(resource_count))
    available = [
        _integer(value, "available value", 0) for value in available_raw
    ]

    need = []
    for process_index, (allocated, max_claim) in enumerate(zip(allocation, maximum)):
        if any(claim < held for held, claim in zip(allocated, max_claim)):
            raise ValueError(
                "Maximum claim for P{} cannot be below its allocation".format(
                    process_index
                )
            )
        need.append([claim - held for held, claim in zip(allocated, max_claim)])

    work = available[:]
    finished = [False] * process_count
    sequence = []
    trace = []
    while True:
        progress = False
        for process_index in range(process_count):
            if finished[process_index] or any(
                needed > free for needed, free in zip(need[process_index], work)
            ):
                continue
            before = work[:]
            work = [free + held for free, held in zip(work, allocation[process_index])]
            finished[process_index] = True
            sequence.append("P{}".format(process_index))
            trace.append(
                "P{} completes; available resources {} -> {}".format(
                    process_index, before, work
                )
            )
            progress = True
        if not progress:
            break

    blocked = [
        "P{}".format(index)
        for index, is_finished in enumerate(finished)
        if not is_finished
    ]
    return {
        "safe": not blocked,
        "sequence": sequence if not blocked else [],
        "partial_sequence": sequence,
        "blocked": blocked,
        "available": available,
        "need": need,
        "trace": trace
        + (
            ["All processes can finish in this order."]
            if not blocked
            else ["No remaining process can safely acquire its requested resources."]
        ),
    }


def _storage_once(requests, head, track_count, algorithm, direction):
    lower = [track for track in requests if track < head]
    higher = [track for track in requests if track >= head]
    path = [head]
    if algorithm == "fcfs":
        path.extend(requests)
    elif algorithm == "sstf":
        pending = list(requests)
        current = head
        while pending:
            next_track = min(
                pending, key=lambda track: (abs(track - current), track)
            )
            path.append(next_track)
            pending.remove(next_track)
            current = next_track
    elif direction == "right":
        path.extend(sorted(higher))
        if lower:
            if algorithm == "scan":
                path.append(track_count - 1)
            path.extend(sorted(lower, reverse=True))
    else:
        path.extend(sorted(lower, reverse=True))
        if higher:
            if algorithm == "scan":
                path.append(0)
            path.extend(sorted(higher))

    movement = sum(abs(end - start) for start, end in zip(path, path[1:]))
    return {
        "algorithm": algorithm,
        "path": path,
        "service_order": path[1:],
        "total_movement": movement,
        "average_movement": round(movement / len(requests), 2),
        "trace": [
            "{} -> {}: {} tracks".format(start, end, abs(end - start))
            for start, end in zip(path, path[1:])
        ],
    }


def schedule_storage(payload):
    data = _mapping(payload, "request")
    requests = _sizes(data.get("requests"), "requests", maximum_length=100)
    track_count = _integer(data.get("track_count"), "track count", 2)
    if track_count > 1_000_000:
        raise ValueError("track count cannot exceed 1000000")
    head = _integer(data.get("head"), "head position", 0)
    if head >= track_count:
        raise ValueError("head position must be below the track count")
    if any(track >= track_count for track in requests):
        raise ValueError("request positions must be below the track count")
    algorithm = data.get("algorithm", "fcfs")
    algorithms = ("fcfs", "sstf", "scan", "look")
    if algorithm not in algorithms:
        raise ValueError("algorithm must be one of: {}".format(", ".join(algorithms)))
    direction = data.get("direction", "right")
    if direction not in ("left", "right"):
        raise ValueError("direction must be left or right")

    selected = _storage_once(
        requests, head, track_count, algorithm, direction
    )
    selected["direction"] = direction
    selected["comparisons"] = [
        {
            "algorithm": name,
            "total_movement": _storage_once(
                requests, head, track_count, name, direction
            )["total_movement"],
            "average_movement": _storage_once(
                requests, head, track_count, name, direction
            )["average_movement"],
        }
        for name in algorithms
    ]
    return selected


def run_demo():
    return {
        "scheduling": schedule(
            {
                "algorithm": "rr",
                "quantum": 2,
                "processes": [
                    {"id": "P1", "arrival": 0, "burst": 7, "priority": 2},
                    {"id": "P2", "arrival": 2, "burst": 4, "priority": 1},
                    {"id": "P3", "arrival": 4, "burst": 1, "priority": 3},
                    {"id": "P4", "arrival": 5, "burst": 4, "priority": 2},
                ],
            }
        ),
        "memory": allocate_memory(
            {
                "algorithm": "best_fit",
                "blocks": [100, 500, 200, 300, 600],
                "requests": [212, 417, 112, 426],
            }
        ),
        "deadlock": check_deadlock(
            {
                "allocation": [
                    [0, 1, 0],
                    [2, 0, 0],
                    [3, 0, 2],
                    [2, 1, 1],
                    [0, 0, 2],
                ],
                "maximum": [
                    [7, 5, 3],
                    [3, 2, 2],
                    [9, 0, 2],
                    [2, 2, 2],
                    [4, 3, 3],
                ],
                "available": [3, 3, 2],
            }
        ),
        "storage": schedule_storage(
            {
                "algorithm": "sstf",
                "requests": [98, 183, 37, 122, 14, 124, 65, 67],
                "head": 53,
                "track_count": 200,
                "direction": "right",
            }
        ),
    }
