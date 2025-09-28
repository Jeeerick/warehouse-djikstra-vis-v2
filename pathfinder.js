// Application state
let nodes = [], edges = [], floorPlan = null, currentMapName = null;
let currentPath = [];
let selectedItems = [];
let selectedNodes = [];
let items = [];

// DOM elements
const mapDiv = document.getElementById('map');
const edgeLayer = document.getElementById('edgeLayer');
const pathLayer = document.getElementById('pathLayer');
const mapList = document.getElementById('mapList');
const mapListSelect = document.getElementById('mapListSelect');
const distanceDisplay = document.getElementById('distanceDisplay');
const routeSteps = document.getElementById('routeSteps');
const debugInfo = document.getElementById('debugInfo');
const nodeDialog = document.getElementById('nodeDialog');
const overlay = document.getElementById('overlay');
const itemList = document.getElementById('itemList');
const nodeList = document.getElementById('nodeList');
const selectedItemsDiv = document.getElementById('selectedItems');
const selectedNodesDiv = document.getElementById('selectedNodes');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
  // Set up event listeners
  document.getElementById('refreshMaps').addEventListener('click', loadMapList);
  document.getElementById('openMap').addEventListener('click', openSelectedMap);
  document.getElementById('goToEditor').addEventListener('click', () => {
    document.location.href = 'map_editor.html';
  });
  document.getElementById('selectItems').addEventListener('click', openItemDialog);
  document.getElementById('findPath').addEventListener('click', findPath);
  document.getElementById('clearSelection').addEventListener('click', clearSelection);
  document.getElementById('debugGraph').addEventListener('click', debugGraph);
  document.getElementById('showNodes').addEventListener('change', renderMap);
  document.getElementById('showEdges').addEventListener('change', renderMap);
  document.getElementById('cancelItems').addEventListener('click', closeItemDialog);
  document.getElementById('confirmItems').addEventListener('click', confirmItemSelection);
  
  // Tab switching
  document.querySelectorAll('.tab-button').forEach(button => {
    button.addEventListener('click', function() {
      const tabName = this.getAttribute('data-tab');
      switchTab(tabName);
    });
  });
  
  // Search functionality
  document.getElementById('itemSearch').addEventListener('input', filterItemList);
  document.getElementById('nodeSearch').addEventListener('input', filterNodeList);
  
  // Initialize the application
  loadMapList();
});

function loadMapList() {
  mapList.innerHTML = '';
  mapListSelect.innerHTML = '';
  
  const maps = Object.keys(localStorage)
    .filter(key => key.startsWith('map_'))
    .map(key => {
      try {
        const m = JSON.parse(localStorage.getItem(key));
        return { key, name: m.name || key.replace('map_',''), data: m };
      } catch(e) {
        return null;
      }
    })
    .filter(m => m !== null);
  
  if (maps.length === 0) {
    const emptyOption = document.createElement('option');
    emptyOption.textContent = 'No saved maps found';
    emptyOption.disabled = true;
    mapListSelect.appendChild(emptyOption);
    
    mapList.innerHTML = '<div class="map-item">No saved maps found. Create one in the Editor.</div>';
    return;
  }
  
  maps.forEach(map => {
    const row = document.createElement('div');
    row.className = 'map-item';
    row.textContent = map.name + (map.data.realWidth && map.data.realHeight ? 
      ` (${map.data.realWidth}m×${map.data.realHeight}m)` : '');
    row.onclick = () => openFromKey(map.key);
    mapList.appendChild(row);
    
    const opt = document.createElement('option');
    opt.value = map.key;
    opt.textContent = map.name;
    mapListSelect.appendChild(opt);
  });
}

function openSelectedMap() {
  const key = mapListSelect.value;
  if (!key) return alert('Please select a map first.');
  openFromKey(key);
}

function openFromKey(key) {
  const data = JSON.parse(localStorage.getItem(key));
  if (!data) return alert('Map not found.');
  
  currentMapName = key;
  nodes = (data.nodes || []).map(n => ({ ...n }));
  edges = (data.edges || []).map(e => ({ ...e }));
  floorPlan = data.floorPlan || null;
  items = data.items || [];
  
  mapDiv.style.backgroundImage = floorPlan ? `url(${floorPlan})` : 'none';
  mapDiv.style.backgroundSize = 'contain';
  mapDiv.style.backgroundRepeat = 'no-repeat';
  mapDiv.style.backgroundPosition = 'center';
  
  currentPath = [];
  selectedItems = [];
  selectedNodes = [];
  
  renderMap();
  distanceDisplay.textContent = 'Distance: -';
  routeSteps.innerText = '';
  debugInfo.innerText = `Loaded map: ${data.name} with ${nodes.length} nodes, ${edges.length} edges, and ${items.length} items`;
}

