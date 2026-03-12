import { useState, useEffect, useRef, useCallback } from 'react';
import { useBoardStore } from '../../../store/boardStore';
import PropertyValueCell from '../PropertyValueCell';
import { X, Plus, Trash2, Type, Image, Minus, CheckSquare, GripVertical, Link2, Archive, ArchiveRestore, MoveUp, MoveDown, Unlink, Copy } from 'lucide-react';
import api from '../../../services/api';
import CardTaskLinker from './CardTaskLinker';
import CardComments from './CardComments';
import CardAttachments from './CardAttachments';

export default function CardDialog({ card, onClose }) {
  const { currentBoard, properties, updateCard, deleteCard, duplicateCard, setCardPropertyValue, archiveCard, createBlock, updateBlock, deleteBlock } = useBoardStore();
  const [title, setTitle] = useState(card?.title || '');
  const [blocks, setBlocks] = useState([]);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [showAddBlock, setShowAddBlock] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [showTaskLinker, setShowTaskLinker] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  useEffect(() => {
    if (card?.id) {
      setTitle(card.title);
      loadBlocks();
    }
  }, [card?.id]);

  const loadBlocks = async () => {
    if (!card?.id) return;
    setLoadingBlocks(true);
    try {
      const { data } = await api.get(`/card-blocks/${card.id}/blocks`);
      setBlocks(data);
    } catch { /* */ }
    setLoadingBlocks(false);
  };

  const handleTitleSave = async () => {
    setEditingTitle(false);
    if (title.trim() && title.trim() !== card.title) {
      await updateCard(currentBoard.id, card.id, { title: title.trim() });
    }
  };

  const handleDelete = async () => {
    if (!confirm('Bu kartı silmek istediğinize emin misiniz?')) return;
    await deleteCard(currentBoard.id, card.id);
    onClose();
  };

  const handleDuplicate = async () => {
    await duplicateCard(currentBoard.id, card.id);
    onClose();
  };

  const handleArchive = async () => {
    await archiveCard(currentBoard.id, card.id, !card.isArchived);
    onClose();
  };

  const handleAddBlock = async (type) => {
    const defaultContent = { text: '', image: '', divider: '', checkbox: JSON.stringify({ text: '', checked: false }) };
    const block = await createBlock(card.id, { type, content: defaultContent[type] || '' });
    setBlocks(prev => [...prev, block]);
    setShowAddBlock(false);
  };

  const handleUpdateBlock = async (blockId, content) => {
    await updateBlock(card.id, blockId, { content });
    setBlocks(prev => prev.map(b => b.id === blockId ? { ...b, content } : b));
  };

  const handleDeleteBlock = async (blockId) => {
    await deleteBlock(card.id, blockId);
    setBlocks(prev => prev.filter(b => b.id !== blockId));
  };

  // --- Drag-drop block reordering ---
  const handleBlockDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    // Make the drag ghost semi-transparent
    if (e.target) {
      requestAnimationFrame(() => {
        e.target.style.opacity = '0.5';
      });
    }
  };

  const handleBlockDragEnd = (e) => {
    if (e.target) e.target.style.opacity = '1';
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleBlockDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (index !== dragIndex) {
      setDragOverIndex(index);
    }
  };

  const handleBlockDrop = async (e, dropIndex) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }

    const newBlocks = [...blocks];
    const [moved] = newBlocks.splice(dragIndex, 1);
    newBlocks.splice(dropIndex, 0, moved);
    setBlocks(newBlocks);
    setDragIndex(null);
    setDragOverIndex(null);

    // Persist new order to server
    try {
      await api.put(`/card-blocks/${card.id}/blocks/reorder`, {
        blockIds: newBlocks.map(b => b.id)
      });
    } catch { /* */ }
  };

  // Move block up/down with buttons (accessibility)
  const moveBlock = async (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= blocks.length) return;

    const newBlocks = [...blocks];
    [newBlocks[index], newBlocks[newIndex]] = [newBlocks[newIndex], newBlocks[index]];
    setBlocks(newBlocks);

    try {
      await api.put(`/card-blocks/${card.id}/blocks/reorder`, {
        blockIds: newBlocks.map(b => b.id)
      });
    } catch { /* */ }
  };

  // Keyboard handler: Escape closes dialog
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  if (!card || !currentBoard) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[5vh] bg-black/50 overflow-y-auto" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl mx-4 mb-8"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-gray-200 dark:border-gray-700">
          <div className="flex-1 mr-4">
            {editingTitle ? (
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                onBlur={handleTitleSave}
                onKeyDown={e => e.key === 'Enter' && handleTitleSave()}
                autoFocus
                className="text-lg font-bold bg-transparent border-b-2 border-blue-500 text-gray-900 dark:text-white outline-none w-full"
              />
            ) : (
              <h2
                className="text-lg font-bold text-gray-900 dark:text-white cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                onClick={() => setEditingTitle(true)}
              >
                {card.icon && <span className="mr-2">{card.icon}</span>}
                {card.title}
              </h2>
            )}
            {card.task ? (
              <div className="flex items-center gap-1 mt-1 text-xs text-blue-600 dark:text-blue-400">
                <Link2 className="w-3 h-3" />
                Görev #{card.task.id}: {card.task.title}
              </div>
            ) : (
              <button
                onClick={() => setShowTaskLinker(true)}
                className="flex items-center gap-1 mt-1 text-xs text-gray-400 hover:text-blue-600 transition-colors"
              >
                <Link2 className="w-3 h-3" />
                Göreve Bağla
              </button>
            )}
          </div>
          <div className="flex items-center gap-1">
            {card.task && (
              <button
                onClick={() => setShowTaskLinker(true)}
                title="Görev bağlantısını yönet"
                className="p-2 text-blue-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
              >
                <Link2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={handleArchive}
              title={card.isArchived ? 'Arşivden Çıkar' : 'Arşivle'}
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              {card.isArchived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
            </button>
            <button
              onClick={handleDuplicate}
              title="Kopyala"
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              onClick={handleDelete}
              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row">
          {/* Content area */}
          <div className="flex-1 p-5 min-h-[300px]">
            <h3 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-3">İçerik</h3>

            {loadingBlocks ? (
              <div className="space-y-2">
                {[1, 2].map(i => <div key={i} className="h-8 bg-gray-100 dark:bg-gray-700 rounded animate-pulse" />)}
              </div>
            ) : (
              <div className="space-y-1">
                {blocks.map((block, index) => (
                  <div
                    key={block.id}
                    draggable
                    onDragStart={e => handleBlockDragStart(e, index)}
                    onDragEnd={handleBlockDragEnd}
                    onDragOver={e => handleBlockDragOver(e, index)}
                    onDrop={e => handleBlockDrop(e, index)}
                    className={`relative transition-all ${
                      dragOverIndex === index && dragIndex !== index
                        ? 'border-t-2 border-blue-400 pt-1'
                        : ''
                    } ${
                      dragIndex === index ? 'opacity-50' : ''
                    }`}
                  >
                    <ContentBlock
                      block={block}
                      index={index}
                      totalBlocks={blocks.length}
                      onUpdate={(content) => handleUpdateBlock(block.id, content)}
                      onDelete={() => handleDeleteBlock(block.id)}
                      onMoveUp={() => moveBlock(index, -1)}
                      onMoveDown={() => moveBlock(index, 1)}
                    />
                  </div>
                ))}

                {blocks.length === 0 && !showAddBlock && (
                  <p className="text-sm text-gray-400 dark:text-gray-500 italic py-4">
                    Henüz içerik eklenmedi. Aşağıdaki butondan metin, resim veya ayırıcı ekleyebilirsiniz.
                  </p>
                )}
              </div>
            )}

            {/* Add block */}
            <div className="mt-3 relative">
              <button
                onClick={() => setShowAddBlock(!showAddBlock)}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-blue-600 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Blok ekle
              </button>
              {showAddBlock && (
                <div className="absolute left-0 bottom-8 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-10 py-1">
                  {[
                    { type: 'text', icon: Type, label: 'Metin Bloğu' },
                    { type: 'image', icon: Image, label: 'Resim' },
                    { type: 'divider', icon: Minus, label: 'Ayırıcı' },
                    { type: 'checkbox', icon: CheckSquare, label: 'Onay Kutusu' }
                  ].map(({ type, icon: Icon, label }) => (
                    <button
                      key={type}
                      onClick={() => handleAddBlock(type)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Icon className="w-4 h-4" /> {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Attachments */}
            <CardAttachments boardId={currentBoard.id} cardId={card.id} />

            {/* Comments */}
            <CardComments boardId={currentBoard.id} cardId={card.id} />
          </div>

          {/* Properties sidebar */}
          <div className="lg:w-72 border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-gray-700 p-5 bg-gray-50/50 dark:bg-gray-900/30">
            <h3 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-3">Özellikler</h3>
            <div className="space-y-3">
              {properties.map(prop => {
                const pv = card.propertyValues?.find(v => v.propertyId === prop.id);
                return (
                  <div key={prop.id}>
                    <label className="text-[11px] text-gray-500 dark:text-gray-400 block mb-1 font-medium">{prop.name}</label>
                    <PropertyValueCell
                      property={prop}
                      value={pv?.value || ''}
                      onChange={val => setCardPropertyValue(currentBoard.id, card.id, prop.id, val)}
                    />
                  </div>
                );
              })}
            </div>

            {/* Metadata */}
            <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
              <div className="text-xs text-gray-400">
                <span className="font-medium">Oluşturan:</span> {card.createdBy?.fullName || card.createdBy?.username || '-'}
              </div>
              <div className="text-xs text-gray-400">
                <span className="font-medium">Oluşturulma:</span> {new Date(card.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </div>
              {card.updatedAt && card.updatedAt !== card.createdAt && (
                <div className="text-xs text-gray-400">
                  <span className="font-medium">Son güncelleme:</span> {new Date(card.updatedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Task Linker Modal */}
      {showTaskLinker && (
        <CardTaskLinker
          card={card}
          boardId={currentBoard.id}
          onLinked={(updatedCard) => {
            updateCard(currentBoard.id, card.id, { taskId: updatedCard.taskId });
          }}
          onClose={() => setShowTaskLinker(false)}
        />
      )}
    </div>
  );
}

function ContentBlock({ block, index, totalBlocks, onUpdate, onDelete, onMoveUp, onMoveDown }) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(block.content || '');
  const textareaRef = useRef(null);

  useEffect(() => { setContent(block.content || ''); }, [block.content]);

  // Auto-resize textarea
  useEffect(() => {
    if (editing && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [editing, content]);

  if (block.type === 'divider') {
    return (
      <div className="group flex items-center gap-2 py-2">
        <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity p-0.5">
          <GripVertical className="w-3.5 h-3.5 text-gray-300" />
        </div>
        <hr className="flex-1 border-gray-200 dark:border-gray-700" />
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {index > 0 && (
            <button onClick={onMoveUp} className="p-0.5 text-gray-300 hover:text-gray-500" title="Yukarı taşı">
              <MoveUp className="w-3 h-3" />
            </button>
          )}
          {index < totalBlocks - 1 && (
            <button onClick={onMoveDown} className="p-0.5 text-gray-300 hover:text-gray-500" title="Aşağı taşı">
              <MoveDown className="w-3 h-3" />
            </button>
          )}
          <button onClick={onDelete} className="p-0.5 text-gray-300 hover:text-red-500">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }

  if (block.type === 'checkbox') {
    let cbData = { text: '', checked: false };
    try { cbData = JSON.parse(block.content || '{}'); } catch { /* */ }

    return (
      <div className="group flex items-center gap-2 py-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/30 px-1 transition-colors">
        <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity p-0.5">
          <GripVertical className="w-3.5 h-3.5 text-gray-300" />
        </div>
        <input
          type="checkbox"
          checked={cbData.checked}
          onChange={() => onUpdate(JSON.stringify({ ...cbData, checked: !cbData.checked }))}
          className="rounded border-gray-300 text-blue-600 w-4 h-4 cursor-pointer"
        />
        <input
          type="text"
          value={cbData.text}
          onChange={e => onUpdate(JSON.stringify({ ...cbData, text: e.target.value }))}
          className={`flex-1 text-sm bg-transparent outline-none ${cbData.checked ? 'line-through text-gray-400 dark:text-gray-500' : 'text-gray-700 dark:text-gray-300'}`}
          placeholder="Metin girin..."
        />
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {index > 0 && (
            <button onClick={onMoveUp} className="p-0.5 text-gray-300 hover:text-gray-500" title="Yukarı taşı">
              <MoveUp className="w-3 h-3" />
            </button>
          )}
          {index < totalBlocks - 1 && (
            <button onClick={onMoveDown} className="p-0.5 text-gray-300 hover:text-gray-500" title="Aşağı taşı">
              <MoveDown className="w-3 h-3" />
            </button>
          )}
          <button onClick={onDelete} className="p-0.5 text-gray-300 hover:text-red-500">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }

  if (block.type === 'image') {
    return (
      <div className="group relative rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/30 px-1 py-1 transition-colors">
        <div className="flex items-start gap-2">
          <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity p-0.5 mt-1">
            <GripVertical className="w-3.5 h-3.5 text-gray-300" />
          </div>
          <div className="flex-1">
            {content ? (
              <div className="relative">
                <img src={content} alt="" className="max-w-full rounded-lg border border-gray-200 dark:border-gray-700" />
                <button
                  onClick={() => { setContent(''); onUpdate(''); }}
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1.5 bg-white/90 dark:bg-gray-800/90 rounded-lg text-gray-400 hover:text-red-500 shadow-sm transition-opacity"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4">
                <input
                  type="text"
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  onBlur={() => onUpdate(content)}
                  onKeyDown={e => e.key === 'Enter' && onUpdate(content)}
                  placeholder="Resim URL'si girin..."
                  className="w-full text-sm bg-transparent text-gray-700 dark:text-gray-300 outline-none"
                />
              </div>
            )}
          </div>
          <div className="flex flex-col items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            {index > 0 && (
              <button onClick={onMoveUp} className="p-0.5 text-gray-300 hover:text-gray-500" title="Yukarı taşı">
                <MoveUp className="w-3 h-3" />
              </button>
            )}
            {index < totalBlocks - 1 && (
              <button onClick={onMoveDown} className="p-0.5 text-gray-300 hover:text-gray-500" title="Aşağı taşı">
                <MoveDown className="w-3 h-3" />
              </button>
            )}
            <button onClick={onDelete} className="p-0.5 text-gray-300 hover:text-red-500">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Text block
  if (editing) {
    return (
      <div className="group flex items-start gap-2 px-1 py-1">
        <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity p-0.5 mt-2">
          <GripVertical className="w-3.5 h-3.5 text-gray-300" />
        </div>
        <textarea
          ref={textareaRef}
          value={content}
          onChange={e => setContent(e.target.value)}
          onBlur={() => { onUpdate(content); setEditing(false); }}
          onKeyDown={e => {
            if (e.key === 'Escape') { setContent(block.content || ''); setEditing(false); }
          }}
          autoFocus
          className="flex-1 text-sm bg-white dark:bg-gray-900 border border-blue-400 rounded-lg px-3 py-2 text-gray-700 dark:text-gray-300 outline-none resize-none overflow-hidden min-h-[60px]"
        />
        <div className="flex flex-col items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity mt-2">
          <button onClick={onDelete} className="p-0.5 text-gray-300 hover:text-red-500">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/30 px-1 py-1 transition-colors">
      <div className="cursor-grab opacity-0 group-hover:opacity-100 transition-opacity p-0.5 mt-1">
        <GripVertical className="w-3.5 h-3.5 text-gray-300" />
      </div>
      <div
        onClick={() => setEditing(true)}
        className="flex-1 text-sm text-gray-700 dark:text-gray-300 cursor-text rounded px-2 py-1 min-h-[28px] whitespace-pre-wrap"
      >
        {content || <span className="text-gray-400 italic">Metin girin...</span>}
      </div>
      <div className="flex flex-col items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity mt-1">
        {index > 0 && (
          <button onClick={onMoveUp} className="p-0.5 text-gray-300 hover:text-gray-500" title="Yukarı taşı">
            <MoveUp className="w-3 h-3" />
          </button>
        )}
        {index < totalBlocks - 1 && (
          <button onClick={onMoveDown} className="p-0.5 text-gray-300 hover:text-gray-500" title="Aşağı taşı">
            <MoveDown className="w-3 h-3" />
          </button>
        )}
        <button onClick={onDelete} className="p-0.5 text-gray-300 hover:text-red-500">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
