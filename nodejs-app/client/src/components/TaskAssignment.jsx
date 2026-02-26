import { useState, useEffect } from 'react';
import api from '../services/api';

export default function TaskAssignment({ taskId, currentAssigneeId, onAssigned }) {
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(currentAssigneeId);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    setSelectedUserId(currentAssigneeId);
  }, [currentAssigneeId]);

  const fetchUsers = async () => {
    try {
      const response = await api.get('/auth/users');
      setUsers(response.data || []);
    } catch (error) {
      console.error('Kullanıcılar yüklenirken hata:', error);
    }
  };

  const handleAssign = async (userId) => {
    setLoading(true);
    try {
      await api.put(`/tasks/${taskId}`, { assigneeId: userId });
      setSelectedUserId(userId);
      setShowDropdown(false);
      onAssigned?.(userId);
    } catch (error) {
      console.error('Görev ataması yapılırken hata:', error);
      alert('Görev ataması yapılamadı');
    } finally {
      setLoading(false);
    }
  };

  const selectedUser = users.find(u => u.id === selectedUserId);

  return (
    <div className="relative">
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
        Atanan Kişi
      </label>

      <button
        type="button"
        onClick={() => setShowDropdown(!showDropdown)}
        disabled={loading}
        className="w-full flex items-center gap-2 px-3 py-2 border border-gray-300 dark:border-gray-600
                   rounded-lg bg-white dark:bg-gray-800 text-left
                   hover:border-gray-400 dark:hover:border-gray-500
                   focus:ring-2 focus:ring-blue-500 focus:border-transparent
                   disabled:opacity-50"
      >
        {selectedUser ? (
          <>
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center
                            text-white text-sm font-medium">
              {selectedUser.username?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1">
              <div className="text-sm font-medium text-gray-900 dark:text-white">
                {selectedUser.fullName || selectedUser.username}
              </div>
              <div className="text-xs text-gray-500">@{selectedUser.username}</div>
            </div>
          </>
        ) : (
          <span className="text-gray-500">Kişi seçin...</span>
        )}
        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {showDropdown && (
        <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-800 border border-gray-200
                        dark:border-gray-700 rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {/* Unassign option */}
          <button
            onClick={() => handleAssign(null)}
            className="w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700
                       flex items-center gap-2 text-gray-500"
          >
            <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <span>Atama kaldır</span>
          </button>

          {users.map(user => (
            <button
              key={user.id}
              onClick={() => handleAssign(user.id)}
              className={`w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700
                         flex items-center gap-2 ${user.id === selectedUserId ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
            >
              <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center
                              text-white text-sm font-medium">
                {user.username?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-gray-900 dark:text-white">
                  {user.fullName || user.username}
                </div>
                <div className="text-xs text-gray-500">@{user.username}</div>
              </div>
              {user.id === selectedUserId && (
                <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