function renderMap() {
  // Clear existing elements
  mapDiv.querySelectorAll('.node').forEach(n => n.remove());
  edgeLayer.innerHTML = '';
  pathLayer.innerHTML = '';
  
  const showEdges = document.getElementById('showEdges').checked;
  const showNodes = document.getElementById('showNodes').checked;
  
  // Draw edges
  if (showEdges) {
    edges.forEach(e => drawEdgeSvg(e, edgeLayer, false));
  }
  
  // Draw nodes
  if (showNodes) {
    nodes.forEach(n => {
      const isSelected = selectedNodes.some(sn => sn.id === n.id);
      drawNodeDom(n, false, isSelected);
    });
  }
  
  // Re-draw current path if it exists
  if (currentPath.length > 0) {
    highlightPath(currentPath);
  }
}

function drawNodeDom(n, isPathNode = false, isSelected = false) {
  const div = document.createElement('div');
  div.className = 'node';
  
  if (n.itemId) {
    div.classList.add('has-item');
  }
  
  // Determine node type for styling
  if (isPathNode) {
    if (n.id === currentPath[0]) {
      div.classList.add('start');
    } else if (n.id === currentPath[currentPath.length - 1]) {
      div.classList.add('end');
    } else if (currentPath.includes(n.id)) {
      div.classList.add('path');
    }
  }
  
  if (isSelected) {
    div.classList.add('selected');
  }
  
  div.style.left = n.x + 'px';
  div.style.top = n.y + 'px';
  div.textContent = n.label;
  div.dataset.id = n.id;
  
  // Add item indicator if node has an item
  if (n.itemId) {
    const itemIndicator = document.createElement('div');
    itemIndicator.className = 'node-item-info';
    itemIndicator.textContent = 'I';
    const item = items.find(i => i.id === n.itemId);
    itemIndicator.title = item ? `Item: ${item.name}` : 'Has item';
    div.appendChild(itemIndicator);
  }
  
  // Add click handler for direct node selection
  div.onclick = (e) => {
    e.stopPropagation();
    toggleNodeSelection(n);
  };
  
  mapDiv.appendChild(div);
}

function drawEdgeSvg(edge, layer, isPath = false) {
  const a = nodes.find(x => x.id === edge.from);
  const b = nodes.find(x => x.id === edge.to);
  if (!a || !b) return;
  
  const line = document.createElementNS('http://www.w3.org/2000/svg','line');
  line.setAttribute('x1', a.x);
  line.setAttribute('y1', a.y);
  line.setAttribute('x2', b.x);
  line.setAttribute('y2', b.y);
  line.setAttribute('class', isPath ? 'path-line' : 'edge-line');
  layer.appendChild(line);
}

function openItemDialog() {
  if (!nodes.length) {
    alert('No map loaded. Please load a map first.');
    return;
  }
  
  // Populate item list
  renderItemList();
  
  // Populate node list
  renderNodeList();
  
  // Show dialog
  nodeDialog.style.display = 'block';
  overlay.style.display = 'block';
}

function closeItemDialog() {
  nodeDialog.style.display = 'none';
  overlay.style.display = 'none';
}

function switchTab(tabName) {
  // Update tab buttons
  document.querySelectorAll('.tab-button').forEach(btn => {
    btn.classList.remove('active');
  });
  event.target.classList.add('active');
  
  // Update tab content
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.remove('active');
  });
  document.getElementById(tabName + 'Tab').classList.add('active');
}

function renderItemList() {
  itemList.innerHTML = '';
  
  if (items.length === 0) {
    itemList.innerHTML = '<div class="item-entry">No items available in this map.</div>';
    return;
  }
  
  items.forEach(item => {
    const itemEntry = document.createElement('div');
    itemEntry.className = 'item-entry';
    itemEntry.textContent = `${item.name} - ${item.description}`;
    itemEntry.dataset.id = item.id;
    
    // Check if already selected
    if (selectedItems.some(si => si.id === item.id)) {
      itemEntry.classList.add('selected');
    }
    
    itemEntry.onclick = () => toggleItemSelection(item);
    itemList.appendChild(itemEntry);
  });
  
  updateSelectedItemsDisplay();
}

