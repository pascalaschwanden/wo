
function destroyCharts(charts) {
    Object.values(charts).forEach((chart) => chart?.destroy());
}

function buildChart(canvas, chartStart, chartEnd, datasets, yAxisTitle, getDateLabel, xAxisTitle = "Week") {
    return new Chart(canvas, {
        type: "line",
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true },
                tooltip: {
                    callbacks: {
                        title: (items) => `${xAxisTitle === "Week" ? "Week of " : ""}${getDateLabel(items[0].parsed.x)}`,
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
                        maxTicksLimit: 10
                    },
                    title: { display: true, text: xAxisTitle }
                },
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 },
                    title: { display: true, text: yAxisTitle }
                }
            }
        }
    });
}

function createChartPanel(title) {
    const panel = document.createElement("section");
    panel.className = "chart-panel";
    panel.innerHTML = `<h3>${title}</h3><div class="chart-canvas-wrap"><canvas></canvas></div>`;
    return panel;
}

// Creates the monthly/yearly/weekly Total Sets chart panel.
function createPeriodSetChartPanel() {
    const panel = document.createElement("section");
    panel.className = "chart-panel";

    panel.innerHTML = `
        <div class="fatigue-period-header">
            <h3>Total Sets</h3>
            <div class="fatigue-period-toggle">
                <button type="button" data-period="week">Weeks</button>
                <button type="button" data-period="month" class="active">Months</button>
                <button type="button" data-period="year">Years</button>
            </div>
        </div>
        <div class="chart-canvas-wrap">
            <canvas></canvas>
        </div>
    `;

    return panel;
}

// Creates the monthly/yearly/weekly stacked Total Sets chart.
function createPeriodSetChart(canvas, data, period) {
    const labels = data.map((item) => {
        const date = new Date(item.timestamp * 1000);

        if (period === "year") return String(date.getFullYear());
        if (period === "week") {
            return date.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric"
            });
        }
        return date.toLocaleDateString("en-US", {
            month: "short",
            year: "numeric"
        });
    });

    return new Chart(canvas, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Upper body",
                    data: data.map((item) => item.upperSets),
                    backgroundColor: "#007bff",
                    stack: "sets"
                },
                {
                    label: "Lower body",
                    data: data.map((item) => item.lowerSets),
                    backgroundColor: "#28a745",
                    stack: "sets"
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true
                },
                tooltip: {
                    callbacks: {
                        footer: (items) => {
                            const total = items.reduce(
                                (sum, item) => sum + item.parsed.y,
                                0
                            );
                            return `Total: ${total} sets`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    title: {
                        display: true,
                        text: period === "year" ? "Year" : period === "week" ? "Week" : "Month"
                    }
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    },
                    title: {
                        display: true,
                        text: "Total Sets"
                    }
                }
            }
        }
    });
}

// Creates the monthly/yearly/weekly Cardio chart panel.
function createCardioChartPanel() {
    const panel = document.createElement("section");
    panel.className = "chart-panel";

    panel.innerHTML = `
        <div class="fatigue-period-header">
            <h3>Cardio</h3>
            <div class="fatigue-period-toggle">
                <button type="button" data-period="week">Weeks</button>
                <button type="button" data-period="month" class="active">Months</button>
                <button type="button" data-period="year">Years</button>
            </div>
        </div>
        <div class="chart-canvas-wrap">
            <canvas></canvas>
        </div>
    `;

    return panel;
}

// Creates the monthly/yearly/weekly Cardio bar chart.
function createCardioChart(canvas, data, period) {
    const labels = data.map((item) => {
        const date = new Date(item.timestamp * 1000);

        if (period === "year") return String(date.getFullYear());
        if (period === "week") {
            return date.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric"
            });
        }
        return date.toLocaleDateString("en-US", {
            month: "short",
            year: "numeric"
        });
    });

    return new Chart(canvas, {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Cardio (hours)",
                // One cardio set represents 2 minutes: 30 sets = 1 hour.
                data: data.map((item) => item.cardioSets / 30),
                backgroundColor: "#fd7e14",
                stack: "cardio"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: (item) => `Cardio: ${item.parsed.y.toFixed(1)} hours`
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    title: {
                        display: true,
                        text: period === "year" ? "Year" : period === "week" ? "Week" : "Month"
                    }
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: {
                        callback: (value) => `${value}h`
                    },
                    title: {
                        display: true,
                        text: "Cardio Hours"
                    }
                }
            }
        }
    });
}

