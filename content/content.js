// Workday Skills Filler - Content Script
// This script runs on Workday pages and handles the skill entry automation

let isRunning = false;
let shouldStop = false;

// Track skills we've already selected (persists across runs on same page)
const selectedSkills = new Set();

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'start') {
        startSkillEntry(message.skills, message.delay);
    } else if (message.type === 'stop') {
        console.log('Stop signal received');
        shouldStop = true;
        // If not currently in a sleep, send stopped immediately
        if (!isRunning) {
            sendToPopup('stopped');
        }
        // Otherwise, the running loop will detect shouldStop and send 'stopped'
    }
    sendResponse({ received: true });
    return true;
});

// Send message to popup
function sendToPopup(type, data = {}) {
    try {
        chrome.runtime.sendMessage({ type, ...data });
    } catch (e) {
        console.log('Popup closed or not available');
    }
}

// Main skill entry function
async function startSkillEntry(skills, delay) {
    if (isRunning) {
        sendToPopup('complete', { success: false, message: 'Already running' });
        return;
    }

    isRunning = true;
    shouldStop = false;

    const total = skills.length;
    let processed = 0;
    let selected = 0;
    let skipped = 0;

    try {
        // Find the currently focused element or search for skills input
        let inputField = document.activeElement;

        // Check if the focused element is a valid input
        if (!isValidInput(inputField)) {
            // Try to find a skills input field
            inputField = findSkillsInput();

            if (!inputField) {
                sendToPopup('log', {
                    text: 'Please click on the skills input field first',
                    level: 'error'
                });
                sendToPopup('complete', {
                    success: false,
                    message: 'No skills input field found. Please click on the input field before starting.'
                });
                isRunning = false;
                return;
            }

            // Focus the found input
            inputField.focus();
            await sleep(200);
        }

        sendToPopup('log', { text: 'Found input field, starting...', level: 'info' });

        for (let i = 0; i < skills.length; i++) {
            // Check stop flag at start of each iteration
            if (shouldStop) {
                sendToPopup('stopped');
                isRunning = false;
                return;
            }

            const skill = skills[i];
            processed++;

            sendToPopup('progress', { current: processed, total });
            sendToPopup('log', { text: `Processing: ${skill}`, level: 'info' });

            // Step 1: Clear the input field (don't close dropdown, just clear text)
            await clearInput(inputField);
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }
            await sleep(200);

            // Step 2: Type the skill
            await typeText(inputField, skill);
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }
            await sleep(200);

            // Step 3: Press Enter to search/filter dropdown
            await pressEnter(inputField);
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }

            // Step 4: Wait for dropdown to show results (1.5 seconds)
            sendToPopup('log', { text: `Waiting for dropdown...`, level: 'info' });
            await sleep(1500);
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }

            // Step 5: Try to find and click the skill from dropdown
            const wasSelected = await selectFromDropdown(skill, inputField);
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }

            if (wasSelected) {
                // Skill is now checked in the multi-select dropdown
                sendToPopup('log', { text: `✓ Selected: ${skill}`, level: 'success' });
                selected++;
                // Brief wait for UI to update
                await sleep(300);
            } else {
                // Skill not found in dropdown
                sendToPopup('log', { text: `⊘ Skipped: ${skill} (not in dropdown)`, level: 'skip' });
                skipped++;
                await sleep(200);
            }

            // Apply user-configured delay between skills
            if (shouldStop) { sendToPopup('stopped'); isRunning = false; return; }
            await sleep(delay);
        }

        if (!shouldStop) {
            sendToPopup('complete', {
                success: true,
                message: `Done! Selected: ${selected}, Skipped: ${skipped}`
            });
        }

    } catch (error) {
        console.error('Skill entry error:', error);
        sendToPopup('log', { text: `Error: ${error.message}`, level: 'error' });
        sendToPopup('complete', { success: false, message: error.message });
    }

    isRunning = false;
}