function renderNodeList() {
  nodeList.innerHTML = '';
  
  nodes.forEach(node => {
    const nodeEntry = document.createElement('div');
    nodeEntry.className = 'node-item';
    
    let itemInfo = '';
    if (node.itemId) {
      const item = items.find(i => i.id === node.itemId);
      itemInfo = item ? ` (Item: ${item.name})` : ' (Has item)';
    }
    
    nodeEntry.textContent = `Node ${node.label}${itemInfo}`;
    nodeEntry.dataset.id = node.id;
    
    // Check if already selected
    if (selectedNodes.some(sn => sn.id === node.id)) {
      nodeEntry.classList.add('selected');
    }
    
    nodeEntry.onclick = () => toggleNodeInDialog(node);
    nodeList.appendChild(nodeEntry);
  });
  
  updateSelectedNodesDisplay();
}

function filterItemList() {
  const searchTerm = document.getElementById('itemSearch').value.toLowerCase();
  const itemEntries = itemList.querySelectorAll('.item-entry');
  
  itemEntries.forEach(entry => {
    const text = entry.textContent.toLowerCase();
    if (text.includes(searchTerm)) {
      entry.style.display = 'block';
    } else {
      entry.style.display = 'none';
    }
  });
}

function filterNodeList() {
  const searchTerm = document.getElementById('nodeSearch').value.toLowerCase();
  const nodeEntries = nodeList.querySelectorAll('.node-item');
  
  nodeEntries.forEach(entry => {
    const text = entry.textContent.toLowerCase();
    if (text.includes(searchTerm)) {
      entry.style.display = 'block';
    } else {
      entry.style.display = 'none';
    }
  });
}

function toggleItemSelection(item) {
  const index = selectedItems.findIndex(i => i.id === item.id);
  
  if (index === -1) {
    // Add item to selection
    selectedItems.push(item);
  } else {
    // Remove item from selection
    selectedItems.splice(index, 1);
  }
  
  // Update UI
  updateSelectedItemsDisplay();
  updateItemListHighlighting();
}

function toggleNodeInDialog(node) {
  const index = selectedNodes.findIndex(n => n.id === node.id);
  
  if (index === -1) {
    // Add node to selection
    selectedNodes.push(node);
  } else {
    // Remove node from selection
    selectedNodes.splice(index, 1);
  }
  
  // Update UI
  updateSelectedNodesDisplay();
  updateNodeListHighlighting();
}

function toggleNodeSelection(node) {
  const index = selectedNodes.findIndex(n => n.id === node.id);
  
  if (index === -1) {
    // Add node to selection
    selectedNodes.push(node);
  } else {
    // Remove node from selection
    selectedNodes.splice(index, 1);
  }
  
  // Re-render to show selection state
  renderMap();
}

function updateSelectedItemsDisplay() {
  selectedItemsDiv.innerHTML = '';
  
  if (selectedItems.length === 0) {
    selectedItemsDiv.innerHTML = '<em>No items selected</em>';
    return;
  }
  
  selectedItems.forEach((item, index) => {
    const tag = document.createElement('span');
    tag.className = 'selected-item-tag';
    
    let role = '';
    if (index === 0) role = ' (Start)';
    else if (index === selectedItems.length - 1) role = ' (End)';
    else role = ' (Checkpoint)';
    
    tag.textContent = `${item.name}${role}`;
    selectedItemsDiv.appendChild(tag);
  });
}

function updateSelectedNodesDisplay() {
  selectedNodesDiv.innerHTML = '';
  
  if (selectedNodes.length === 0) {
    selectedNodesDiv.innerHTML = '<em>No nodes selected</em>';
    return;
  }
  
  selectedNodes.forEach((node, index) => {
    const tag = document.createElement('span');
    tag.className = 'selected-item-tag';
    
    let role = '';
    if (index === 0) role = ' (Start)';
    else if (index === selectedNodes.length - 1) role = ' (End)';
    else role = ' (Checkpoint)';
    
    let itemInfo = '';
    if (node.itemId) {
      const item = items.find(i => i.id === node.itemId);
      itemInfo = item ? ` - ${item.name}` : ' - Has item';
    }
    
    tag.textContent = `Node ${node.label}${itemInfo}${role}`;
    selectedNodesDiv.appendChild(tag);
  });
}

function updateItemListHighlighting() {
  const itemEntries = itemList.querySelectorAll('.item-entry');
  itemEntries.forEach(entry => {
    const itemId = parseInt(entry.dataset.id);
    if (selectedItems.some(i => i.id === itemId)) {
      entry.classList.add('selected');
    } else {
      entry.classList.remove('selected');
    }
  });
}

function updateNodeListHighlighting() {
  const nodeEntries = nodeList.querySelectorAll('.node-item');
  nodeEntries.forEach(entry => {
    const nodeId = parseInt(entry.dataset.id);
    if (selectedNodes.some(n => n.id === nodeId)) {
      entry.classList.add('selected');
    } else {
      entry.classList.remove('selected');
    }
  });
}

