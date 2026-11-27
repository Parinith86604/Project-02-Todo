// ==========================================================================
// Project 02: Interactive To-Do List with LocalStorage
// State, Render, and Storage Architecture
// ==========================================================================

// Global state
var tasks = load();
var currentFilter = "all";

// DOM references
var list = document.getElementById("list");
var form = document.getElementById("form");
var input = document.getElementById("text");
var countEl = document.getElementById("count");
var formError = document.getElementById("form-error");
var emptyState = document.getElementById("empty-state");
var emptyStateText = document.getElementById("empty-state-text");
var clearCompletedBtn = document.getElementById("clear-completed");
var filterButtons = document.querySelectorAll(".filter-btn");

var countAll = document.getElementById("count-all");
var countActive = document.getElementById("count-active");
var countDone = document.getElementById("count-done");

/**
 * Load tasks safely from LocalStorage with corruption protection
 * @returns {Array} List of task objects
 */
function load() {
  try {
    var raw = localStorage.getItem("tasks");
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Ensure all items conform to expected shape: { id, text, done }
    return parsed.filter(function (t) {
      return t && typeof t === "object" && typeof t.text === "string" && typeof t.done === "boolean";
    });
  } catch (e) {
    console.warn("Storage corruption detected; resetting tasks to empty array.", e);
    return [];
  }
}

/**
 * Save current tasks state to LocalStorage
 */
function save() {
  try {
    localStorage.setItem("tasks", JSON.stringify(tasks));
  } catch (e) {
    console.error("Failed to save tasks to LocalStorage:", e);
  }
}

/**
 * Render tasks and update UI elements based on current state and filter
 */
function render() {
  // Clear existing items in DOM list
  list.innerHTML = "";

  // Calculate statistics
  var totalCount = tasks.length;
  var doneCount = tasks.filter(function (t) { return t.done; }).length;
  var activeCount = totalCount - doneCount;

  // Update badges
  if (countAll) countAll.textContent = totalCount;
  if (countActive) countActive.textContent = activeCount;
  if (countDone) countDone.textContent = doneCount;

  // Filter tasks for view
  var filteredTasks = tasks.filter(function (t) {
    if (currentFilter === "active") return !t.done;
    if (currentFilter === "done") return t.done;
    return true; // "all"
  });

  // Empty state handling
  if (filteredTasks.length === 0) {
    if (emptyState) {
      emptyState.style.display = "flex";
      if (currentFilter === "active") {
        emptyStateText.textContent = totalCount === 0 ? "No tasks yet. Add one above!" : "No active tasks remaining!";
      } else if (currentFilter === "done") {
        emptyStateText.textContent = "No completed tasks yet.";
      } else {
        emptyStateText.textContent = "No tasks yet. Add your first task above!";
      }
    }
  } else {
    if (emptyState) {
      emptyState.style.display = "none";
    }

    // Build DOM elements for each task in filtered set
    filteredTasks.forEach(function (t) {
      var li = document.createElement("li");
      li.dataset.id = t.id;
      li.className = t.done ? "done" : "";

      // Safe text node via textContent to prevent XSS / script injection
      var label = document.createElement("span");
      label.className = "task-text";
      label.textContent = t.text;

      // Toggle Done / Undo button
      var toggle = document.createElement("button");
      toggle.className = "btn-action btn-toggle";
      toggle.textContent = t.done ? "Undo" : "Done";
      toggle.dataset.action = "toggle";
      toggle.setAttribute("aria-label", t.done ? "Mark as active" : "Mark as completed");

      // Delete button
      var del = document.createElement("button");
      del.className = "btn-action btn-delete";
      del.textContent = "Delete";
      del.dataset.action = "delete";
      del.setAttribute("aria-label", "Delete task");

      li.append(label, toggle, del);
      list.append(li);
    });
  }

  // Update remaining tasks counter as specified in requirements & guide
  if (countEl) {
    countEl.textContent = activeCount + " left";
  }

  // Enable/disable Clear Completed button
  if (clearCompletedBtn) {
    clearCompletedBtn.disabled = doneCount === 0;
  }
}

// -----------------------------------------------------------------------------
// Event Listeners & Event Delegation
// -----------------------------------------------------------------------------

// Form submission handler (Handles both button click and Enter key submit)
form.addEventListener("submit", function (e) {
  e.preventDefault();
  var text = input.value.trim();

  // Reject empty tasks
  if (!text) {
    if (formError) {
      formError.textContent = "Please enter a task description.";
      setTimeout(function () {
        if (formError.textContent === "Please enter a task description.") {
          formError.textContent = "";
        }
      }, 2500);
    }
    input.focus();
    return;
  }

  if (formError) formError.textContent = "";

  // Append new task object to tasks state
  tasks.push({
    id: Date.now(),
    text: text,
    done: false
  });

  input.value = "";
  input.focus();

  save();
  render();
});

// Clear input validation message on type
input.addEventListener("input", function () {
  if (formError && formError.textContent) {
    formError.textContent = "";
  }
});

// Event delegation on task list for action buttons (toggle & delete)
list.addEventListener("click", function (e) {
  var actionBtn = e.target.closest("[data-action]");
  if (!actionBtn) return;

  var action = actionBtn.dataset.action;
  var li = actionBtn.closest("li");
  if (!li) return;

  var id = Number(li.dataset.id);

  if (action === "delete") {
    tasks = tasks.filter(function (t) {
      return t.id !== id;
    });
  } else if (action === "toggle") {
    tasks.forEach(function (t) {
      if (t.id === id) {
        t.done = !t.done;
      }
    });
  }

  save();
  render();
});

// Filter button tab selection
filterButtons.forEach(function (btn) {
  btn.addEventListener("click", function () {
    filterButtons.forEach(function (b) {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    currentFilter = btn.dataset.filter || "all";
    render();
  });
});

// Clear completed tasks button
if (clearCompletedBtn) {
  clearCompletedBtn.addEventListener("click", function () {
    tasks = tasks.filter(function (t) {
      return !t.done;
    });
    save();
    render();
  });
}

// Initial render on page load
render();
