// Application state
let nodes = [], edges = [];
let floorPlan = null;
let realWidth = 0, realHeight = 0;
let scaleX = 1, scaleY = 1;
let editMode = false;
let selectedNode = null;
let items = [];
let nodeToDelete = null;

// DOM elements
const mapDiv = document.getElementById("map");
const edgeLayer = document.getElementById("edgeLayer");
const uploadInput = document.getElementById("upload");
const mapNameInput = document.getElementById("mapName");
const realWidthInput = document.getElementById("realWidth");
const realHeightInput = document.getElementById("realHeight");
const toggleEditModeBtn = document.getElementById("toggleEditMode");
const manageItemsBtn = document.getElementById("manageItems");
const deleteNodeBtn = document.getElementById("deleteNodeBtn");
const saveMapBtn = document.getElementById("saveMap");
const exportMapBtn = document.getElementById("exportMap");
const importFileInput = document.getElementById("importFile");
const goToPathfinderBtn = document.getElementById("goToPathfinder");
const mapList = document.getElementById("mapList");
const itemDialog = document.getElementById("itemDialog");
const overlay = document.getElementById("overlay");
const itemList = document.getElementById("itemList");
const newItemNameInput = document.getElementById("newItemName");
const newItemDescriptionInput = document.getElementById("newItemDescription");
const addItemBtn = document.getElementById("addItemBtn");
const closeItemsBtn = document.getElementById("closeItemsBtn");
const deleteConfirmDialog = document.getElementById("deleteConfirmDialog");
const deleteConfirmMessage = document.getElementById("deleteConfirmMessage");
const cancelDeleteBtn = document.getElementById("cancelDelete");
const confirmDeleteBtn = document.getElementById("confirmDelete");

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
  // Set up event listeners
  uploadInput.addEventListener("change", handleFloorPlanUpload);
  realWidthInput.addEventListener("change", updateScale);
  realHeightInput.addEventListener("change", updateScale);
  realWidthInput.addEventListener("keydown", e => { if (e.key === "Enter") updateScale(); });
  realHeightInput.addEventListener("keydown", e => { if (e.key === "Enter") updateScale(); });
  mapDiv.addEventListener("click", handleMapClick);
  toggleEditModeBtn.addEventListener("click", toggleEditMode);
  manageItemsBtn.addEventListener("click", showItemDialog);
  deleteNodeBtn.addEventListener("click", deleteSelectedNode);
  saveMapBtn.addEventListener("click", saveMap);
  exportMapBtn.addEventListener("click", exportMap);
  importFileInput.addEventListener("change", importMapFile);
  goToPathfinderBtn.addEventListener("click", () => {
    document.location.href = 'pathfinder.html';
  });
  addItemBtn.addEventListener("click", addNewItem);
  closeItemsBtn.addEventListener("click", closeItemDialog);
  cancelDeleteBtn.addEventListener("click", cancelDelete);
  confirmDeleteBtn.addEventListener("click", confirmDelete);
  
  // Initialize the application
  loadMapList();
});

function handleFloorPlanUpload(e) {
  const reader = new FileReader();
  reader.onload = ev => {
    floorPlan = ev.target.result;
    mapDiv.style.backgroundImage = `url(${floorPlan})`;
  };
  reader.readAsDataURL(e.target.files[0]);
}

function updateScale() {
  realWidth = parseFloat(realWidthInput.value) || 0;
  realHeight = parseFloat(realHeightInput.value) || 0;

  if (realWidth > 0 && realHeight > 0) {
    scaleX = realWidth / mapDiv.offsetWidth;
    scaleY = realHeight / mapDiv.offsetHeight;
    console.log("Scale updated:", scaleX, scaleY, "(meters per pixel)");
  }
}

function handleMapClick(e) {
  if (!editMode || !floorPlan) return;
  if (e.target.classList.contains("node")) {
    handleNodeClick(e.target.dataset.id);
    return;
  }
  
  // Add node
  const rect = mapDiv.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const node = {
    id: Date.now(), 
    x, 
    y, 
    label: nodes.length + 1, 
    itemId: null
  };
  nodes.push(node);
  drawNode(node);
  updateDeleteButtonState();
}