function confirmItemSelection() {
  // Check which tab is active
  const itemsTabActive = document.getElementById('itemsTab').classList.contains('active');
  
  if (itemsTabActive && selectedItems.length < 2) {
    alert('Please select at least 2 items for a path.');
    return;
  }
  
  if (!itemsTabActive && selectedNodes.length < 2) {
    alert('Please select at least 2 nodes for a path.');
    return;
  }
  
  closeItemDialog();
  findPath();
}

function clearSelection() {
  selectedItems = [];
  selectedNodes = [];
  currentPath = [];
  renderMap();
  distanceDisplay.textContent = 'Distance: -';
  routeSteps.innerText = '';
  debugInfo.innerText = 'Selection cleared';
}

function debugGraph() {
  if (!nodes.length) {
    debugInfo.innerText = "No nodes loaded";
    return;
  }
  
  let debugText = `=== GRAPH DEBUG INFO ===\n`;
  debugText += `Nodes (${nodes.length}):\n`;
  nodes.forEach(n => {
    const item = n.itemId ? items.find(i => i.id === n.itemId) : null;
    const itemInfo = item ? ` - Item: ${item.name}` : '';
    debugText += `  Node ${n.label} (ID: ${n.id}) at (${n.x}, ${n.y})${itemInfo}\n`;
  });
  
  debugText += `\nItems (${items.length}):\n`;
  items.forEach(item => {
    const nodeWithItem = nodes.find(n => n.itemId === item.id);
    const locationInfo = nodeWithItem ? ` at Node ${nodeWithItem.label}` : ' (Not assigned)';
    debugText += `  ${item.name} - ${item.description}${locationInfo}\n`;
  });
  
  debugText += `\nEdges (${edges.length}):\n`;
  edges.forEach(e => {
    const fromNode = nodes.find(n => n.id === e.from);
    const toNode = nodes.find(n => n.id === e.to);
    debugText += `  Edge: ${fromNode?.label || '?'} (${e.from}) -> ${toNode?.label || '?'} (${e.to}) - Distance: ${e.distance}\n`;
  });
  
  debugInfo.innerText = debugText;
}

function buildGraph() {
  const graph = {};
  
  // Initialize all nodes in graph
  nodes.forEach(n => {
    graph[n.id] = [];
  });
  
  // Add edges to graph
  edges.forEach(e => {
    let weightMeters = e.distance;
    
    // If no distance is stored, calculate approximate distance
    if (typeof weightMeters !== 'number' || isNaN(weightMeters)) {
      const a = nodes.find(n => n.id === e.from);
      const b = nodes.find(n => n.id === e.to);
      if (a && b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        weightMeters = Math.sqrt(dx * dx + dy * dy);
      } else {
        weightMeters = 1; // fallback
      }
    }
    
    // Add bidirectional connection
    if (graph[e.from]) {
      graph[e.from].push({ node: e.to, weight: weightMeters });
    }
    if (graph[e.to]) {
      graph[e.to].push({ node: e.from, weight: weightMeters });
    }
  });
  
  return graph;
}

function dijkstra(graph, startId) {
  // Convert startId to string to match graph keys
  startId = startId.toString();
  
  const dist = {};
  const prev = {};
  const Q = new Set();
  
  // Initialize distances and priority queue
  Object.keys(graph).forEach(v => {
    dist[v] = Infinity;
    prev[v] = null;
    Q.add(v);
  });
  dist[startId] = 0;
  
  while (Q.size > 0) {
    // Find node with smallest distance in Q
    let u = null;
    let minDist = Infinity;
    Q.forEach(v => {
      if (dist[v] < minDist) {
        minDist = dist[v];
        u = v;
      }
    });
    
    if (u === null || dist[u] === Infinity) break;
    
    Q.delete(u);
    
    // Update distances for neighbors
    if (graph[u]) {
      graph[u].forEach(({ node: v, weight }) => {
        // Ensure v is treated as string for consistency
        v = v.toString();
        if (Q.has(v)) {
          const alt = dist[u] + weight;
          if (alt < dist[v]) {
            dist[v] = alt;
            prev[v] = u;
          }
        }
      });
    }
  }
  
  return { dist, prev };
}

function findPathBetweenNodes(graph, startId, endId) {
  const { dist, prev } = dijkstra(graph, startId);
  
  // Check if end node is reachable
  const endIdStr = endId.toString();
  if (dist[endIdStr] === Infinity) {
    return null; // No path found
  }

  // Reconstruct path
  const path = [];
  let current = endIdStr;
  
  while (current !== null) {
    path.unshift(parseInt(current)); // Convert back to number for consistency
    current = prev[current];
  }
  
  return path;
}

