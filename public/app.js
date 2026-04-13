let chartSpeed, chartPing;
let autoTestInterval = null;

const colors = {
    green: '#4ade80',
    yellow: '#facc15',
    red: '#f87171',
    slate: '#64748b',
    cyan: '#06b6d4',
    purple: '#a855f7'
};

document.addEventListener('DOMContentLoaded', () => {
    if (typeof initShapeGrid === 'function') {
        initShapeGrid('shapegrid-canvas', {
            direction: 'diagonal',
            speed: 0.5,
            borderColor: '#271E37',
            squareSize: 40,
            hoverFillColor: '#222222',
            shape: 'square',
            hoverTrailAmount: 0
        });
    }

    initCharts();
    fetchResults();

    document.getElementById('btn-start').addEventListener('click', startTest);
    document.getElementById('btn-reset').addEventListener('click', resetDashboard);
    document.getElementById('btn-export').addEventListener('click', exportCSV);
    
    document.getElementById('btn-auto').addEventListener('click', (e) => {
        if (autoTestInterval) {
            clearInterval(autoTestInterval);
            autoTestInterval = null;
            e.target.innerText = 'Auto: OFF';
            e.target.classList.remove('bg-cyan-600', 'text-white');
            e.target.classList.add('bg-slate-700', 'text-slate-100');
        } else {
            // 5 minutes
            autoTestInterval = setInterval(startTest, 5 * 60 * 1000);
            e.target.innerText = 'Auto: ON (5m)';
            e.target.classList.remove('bg-slate-700', 'text-slate-100');
            e.target.classList.add('bg-cyan-600', 'text-white');
            startTest();
        }
    });
});

function initCharts() {
    const ctxSpeed = document.getElementById('chart-speed').getContext('2d');
    chartSpeed = new Chart(ctxSpeed, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [
                { label: 'Download (Mbps)', data: [], backgroundColor: colors.cyan, borderRadius: 4 },
                { label: 'Upload (Mbps)', data: [], backgroundColor: colors.purple, borderRadius: 4 }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            color: colors.slate,
            scales: {
                y: { grid: { color: '#334155' }, ticks: { color: colors.slate } },
                x: { grid: { display: false }, ticks: { display: false } }
            },
            plugins: { legend: { labels: { color: colors.slate } } }
        }
    });

    const ctxPing = document.getElementById('chart-ping').getContext('2d');
    chartPing = new Chart(ctxPing, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{ label: 'Ping (ms)', data: [], borderColor: colors.yellow, backgroundColor: 'rgba(250, 204, 21, 0.2)', fill: true, tension: 0.4 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            color: colors.slate,
            scales: {
                y: { grid: { color: '#334155' }, ticks: { color: colors.slate } },
                x: { grid: { display: false }, ticks: { display: false } }
            },
            plugins: { legend: { labels: { color: colors.slate } } }
        }
    });
}

const STORAGE_KEY = 'netpulse_results';

function getResults() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (e) {
        return [];
    }
}

function saveResults(results) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(results));
}

async function fetchResults() {
    const data = getResults();
    updateDashboard(data);
}

async function startTest() {
    const btn = document.getElementById('btn-start');
    const originalText = btn.innerText;
    btn.innerText = 'TESTING...';
    btn.disabled = true;
    btn.classList.add('opacity-50', 'animate-pulse');

    try {
        // 1. ISP Focus
        let isp = 'Unknown';
        try {
            const ipData = await fetch('https://ipapi.co/json/');
            const ipJson = await ipData.json();
            if (ipJson.org) isp = ipJson.org;
        } catch(e) { console.error('ISP Check failed', e); }

        // 2. Ping Test (via image load)
        const pingStart = Date.now();
        await new Promise(r => {
            const img = new Image();
            img.onload = r;
            img.onerror = r;
            img.src = `https://www.google.com/favicon.ico?${Date.now()}`;
        });
        const pingEnd = Date.now();
        const ping = pingEnd - pingStart;

        // 3. Download Test
        const dlStart = Date.now();
        const dlBytes = 5 * 1024 * 1024; // 5MB approx
        await fetch(`https://speed.cloudflare.com/__down?bytes=${dlBytes}`, { cache: 'no-store' }).catch(() => {});
        const dlEnd = Date.now();
        const dlDuration = (dlEnd - dlStart) / 1000;
        const dlMbps = dlDuration > 0 ? ((dlBytes * 8) / 1000000) / dlDuration : 0;

        // 4. Upload Test
        const ulStart = Date.now();
        const ulBytes = 2 * 1024 * 1024; // 2MB
        const payload = 'A'.repeat(ulBytes);
        await fetch('https://httpbin.org/post', {
            method: 'POST',
            body: payload
        }).catch(() => {});
        const ulEnd = Date.now();
        const ulDuration = (ulEnd - ulStart) / 1000;
        const ulMbps = ulDuration > 0 ? ((ulBytes * 8) / 1000000) / ulDuration : 0;
        
        // Calculate Score
        let score = 100;
        if (ping > 100) score -= 20;
        else if (ping > 50) score -= 10;
        if (dlMbps < 10) score -= 30;
        else if (dlMbps < 50) score -= 15;
        if (ulMbps < 5) score -= 20;
        else if (ulMbps < 10) score -= 10;
        score = Math.max(0, score);
        
        const testResult = {
            timestamp: new Date().toISOString(),
            ping,
            downloadSpeed: dlMbps.toFixed(2),
            uploadSpeed: ulMbps.toFixed(2),
            isp,
            score
        };

        const results = getResults();
        results.push(testResult);
        if (results.length > 10) results.shift();
        saveResults(results);
        
        await fetchResults();

    } catch (e) {
        alert('Test failed');
        console.error(e);
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
        btn.classList.remove('opacity-50', 'animate-pulse');
    }
}

