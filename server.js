const express = require('express');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 8080;
const RESULTS_FILE = path.join(__dirname, 'results.json');

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialize results file
if (!fs.existsSync(RESULTS_FILE)) {
    fs.writeFileSync(RESULTS_FILE, JSON.stringify([]));
}

function getResults() {
    try {
        const data = fs.readFileSync(RESULTS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        return [];
    }
}

function saveResults(results) {
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
}

app.get('/results', (req, res) => {
    res.json(getResults());
});

app.post('/start-test', async (req, res) => {
    try {
        // 1. Measure Ping
        const pingStart = Date.now();
        await axios.get('https://www.google.com', { timeout: 5000 }).catch(() => {});
        const pingEnd = Date.now();
        const ping = pingEnd - pingStart;

        // 2. Measure Download Speed (approx. 5MB from Cloudflare)
        const dlBytes = 5 * 1024 * 1024; // 5 MB
        const dlStart = Date.now();
        await axios.get(`https://speed.cloudflare.com/__down?bytes=${dlBytes}`, {
            responseType: 'arraybuffer',
            timeout: 15000
        }).catch(() => {});
        const dlEnd = Date.now();
        const dlDurationSeconds = (dlEnd - dlStart) / 1000;
        const dlMbps = (dlDurationSeconds > 0) ? ((dlBytes * 8) / 1000000) / dlDurationSeconds : 0;

        // 3. Measure Upload Speed (send approx. 2MB)
        const ulBytes = 2 * 1024 * 1024;
        const payload = Buffer.alloc(ulBytes, 'a');
        const ulStart = Date.now();
        await axios.post('https://httpbin.org/post', payload, {
            headers: {
                'Content-Type': 'application/octet-stream'
            },
            timeout: 15000
        }).catch(() => {});
        const ulEnd = Date.now();
        const ulDurationSeconds = (ulEnd - ulStart) / 1000;
        const ulMbps = (ulDurationSeconds > 0) ? ((ulBytes * 8) / 1000000) / ulDurationSeconds : 0;

        // 4. Get ISP info
        let isp = 'Unknown';
        try {
            const ipData = await axios.get('http://ip-api.com/json/', { timeout: 3000 });
            if (ipData.data && ipData.data.isp) {
                isp = ipData.data.isp;
            }
        } catch (e) {
            console.error('Error fetching ISP:', e.message);
        }

        // Calculate Network Health Score (0-100)
        // Heuristic: Ping < 50 => good, DL > 50Mbps => good, UL > 10Mbps => good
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
        
        // Keep only last 10
        if (results.length > 10) {
            results.shift();
        }
        
        saveResults(results);
        res.json(testResult);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Network test failed' });
    }
});

app.get('/export-csv', (req, res) => {
    const results = getResults();
    if (results.length === 0) {
        return res.status(404).send('No results found');
    }
    
    const header = ['Timestamp', 'Ping (ms)', 'Download Speed (Mbps)', 'Upload Speed (Mbps)', 'ISP', 'Health Score'];
    const rows = results.map(r => [
        r.timestamp, r.ping, r.downloadSpeed, r.uploadSpeed, `"${r.isp || ''}"`, r.score
    ]);
    
    const csvContent = [
        header.join(','),
        ...rows.map(row => row.join(','))
    ].join('\n');
    
    res.header('Content-Type', 'text/csv');
    res.attachment('netpulse_results.csv');
    return res.send(csvContent);
});

app.post('/reset', (req, res) => {
    saveResults([]);
    res.json({ success: true });
});

app.listen(PORT, () => {
    console.log(`NetPulse server running on http://localhost:${PORT}`);
});
