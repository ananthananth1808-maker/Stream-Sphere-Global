const https = require('https');
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '../Netflix/.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const apiKeyMatch = envContent.match(/VITE_GOOGLE_GENAI_API_KEY=(.*)/);
const apiKey = apiKeyMatch ? apiKeyMatch[1].trim() : null;

if (!apiKey) {
    fs.writeFileSync('models_log.txt', "API Key not found");
    process.exit(1);
}

const options = {
    hostname: 'generativelanguage.googleapis.com',
    path: `/v1beta/models?key=${apiKey}`,
    method: 'GET'
};

const req = https.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
        try {
            const json = JSON.parse(data);
            if (json.models) {
                const modelNames = json.models.map(m => m.name).join('\n');
                fs.writeFileSync('models_log.txt', modelNames);
            } else {
                fs.writeFileSync('models_log.txt', "No models field:\n" + data);
            }
        } catch (e) {
            fs.writeFileSync('models_log.txt', "Parse error:\n" + data);
        }
    });
});

req.on('error', (e) => {
    fs.writeFileSync('models_log.txt', "Error: " + e.message);
});

req.end();
