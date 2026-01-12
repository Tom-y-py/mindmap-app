const fs = require('fs');
const path = require('path');
const DATA_PATH = path.join(__dirname, 'data.json');

// --- State ---
let mindMapData = [];
let panState = {
    isPanning: false,
    startX: 0, startY: 0,
    translateX: window.innerWidth / 2 - 100, // Start centered-ish
    translateY: window.innerHeight / 2 - 50
};

// --- Data Management ---
function loadData() {
    if (fs.existsSync(DATA_PATH)) {
        try { mindMapData = JSON.parse(fs.readFileSync(DATA_PATH)); } catch(e) { mindMapData = []; }
    } else {
         // Start with a default node if empty
        mindMapData = [{ id: generateId(), text: 'Central Topic', children: [] }];
        saveData();
    }
    updateView();
}

function saveData() {
    fs.writeFileSync(DATA_PATH, JSON.stringify(mindMapData, null, 2));
}

const generateId = () => '_' + Math.random().toString(36).substr(2, 9);

// --- Panning Logic ---
const viewport = document.getElementById('viewport');
const panContainer = document.getElementById('pan-container');

function applyPan() {
    panContainer.style.transform = `translate(${panState.translateX}px, ${panState.translateY}px)`;
}

viewport.addEventListener('mousedown', (e) => {
    // Only pan if clicking background, not a node or button
    if (e.target === viewport || e.target === panContainer || e.target.id === 'nodes-layer') {
        panState.isPanning = true;
        panState.startX = e.clientX - panState.translateX;
        panState.startY = e.clientY - panState.translateY;
    }
});

document.addEventListener('mousemove', (e) => {
    if (!panState.isPanning) return;
    panState.translateX = e.clientX - panState.startX;
    panState.translateY = e.clientY - panState.startY;
    applyPan();
});

document.addEventListener('mouseup', () => { panState.isPanning = false; });


// --- Rendering HTML Nodes ---
// Main function to refresh everything
function updateView() {
    renderHtmlNodes();
    // Wait for DOM layout to settle before drawing lines
    setTimeout(drawConnections, 0);
}

function renderHtmlNodes() {
    const container = document.getElementById('nodes-layer');
    container.innerHTML = '';
    mindMapData.forEach(rootNode => {
        container.appendChild(createNodeDom(rootNode, mindMapData));
    });
    applyPan();
}

function createNodeDom(node, parentArray) {
    const wrapper = document.createElement('div');
    wrapper.className = 'node-wrapper';

    const item = document.createElement('div');
    item.className = 'node-item';
    item.id = node.id; // Crucial for finding coordinates later

    const input = document.createElement('input');
    input.value = node.text;
    input.oninput = (e) => { node.text = e.target.value; saveData(); };

    const btnContainer = document.createElement('div');
    btnContainer.className = 'node-btns';

    const addBtn = document.createElement('button');
    addBtn.className = 'icon-btn add-btn';
    addBtn.innerHTML = '＋';
    addBtn.onclick = (e) => {
        e.stopPropagation(); // Prevents starting a pan
        if (!node.children) node.children = [];
        node.children.push({ id: generateId(), text: '', children: [] });
        saveData();
        updateView();
    };

    const delBtn = document.createElement('button');
    delBtn.className = 'icon-btn del-btn';
    delBtn.innerHTML = '✕';
    delBtn.onclick = (e) => {
        e.stopPropagation();
        const idx = parentArray.indexOf(node);
        parentArray.splice(idx, 1);
        saveData();
        updateView();
    };

    btnContainer.appendChild(addBtn);
    btnContainer.appendChild(delBtn);
    item.appendChild(input);
    item.appendChild(btnContainer);
    wrapper.appendChild(item);

    if (node.children && node.children.length > 0) {
        const childrenContainer = document.createElement('div');
        childrenContainer.className = 'children-container';
        node.children.forEach(child => {
            childrenContainer.appendChild(createNodeDom(child, node.children));
        });
        wrapper.appendChild(childrenContainer);
    }
    return wrapper;
}

// --- SVG Line Drawing Logic ---
function drawConnections() {
    const svg = document.getElementById('connections-layer');
    svg.innerHTML = ''; // Clear old lines

    const containerRect = document.getElementById('nodes-layer').getBoundingClientRect();

    // Recursive function to find connections
    function findConnections(nodes) {
        nodes.forEach(node => {
            if (node.children && node.children.length > 0) {
                const parentEl = document.getElementById(node.id);
                if (!parentEl) return;
                const parentRect = parentEl.getBoundingClientRect();

                // Calculate start point (Right center of parent) relative to container
                const startX = parentRect.right - containerRect.left;
                const startY = parentRect.top + parentRect.height / 2 - containerRect.top;

                node.children.forEach(child => {
                    const childEl = document.getElementById(child.id);
                    if (!childEl) return;
                    const childRect = childEl.getBoundingClientRect();

                    // Calculate end point (Left center of child) relative to container
                    const endX = childRect.left - containerRect.left;
                    const endY = childRect.top + childRect.height / 2 - containerRect.top;

                    drawBezierPath(svg, startX, startY, endX, endY);
                });
                // Continue recursion
                findConnections(node.children);
            }
        });
    }

    findConnections(mindMapData);
    // Need to create a huge SVG area so lines don't get clipped
    svg.setAttribute('width', containerRect.width + 100);
    svg.setAttribute('height', containerRect.height + 100);
}

function drawBezierPath(svg, x1, y1, x2, y2) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    
    // Calculate control points for a smooth cubic bezier curve
    // We want the line to start horizontally and end horizontally
    const cpOffset = Math.abs(x2 - x1) / 2;
    const cp1x = x1 + cpOffset;
    const cp1y = y1;
    const cp2x = x2 - cpOffset;
    const cp2y = y2;

    // SVG Path command: Move to (M), then Cubic Bezier (C) to destination
    const d = `M ${x1},${y1} C ${cp1x},${cp1y} ${cp2x},${cp2y} ${x2},${y2}`;
    
    path.setAttribute('d', d);
    path.setAttribute('class', 'connection-line');
    svg.appendChild(path);
}


// Initialize
document.getElementById('add-root-btn').onclick = () => {
    mindMapData.push({ id: generateId(), text: 'New Topic', children: [] });
    saveData();
    updateView();
};

// Handle window resize to redraw lines correctly
window.addEventListener('resize', drawConnections);

loadData();