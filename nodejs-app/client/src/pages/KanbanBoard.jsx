import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTaskStore } from '../store/taskStore';
import { Calendar, Tag, Clock, GripVertical, Plus } from 'lucide-react';
import TaskModal from '../components/TaskModal';

const COLUMNS = [
  { id: 'pending', title: 'Bekliyor', color: 'bg-gray-500' },
  { id: 'in_progress', title: 'Devam Ediyor', color: 'bg-blue-500' },
  { id: 'completed', title: 'Tamamlandı', color: 'bg-green-500' }
];

export default function KanbanBoard() {
  const { tasks, loading, fetchTasks, updateTask } = useTaskStore();
  const [showModal, setShowModal] = useState(false);
  const [draggedTask, setDraggedTask] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleDragStart = (e, task) => {
    setDraggedTask(task);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, columnId) => {
    e.preventDefault();
    setDragOverColumn(columnId);
  };

  const handleDragLeave = () => {
    setDragOverColumn(null);
  };

  const handleDrop = async (e, newStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    
    if (draggedTask && draggedTask.status !== newStatus) {
      await updateTask(draggedTask.id, { 
        status: newStatus,
        completedAt: newStatus === 'completed' ? new Date().toISOString() : null
      });
      fetchTasks();
    }
    setDraggedTask(null);
  };

  const getTasksByStatus = (status) => tasks.filter(t => t.status === status);

  const handleModalClose = () => {
    setShowModal(false);
    fetchTasks();
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64">Yükleniyor...</div>;
  }

  return (
    <div className="h-full">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Kanban Board</h1>
        <button onClick={() => setShowModal(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Yeni Görev
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[calc(100vh-200px)]">
        {COLUMNS.map(column => (
          <div
            key={column.id}
            className={`flex flex-col rounded-xl bg-gray-100 dark:bg-gray-800/50 ${
              dragOverColumn === column.id ? 'ring-2 ring-blue-500' : ''
            }`}
            onDragOver={(e) => handleDragOver(e, column.id)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, column.id)}
          >
            <div className="flex items-center gap-2 p-4 border-b border-gray-200 dark:border-gray-700">
              <div className={`w-3 h-3 rounded-full ${column.color}`} />
              <h2 className="font-semibold text-gray-700 dark:text-gray-200">{column.title}</h2>
              <span className="ml-auto bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-sm px-2 py-0.5 rounded-full">
                {getTasksByStatus(column.id).length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {getTasksByStatus(column.id).map(task => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, task)}
                  className={`bg-white dark:bg-gray-800 rounded-lg p-4 shadow-sm border border-gray-200 dark:border-gray-700 cursor-grab active:cursor-grabbing hover:shadow-md transition-shadow ${
                    draggedTask?.id === task.id ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <GripVertical className="w-4 h-4 text-gray-400 mt-1 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <Link 
                        to={`/tasks/${task.id}`}
                        className="font-medium text-gray-800 dark:text-white hover:text-blue-600 block truncate"
                      >
                        {task.title}
                      </Link>
                      
                      {task.description && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">{task.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <span className={`badge badge-${task.priority} text-xs`}>{task.priority}</span>
                        
                        {task.category && (
                          <span className="flex items-center gap-1 text-xs text-gray-500">
                            <Tag className="w-3 h-3" />
                            {task.category}
                          </span>
                        )}
                      </div>

                      {task.dueDate && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
                          <Calendar className="w-3 h-3" />
                          {new Date(task.dueDate).toLocaleDateString('tr-TR')}
                        </div>
                      )}

                      {task.progress > 0 && (
                        <div className="mt-3">
                          <div className="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-blue-500 rounded-full transition-all" 
                              style={{ width: `${task.progress}%` }} 
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {getTasksByStatus(column.id).length === 0 && (
                <div className="text-center py-8 text-gray-400 text-sm">
                  Görev yok
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {showModal && <TaskModal onClose={handleModalClose} />}
    </div>
  );
}
