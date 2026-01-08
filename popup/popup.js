// DOM Elements
const skillsInput = document.getElementById('skillsInput');
const delayInput = document.getElementById('delayInput');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressCurrent = document.getElementById('progressCurrent');
const progressTotal = document.getElementById('progressTotal');
const logSection = document.getElementById('logSection');
const logContent = document.getElementById('logContent');
const skillCount = document.getElementById('skillCount');

let isRunning = false;
let currentTabId = null;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await loadSettings();
    updateSkillCount();
    setStatus('ready', 'Ready');

    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTabId = tab.id;

    // Check if we're on a Workday page
    if (!isWorkdayUrl(tab.url)) {
        setStatus('error', 'Not on a Workday page');
        startBtn.disabled = true;
    }
});

// Event Listeners
skillsInput.addEventListener('input', () => {
    updateSkillCount();
    saveSettings();
});

delayInput.addEventListener('change', saveSettings);

startBtn.addEventListener('click', startFilling);
stopBtn.addEventListener('click', stopFilling);

// Listen for messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'progress') {
        // We're receiving progress, so we're definitely connected and running
        setStatus('running', 'Running...');
        updateProgress(message.current, message.total);
    } else if (message.type === 'log') {
        addLog(message.text, message.level);
    } else if (message.type === 'complete') {
        onComplete(message.success, message.message);
    } else if (message.type === 'stopped') {
        onStopped();
    }
});

// Functions
function isWorkdayUrl(url) {
    if (!url) return false;
    const lowerUrl = url.toLowerCase();
    return (
        lowerUrl.includes('workday.com') ||
        lowerUrl.includes('myworkday.com') ||
        lowerUrl.includes('myworkdayjobs.com') ||
        lowerUrl.includes('wd1.') ||
        lowerUrl.includes('wd3.') ||
        lowerUrl.includes('wd5.') ||
        lowerUrl.includes('/wday/')
    );
}

async function loadSettings() {
    try {
        const result = await chrome.storage.local.get(['skills', 'delay']);
        if (result.skills) {
            skillsInput.value = result.skills;
        }
        if (result.delay) {
            delayInput.value = result.delay;
        }
    } catch (e) {
        console.error('Failed to load settings:', e);
    }
}

async function saveSettings() {
    try {
        await chrome.storage.local.set({
            skills: skillsInput.value,
            delay: parseInt(delayInput.value) || 800
        });
    } catch (e) {
        console.error('Failed to save settings:', e);
    }
}

function updateSkillCount() {
    const skills = getSkillsList();
    skillCount.textContent = skills.length;
}

function getSkillsList() {
    // Split by comma or newline, trim each, filter empty
    return skillsInput.value
        .split(/[,\n]+/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
}

function setStatus(state, text) {
    statusIndicator.className = 'status-indicator ' + state;
    statusText.textContent = text;
}

function updateProgress(current, total) {
    progressCurrent.textContent = current;
    progressTotal.textContent = total;
    const percentage = total > 0 ? (current / total) * 100 : 0;
    progressFill.style.width = percentage + '%';
}

function addLog(text, level = 'info') {
    const entry = document.createElement('div');
    entry.className = 'log-entry ' + level;
    entry.textContent = text;
    logContent.appendChild(entry);
    logContent.scrollTop = logContent.scrollHeight;
}

function clearLog() {
    logContent.innerHTML = '';
}

async function startFilling() {
    const skills = getSkillsList();

    if (skills.length === 0) {
        setStatus('error', 'No skills entered');
        return;
    }

    isRunning = true;
    startBtn.disabled = true;
    stopBtn.disabled = false;
    skillsInput.disabled = true;
    delayInput.disabled = true;

    progressSection.style.display = 'block';
    logSection.style.display = 'block';
    clearLog();
    updateProgress(0, skills.length);

    setStatus('running', 'Running...');
    addLog('Starting skill entry...', 'info');

    try {
        // First, try to inject the content script in case it's not loaded
        try {
            await chrome.scripting.executeScript({
                target: { tabId: currentTabId },
                files: ['content/content.js']
            });
            addLog('Content script ready', 'info');
            // Give it a moment to initialize
            await new Promise(resolve => setTimeout(resolve, 300));
        } catch (injectError) {
            // Script might already be loaded, which is fine
            console.log('Script injection note:', injectError.message);
        }

        // Send message to content script (fire and forget - status updates come via messages)
        chrome.tabs.sendMessage(currentTabId, {
            type: 'start',
            skills: skills,
            delay: parseInt(delayInput.value) || 800
        }).catch(e => {
            // This error is often spurious - ignore it if we're already getting progress updates
            console.log('sendMessage note:', e.message);
        });

        // Status will be updated when we receive 'progress' or 'log' messages from content script

    } catch (e) {
        console.error('Failed to start:', e);
        setStatus('error', 'Failed to start');
        addLog('Error: ' + e.message, 'error');
        resetUI();
    }
}

async function stopFilling() {
    // Update UI immediately
    setStatus('ready', 'Stopping...');
    stopBtn.disabled = true;

    try {
        await chrome.tabs.sendMessage(currentTabId, { type: 'stop' });
        addLog('Stop signal sent...', 'info');
    } catch (e) {
        console.error('Failed to send stop signal:', e);
        addLog('Stop signal sent (page may have reloaded)', 'info');
    }

    // Reset UI after a short delay in case content script doesn't respond
    setTimeout(() => {
        if (isRunning) {
            onStopped();
        }
    }, 2000);
}

function onComplete(success, message) {
    isRunning = false;
    if (success) {
        setStatus('success', 'Complete!');
        addLog(message || 'All skills processed!', 'success');
    } else {
        setStatus('error', 'Error');
        addLog(message || 'An error occurred', 'error');
    }
    resetUI();
}

function onStopped() {
    isRunning = false;
    setStatus('ready', 'Stopped');
    addLog('Stopped by user', 'info');
    resetUI();
}

function resetUI() {
    startBtn.disabled = false;
    stopBtn.disabled = true;
    skillsInput.disabled = false;
    delayInput.disabled = false;
}