function createVolumeAveragesTable(rows) {
    const section = document.createElement("section");
    section.className = "analysis-table-wrap fatigue-volume-averages";

    section.innerHTML = `
        <h3>Average Weekly Movement Count</h3>
        <table class="analysis-table">
            <thead>
                <tr>
                    <th>Movement Pattern</th>
                    <th>Last 4 Weeks</th>
                    <th>Last 12 Weeks</th>
                    <th>Last 24 Weeks</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map((row) => `
                    <tr>
                        <td>${row.label}</td>
                        <td>${row.fourWeekAverage.toFixed(1)}</td>
                        <td>${row.twelveWeekAverage.toFixed(1)}</td>
                        <td>${row.twentyFourWeekAverage.toFixed(1)}</td>
                    </tr>
                `).join("")}
            </tbody>
        </table>
    `;

    return section;
}

function createTestPanel(title, type, results, getDateLabel, onSubmitTest) {
    const panel = document.createElement("section");
    panel.className = "chart-panel";

    panel.innerHTML = `
        <h3>${title}</h3>
        <form class="fatigue-test-form">
            <input type="number" min="0" step="1" inputmode="numeric" required aria-label="${title} result">
            <button type="submit">Submit</button>
        </form>
    `;

    const form = panel.querySelector("form");
    const input = panel.querySelector("input");
    const submitButton = panel.querySelector("button");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const value = Number(input.value);

        if (!Number.isInteger(value) || value < 0) {
            input.setCustomValidity("Enter a whole number that is zero or greater.");
            input.reportValidity();
            return;
        }

        input.setCustomValidity("");
        submitButton.disabled = true;

        try {
            await onSubmitTest(type, value);
            form.reset();
        } catch (error) {
            console.error("Error saving fatigue test: ", error);
            alert("Failed to save test result. Check database rules.");
        } finally {
            submitButton.disabled = false;
        }
    });

    if (results.length === 0) {
        panel.insertAdjacentHTML("beforeend", "<p>No results yet.</p>");
        return { panel, chart: null };
    }

    const chartWrap = document.createElement("div");
    chartWrap.className = "chart-canvas-wrap";

    const canvas = document.createElement("canvas");
    chartWrap.appendChild(canvas);
    panel.appendChild(chartWrap);

    const chartStart = results[0].timestamp;
    const chartEnd = results.length > 1
        ? results[results.length - 1].timestamp
        : chartStart + (24 * 60 * 60);

    const chart = buildChart(
        canvas,
        chartStart,
        chartEnd,
        [{
            label: "Result",
            data: results.map((result) => ({
                x: result.timestamp,
                y: result.value
            })),
            borderColor: "#007bff",
            backgroundColor: "#007bff",
            tension: 0.15,
            pointRadius: 4
        }],
        "Result",
        getDateLabel,
        "Date"
    );

    return { panel, chart };
}

// Returns the data series for a selected period.
// Weekly views show the latest 15 weeks.
function getPeriodData(state, period) {
    if (period === "year") return state.yearlySetTotals || [];
    if (period === "week") return (state.weeks || []).slice(-15);
    return state.monthlySetTotals || [];
}