// Check if element is a valid input
function isValidInput(element) {
    if (!element) return false;
    const tagName = element.tagName.toLowerCase();
    return tagName === 'input' || tagName === 'textarea' || element.isContentEditable;
}

// Find skills input field in Workday
function findSkillsInput() {
    // Common Workday selectors for skills input
    const selectors = [
        // Data-automation-id patterns
        '[data-automation-id*="skill"] input',
        '[data-automation-id*="Skill"] input',
        '[data-automation-id*="SKILL"] input',
        // Prompt readers
        '[data-automation-id="promptSearchBox"]',
        '[data-automation-id="searchBox"]',
        // Multi-select prompt inputs
        '[data-automation-id="multiselectInputContainer"] input',
        // Generic search inputs in skill sections
        '.WDFC input[type="text"]',
        '.WD3L input[type="text"]',
        // Aria labels
        '[aria-label*="skill" i] input',
        '[aria-label*="Skill"] input',
        // Placeholder-based
        'input[placeholder*="skill" i]',
        'input[placeholder*="Skill"]',
        // General Workday inputs
        '[data-automation-id="textInputBox"]',
    ];

    for (const selector of selectors) {
        try {
            const elements = document.querySelectorAll(selector);
            for (const el of elements) {
                if (isVisibleElement(el)) {
                    return el;
                }
            }
        } catch (e) {
            // Invalid selector, skip
        }
    }

    return null;
}

// Check if element is visible
function isVisibleElement(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== 'hidden' &&
        style.display !== 'none'
    );
}

// Clear input field
async function clearInput(input) {
    input.focus();

    // Select all and delete
    input.select?.();

    // Set value directly
    if (input.value !== undefined) {
        input.value = '';
    }

    // Trigger input event
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await sleep(50);
}

// Type text character by character (more natural)
async function typeText(input, text) {
    input.focus();

    // For Workday, we can set the value directly and trigger events
    // This is faster and more reliable than character-by-character
    if (input.value !== undefined) {
        input.value = text;
    } else if (input.textContent !== undefined) {
        input.textContent = text;
    }

    // Dispatch necessary events
    input.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    input.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

    // Also dispatch keyboard events for better compatibility
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
}

// Press Enter key
async function pressEnter(element) {
    const enterEvent = new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true
    });
    element.dispatchEvent(enterEvent);

    element.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true
    }));
}

// Press Escape key
async function pressEscape(element) {
    const escEvent = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
    });
    element.dispatchEvent(escEvent);

    element.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true
    }));
}

// Press Space key
async function pressSpace(element) {
    element.dispatchEvent(new KeyboardEvent('keydown', {
        key: ' ',
        code: 'Space',
        keyCode: 32,
        which: 32,
        bubbles: true,
        cancelable: true
    }));
    element.dispatchEvent(new KeyboardEvent('keypress', {
        key: ' ',
        code: 'Space',
        keyCode: 32,
        which: 32,
        bubbles: true,
        cancelable: true
    }));
    element.dispatchEvent(new KeyboardEvent('keyup', {
        key: ' ',
        code: 'Space',
        keyCode: 32,
        which: 32,
        bubbles: true
    }));
}

// Press Arrow Down key
async function pressArrowDown(element) {
    element.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        code: 'ArrowDown',
        keyCode: 40,
        which: 40,
        bubbles: true,
        cancelable: true
    }));
    element.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'ArrowDown',
        code: 'ArrowDown',
        keyCode: 40,
        which: 40,
        bubbles: true
    }));
}