function updateDashboard(results) {
    if (!results || results.length === 0) return;

    const latest = results[results.length - 1];

    document.getElementById('isp-info').innerText = `ISP: ${latest.isp || 'Unknown'}`;
    
    const hsEl = document.getElementById('health-score');
    hsEl.innerText = latest.score;
    hsEl.className = `text-4xl font-bold ${latest.score >= 80 ? 'text-green-400' : latest.score >= 50 ? 'text-yellow-400' : 'text-red-400'}`;

    updateGauge('ping', latest.ping, 0, 200, true);
    updateGauge('dl', parseFloat(latest.downloadSpeed), 0, 100, false);
    updateGauge('ul', parseFloat(latest.uploadSpeed), 0, 50, false);

    updateCharts(results);
}

function updateGauge(type, value, min, max, lowerIsBetter) {
    document.getElementById(`val-${type}`).innerText = value;
    
    let percent = (value / max) * 100;
    percent = Math.max(0, Math.min(100, percent));
    
    let colorClass, statusText;
    
    if (lowerIsBetter) {
        if (percent < 25) { colorClass = colors.green; statusText = 'GOOD'; }
        else if (percent < 50) { colorClass = colors.yellow; statusText = 'AVERAGE'; }
        else { colorClass = colors.red; statusText = 'POOR'; }
    } else {
        if (percent > 75) { colorClass = colors.green; statusText = 'GOOD'; }
        else if (percent > 30) { colorClass = colors.yellow; statusText = 'AVERAGE'; }
        else { colorClass = colors.red; statusText = 'POOR'; }
    }

    const bar = document.getElementById(`bar-${type}`);
    bar.style.width = `${percent}%`;
    bar.style.backgroundColor = colorClass;

    const statusEl = document.getElementById(`status-${type}`);
    statusEl.innerText = statusText;
    statusEl.style.color = colorClass;
}

async function resetDashboard() {
    if (!confirm("Are you sure you want to clear all test history?")) return;
    
    try {
        saveResults([]);
        
        // Reset UI manually
        document.getElementById('isp-info').innerText = 'ISP: Unknown';
        const hsEl = document.getElementById('health-score');
        hsEl.innerText = '--';
        hsEl.className = 'text-4xl font-bold text-slate-500';

        ['ping', 'dl', 'ul'].forEach(type => {
            document.getElementById(`val-${type}`).innerText = '--';
            const bar = document.getElementById(`bar-${type}`);
            bar.style.width = '0%';
            bar.style.backgroundColor = colors.slate;
            const statusEl = document.getElementById(`status-${type}`);
            statusEl.innerText = '--';
            statusEl.style.color = colors.slate;
        });

        updateCharts([]);
    } catch (e) {
        console.error("Failed to reset history:", e);
    }
}

function updateCharts(results) {
    const labels = results.map(r => new Date(r.timestamp).toLocaleTimeString());
    const downData = results.map(r => parseFloat(r.downloadSpeed));
    const upData = results.map(r => parseFloat(r.uploadSpeed));
    const pingData = results.map(r => r.ping);

    chartSpeed.data.labels = labels;
    chartSpeed.data.datasets[0].data = downData;
    chartSpeed.data.datasets[1].data = upData;
    chartSpeed.update();

    chartPing.data.labels = labels;
    chartPing.data.datasets[0].data = pingData;
    chartPing.update();
}

function exportCSV(e) {
    if (e) e.preventDefault();
    const results = getResults();
    if (results.length === 0) {
        alert('No results to export');
        return;
    }
    const header = ['Timestamp', 'Ping (ms)', 'Download Speed (Mbps)', 'Upload Speed (Mbps)', 'ISP', 'Health Score'];
    const rows = results.map(r => [
        r.timestamp, r.ping, r.downloadSpeed, r.uploadSpeed, `"${r.isp || ''}"`, r.score
    ]);
    const csvContent = [header.join(','), ...rows.map(row => row.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netpulse_results.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
