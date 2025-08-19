document.addEventListener('DOMContentLoaded', function() {
  // IndexedDB setup
  const dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open('TaskMasterDB', 1);
    request.onupgradeneeded = function(e) {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('tasks')) {
        const store = db.createObjectStore('tasks', { keyPath: 'id', autoIncrement: true });
        store.createIndex('completed', 'completed', { unique: false });
        store.createIndex('priority', 'priority', { unique: false });
      }
    };
    request.onsuccess = e => resolve(e.target.result);
    request.onerror = () => reject('Error opening database');
  });

  // DOM references
  const taskForm = document.getElementById('task-form');
  const tasksContainer = document.getElementById('tasks-container');
  const emptyState = document.getElementById('empty-state');

  const totalTasksEl = document.getElementById('total-tasks');
  const completedTasksEl = document.getElementById('completed-tasks');
  const pendingTasksEl = document.getElementById('pending-tasks');

  const progressBar = document.getElementById('progress-bar');
  const progressText = document.getElementById('progress-text');

  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const darkModeToggle = document.getElementById('dark-mode-toggle');

  const filterAllBtn = document.getElementById('filter-all');
  const filterPendingBtn = document.getElementById('filter-pending');
  const filterCompletedBtn = document.getElementById('filter-completed');

  let currentFilter = 'all';
  let tasksCache = [];
  let editingTaskId = null;

  // Events
  taskForm.addEventListener('submit', onAddOrUpdateTask);
  searchInput.addEventListener('input', renderTasksWithFilters);
  sortSelect.addEventListener('change', renderTasksWithFilters);
  darkModeToggle.addEventListener('click', toggleDarkMode);

  filterAllBtn.addEventListener('click', () => changeFilter('all'));
  filterPendingBtn.addEventListener('click', () => changeFilter('pending'));
  filterCompletedBtn.addEventListener('click', () => changeFilter('completed'));

  loadTasks();

  // Add or Update
  async function onAddOrUpdateTask(e) {
    e.preventDefault();
    const formData = new FormData(taskForm);
    const title = (formData.get('title') || '').trim();
    if (!title) return alert('Please provide a title.');

    const newTask = {
      title,
      description: (formData.get('description') || '').trim(),
      priority: formData.get('priority'),
      dueDate: formData.get('dueDate') || null,
      completed: false,
      createdAt: new Date().toISOString()
    };

    const db = await dbPromise;
    const tx = db.transaction('tasks', 'readwrite');
    const store = tx.objectStore('tasks');

    if (editingTaskId !== null) {
      // update
      const getReq = store.get(editingTaskId);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (!existing) return;
        existing.title = newTask.title;
        existing.description = newTask.description;
        existing.priority = newTask.priority;
        existing.dueDate = newTask.dueDate;
        store.put(existing).onsuccess = () => {
          editingTaskId = null;
          taskForm.reset();
          document.getElementById('submit-button').textContent = 'Add Task';
          loadTasks();
        };
      };
    } else {
      // add
      const addReq = store.add(newTask);
      addReq.onsuccess = () => {
        taskForm.reset();
        loadTasks();
      };
      addReq.onerror = () => alert('Error adding task');
    }
  }

  // Load tasks from DB
  async function loadTasks() {
    const db = await dbPromise;
    const store = db.transaction('tasks', 'readonly').objectStore('tasks');
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      tasksCache = getAllReq.result || [];
      renderTasksWithFilters();
      updateStats(tasksCache);
      emptyState.style.display = tasksCache.length === 0 ? 'block' : 'none';
    };
  }

  // Apply search, filter, sort and render
  function renderTasksWithFilters() {
    let filtered = tasksCache.slice();

    // Filter by currentFilter
    if (currentFilter === 'pending') filtered = filtered.filter(t => !t.completed);
    if (currentFilter === 'completed') filtered = filtered.filter(t => t.completed);

    // Search
    const q = (searchInput.value || '').trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(t =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
      );
    }

    // Sort
    const sortBy = sortSelect.value;
    const priorityOrder = { high: 1, medium: 2, low: 3 };
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'createdAtAsc': return new Date(a.createdAt) - new Date(b.createdAt);
        case 'createdAtDesc': return new Date(b.createdAt) - new Date(a.createdAt);
        case 'dueDateAsc':
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate) - new Date(b.dueDate);
        case 'dueDateDesc':
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(b.dueDate) - new Date(a.dueDate);
        case 'priorityAsc': return priorityOrder[a.priority] - priorityOrder[b.priority];
        case 'priorityDesc': return priorityOrder[b.priority] - priorityOrder[a.priority];
        default: return 0;
      }
    });

    renderTasks(filtered);
  }

  // Render tasks
  function renderTasks(tasks) {
    tasksContainer.innerHTML = '';
    if (!tasks || tasks.length === 0) {
      tasksContainer.appendChild(emptyState);
      return;
    }

    tasks.forEach(task => {
      const priorityClass = {
        high: 'bg-red-100 text-red-800',
        medium: 'bg-yellow-100 text-yellow-800',
        low: 'bg-green-100 text-green-800'
      }[task.priority] || 'bg-slate-100 text-slate-700';

      const card = document.createElement('div');
      card.className = `task-card bg-white rounded-lg shadow p-4 flex justify-between items-start ${task.completed ? 'completed' : ''}`;
      // add priority class container
      card.innerHTML = `
        <div class="flex-1 pr-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="task-title font-medium text-lg ${task.completed ? 'text-slate-400' : 'text-slate-800'}">${escapeHtml(task.title)}</h3>
              ${task.description ? `<p class="text-sm text-slate-500 mt-1">${escapeHtml(task.description)}</p>` : ''}
            </div>
            <div class="text-right">
              <div class="text-xs px-2 py-1 rounded-full ${priorityClass}">${task.priority}</div>
            </div>
          </div>
          <div class="flex items-center justify-between mt-3 text-sm">
            <div class="text-slate-500">${task.dueDate ? `<span class="font-medium">Due:</span> ${new Date(task.dueDate).toLocaleDateString()}` : ''}</div>
            <div class="text-slate-400">${new Date(task.createdAt).toLocaleString()}</div>
          </div>
        </div>
        <div class="flex flex-col items-center gap-2">
          <button class="toggle-complete p-2 rounded-full ${task.completed ? 'bg-[var(--secondary)]/20 text-[var(--secondary)]' : 'bg-slate-100 text-slate-600'}" data-id="${task.id}" title="Toggle Complete">
            ${task.completed ? '✓' : '○'}
          </button>
          <button class="edit-task p-2 rounded-full bg-indigo-100 text-indigo-700" data-id="${task.id}" title="Edit">✎</button>
          <button class="delete-task p-2 rounded-full bg-red-100 text-red-700" data-id="${task.id}" title="Delete">🗑️</button>
        </div>
      `;
      // add priority border style
      if (task.priority === 'high') card.classList.add('priority-high');
      if (task.priority === 'medium') card.classList.add('priority-medium');
      if (task.priority === 'low') card.classList.add('priority-low');

      tasksContainer.appendChild(card);
    });

    // attach events
    document.querySelectorAll('.toggle-complete').forEach(btn => btn.addEventListener('click', toggleTaskComplete));
    document.querySelectorAll('.delete-task').forEach(btn => btn.addEventListener('click', deleteTask));
    document.querySelectorAll('.edit-task').forEach(btn => btn.addEventListener('click', startEditTask));
  }

  // Toggle complete
  async function toggleTaskComplete(e) {
    const id = parseInt(e.currentTarget.dataset.id);
    const db = await dbPromise;
    const store = db.transaction('tasks', 'readwrite').objectStore('tasks');
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const t = getReq.result;
      if (!t) return;
      t.completed = !t.completed;
      store.put(t).onsuccess = () => loadTasks();
    };
  }

  // Delete
  async function deleteTask(e) {
    if (!confirm('Are you sure you want to delete this task?')) return;
    const id = parseInt(e.currentTarget.dataset.id);
    const db = await dbPromise;
    db.transaction('tasks', 'readwrite').objectStore('tasks').delete(id).onsuccess = () => loadTasks();
  }

  // Start edit
  async function startEditTask(e) {
    const id = parseInt(e.currentTarget.dataset.id);
    const db = await dbPromise;
    const store = db.transaction('tasks', 'readonly').objectStore('tasks');
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const t = getReq.result;
      if (!t) return;
      editingTaskId = t.id;
      // populate form
      taskForm.title.value = t.title;
      taskForm.description.value = t.description || '';
      // set radios
      const radios = taskForm.querySelectorAll('input[name="priority"]');
      radios.forEach(r => r.checked = (r.value === t.priority));
      taskForm.dueDate.value = t.dueDate ? (t.dueDate.split('T')[0]) : '';
      document.getElementById('submit-button').textContent = 'Update Task';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  // Update stats + progress
  function updateStats(tasks) {
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    totalTasksEl.textContent = total;
    completedTasksEl.textContent = completed;
    pendingTasksEl.textContent = total - completed;

    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
    progressBar.style.width = percent + '%';
    progressText.textContent = `${percent}% done`;
  }

  // Filter change UI
  function changeFilter(filter) {
    currentFilter = filter;
    filterAllBtn.className = btnClass(filter === 'all');
    filterPendingBtn.className = btnClass(filter === 'pending');
    filterCompletedBtn.className = btnClass(filter === 'completed');
    renderTasksWithFilters();
  }

  function btnClass(active) {
    return `px-3 py-1 rounded-md text-sm ${active ? 'bg-[var(--primary)] text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'}`;
  }

  // Dark mode
  function toggleDarkMode() {
    document.body.classList.toggle('dark');
    if (document.body.classList.contains('dark')) {
      darkModeToggle.textContent = '☀️ Light Mode';
    } else {
      darkModeToggle.textContent = '🌙 Dark Mode';
    }
  }

  // Utility: escape HTML to prevent injection from inputs
  function escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }
});
