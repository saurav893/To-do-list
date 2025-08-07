document.addEventListener('DOMContentLoaded', function() {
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

    const taskForm = document.getElementById('task-form');
    const tasksContainer = document.getElementById('tasks-container');
    const emptyState = document.getElementById('empty-state');

    const totalTasksEl = document.getElementById('total-tasks');
    const completedTasksEl = document.getElementById('completed-tasks');
    const pendingTasksEl = document.getElementById('pending-tasks');

    const filterAllBtn = document.getElementById('filter-all');
    const filterPendingBtn = document.getElementById('filter-pending');
    const filterCompletedBtn = document.getElementById('filter-completed');

    let currentFilter = 'all';

    taskForm.addEventListener('submit', addTask);
    filterAllBtn.addEventListener('click', () => changeFilter('all'));
    filterPendingBtn.addEventListener('click', () => changeFilter('pending'));
    filterCompletedBtn.addEventListener('click', () => changeFilter('completed'));

    loadTasks();

    async function addTask(e) {
        e.preventDefault();
        const formData = new FormData(taskForm);
        const task = {
            title: formData.get('title'),
            description: formData.get('description') || '',
            priority: formData.get('priority'),
            dueDate: formData.get('dueDate') || null,
            completed: false,
            createdAt: new Date().toISOString()
        };

        const db = await dbPromise;
        const store = db.transaction('tasks', 'readwrite').objectStore('tasks');
        const request = store.add(task);
        request.onsuccess = () => { taskForm.reset(); loadTasks(); };
        request.onerror = () => alert('Error adding task');
    }

    async function loadTasks() {
        const db = await dbPromise;
        const store = db.transaction('tasks', 'readonly').objectStore('tasks');
        const request = store.getAll();
        request.onsuccess = () => {
            const tasks = request.result;
            renderTasks(tasks);
            updateStats(tasks);
            emptyState.style.display = tasks.length === 0 ? 'block' : 'none';
        };
    }

    function renderTasks(tasks) {
        let filteredTasks = tasks;
        if (currentFilter === 'pending') filteredTasks = tasks.filter(t => !t.completed);
        if (currentFilter === 'completed') filteredTasks = tasks.filter(t => t.completed);

        filteredTasks.sort((a, b) => {
            const priorityOrder = { high: 1, medium: 2, low: 3 };
            if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
                return priorityOrder[a.priority] - priorityOrder[b.priority];
            }
            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        tasksContainer.innerHTML = '';
        if (filteredTasks.length === 0) {
            tasksContainer.innerHTML = `
                <div class="text-center py-12 text-slate-400">
                    <img src="https://storage.googleapis.com/workspace-0f70711f-8b4e-4d94-86f1-2a93ccde5887/image/baedc64f-5a81-45e6-b3c8-338e065808c7.png" class="mx-auto mb-4">
                    <h3 class="text-lg font-medium">No tasks match this filter</h3>
                </div>`;
            return;
        }

        filteredTasks.forEach(task => {
            const priorityClass = {
                high: 'bg-red-100 text-red-800',
                medium: 'bg-yellow-100 text-yellow-800',
                low: 'bg-green-100 text-green-800'
            }[task.priority];

            const card = document.createElement('div');
            card.className = `task-card bg-white rounded-lg shadow p-4 ${task.priority}-priority ${task.completed ? 'completed' : ''}`;
            card.innerHTML = `
                <div class="flex justify-between items-start">
                    <div>
                        <h3 class="task-title font-medium text-lg ${task.completed ? 'text-slate-400' : 'text-slate-800'}">${task.title}</h3>
                        ${task.description ? `<p class="text-sm text-slate-500 mt-1">${task.description}</p>` : ''}
                    </div>
                    <div class="flex space-x-2">
                        <span class="text-xs px-2 py-1 rounded-full ${priorityClass}">${task.priority}</span>
                        <button class="toggle-complete p-1 rounded-full ${task.completed ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'}" data-id="${task.id}">${task.completed ? '✓' : '○'}</button>
                    </div>
                </div>
                <div class="flex justify-between items-center mt-4 text-sm">
                    <div>${task.dueDate ? `<span class="text-slate-500"><span class="font-medium">Due:</span> ${new Date(task.dueDate).toLocaleDateString()}</span>` : ''}</div>
                    <button class="delete-task text-red-500 text-sm hover:text-red-700" data-id="${task.id}">Delete</button>
                </div>`;
            tasksContainer.appendChild(card);
        });

        document.querySelectorAll('.toggle-complete').forEach(btn => btn.addEventListener('click', toggleTaskComplete));
        document.querySelectorAll('.delete-task').forEach(btn => btn.addEventListener('click', deleteTask));
    }

    async function toggleTaskComplete(e) {
        const taskId = parseInt(e.target.dataset.id);
        const db = await dbPromise;
        const store = db.transaction('tasks', 'readwrite').objectStore('tasks');
        const getReq = store.get(taskId);
        getReq.onsuccess = () => {
            const task = getReq.result;
            task.completed = !task.completed;
            store.put(task).onsuccess = () => loadTasks();
        };
    }

    async function deleteTask(e) {
        if (!confirm('Are you sure you want to delete this task?')) return;
        const taskId = parseInt(e.target.dataset.id);
        const db = await dbPromise;
        db.transaction('tasks', 'readwrite').objectStore('tasks').delete(taskId).onsuccess = () => loadTasks();
    }

    function updateStats(tasks) {
        const total = tasks.length;
        const completed = tasks.filter(t => t.completed).length;
        totalTasksEl.textContent = total;
        completedTasksEl.textContent = completed;
        pendingTasksEl.textContent = total - completed;
    }

    function changeFilter(filter) {
        currentFilter = filter;
        filterAllBtn.className = btnClass(filter === 'all');
        filterPendingBtn.className = btnClass(filter === 'pending');
        filterCompletedBtn.className = btnClass(filter === 'completed');
        loadTasks();
    }

    function btnClass(active) {
        return `px-3 py-1 text-sm rounded-md ${active ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'}`;
    }
});