// Try to select matching item from dropdown using keyboard navigation
async function selectFromDropdown(skillText, inputField) {
    // Wait for dropdown to fully render
    await sleep(500);
    if (shouldStop) return false;

    // Workday dropdown selectors - specifically target data-popper-placement dropdowns
    const dropdownSelectors = [
        // Items inside popper dropdowns (highest priority)
        '[data-popper-placement] [data-automation-id="promptOption"]',
        '[data-popper-placement] [role="option"]',
        '[data-popper-placement] [role="menuitem"]',
        '[data-popper-placement] [role="listitem"]',
        '[data-popper-placement] li',
        // General selectors
        '[data-automation-id="promptOption"]',
        '[data-automation-id="menuItem"]',
        '[data-automation-id="promptMenuItem"]',
        '[data-automation-id="selectableListItem"]',
        '[data-automation-id="searchResultItem"]',
        '[role="option"]',
        '[role="menuitem"]',
        '[role="listitem"]',
        'li[data-automation-id]',
    ];

    const skillLower = skillText.toLowerCase().trim();

    // Find all visible dropdown items
    let allItems = [];
    for (const selector of dropdownSelectors) {
        try {
            const items = document.querySelectorAll(selector);
            for (const item of items) {
                if (isVisibleElement(item)) {
                    allItems.push({
                        element: item,
                        text: (item.textContent || item.innerText || '').toLowerCase().trim()
                    });
                }
            }
        } catch (e) { }
    }

    // Remove duplicates based on element
    allItems = allItems.filter((item, index, self) =>
        index === self.findIndex(t => t.element === item.element)
    );

    if (allItems.length === 0) {
        sendToPopup('log', { text: 'No dropdown items found', level: 'info' });
        return false;
    }

    sendToPopup('log', { text: `Found ${allItems.length} dropdown items`, level: 'info' });

    // Find the index of the matching skill
    let matchIndex = -1;
    for (let i = 0; i < allItems.length; i++) {
        const itemText = allItems[i].text;
        // Prefer exact match, then startsWith, then contains
        if (itemText === skillLower) {
            matchIndex = i;
            break;
        } else if (matchIndex === -1 && itemText.startsWith(skillLower)) {
            matchIndex = i;
        } else if (matchIndex === -1 && itemText.includes(skillLower)) {
            matchIndex = i;
        }
    }

    if (matchIndex === -1) {
        // No exact match - select the first item (closest match)
        if (allItems.length > 0) {
            sendToPopup('log', { text: `No exact match for "${skillText}", selecting first option: "${allItems[0].text}"`, level: 'info' });
            matchIndex = 0;
        } else {
            sendToPopup('log', { text: `No dropdown items for "${skillText}"`, level: 'info' });
            return false;
        }
    }

    sendToPopup('log', { text: `Found match at position ${matchIndex + 1}: "${allItems[matchIndex].text}"`, level: 'info' });

    // Get the matching element and its text
    const matchingItem = allItems[matchIndex].element;
    const matchingText = allItems[matchIndex].text.toLowerCase().trim();

    // Check if we've already clicked this skill (by text, tracked across runs)
    if (selectedSkills.has(matchingText)) {
        sendToPopup('log', { text: `Already clicked before, skipping: "${allItems[matchIndex].text}"`, level: 'success' });
        return true; // Return true since skill was already selected
    }

    // Also check the DOM-based detection as fallback
    const isAlreadySelected = checkIfAlreadySelected(matchingItem);
    if (isAlreadySelected) {
        // Add to our tracked set so we don't check again
        selectedSkills.add(matchingText);
        sendToPopup('log', { text: `Already selected (detected), skipping: "${allItems[matchIndex].text}"`, level: 'success' });
        return true;
    }

    // Method: Click with PointerEvents at the element's center coordinates
    sendToPopup('log', { text: `Clicking to select...`, level: 'info' });

    // Scroll into view and get coordinates
    matchingItem.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    await sleep(100);

    const rect = matchingItem.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Focus the element first if possible
    if (matchingItem.focus) {
        matchingItem.focus();
    }
    await sleep(50);

    // Create pointer events with coordinates
    const pointerDownEvent = new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: 1
    });

    const pointerUpEvent = new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: 0
    });

    const clickEvent = new PointerEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: centerX,
        clientY: centerY,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0
    });

    // Dispatch events
    matchingItem.dispatchEvent(pointerDownEvent);
    await sleep(50);
    matchingItem.dispatchEvent(pointerUpEvent);
    await sleep(50);
    matchingItem.dispatchEvent(clickEvent);

    // Track this skill as selected so we don't click it again
    selectedSkills.add(matchingText);

    // Don't do any more clicks - they might toggle the selection off
    await sleep(500);

    return true;
}