function handleNodeClick(id) {
  const node = nodes.find(n => n.id == id);
  if (!selectedNode) {
    // Select node for deletion or edge creation
    selectNode(node);
  } else if (selectedNode.id !== node.id) {
    // Create edge between selected node and clicked node
    createEdge(selectedNode, node);
    deselectNode();
  } else {
    // Clicking the same node again deselects it
    deselectNode();
  }
}

function selectNode(node) {
  selectedNode = node;
  // Highlight selected node
  const nodeElement = document.querySelector(`.node[data-id="${node.id}"]`);
  if (nodeElement) {
    nodeElement.classList.add('selected');
  }
  updateDeleteButtonState();
}

function deselectNode() {
  if (selectedNode) {
    const nodeElement = document.querySelector(`.node[data-id="${selectedNode.id}"]`);
    if (nodeElement) {
      nodeElement.classList.remove('selected');
    }
    selectedNode = null;
  }
  updateDeleteButtonState();
}

function createEdge(fromNode, toNode) {
  // Compute distance using scaling
  const dx = (fromNode.x - toNode.x) * scaleX;
  const dy = (fromNode.y - toNode.y) * scaleY;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const realDist = prompt("Distance (meters):", dist.toFixed(2));
  
  if (realDist !== null) {
    edges.push({
      from: fromNode.id, 
      to: toNode.id, 
      distance: parseFloat(realDist)
    });
    drawEdge({from: fromNode.id, to: toNode.id});
  }
}

function drawNode(node) {
  const div = document.createElement("div");
  div.className = "node";
  
  if (node.itemId) {
    div.classList.add("has-item");
  }
  
  if (selectedNode && selectedNode.id === node.id) {
    div.classList.add("selected");
  }
  
  div.style.left = node.x + "px";
  div.style.top = node.y + "px";
  div.innerText = node.label;
  div.dataset.id = node.id;

  // Add item indicator if node has an item
  if (node.itemId) {
    const itemIndicator = document.createElement("div");
    itemIndicator.className = "node-item-info";
    itemIndicator.textContent = "I";
    itemIndicator.title = "This node has an assigned item";
    div.appendChild(itemIndicator);
  }

  div.onclick = e => { 
    if (editMode) handleNodeClick(node.id); 
    e.stopPropagation(); 
  };
  
  div.oncontextmenu = e => {
    e.preventDefault();
    if (editMode) {
      assignItemToNode(node.id);
    }
  };
  
  mapDiv.appendChild(div);
}

function updateDeleteButtonState() {
  deleteNodeBtn.disabled = !selectedNode;
}

function deleteSelectedNode() {
  if (!selectedNode) {
    alert("Please select a node first by clicking on it.");
    return;
  }
  
  nodeToDelete = selectedNode;
  const item = nodeToDelete.itemId ? items.find(i => i.id === nodeToDelete.itemId) : null;
  const itemInfo = item ? ` (has item: ${item.name})` : '';
  
  deleteConfirmMessage.textContent = 
    `Are you sure you want to delete Node ${nodeToDelete.label}${itemInfo}? This will also remove all connected edges.`;
  
  deleteConfirmDialog.style.display = 'block';
  overlay.style.display = 'block';
}

function confirmDelete() {
  if (!nodeToDelete) return;
  
  const nodeId = nodeToDelete.id;
  
  // Remove node from nodes array
  nodes = nodes.filter(n => n.id !== nodeId);
  
  // Remove all edges connected to this node
  edges = edges.filter(edge => edge.from !== nodeId && edge.to !== nodeId);
  
  // Clear selection
  deselectNode();
  nodeToDelete = null;
  
  // Re-render map
  renderMap();
  
  // Close confirmation dialog
  deleteConfirmDialog.style.display = 'none';
  overlay.style.display = 'none';
  
  alert("Node deleted successfully");
}

function cancelDelete() {
  nodeToDelete = null;
  deleteConfirmDialog.style.display = 'none';
  overlay.style.display = 'none';
}