function highlightPath(path) {
  // Clear previous path
  pathLayer.innerHTML = '';
  
  // Highlight path edges
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i];
    const to = path[i + 1];
    
    // Find the edge between these nodes
    const edge = edges.find(e => 
      (e.from == from && e.to == to) || (e.from == to && e.to == from)
    );
    
    if (edge) {
      drawEdgeSvg(edge, pathLayer, true);
    } else {
      console.warn("No edge found between", from, "and", to);
    }
  }
  
  // Highlight path nodes
  const showNodes = document.getElementById('showNodes').checked;
  if (!showNodes) {
    path.forEach(id => {
      const n = nodes.find(nn => nn.id == id);
      if (n) drawNodeDom(n, true);
    });
  }
}

function findPath() {
  if (!nodes.length || !edges.length) {
    alert('No map loaded.');
    return;
  }
  
  // Check which selection method is being used
  const itemsTabActive = document.getElementById('itemsTab').classList.contains('active');
  let targetNodes = [];
  
  if (itemsTabActive) {
    // Using items selection
    if (selectedItems.length < 2) {
      alert('Please select at least 2 items using the "Select Items" button.');
      return;
    }
    
    // Find nodes for selected items
    targetNodes = selectedItems.map(item => {
      const node = nodes.find(n => n.itemId === item.id);
      if (!node) {
        alert(`Item "${item.name}" is not assigned to any node.`);
        return null;
      }
      return node;
    }).filter(node => node !== null);
    
    if (targetNodes.length < 2) {
      alert('Not enough items are assigned to nodes.');
      return;
    }
  } else {
    // Using nodes selection
    if (selectedNodes.length < 2) {
      alert('Please select at least 2 nodes using the "Select Items" button.');
      return;
    }
    targetNodes = selectedNodes;
  }

  debugInfo.innerText = `Finding path from ${itemsTabActive ? 'item' : 'node'} ${targetNodes[0].label} to ${itemsTabActive ? 'item' : 'node'} ${targetNodes[targetNodes.length - 1].label} with ${targetNodes.length - 2} ${itemsTabActive ? 'items' : 'nodes'} in between`;

  // Build graph
  const graph = buildGraph();
  
  // Find path through all target nodes in order
  let fullPath = [];
  let totalDistance = 0;
  
  for (let i = 0; i < targetNodes.length - 1; i++) {
    const startNode = targetNodes[i];
    const endNode = targetNodes[i + 1];
    
    const segmentPath = findPathBetweenNodes(graph, startNode.id, endNode.id);
    
    if (!segmentPath) {
      debugInfo.innerText += `\n❌ No path found between ${itemsTabActive ? 'item' : 'node'} ${startNode.label} and ${itemsTabActive ? 'item' : 'node'} ${endNode.label}!`;
      return alert(`No path found between ${itemsTabActive ? 'item' : 'node'} ${startNode.label} and ${itemsTabActive ? 'item' : 'node'} ${endNode.label}.`);
    }
    
    // Add segment to full path (avoid duplicating nodes at segment boundaries)
    if (i > 0) {
      fullPath = fullPath.concat(segmentPath.slice(1));
    } else {
      fullPath = segmentPath;
    }
    
    // Calculate segment distance
    let segmentDistance = 0;
    for (let j = 0; j < segmentPath.length - 1; j++) {
      const from = segmentPath[j];
      const to = segmentPath[j + 1];
      
      const edge = edges.find(e => 
        (e.from == from && e.to == to) || (e.from == to && e.to == from)
      );
      
      if (edge) {
        segmentDistance += edge.distance || 0;
      }
    }
    
    totalDistance += segmentDistance;
  }
  
  currentPath = fullPath;
  
  // Display results
  distanceDisplay.textContent = `Distance: ${totalDistance.toFixed(2)} meters`;
  
  const labels = fullPath.map(id => {
    const node = nodes.find(n => n.id == id);
    const item = node && node.itemId ? items.find(i => i.id === node.itemId) : null;
    const itemInfo = item ? ` (${item.name})` : '';
    return `${node ? node.label : '?'}${itemInfo}`;
  });
  routeSteps.textContent = `Route: ${labels.join(' → ')}`;
  
  debugInfo.innerText += `\n✅ Path found! Distance: ${totalDistance.toFixed(2)}m, Path: ${labels.join(' → ')}`;
  
  // Visualize the path
  highlightPath(fullPath);
}