// Check if a dropdown item is already selected/checked
function checkIfAlreadySelected(element) {
    // Log for debugging
    console.log('Checking if already selected:', element);

    // Check aria-checked attribute (on element or any parent/child)
    if (element.getAttribute('aria-checked') === 'true') {
        console.log('Found aria-checked=true');
        return true;
    }

    // Check aria-selected attribute
    if (element.getAttribute('aria-selected') === 'true') {
        console.log('Found aria-selected=true');
        return true;
    }

    // Check for checkbox inside that's already checked
    const checkbox = element.querySelector('input[type="checkbox"]');
    if (checkbox && checkbox.checked) {
        console.log('Found checked checkbox');
        return true;
    }

    // Check for any SVG inside (usually a checkmark icon)
    const svg = element.querySelector('svg');
    if (svg && isVisibleElement(svg)) {
        // If there's a visible SVG, it's likely a checkmark
        console.log('Found visible SVG (likely checkmark)');
        return true;
    }

    // Check for checkmark icon/element (common patterns)
    const checkmarkSelectors = [
        '[data-automation-id*="check"]',
        '[data-automation-id*="Check"]',
        '[data-automation-id*="selected"]',
        '[data-automation-id*="Selected"]',
        '.checkmark',
        '.checked',
        '.selected',
        'svg[data-icon="check"]',
        '[class*="check"]',
        '[class*="Check"]',
        '[class*="selected"]',
        '[class*="Selected"]',
        '[class*="tick"]',
        '[class*="Tick"]'
    ];

    for (const selector of checkmarkSelectors) {
        try {
            const checkmark = element.querySelector(selector);
            if (checkmark && isVisibleElement(checkmark)) {
                console.log('Found checkmark via selector:', selector);
                return true;
            }
        } catch (e) { }
    }

    // Check if element has a "selected" class
    const classList = element.className.toLowerCase();
    if (classList.includes('selected') || classList.includes('checked') || classList.includes('active')) {
        console.log('Found selected/checked/active class');
        return true;
    }

    // Check parent element for checked state
    const parent = element.parentElement;
    if (parent) {
        if (parent.getAttribute('aria-checked') === 'true' || parent.getAttribute('aria-selected') === 'true') {
            console.log('Found checked state on parent');
            return true;
        }
    }

    console.log('Not detected as selected');
    return false;
}

// Wait for dropdown to appear (poll instead of fixed delay)
async function waitForDropdown(maxWait = 3000) {
    const pollInterval = 200;
    let elapsed = 0;

    const dropdownSelectors = [
        '[data-popper-placement] [data-automation-id="promptOption"]',
        '[data-popper-placement] [role="option"]',
        '[data-popper-placement] [role="menuitem"]',
        '[data-popper-placement] [role="listitem"]',
        '[data-popper-placement] li',
        '[data-automation-id="promptOption"]',
        '[role="option"]',
        '[role="listitem"]'
    ];

    while (elapsed < maxWait) {
        if (shouldStop) return false;

        // Check if any dropdown items are visible
        for (const selector of dropdownSelectors) {
            try {
                const items = document.querySelectorAll(selector);
                for (const item of items) {
                    if (isVisibleElement(item)) {
                        // Found visible dropdown item
                        return true;
                    }
                }
            } catch (e) { }
        }

        await new Promise(resolve => setTimeout(resolve, pollInterval));
        elapsed += pollInterval;
    }

    return false; // Timeout
}

// Interruptible sleep helper - checks shouldStop every 100ms
async function sleep(ms) {
    const interval = 100;
    let elapsed = 0;
    while (elapsed < ms) {
        if (shouldStop) return;
        await new Promise(resolve => setTimeout(resolve, Math.min(interval, ms - elapsed)));
        elapsed += interval;
    }
}

// Log that content script is loaded
console.log('Workday Skills Filler: Content script loaded');
