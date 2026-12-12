// Measurements feature module. Keeps its Firestore data, UI, and charts out of index.html.
export function createMeasurementsModule({
    db,
    Chart,
    collection,
    addDoc,
    deleteDoc,
    doc,
    query,
    orderBy,
    onSnapshot,
    getDateLabel,
    getDateInputValue,
    getActiveView
}) {
    const bodyMeasurementsCollection = collection(db, "bodyMeasurements");
    const bodyWeightsCollection = collection(db, "bodyWeights");

    const viewTabs = document.getElementById("viewTabs");
    const measurementsTab = document.createElement("button");
    measurementsTab.type = "button";
    measurementsTab.className = "view-tab";
    measurementsTab.dataset.view = "measurements";
    measurementsTab.textContent = "Measurements";
    viewTabs.appendChild(measurementsTab);

    const measurementsView = document.createElement("section");
    measurementsView.id = "measurementsView";
    measurementsView.className = "measurements-view";
    measurementsView.hidden = true;
    measurementsView.innerHTML = `
        <h2>Measurements</h2>
        <div id="measurementsContent" class="chart-grid">Loading measurements...</div>
    `;
    const workoutView = document.getElementById("workoutView");
    document.body.insertBefore(measurementsView, workoutView);
    const measurementsContent = measurementsView.querySelector("#measurementsContent");

    const measurementStyles = document.createElement("style");
    measurementStyles.textContent = `
        .measurements-trend-table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        .measurements-trend-table th, .measurements-trend-table td { padding: 10px 12px; text-align: right; border-bottom: 1px solid var(--border-color, #ddd); }
        .measurements-trend-table th:first-child, .measurements-trend-table td:first-child { text-align: left; }
        .measurements-trend-table th { font-weight: 600; }
        .measurements-field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .measurements-field { display: flex; flex-direction: column; gap: 4px; font-size: 14px; font-weight: 600; }
        .measurements-field input { min-width: 0; }
        .measurements-form button { align-self: flex-start; }
    `;
    document.head.appendChild(measurementStyles);

    let bodyMeasurements = [];
    let bodyWeights = [];
    let bodyMeasurementsLoaded = false;
    let bodyWeightsLoaded = false;
    let measurementsCharts = { circumferences: null, weight: null };

    const bodyMeasurementFields = [
        { key: "forearmLeft", label: "Forearm left" },
        { key: "forearmRight", label: "Forearm right" },
        { key: "bicepLeftUnflex", label: "Bicep left unflex" },
        { key: "bicepRightUnflex", label: "Bicep right unflex" },
        { key: "chest", label: "Chest" },
        { key: "neck", label: "Neck" },
        { key: "bellybuttonCircumference", label: "Bellybutton circ." },
        { key: "waist", label: "Waist" },
        { key: "thighLeft", label: "Thigh left" },
        { key: "thighRight", label: "Thigh right" },
        { key: "calfLeft", label: "Calf left" },
        { key: "calfRight", label: "Calf right" }
    ];

    const measurementColors = [
        "#007bff", "#28a745", "#dc3545", "#fd7e14", "#6f42c1",
        "#20c997", "#e83e8c", "#795548", "#17a2b8", "#4b5563",
        "#9333ea", "#0f766e"
    ];

    function destroyMeasurementsCharts() {
        Object.values(measurementsCharts).forEach((chart) => chart?.destroy());
        measurementsCharts = { circumferences: null, weight: null };
    }

    function createMeasurementsChart(title, entries, datasets, yAxisTitle) {
        const panel = document.createElement("section");
        panel.className = "chart-panel";
        panel.innerHTML = `<h3>${title}</h3>`;

        if (entries.length === 0) {
            panel.insertAdjacentHTML("beforeend", "<p>No entries yet.</p>");
            return { panel, chart: null };
        }

        const chartWrap = document.createElement("div");
        chartWrap.className = "chart-canvas-wrap";
        const canvas = document.createElement("canvas");
        chartWrap.appendChild(canvas);
        panel.appendChild(chartWrap);

        const chartStart = entries[0].timestamp;
        const chartEnd = entries.length > 1
            ? entries[entries.length - 1].timestamp
            : chartStart + (24 * 60 * 60);

        const chart = new Chart(canvas, {
            type: "line",
            data: { datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true },
                    tooltip: {
                        callbacks: {
                            title: (items) => getDateLabel(items[0].parsed.x),
                            label: (item) => `${item.dataset.label}: ${item.parsed.y.toFixed(1)}`
                        }
                    }
                },
                scales: {
                    x: {
                        type: "linear",
                        min: chartStart,
                        max: chartEnd,
                        ticks: {
                            callback: (value) => getDateLabel(value),
                            maxTicksLimit: 8
                        },
                        title: { display: true, text: "Date" }
                    },
                    y: {
                        beginAtZero: false,
                        title: { display: true, text: yAxisTitle }
                    }
                }
            }
        });

        return { panel, chart };
    }

    function renderMeasurements() {
        if (!bodyMeasurementsLoaded || !bodyWeightsLoaded) {
            measurementsContent.innerHTML = "<p>Loading measurements...</p>";
            return;
        }

        destroyMeasurementsCharts();
        measurementsContent.innerHTML = "";

        // ==================================================
        // WEIGHT FIRST: input, chart, trend table, and history
        // ==================================================

        const weightSection = document.createElement("section");
        weightSection.className = "chart-panel";
        weightSection.innerHTML = "<h3>Weight</h3>";

        const weightForm = document.createElement("form");
        weightForm.className = "measurements-form";

        const weightLabel = document.createElement("label");
        weightLabel.className = "measurements-field";
        weightLabel.textContent = "Weight (lb)";

        const weightInput = document.createElement("input");
        weightInput.type = "number";
        weightInput.min = "0";
        weightInput.step = "0.1";
        weightInput.required = true;
        weightInput.inputMode = "decimal";
        weightInput.setAttribute("aria-label", "Weight in pounds");
        weightLabel.appendChild(weightInput);

        const saveWeightButton = document.createElement("button");
        saveWeightButton.type = "submit";
        saveWeightButton.textContent = "Save Weight";
        weightForm.append(weightLabel, saveWeightButton);

        weightForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const weight = Number(weightInput.value);
            if (weightInput.value.trim() === "" || !Number.isFinite(weight) || weight <= 0) return;

            saveWeightButton.disabled = true;
            try {
                const now = new Date();
                await addDoc(bodyWeightsCollection, {
                    weight,
                    date: getDateInputValue(now),
                    timestamp: Math.floor(now.getTime() / 1000)
                });
                weightForm.reset();
            } catch (error) {
                console.error("Error saving weight: ", error);
                alert("Failed to save weight. Check database rules.");
            } finally {
                saveWeightButton.disabled = false;
            }
        });

        weightSection.appendChild(weightForm);
        measurementsContent.appendChild(weightSection);

        // Weight chart and its range selector.
        const weightChart = createMeasurementsChart(
            "Weight Over Time",
            bodyWeights,
            [{
                label: "Weight",
                data: bodyWeights.map(entry => ({ x: entry.timestamp, y: entry.weight })),
                borderColor: "#007bff",
                backgroundColor: "#007bff",
                tension: 0.15,
                pointRadius: 4
            }],
            "Weight"
        );

        const weightRanges = [
            { label: "Last 2 weeks", days: 14 },
            { label: "Last 1 month", days: 30.4375 },
            { label: "Last 2 months", days: 2 * 30.4375 },
            { label: "Last 3 months", days: 3 * 30.4375 },
            { label: "Last 6 months", days: 6 * 30.4375 },
            { label: "Last 12 months", days: 12 * 30.4375 },
            { label: "Last 2 years", days: 2 * 365.25 },
            { label: "Last 3 years", days: 3 * 365.25 },
            { label: "Last 5 years", days: 5 * 365.25 },
            { label: "All time", days: null }
        ];

        const weightRangeContainer = document.createElement("div");
        weightRangeContainer.style.display = "flex";
        weightRangeContainer.style.alignItems = "center";
        weightRangeContainer.style.gap = "10px";
        weightRangeContainer.style.marginBottom = "15px";
        weightRangeContainer.style.flexWrap = "wrap";

        const weightRangeLabel = document.createElement("label");
        weightRangeLabel.textContent = "Show:";
        weightRangeLabel.htmlFor = "weight-chart-range";

        const weightRangeSelect = document.createElement("select");
        weightRangeSelect.id = "weight-chart-range";

        weightRanges.forEach((range, index) => {
            const option = document.createElement("option");
            option.value = String(index);
            option.textContent = range.label;
            weightRangeSelect.appendChild(option);
        });

        weightRangeSelect.value = "1";
        weightRangeContainer.append(weightRangeLabel, weightRangeSelect);
        weightChart.panel.prepend(weightRangeContainer);

        weightRangeSelect.addEventListener("change", () => {
            if (!weightChart.chart) return;

            const selectedRange = weightRanges[Number(weightRangeSelect.value)];
            const validWeights = bodyWeights.filter(entry =>
                Number.isFinite(entry.timestamp) && Number.isFinite(entry.weight)
            );

            if (!validWeights.length) return;

            const latestTime = Math.max(...validWeights.map(entry => entry.timestamp));
            let filteredWeights = validWeights;

            if (selectedRange.days !== null) {
                const startTime = latestTime - selectedRange.days * 86400;
                filteredWeights = validWeights.filter(entry => entry.timestamp >= startTime);
                weightChart.chart.options.scales.x.min = startTime;
                weightChart.chart.options.scales.x.max = latestTime;
            } else {
                delete weightChart.chart.options.scales.x.min;
                delete weightChart.chart.options.scales.x.max;
            }

            weightChart.chart.data.datasets[0].data = filteredWeights.map(entry => ({
                x: entry.timestamp,
                y: entry.weight
            }));

            weightChart.chart.update();
        });

        measurementsContent.appendChild(weightChart.panel);
        measurementsCharts.weight = weightChart.chart;
        weightRangeSelect.dispatchEvent(new Event("change"));

        // Weight gain trend calculations (smoothed regression for longer periods).
        function calculateWeightTrends(weights) {
            const DAY = 86400000;
            const SMOOTHING_DAYS = 14;

            const periods = [
                { label: "1 month", months: 1 },
                { label: "2 months", months: 2 },
                { label: "3 months", months: 3 },
                { label: "6 months", months: 6 },
                { label: "9 months", months: 9 },
                { label: "12 months", months: 12 }
            ];

            const entries = weights
                .filter(e => Number.isFinite(e.weight) && Number.isFinite(e.timestamp))
                .map(e => ({ time: e.timestamp * 1000, weight: e.weight }))
                .sort((a, b) => a.time - b.time);

            if (entries.length < 2) return [];

            const latestTime = entries[entries.length - 1].time;

            function median(values) {
                if (!values.length) return null;
                const sorted = [...values].sort((a, b) => a - b);
                const middle = Math.floor(sorted.length / 2);

                return sorted.length % 2 === 0
                    ? (sorted[middle - 1] + sorted[middle]) / 2
                    : sorted[middle];
            }

            const twoWeeksAgo = latestTime - 14 * DAY;
            const oneWeekAgo = latestTime - 7 * DAY;

            const firstWeek = entries.filter(e =>
                e.time >= twoWeeksAgo && e.time < oneWeekAgo
            );

            const secondWeek = entries.filter(e =>
                e.time >= oneWeekAgo && e.time <= latestTime
            );

            const twoWeekTrend = firstWeek.length >= 2 && secondWeek.length >= 2
                ? {
                    label: "2 weeks",
                    change: median(secondWeek.map(e => e.weight)) - median(firstWeek.map(e => e.weight)),
                    monthlyRate: (median(secondWeek.map(e => e.weight)) - median(firstWeek.map(e => e.weight))) * 30.4375 / 14
                }
                : { label: "2 weeks", change: null, monthlyRate: null };

            const smoothed = entries.map(entry => {
                const nearby = entries.filter(other =>
                    Math.abs(other.time - entry.time) <= (SMOOTHING_DAYS / 2) * DAY
                );

                return {
                    time: entry.time,
                    weight: nearby.reduce((sum, e) => sum + e.weight, 0) / nearby.length
                };
            });

            function regression(data) {
                if (data.length < 3) return null;

                const origin = data[0].time;
                const points = data.map(p => ({
                    x: (p.time - origin) / DAY,
                    y: p.weight
                }));

                const meanX = points.reduce((sum, p) => sum + p.x, 0) / points.length;
                const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;

                let numerator = 0;
                let denominator = 0;

                for (const point of points) {
                    const dx = point.x - meanX;
                    numerator += dx * (point.y - meanY);
                    denominator += dx * dx;
                }

                return denominator === 0 ? null : numerator / denominator;
            }

            const longerTrends = periods.map(period => {
                const durationDays = period.months * 30.4375;
                const startTime = latestTime - durationDays * DAY;
                const data = smoothed.filter(p =>
                    p.time >= startTime && p.time <= latestTime
                );

                if (
                    data.length < 3 ||
                    data[data.length - 1].time - data[0].time < durationDays * DAY * 0.7
                ) {
                    return { label: period.label, change: null, monthlyRate: null };
                }

                const slope = regression(data);
                if (slope === null) {
                    return { label: period.label, change: null, monthlyRate: null };
                }

                const change = slope * durationDays;
                return {
                    label: period.label,
                    change,
                    monthlyRate: change / period.months
                };
            });

            return [twoWeekTrend, ...longerTrends];
        }

        const trends = calculateWeightTrends(bodyWeights);
        const trendSection = document.createElement("section");
        trendSection.className = "chart-panel";
        trendSection.innerHTML = "<h3>Weight Gain Trends</h3>";

        const trendTable = document.createElement("table");
        trendTable.className = "measurements-trend-table";

        trendTable.innerHTML = `
            <thead>
                <tr>
                    <th>Period</th>
                    <th>Weight Change</th>
                    <th>Rate (lb/month)</th>
                </tr>
            </thead>
            <tbody>
                ${trends.map(t => t.change === null
                    ? `<tr><td>${t.label}</td><td colspan="2">Insufficient data</td></tr>`
                    : `<tr><td>${t.label}</td><td>${t.change > 0 ? "+" : ""}${t.change.toFixed(2)} lb</td><td>${t.monthlyRate >= 0 ? "+" : ""}${t.monthlyRate.toFixed(2)}</td></tr>`
                ).join("")}
            </tbody>
        `;

        trendSection.appendChild(trendTable);
        measurementsContent.appendChild(trendSection);

        // Most recent 30 weigh-ins and delete controls.
        const historySection = document.createElement("section");
        historySection.className = "chart-panel";
        historySection.innerHTML = "<h3>Recent Weight Entries (Last 30)</h3>";

        const historyList = document.createElement("div");
        historyList.style.display = "flex";
        historyList.style.flexDirection = "column";

        const recentEntries = [...bodyWeights]
            .filter(entry => Number.isFinite(entry.weight) && Number.isFinite(entry.timestamp))
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 30);

        if (!recentEntries.length) {
            historyList.textContent = "No weight entries found.";
        }

        recentEntries.forEach(entry => {
            const row = document.createElement("div");
            row.style.display = "flex";
            row.style.alignItems = "center";
            row.style.justifyContent = "space-between";
            row.style.padding = "8px 4px";
            row.style.borderBottom = "1px solid var(--border-color, #ddd)";
            row.style.gap = "12px";

            const date = new Date(entry.timestamp * 1000);
            const details = document.createElement("span");
            details.textContent = `${date.toLocaleDateString()} — ${entry.weight.toFixed(1)} lb`;

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "×";
            deleteButton.title = "Delete this weight entry";
            deleteButton.setAttribute(
                "aria-label",
                `Delete weight entry from ${date.toLocaleDateString()}`
            );
            deleteButton.style.color = "#dc3545";
            deleteButton.style.background = "transparent";
            deleteButton.style.border = "none";
            deleteButton.style.fontSize = "22px";
            deleteButton.style.fontWeight = "bold";
            deleteButton.style.cursor = "pointer";
            deleteButton.style.padding = "2px 10px";
            deleteButton.style.lineHeight = "1";

            deleteButton.addEventListener("click", async () => {
                if (!entry.id) {
                    alert("Cannot delete: Firestore document ID is missing.");
                    return;
                }

                if (!confirm(
                    `Delete the ${entry.weight.toFixed(1)} lb entry from ${date.toLocaleDateString()}?`
                )) return;

                deleteButton.disabled = true;

                try {
                    await deleteDoc(doc(bodyWeightsCollection, entry.id));
                    bodyWeights = bodyWeights.filter(item => item.id !== entry.id);
                    renderMeasurements();
                } catch (error) {
                    console.error("Error deleting weight entry:", error);
                    alert("Failed to delete weight entry. Check database rules.");
                    deleteButton.disabled = false;
                }
            });

            row.append(details, deleteButton);
            historyList.appendChild(row);
        });

        historySection.appendChild(historyList);
        measurementsContent.appendChild(historySection);

        // ==================================================
        // INDIVIDUAL BODY MEASUREMENT INPUTS
        // Any one field (or any combination) can be saved.
        // ==================================================

        const circumferenceSection = document.createElement("section");
        circumferenceSection.className = "chart-panel";
        circumferenceSection.innerHTML = `
            <h3>Circumference Measurements</h3>
            <p>Enter one measurement or several. Only fields you fill in will be saved.</p>
        `;

        const circumferenceForm = document.createElement("form");
        circumferenceForm.className = "measurements-form";

        const fieldGrid = document.createElement("div");
        fieldGrid.className = "measurements-field-grid";
        const fieldInputs = new Map();

        bodyMeasurementFields.forEach(field => {
            const label = document.createElement("label");
            label.className = "measurements-field";
            label.append(document.createTextNode(`${field.label} (in)`));

            const input = document.createElement("input");
            input.type = "number";
            input.min = "0";
            input.step = "0.1";
            input.required = false;
            input.inputMode = "decimal";
            input.setAttribute("aria-label", `${field.label} in inches`);

            label.appendChild(input);
            fieldInputs.set(field.key, input);
            fieldGrid.appendChild(label);
        });

        const saveMeasurementsButton = document.createElement("button");
        saveMeasurementsButton.type = "submit";
        saveMeasurementsButton.textContent = "Save Entered Measurements";

        circumferenceForm.append(fieldGrid, saveMeasurementsButton);

        circumferenceForm.addEventListener("submit", async event => {
            event.preventDefault();

            const values = {};

            for (const field of bodyMeasurementFields) {
                const rawValue = fieldInputs.get(field.key).value.trim();
                if (rawValue === "") continue;

                const value = Number(rawValue);

                if (!Number.isFinite(value) || value <= 0) {
                    alert(`${field.label} must be a number greater than zero.`);
                    fieldInputs.get(field.key).focus();
                    return;
                }

                values[field.key] = value;
            }

            if (Object.keys(values).length === 0) {
                alert("Enter at least one measurement before saving.");
                return;
            }

            saveMeasurementsButton.disabled = true;

            try {
                const now = new Date();

                await addDoc(bodyMeasurementsCollection, {
                    ...values,
                    date: getDateInputValue(now),
                    timestamp: Math.floor(now.getTime() / 1000)
                });

                circumferenceForm.reset();
            } catch (error) {
                console.error("Error saving measurements: ", error);
                alert("Failed to save measurements. Check database rules.");
            } finally {
                saveMeasurementsButton.disabled = false;
            }
        });

        circumferenceSection.appendChild(circumferenceForm);
        measurementsContent.appendChild(circumferenceSection);

        // ==================================================
        // SEPARATE CHARTS BY BODY AREA
        // Paired left/right measurements share a chart.
        // Single measurements each get their own chart.
        // ==================================================

        const measurementChartGroups = [
            { title: "Forearms Over Time", fields: ["forearmLeft", "forearmRight"] },
            { title: "Biceps Over Time", fields: ["bicepLeftUnflex", "bicepRightUnflex"] },
            { title: "Chest Over Time", fields: ["chest"] },
            { title: "Neck Over Time", fields: ["neck"] },
            { title: "Belly Button Circumference Over Time", fields: ["bellybuttonCircumference"] },
            { title: "Waist Over Time", fields: ["waist"] },
            { title: "Thighs Over Time", fields: ["thighLeft", "thighRight"] },
            { title: "Calves Over Time", fields: ["calfLeft", "calfRight"] }
        ];

        measurementChartGroups.forEach((group, groupIndex) => {
            const groupFields = group.fields.map(key =>
                bodyMeasurementFields.find(field => field.key === key)
            );

            const groupDatasets = groupFields.map((field, index) => ({
                label: field.label,
                data: bodyMeasurements
                    .filter(entry => Number.isFinite(entry[field.key]))
                    .map(entry => ({ x: entry.timestamp, y: entry[field.key] }))
                    .sort((a, b) => a.x - b.x),
                borderColor: measurementColors[(groupIndex * 2 + index) % measurementColors.length],
                backgroundColor: measurementColors[(groupIndex * 2 + index) % measurementColors.length],
                tension: 0.15,
                pointRadius: 3
            }));

            const allPoints = groupDatasets.flatMap(dataset => dataset.data);

            const panel = document.createElement("section");
            panel.className = "chart-panel";
            panel.innerHTML = `<h3>${group.title}</h3>`;

            if (!allPoints.length) {
                panel.insertAdjacentHTML("beforeend", "<p>No entries yet.</p>");
            } else {
                const chartWrap = document.createElement("div");
                chartWrap.className = "chart-canvas-wrap";

                const canvas = document.createElement("canvas");
                chartWrap.appendChild(canvas);
                panel.appendChild(chartWrap);

                const xValues = allPoints.map(point => point.x);
                const minX = Math.min(...xValues);
                const maxX = Math.max(...xValues);

                const chart = new Chart(canvas, {
                    type: "line",
                    data: { datasets: groupDatasets },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: true },
                            tooltip: {
                                callbacks: {
                                    title: items => getDateLabel(items[0].parsed.x),
                                    label: item => `${item.dataset.label}: ${item.parsed.y.toFixed(1)} in`
                                }
                            }
                        },
                        scales: {
                            x: {
                                type: "linear",
                                min: minX,
                                max: maxX === minX ? minX + 86400 : maxX,
                                ticks: {
                                    callback: value => getDateLabel(value),
                                    maxTicksLimit: 8
                                },
                                title: { display: true, text: "Date" }
                            },
                            y: {
                                beginAtZero: false,
                                title: { display: true, text: "Inches" }
                            }
                        }
                    }
                });

                measurementsCharts[`body-${groupIndex}`] = chart;
            }

            measurementsContent.appendChild(panel);
        });
    }

    function listenToMeasurements() {
        onSnapshot(
            query(bodyMeasurementsCollection, orderBy("timestamp", "asc")),
            (snapshot) => {
                bodyMeasurements = snapshot.docs.map((snapshotDoc) => {
                    const data = snapshotDoc.data();

                    return {
                        id: snapshotDoc.id,
                        timestamp: Number(data.timestamp),
                        ...Object.fromEntries(
                            bodyMeasurementFields.map((field) => [
                                field.key,
                                data[field.key] == null ? undefined : Number(data[field.key])
                            ])
                        )
                    };
                }).filter((entry) => Number.isFinite(entry.timestamp));

                bodyMeasurementsLoaded = true;

                if (getActiveView() === "measurements") {
                    renderMeasurements();
                }
            },
            (error) => {
                console.error("Error loading measurements: ", error);
                bodyMeasurementsLoaded = true;

                if (getActiveView() === "measurements") {
                    measurementsContent.innerHTML =
                        "<p>Failed to load measurements. Check database rules.</p>";
                }
            }
        );

        onSnapshot(
            query(bodyWeightsCollection, orderBy("timestamp", "asc")),
            (snapshot) => {
                bodyWeights = snapshot.docs.map((snapshotDoc) => {
                    const data = snapshotDoc.data();

                    return {
                        id: snapshotDoc.id,
                        timestamp: Number(data.timestamp),
                        weight: Number(data.weight)
                    };
                }).filter((entry) =>
                    Number.isFinite(entry.timestamp) &&
                    Number.isFinite(entry.weight)
                );

                bodyWeightsLoaded = true;

                if (getActiveView() === "measurements") {
                    renderMeasurements();
                }
            },
            (error) => {
                console.error("Error loading weights: ", error);
                bodyWeightsLoaded = true;

                if (getActiveView() === "measurements") {
                    measurementsContent.innerHTML =
                        "<p>Failed to load weights. Check database rules.</p>";
                }
            }
        );
    }

    listenToMeasurements();

    return {
        view: measurementsView,
        render: renderMeasurements,
        destroyCharts: destroyMeasurementsCharts
    };
}