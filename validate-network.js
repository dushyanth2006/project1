const fs = require('fs');
const path = require('path');

const RESULTS_FILE = path.join(__dirname, 'results.json');

function validateNetwork() {
    console.log("=== NetPulse Agentic Validation ===");
    console.log("Benchmarks used: 2024 FCC Broadband Standards");

    if (!fs.existsSync(RESULTS_FILE)) {
        console.log("No results.json found. Please run a test first.");
        return;
    }

    let results = [];
    try {
        results = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8'));
    } catch (e) {
        console.error("Failed to read results.json");
        return;
    }

    if (results.length === 0) {
        console.log("No test history found. Please run a test first.");
        return;
    }

    const latest = results[results.length - 1];
    console.log(`\nEvaluating Latest Test: ${latest.timestamp}`);
    console.log(`- Ping: ${latest.ping} ms`);
    console.log(`- Download: ${latest.downloadSpeed} Mbps`);
    console.log(`- Upload: ${latest.uploadSpeed} Mbps`);

    let classification = "Good";
    let dl = parseFloat(latest.downloadSpeed);
    let ul = parseFloat(latest.uploadSpeed);
    let ping = latest.ping;

    // Based on 2024 FCC Benchmark Update
    // Good: >= 100 DL, >= 20 UL, <= 50 ping
    // Average: 25-99 DL, 3-19 UL, 50-100 ping
    // Poor: < 25 DL, < 3 UL, > 100 ping

    if (dl < 25 || ul < 3 || ping > 100) {
        classification = "Poor";
    } else if (dl < 100 || ul < 20 || ping > 50) {
        classification = "Average";
    }

    console.log(`\nClassification: ${classification}`);

    if (classification !== "Good") {
        console.log("WARNING: Possible network instability or throttling detected.");
        console.log("Speeds do not meet the FCC 2024 broadband minimums (100 Mbps Down / 20 Mbps Up).");
    } else {
        console.log("Network health is optimal and meets modern broadband standards.");
    }
}

validateNetwork();