function assignItemToNode(nodeId) {
  if (items.length === 0) {
    alert("No items available. Please add items first using 'Manage Items'.");
    return;
  }
  
  const node = nodes.find(n => n.id == nodeId);
  if (!node) return;
  
  let itemList = "Available items:\n\n";
  items.forEach((item, index) => {
    itemList += `${index + 1}. ${item.name} - ${item.description}\n`;
  });
  
  itemList += `\nEnter item number to assign (or 0 to remove current item):`;
  
  const choice = prompt(itemList, node.itemId ? items.findIndex(item => item.id === node.itemId) + 1 : 0);
  if (choice === null) return;
  
  const itemIndex = parseInt(choice) - 1;
  
  if (choice === "0") {
    // Remove item from node
    node.itemId = null;
    alert(`Item removed from node ${node.label}`);
  } else if (itemIndex >= 0 && itemIndex < items.length) {
    // Assign item to node
    const selectedItem = items[itemIndex];
    node.itemId = selectedItem.id;
    alert(`Item "${selectedItem.name}" assigned to node ${node.label}`);
  } else {
    alert("Invalid selection");
    return;
  }
  
  renderMap();
}

function drawEdge(edge) {
  const nodeA = nodes.find(n => n.id === edge.from);
  const nodeB = nodes.find(n => n.id === edge.to);
  
  if (!nodeA || !nodeB) return;
  
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", nodeA.x);
  line.setAttribute("y1", nodeA.y);
  line.setAttribute("x2", nodeB.x);
  line.setAttribute("y2", nodeB.y);
  edgeLayer.appendChild(line);
}

function toggleEditMode() {
  editMode = !editMode;
  
  if (!editMode) {
    deselectNode();
  }
  
  toggleEditModeBtn.textContent = `✏️ Edit Mode: ${editMode ? 'ON' : 'OFF'}`;
  toggleEditModeBtn.classList.toggle('btn-primary', editMode);
  toggleEditModeBtn.classList.toggle('btn-secondary', !editMode);
  
  alert("Edit mode " + (editMode ? "ON" : "OFF"));
}

function showItemDialog() {
  itemDialog.style.display = 'block';
  overlay.style.display = 'block';
  renderItemList();
}

function closeItemDialog() {
  itemDialog.style.display = 'none';
  overlay.style.display = 'none';
}

function renderItemList() {
  itemList.innerHTML = '';
  
  if (items.length === 0) {
    itemList.innerHTML = '<div class="item-entry"><div class="item-info">No items added yet.</div></div>';
    return;
  }
  
  items.forEach((item, index) => {
    const itemEntry = document.createElement('div');
    itemEntry.className = 'item-entry';
    
    const itemInfo = document.createElement('div');
    itemInfo.className = 'item-info';
    itemInfo.innerHTML = `
      <strong>${item.name}</strong>
      <small>${item.description}</small>
    `;
    
    const itemActions = document.createElement('div');
    itemActions.className = 'item-actions';
    
    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.onclick = () => editItem(index);
    
    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = 'Delete';
    deleteBtn.onclick = () => deleteItem(index);
    
    itemActions.appendChild(editBtn);
    itemActions.appendChild(deleteBtn);
    
    itemEntry.appendChild(itemInfo);
    itemEntry.appendChild(itemActions);
    itemList.appendChild(itemEntry);
  });
}

function addNewItem() {
  const name = newItemNameInput.value.trim();
  const description = newItemDescriptionInput.value.trim();
  
  if (!name) {
    alert('Item name is required');
    return;
  }
  
  const newItem = {
    id: Date.now(),
    name: name,
    description: description
  };
  
  items.push(newItem);
  
  // Clear form
  newItemNameInput.value = '';
  newItemDescriptionInput.value = '';
  
  renderItemList();
}

function editItem(index) {
  const item = items[index];
  const newName = prompt('Edit item name:', item.name);
  if (newName === null) return;
  
  const newDescription = prompt('Edit item description:', item.description);
  if (newDescription === null) return;
  
  items[index] = {
    ...item,
    name: newName.trim(),
    description: newDescription.trim()
  };
  
  renderItemList();
}

