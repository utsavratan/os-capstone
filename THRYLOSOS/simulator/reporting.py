"""Readable Markdown reports generated from completed simulation results."""

from datetime import datetime


def _algorithm_name(value):
    names = {
        "fcfs": "First come, first served",
        "sjf": "Shortest job first",
        "priority": "Priority",
        "rr": "Round robin",
        "first_fit": "First fit",
        "best_fit": "Best fit",
        "worst_fit": "Worst fit",
        "sstf": "Shortest seek first",
        "scan": "SCAN",
        "look": "LOOK",
    }
    return names.get(value, value or "unknown")


def build_report(results):
    if not isinstance(results, dict):
        raise ValueError("results must be an object")
    if not any(
        isinstance(results.get(name), dict)
        for name in ("scheduling", "memory", "deadlock", "storage")
    ):
        raise ValueError("results must contain at least one completed simulation")

    sections = ["# Resource management simulation report", ""]
    sections.append(
        "Generated: {}".format(datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %Z"))
    )
    sections.append("")

    scheduling = results.get("scheduling")
    if isinstance(scheduling, dict):
        averages = scheduling.get("averages", {})
        sections.extend(
            [
                "## Process scheduling",
                "",
                "Selected algorithm: **{}**".format(
                    _algorithm_name(scheduling.get("algorithm"))
                ),
                "",
                "| Strategy | Waiting | Turnaround | Response |",
                "| --- | ---: | ---: | ---: |",
            ]
        )
        for comparison in scheduling.get("comparisons", []):
            sections.append(
                "| {} | {} | {} | {} |".format(
                    _algorithm_name(comparison.get("algorithm")),
                    comparison.get("waiting", "n/a"),
                    comparison.get("turnaround", "n/a"),
                    comparison.get("response", "n/a"),
                )
            )
        if scheduling.get("comparisons"):
            best_waiting = min(
                scheduling["comparisons"], key=lambda row: row.get("waiting", float("inf"))
            )
            sections.append(
                ""
                "Lowest average waiting time: **{} ({})**.".format(
                    _algorithm_name(best_waiting.get("algorithm")),
                    best_waiting.get("waiting", "n/a"),
                )
            )
        sections.extend(
            [
                "",
                "Execution order: {}".format(
                    " → ".join(
                        "{} ({}–{})".format(
                            segment.get("process") or "Idle",
                            segment.get("start"),
                            segment.get("end"),
                        )
                        for segment in scheduling.get("timeline", [])
                    )
                    or "No run recorded"
                ),
                "",
            ]
        )
        sections.extend(
            "- {}".format(line) for line in scheduling.get("trace", [])
        )
        sections.append("")

    memory = results.get("memory")
    if isinstance(memory, dict):
        sections.extend(
            [
                "## Memory allocation",
                "",
                "Selected strategy: **{}**".format(
                    _algorithm_name(memory.get("algorithm"))
                ),
                "",
                "| Strategy | Allocated | Free | Largest hole | Fragmentation |",
                "| --- | ---: | ---: | ---: | ---: |",
            ]
        )
        for comparison in memory.get("comparisons", []):
            sections.append(
                "| {} | {} | {} KB | {} KB | {} KB |".format(
                    _algorithm_name(comparison.get("algorithm")),
                    comparison.get("allocated_count", "n/a"),
                    comparison.get("free_total", "n/a"),
                    comparison.get("largest_hole", "n/a"),
                    comparison.get("external_fragmentation", "n/a"),
                )
            )
        sections.append("")
        sections.extend("- {}".format(line) for line in memory.get("trace", []))
        sections.append("")

    deadlock = results.get("deadlock")
    if isinstance(deadlock, dict):
        sections.extend(
            [
                "## Deadlock safety",
                "",
                "System state: **{}**".format(
                    "safe" if deadlock.get("safe") else "unsafe"
                ),
                "Safe sequence: {}".format(
                    " → ".join(deadlock.get("sequence", []))
                    or "No complete safe sequence"
                ),
                "",
            ]
        )
        sections.extend("- {}".format(line) for line in deadlock.get("trace", []))
        sections.append("")

    storage = results.get("storage")
    if isinstance(storage, dict):
        sections.extend(
            [
                "## Disk scheduling",
                "",
                "Selected algorithm: **{}**".format(
                    _algorithm_name(storage.get("algorithm"))
                ),
                "",
                "| Strategy | Total movement | Average per request |",
                "| --- | ---: | ---: |",
            ]
        )
        for comparison in storage.get("comparisons", []):
            sections.append(
                "| {} | {} tracks | {} tracks |".format(
                    _algorithm_name(comparison.get("algorithm")),
                    comparison.get("total_movement", "n/a"),
                    comparison.get("average_movement", "n/a"),
                )
            )
        sections.extend(
            [
                "",
                "Head path: {}".format(
                    " → ".join(str(track) for track in storage.get("path", []))
                    or "No run recorded"
                ),
                "Total head movement: **{} tracks**".format(
                    storage.get("total_movement", "n/a")
                ),
                "",
            ]
        )
        sections.extend("- {}".format(line) for line in storage.get("trace", []))
        sections.append("")

    sections.extend(
        [
            "## Notes",
            "",
            "These are deterministic simulations of the supplied sample inputs, not "
            "measurements of the host operating system. Results depend on the input "
            "workload, algorithm, and tie-breaking rules.",
            "",
        ]
    )
    return "\n".join(sections)