export function renderFatigueView(container, currentCharts, state, helpers) {
    const { getDateLabel, testResults, onSubmitTest } = helpers;

    destroyCharts(currentCharts);
    container.innerHTML = "";

    // ==========================================
    // 1. Total Sets chart
    // ==========================================

    const periodSetPanel = createPeriodSetChartPanel();
    container.appendChild(periodSetPanel);

    let periodSetChart = createPeriodSetChart(
        periodSetPanel.querySelector("canvas"),
        state.monthlySetTotals || [],
        "month"
    );

    const periodButtons = periodSetPanel.querySelectorAll(
        ".fatigue-period-toggle button"
    );

    periodButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const period = button.dataset.period;

            periodButtons.forEach((b) => {
                b.classList.toggle("active", b === button);
            });

            periodSetChart.destroy();

            periodSetChart = createPeriodSetChart(
                periodSetPanel.querySelector("canvas"),
                getPeriodData(state, period),
                period
            );
        });
    });

    // ==========================================
    // 2. Cardio chart
    // ==========================================

    const cardioPanel = createCardioChartPanel();
    container.appendChild(cardioPanel);

    let cardioChart = createCardioChart(
        cardioPanel.querySelector("canvas"),
        state.monthlySetTotals || [],
        "month"
    );

    const cardioButtons = cardioPanel.querySelectorAll(
        ".fatigue-period-toggle button"
    );

    cardioButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const period = button.dataset.period;

            cardioButtons.forEach((b) => {
                b.classList.toggle("active", b === button);
            });

            cardioChart.destroy();

            cardioChart = createCardioChart(
                cardioPanel.querySelector("canvas"),
                getPeriodData(state, period),
                period
            );
        });
    });

    // ==========================================
    // 3. Average Weekly Movement Count
    // ==========================================

    if (state.volumeAverages.length > 0) {
        container.appendChild(createVolumeAveragesTable(state.volumeAverages));
    }

    // ==========================================
    // 4. Weekly charts
    // ==========================================

    let weeklySets = null;
    let weeklyFatigue = null;

    if (state.weeks.length === 0) {
        container.insertAdjacentHTML(
            "beforeend",
            "<p>No weekly volume counts found.</p>"
        );
    } else {
        const weeklySetsPanel = createChartPanel("Weekly Set Count");
        const weeklyFatiguePanel = createChartPanel("Weekly Fatigue");

        container.appendChild(weeklySetsPanel);
        container.appendChild(weeklyFatiguePanel);

        const chartStart = state.weeks[0].timestamp;
        const chartEnd = state.weeks.length > 1
            ? state.weeks[state.weeks.length - 1].timestamp
            : chartStart + (7 * 24 * 60 * 60);

        const baseDatasetOptions = {
            tension: 0.2,
            pointRadius: 3
        };

        weeklySets = buildChart(
            weeklySetsPanel.querySelector("canvas"),
            chartStart,
            chartEnd,
            [
                {
                    ...baseDatasetOptions,
                    label: "Upper body",
                    data: state.weeks.map((week) => ({
                        x: week.timestamp,
                        y: week.upperSets
                    })),
                    borderColor: "#007bff",
                    backgroundColor: "#007bff"
                },
                {
                    ...baseDatasetOptions,
                    label: "Lower body",
                    data: state.weeks.map((week) => ({
                        x: week.timestamp,
                        y: week.lowerSets
                    })),
                    borderColor: "#28a745",
                    backgroundColor: "#28a745"
                },
                {
                    ...baseDatasetOptions,
                    label: "Cardio 2m",
                    data: state.weeks.map((week) => ({
                        x: week.timestamp,
                        y: week.cardioSets
                    })),
                    borderColor: "#fd7e14",
                    backgroundColor: "#fd7e14"
                }
            ],
            "Sets",
            getDateLabel
        );

        weeklyFatigue = buildChart(
            weeklyFatiguePanel.querySelector("canvas"),
            chartStart,
            chartEnd,
            [
                {
                    ...baseDatasetOptions,
                    label: "Upper body fatigue",
                    data: state.weeks.map((week) => ({
                        x: week.timestamp,
                        y: week.upperFatigue
                    })),
                    borderColor: "#6f42c1",
                    backgroundColor: "#6f42c1"
                },
                {
                    ...baseDatasetOptions,
                    label: "Lower body fatigue",
                    data: state.weeks.map((week) => ({
                        x: week.timestamp,
                        y: week.lowerFatigue
                    })),
                    borderColor: "#dc3545",
                    backgroundColor: "#dc3545"
                }
            ],
            "Fatigue units",
            getDateLabel
        );
    }

    // ==========================================
    // 5. Test panels
    // ==========================================

    const carbonDioxide = createTestPanel(
        "Carbon dioxide tolerance test",
        "carbonDioxide",
        testResults.filter((result) => result.type === "carbonDioxide"),
        getDateLabel,
        onSubmitTest
    );

    const gripStrength = createTestPanel(
        "Grip Strength test",
        "gripStrength",
        testResults.filter((result) => result.type === "gripStrength"),
        getDateLabel,
        onSubmitTest
    );

    container.appendChild(carbonDioxide.panel);
    container.appendChild(gripStrength.panel);

    return {
        periodSetChart,
        cardioChart,
        weeklySets,
        weeklyFatigue,
        carbonDioxide: carbonDioxide.chart,
        gripStrength: gripStrength.chart
    };
}