function deleteItem(index) {
  if (!confirm('Are you sure you want to delete this item?')) return;
  
  const itemId = items[index].id;
  
  // Remove this item from any nodes that have it assigned
  nodes.forEach(node => {
    if (node.itemId === itemId) {
      node.itemId = null;
    }
  });
  
  items.splice(index, 1);
  renderItemList();
  renderMap();
}

function saveMap() {
  const name = mapNameInput.value || "Untitled";
  updateScale();
  
  const mapData = { 
    name, 
    nodes, 
    edges, 
    floorPlan, 
    realWidth, 
    realHeight,
    items
  };
  
  localStorage.setItem("map_" + name, JSON.stringify(mapData));
  loadMapList();
  alert("✅ Map saved: " + name);
}

function loadMap(name) {
  const mapData = JSON.parse(localStorage.getItem("map_" + name));
  nodes = mapData.nodes || [];
  edges = mapData.edges || [];
  floorPlan = mapData.floorPlan;
  realWidth = parseFloat(mapData.realWidth) || 0;
  realHeight = parseFloat(mapData.realHeight) || 0;
  items = mapData.items || [];
  
  // Update form fields
  mapNameInput.value = mapData.name;
  realWidthInput.value = realWidth;
  realHeightInput.value = realHeight;
  
  deselectNode();
  renderMap();
  updateScale();
}

function renderMap() {
  mapDiv.style.backgroundImage = floorPlan ? `url(${floorPlan})` : 'none';
  mapDiv.querySelectorAll(".node").forEach(n => n.remove());
  edgeLayer.innerHTML = "";
  nodes.forEach(drawNode);
  edges.forEach(drawEdge);
  updateDeleteButtonState();
}

function deleteMap(name) {
  if (confirm(`Are you sure you want to delete the map "${name}"?`)) {
    localStorage.removeItem("map_" + name);
    loadMapList();
  }
}

function exportMap() {
  const name = mapNameInput.value || "map";
  const mapData = localStorage.getItem("map_" + name);
  
  if (!mapData) { 
    alert("No map with this name!"); 
    return; 
  }
  
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(mapData);
  const dl = document.createElement("a");
  dl.setAttribute("href", dataStr);
  dl.setAttribute("download", name + ".json");
  dl.click();
}

function importMapFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = e => {
    const data = JSON.parse(e.target.result);
    localStorage.setItem("map_" + data.name, JSON.stringify(data));
    loadMapList();
    alert("Map imported successfully: " + data.name);
  };
  reader.readAsText(file);
}

function loadMapList() {
  const container = document.getElementById("mapList");
  container.innerHTML = "";
  
  const maps = Object.keys(localStorage)
    .filter(key => key.startsWith("map_"))
    .map(key => {
      try {
        return { key, data: JSON.parse(localStorage.getItem(key)) };
      } catch(e) {
        return null;
      }
    })
    .filter(map => map !== null);
  
  if (maps.length === 0) {
    container.innerHTML = '<div class="map-item"><div class="map-info">No saved maps found</div></div>';
    return;
  }
  
  maps.forEach(map => {
    const div = document.createElement("div");
    div.className = "map-item";
    
    const info = document.createElement("div");
    info.className = "map-info";
    
    const itemCount = (map.data.items || []).length;
    const nodesWithItems = (map.data.nodes || []).filter(n => n.itemId).length;
    
    info.innerHTML = `
      <b>${map.data.name}</b>
      <small>${map.data.realWidth}m x ${map.data.realHeight}m - ${itemCount} items, ${nodesWithItems} assigned</small>
    `;
    
    info.onclick = () => loadMap(map.data.name);
    
    const actions = document.createElement("div");
    actions.className = "map-actions";
    
    const delBtn = document.createElement("button");
    delBtn.textContent = "🗑 Delete";
    delBtn.className = "btn btn-danger";
    delBtn.onclick = (e) => { 
      e.stopPropagation(); 
      deleteMap(map.data.name); 
    };
    
    actions.appendChild(delBtn);
    div.appendChild(info);
    div.appendChild(actions);
    container.appendChild(div);
  });
}