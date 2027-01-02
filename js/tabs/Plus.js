// Plus.js — calendar-aligned rep progress for the workout tracker.
// Each period uses the latest set at that period's heaviest weight.
// The sixth (hidden) period supplies the baseline for the oldest displayed column.
const groups = [
    ["Compound exercises", [
        "Bench Press", "Bench Press - Incline 45", "Military Press",
        "Barbell Row", "Chin ups", "Pull ups", "Deadlift", "Squat",
        "Squat - bulgarian"
    ]],
    ["Other exercises", [
        "Deadlift - Romanian",
        "Calf Raises, single", "Barbell Bicep Curl", "Bicep curl - incline 60",
        "Overhead tricep extention", "Preacher Curls", "Skull Crushers",
        "Finger Curl - barbell", "Palm-down Wrist Curl", "Palm-up Wrist Curl",
        "Reverse Grip Barbell Curl", "Front Raise - Incline 45 DB",
        "Lying Side Raise", "Lying Reverse Fly", "Side Laterals",
        "Hip Thrust", "Leg Curl - Single DIY", "Squat - sissy", "Leg extension, incline"
    ]]
];

function normalize(name) {
    return String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function dateValue(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function periodsFor(dateString, months) {
    const [year, month] = dateString.split("-").map(Number);
    const startMonth = Math.floor((month - 1) / months) * months;
    return Array.from({ length: 6 }, (_, i) => {
        const start = new Date(year, startMonth - i * months, 1);
        const end = new Date(year, startMonth + (1 - i) * months, 1);
        return { start, end };
    });
}

function periodLabel({ start, end }) {
    const last = new Date(end.getFullYear(), end.getMonth() - 1, 1);
    const month = d => d.toLocaleDateString("en-US", { month: "narrow" });
    const months = [];
    for (let d = new Date(start); d < end; d.setMonth(d.getMonth() + 1)) {
        months.push(month(d));
    }
    const year = String(last.getFullYear()).slice(-2);
    return `${months.join("/")}'${year}`;
}

function latestRepsByWeight(entries, exercise, period) {
    const name = normalize(exercise);
    const byWeight = new Map();
    for (const entry of entries) {
        const weight = Number(entry.weight);
        const reps = Number(entry.reps);
        const timestamp = Number(entry.timestamp);
        // The tracker stores timestamps in Unix seconds.
        const time = timestamp * 1000;
        if (normalize(entry.exercise) !== name || !Number.isFinite(weight) ||
            !Number.isFinite(reps) || reps <= 0 || !Number.isFinite(time) ||
            time < period.start.getTime() || time >= period.end.getTime()) continue;

        const existing = byWeight.get(weight);
        if (!existing) {
            byWeight.set(weight, { reps, time, firstReps: reps, firstTime: time });
        } else {
            if (time < existing.firstTime) {
                existing.firstReps = reps;
                existing.firstTime = time;
            }
            if (time > existing.time) {
                existing.reps = reps;
                existing.time = time;
            }
        }
    }
    return byWeight;
}

function comparePeriods(current, previous) {
    let total = 0;
    let comparisons = 0;
    const details = [];
    for (const [weight, currentSet] of current) {
        const previousSet = previous.get(weight);
        // Without a prior-period set at this weight, compare only the
        // first and last logged sets at this weight in the current period.
        // A single observation has no baseline and contributes nothing.
        if (!previousSet && currentSet.firstTime === currentSet.time) continue;
        const baseline = previousSet ? previousSet.reps : currentSet.firstReps;
        const delta = currentSet.reps - baseline;
        total += delta;
        comparisons++;
        details.push(`${weight} lb: ${baseline} → ${currentSet.reps} reps (${delta > 0 ? "+" : ""}${delta})${previousSet ? "" : " (within current period)"}`);
    }
    return { total, comparisons, details };
}

export function createPlusModule(view) {
    view.innerHTML = `
        <h2>Plus</h2>
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:end;margin:0 20px 16px">
          <label>Time period<br><select data-plus-months>
            <option value="2">2 months</option><option value="3">3 months</option>
            <option value="4">4 months</option><option value="6">6 months</option>
            <option value="12">12 months</option>
          </select></label>
          <label>Start date<br><input type="date" data-plus-date></label>
        </div>
        <p style="margin:0 20px 16px">Each value sums rep changes at each weight, using the latest set in consecutive periods. For weights absent from the previous period, compare the first and latest sets within the current period instead. A single set at a new weight has no comparison and is excluded. Weights found only in the previous period are excluded. A dash means no comparable sets were found. Hover over a value for the breakdown.</p>
        <div data-plus-tables style="overflow-x:auto;padding:0 20px"></div>`;
    const monthsInput = view.querySelector("[data-plus-months]");
    const dateInput = view.querySelector("[data-plus-date]");
    const tables = view.querySelector("[data-plus-tables]");
    dateInput.value = dateValue(new Date());
    let entries = [];

    function render() {
        if (!dateInput.value) return;
        const periods = periodsFor(dateInput.value, Number(monthsInput.value));
        tables.replaceChildren();
        for (const [heading, exercises] of groups) {
            const title = document.createElement("h3");
            title.textContent = heading;
            tables.append(title);
            const table = document.createElement("table");
            table.style.cssText = "border-collapse:collapse;width:100%;max-width:100%;table-layout:fixed;margin-bottom:24px;";
            table.className = "mope";
            const header = table.createTHead().insertRow();
            for (const label of ["Exercise", ...periods.slice(0, 5).map(periodLabel)]) {
                const th = document.createElement("th");
                th.textContent = label;
                th.style.cssText = "border:1px solid #aaa;padding:8px;text-align:left;white-space:nowrap";
                header.append(th);
            }
            const body = table.createTBody();
            for (const exercise of exercises) {
                const sets = periods.map(period => latestRepsByWeight(entries, exercise, period));
                const row = body.insertRow();
                const name = row.insertCell();

                name.textContent = exercise.length > 11
                    ? exercise.slice(0, 11) + "..."
                    : exercise;

                name.title = exercise;
                name.style.cssText = "border:1px solid #aaa;padding:5px 6px;width:190px;white-space:normal;overflow-wrap:anywhere";
                for (let i = 0; i < 5; i++) {
                    const cell = row.insertCell();
                    cell.style.cssText = "border:1px solid #aaa;padding:4px 2px;width:58px;text-align:center;white-space:nowrap";
                    const current = sets[i], previous = sets[i + 1];
                    const result = comparePeriods(current, previous);
                    if (result.comparisons === 0) {
                        cell.textContent = "—";
                        cell.title = "No comparable sets at matching weights or within this period";
                        continue;
                    }
                    cell.textContent = result.total > 0 ? `+${result.total}` : String(result.total);
                    cell.title = result.details.join("\n");
                }
            }
            tables.append(table);
        }
    }
    monthsInput.addEventListener("change", render);
    dateInput.addEventListener("change", render);
    return {
        view,
        render(nextEntries) {
            entries = nextEntries;
            render();
        }
    };
}
