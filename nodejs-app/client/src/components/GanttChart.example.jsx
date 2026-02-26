/**
 * GanttChart Component Usage Example
 * 
 * This file demonstrates how to use the enhanced GanttChart component
 * with all its features including drag-and-drop and hover tooltips.
 */

import { useState } from 'react';
import GanttChart from './GanttChart';

export default function GanttChartExample() {
  // Sample tasks data
  const [tasks, setTasks] = useState([
    {
      id: '1',
      title: 'Project Planning',
      description: 'Define project scope and requirements',
      status: 'completed',
      priority: 'high',
      startDate: new Date('2024-01-01'),
      dueDate: new Date('2024-01-05'),
      progress: 100,
      estimatedHours: 40,
      assignedTo: {
        name: 'John Doe',
        email: 'john@example.com'
      }
    },
    {
      id: '2',
      title: 'Design Phase',
      description: 'Create wireframes and mockups',
      status: 'in-progress',
      priority: 'high',
      startDate: new Date('2024-01-06'),
      dueDate: new Date('2024-01-15'),
      progress: 60,
      estimatedHours: 80,
      assignedTo: {
        name: 'Jane Smith',
        email: 'jane@example.com'
      }
    },
    {
      id: '3',
      title: 'Backend Development',
      description: 'Implement API endpoints and database schema',
      status: 'pending',
      priority: 'high',
      startDate: new Date('2024-01-16'),
      dueDate: new Date('2024-01-30'),
      progress: 0,
      estimatedHours: 120,
      assignedTo: {
        name: 'Bob Johnson',
        email: 'bob@example.com'
      }
    },
    {
      id: '4',
      title: 'Frontend Development',
      description: 'Build React components and integrate with API',
      status: 'pending',
      priority: 'medium',
      startDate: new Date('2024-01-20'),
      dueDate: new Date('2024-02-05'),
      progress: 0,
      estimatedHours: 100,
      assignedTo: {
        name: 'Alice Williams',
        email: 'alice@example.com'
      }
    },
    {
      id: '5',
      title: 'Testing & QA',
      description: 'Perform comprehensive testing and bug fixes',
      status: 'pending',
      priority: 'high',
      startDate: new Date('2024-02-06'),
      dueDate: new Date('2024-02-15'),
      progress: 0,
      estimatedHours: 60,
      assignedTo: {
        name: 'Charlie Brown',
        email: 'charlie@example.com'
      }
    },
    {
      id: '6',
      title: 'Deployment',
      description: 'Deploy to production and monitor',
      status: 'pending',
      priority: 'urgent',
      startDate: new Date('2024-02-16'),
      dueDate: new Date('2024-02-20'),
      progress: 0,
      estimatedHours: 20,
      assignedTo: {
        name: 'David Lee',
        email: 'david@example.com'
      }
    }
  ]);

  // Sample dependencies
  const dependencies = [
    {
      id: 'dep1',
      taskId: '2',
      dependsOnTaskId: '1',
      type: 'finish-to-start'
    },
    {
      id: 'dep2',
      taskId: '3',
      dependsOnTaskId: '2',
      type: 'finish-to-start'
    },
    {
      id: 'dep3',
      taskId: '4',
      dependsOnTaskId: '2',
      type: 'finish-to-start'
    },
    {
      id: 'dep4',
      taskId: '5',
      dependsOnTaskId: '3',
      type: 'finish-to-start'
    },
    {
      id: 'dep5',
      taskId: '5',
      dependsOnTaskId: '4',
      type: 'finish-to-start'
    },
    {
      id: 'dep6',
      taskId: '6',
      dependsOnTaskId: '5',
      type: 'finish-to-start'
    }
  ];

  // Critical path (longest path through the project)
  const criticalPath = [
    tasks[0], // Project Planning
    tasks[1], // Design Phase
    tasks[2], // Backend Development
    tasks[4], // Testing & QA
    tasks[5]  // Deployment
  ];

  // Handler for task click
  const handleTaskClick = (task) => {
    console.log('Task clicked:', task);
    alert(`Task: ${task.title}\nStatus: ${task.status}\nProgress: ${task.progress}%`);
  };

  // Handler for dependency click
  const handleDependencyClick = (dependency) => {
    console.log('Dependency clicked:', dependency);
    const fromTask = tasks.find(t => t.id === dependency.dependsOnTaskId);
    const toTask = tasks.find(t => t.id === dependency.taskId);
    alert(`Dependency: ${fromTask?.title} → ${toTask?.title}`);
  };

  // Handler for task drag-and-drop (date change)
  const handleTaskMove = (taskId, newStart, newEnd) => {
    console.log('Task moved:', { taskId, newStart, newEnd });
    
    // Update task dates in state
    setTasks(prevTasks =>
      prevTasks.map(task =>
        task.id === taskId
          ? {
              ...task,
              startDate: newStart,
              dueDate: newEnd
            }
          : task
      )
    );

    // Show confirmation
    const task = tasks.find(t => t.id === taskId);
    alert(
      `Task "${task?.title}" moved!\n\n` +
      `New dates:\n` +
      `Start: ${newStart.toLocaleDateString('tr-TR')}\n` +
      `End: ${newEnd.toLocaleDateString('tr-TR')}`
    );

    // In a real application, you would also:
    // 1. Update the backend via API call
    // 2. Recalculate dependent task dates
    // 3. Update critical path if needed
    // 4. Show a toast notification
  };

  return (
    <div className="p-6 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Gantt Chart Example</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Interactive project timeline with drag-and-drop and hover tooltips
        </p>
      </div>

      {/* Feature highlights */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <h2 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">
          ✨ Features Demonstrated:
        </h2>
        <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
          <li>• <strong>Timeline Visualization:</strong> Tasks displayed as horizontal bars</li>
          <li>• <strong>Dependencies:</strong> Arrows showing task relationships</li>
          <li>• <strong>Critical Path:</strong> Highlighted in red (longest path)</li>
          <li>• <strong>Drag & Drop:</strong> Click and drag tasks to change dates</li>
          <li>• <strong>Hover Tooltips:</strong> Hover over tasks to see details</li>
          <li>• <strong>Zoom Controls:</strong> Zoom in/out to adjust timeline scale</li>
          <li>• <strong>Navigation:</strong> Scroll left/right through timeline</li>
        </ul>
      </div>

      {/* Instructions */}
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
        <h2 className="font-semibold text-amber-900 dark:text-amber-100 mb-2">
          💡 Try These Actions:
        </h2>
        <ul className="text-sm text-amber-800 dark:text-amber-200 space-y-1">
          <li>1. <strong>Hover</strong> over any task bar to see detailed information</li>
          <li>2. <strong>Click</strong> on a task to view its details</li>
          <li>3. <strong>Drag</strong> a task bar left or right to change its dates</li>
          <li>4. <strong>Click</strong> on a dependency arrow to see the relationship</li>
          <li>5. Use <strong>zoom buttons</strong> to adjust the timeline scale</li>
          <li>6. Use <strong>arrow buttons</strong> to navigate through time</li>
        </ul>
      </div>

      {/* Gantt Chart */}
      <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
        <GanttChart
          tasks={tasks}
          dependencies={dependencies}
          criticalPath={criticalPath}
          onTaskClick={handleTaskClick}
          onDependencyClick={handleDependencyClick}
          onTaskMove={handleTaskMove}
        />
      </div>

      {/* Task List */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4">
        <h2 className="text-xl font-semibold mb-4">Task List</h2>
        <div className="space-y-2">
          {tasks.map(task => (
            <div
              key={task.id}
              className="flex items-center justify-between p-3 border border-gray-200 dark:border-gray-700 rounded"
            >
              <div>
                <div className="font-medium">{task.title}</div>
                <div className="text-sm text-gray-500">
                  {task.startDate.toLocaleDateString('tr-TR')} - {task.dueDate.toLocaleDateString('tr-TR')}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  task.status === 'completed' ? 'bg-green-100 text-green-800' :
                  task.status === 'in-progress' ? 'bg-blue-100 text-blue-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {task.status}
                </span>
                <span className="text-sm text-gray-500">
                  {task.progress}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Code Example */}
      <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4">
        <h2 className="text-xl font-semibold mb-4">Usage Code</h2>
        <pre className="text-sm overflow-x-auto">
          <code>{`import GanttChart from './components/GanttChart';

function MyComponent() {
  const handleTaskMove = (taskId, newStart, newEnd) => {
    // Update task dates
    console.log(\`Task \${taskId} moved to \${newStart} - \${newEnd}\`);
  };

  return (
    <GanttChart
      tasks={tasks}
      dependencies={dependencies}
      criticalPath={criticalPath}
      onTaskClick={handleTaskClick}
      onDependencyClick={handleDependencyClick}
      onTaskMove={handleTaskMove}  // Enable drag-and-drop
    />
  );
}`}</code>
        </pre>
      </div>
    </div>
  );
}
