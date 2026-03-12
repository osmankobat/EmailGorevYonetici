import { useState, useEffect } from 'react';
import { Check, X, Calendar, Link, Mail, Phone, User, ChevronDown } from 'lucide-react';
import { useBoardStore } from '../../store/boardStore';
import api from '../../services/api';

const COLORS = {
  '#94a3b8': 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  '#3b82f6': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  '#22c55e': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  '#ef4444': 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  '#f59e0b': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  '#f97316': 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  '#8b5cf6': 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  '#ec4899': 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300',
  '#06b6d4': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  '#84cc16': 'bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300'
};

function getColorClass(color) {
  return COLORS[color] || 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300';
}

export default function PropertyValueCell({ property, value, onChange, readOnly = false, compact = false }) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);

  if (!property) return null;

  const handleStartEdit = () => {
    if (readOnly) return;
    setEditValue(value || '');
    setEditing(true);
  };

  const handleSave = () => {
    if (editValue !== (value || '')) {
      onChange?.(editValue);
    }
    setEditing(false);
  };

  const handleCancel = () => {
    setEditing(false);
  };

  let options = [];
  try { options = JSON.parse(property.options || '[]'); } catch { /* */ }

  // Read-only computed types
  if (['createdTime', 'updatedTime', 'createdBy', 'updatedBy'].includes(property.type)) {
    return (
      <span className="text-xs text-gray-400 dark:text-gray-500 italic">
        {value || '-'}
      </span>
    );
  }

  // Checkbox
  if (property.type === 'checkbox') {
    return (
      <button
        onClick={() => !readOnly && onChange?.(value === 'true' ? 'false' : 'true')}
        className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
          value === 'true'
            ? 'bg-blue-600 border-blue-600 text-white'
            : 'border-gray-300 dark:border-gray-600 hover:border-blue-400'
        }`}
        disabled={readOnly}
      >
        {value === 'true' && <Check className="w-3 h-3" />}
      </button>
    );
  }

  // Select
  if (property.type === 'select') {
    const selectedOpt = options.find(o => o.value === value);
    return (
      <div className="relative">
        <button
          onClick={() => !readOnly && setShowDropdown(!showDropdown)}
          className={`flex items-center gap-1 text-xs rounded-full px-2 py-0.5 ${
            selectedOpt ? getColorClass(selectedOpt.color) : 'text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
          disabled={readOnly}
        >
          {selectedOpt?.value || (compact ? '-' : 'Seç...')}
          {!readOnly && <ChevronDown className="w-3 h-3" />}
        </button>
        {showDropdown && (
          <div className="absolute left-0 top-full mt-1 w-40 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 py-1 max-h-48 overflow-y-auto">
            <button
              onClick={() => { onChange?.(''); setShowDropdown(false); }}
              className="w-full text-left px-3 py-1.5 text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              Temizle
            </button>
            {options.map(opt => (
              <button
                key={opt.id}
                onClick={() => { onChange?.(opt.value); setShowDropdown(false); }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2"
              >
                <span className={`inline-block px-1.5 py-0.5 rounded-full ${getColorClass(opt.color)}`}>
                  {opt.value}
                </span>
                {value === opt.value && <Check className="w-3 h-3 text-blue-600 ml-auto" />}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // MultiSelect
  if (property.type === 'multiSelect') {
    let selected = [];
    try { selected = JSON.parse(value || '[]'); } catch { /* */ }

    const toggleOption = (optValue) => {
      const next = selected.includes(optValue)
        ? selected.filter(v => v !== optValue)
        : [...selected, optValue];
      onChange?.(JSON.stringify(next));
    };

    return (
      <div className="relative">
        <button
          onClick={() => !readOnly && setShowDropdown(!showDropdown)}
          className="flex items-center gap-1 flex-wrap"
          disabled={readOnly}
        >
          {selected.length > 0 ? selected.map(val => {
            const opt = options.find(o => o.value === val);
            return (
              <span key={val} className={`text-xs rounded-full px-2 py-0.5 ${opt ? getColorClass(opt.color) : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}`}>
                {val}
              </span>
            );
          }) : (
            <span className="text-xs text-gray-400">{compact ? '-' : 'Seç...'}</span>
          )}
        </button>
        {showDropdown && (
          <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 py-1 max-h-48 overflow-y-auto">
            {options.map(opt => (
              <button
                key={opt.id}
                onClick={() => toggleOption(opt.value)}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2"
              >
                <input type="checkbox" checked={selected.includes(opt.value)} readOnly className="rounded border-gray-300 text-blue-600 w-3 h-3" />
                <span className={`px-1.5 py-0.5 rounded-full ${getColorClass(opt.color)}`}>{opt.value}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Date / DateTime
  if (property.type === 'date' || property.type === 'dateTime') {
    if (editing) {
      return (
        <input
          type={property.type === 'dateTime' ? 'datetime-local' : 'date'}
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={handleSave}
          autoFocus
          className="text-xs border border-blue-400 rounded px-2 py-1 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
        />
      );
    }
    const display = value ? new Date(value).toLocaleDateString('tr-TR', property.type === 'dateTime' ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    return (
      <button onClick={handleStartEdit} className="text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 flex items-center gap-1" disabled={readOnly}>
        {display || (compact ? '-' : <><Calendar className="w-3 h-3" /> Tarih seç</>)}
      </button>
    );
  }

  // Number
  if (property.type === 'number') {
    if (editing) {
      return (
        <input
          type="number"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
          className="text-xs border border-blue-400 rounded px-2 py-1 w-24 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
        />
      );
    }
    return (
      <button onClick={handleStartEdit} className="text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 tabular-nums" disabled={readOnly}>
        {value || (compact ? '-' : '0')}
      </button>
    );
  }

  // URL
  if (property.type === 'url') {
    if (editing) {
      return (
        <input
          type="url"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
          placeholder="https://..."
          className="text-xs border border-blue-400 rounded px-2 py-1 w-48 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
        />
      );
    }
    return value ? (
      <a href={value} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 truncate max-w-[150px]">
        <Link className="w-3 h-3 flex-shrink-0" /> {value}
      </a>
    ) : (
      <button onClick={handleStartEdit} className="text-xs text-gray-400 hover:text-blue-600 flex items-center gap-1" disabled={readOnly}>
        {compact ? '-' : <><Link className="w-3 h-3" /> URL ekle</>}
      </button>
    );
  }

  // Email
  if (property.type === 'email') {
    if (editing) {
      return (
        <input
          type="email"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
          className="text-xs border border-blue-400 rounded px-2 py-1 w-48 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
        />
      );
    }
    return value ? (
      <a href={`mailto:${value}`} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
        <Mail className="w-3 h-3" /> {value}
      </a>
    ) : (
      <button onClick={handleStartEdit} className="text-xs text-gray-400" disabled={readOnly}>{compact ? '-' : 'Email...'}</button>
    );
  }

  // Phone
  if (property.type === 'phone') {
    if (editing) {
      return (
        <input
          type="tel"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
          className="text-xs border border-blue-400 rounded px-2 py-1 w-40 bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
        />
      );
    }
    return value ? (
      <a href={`tel:${value}`} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
        <Phone className="w-3 h-3" /> {value}
      </a>
    ) : (
      <button onClick={handleStartEdit} className="text-xs text-gray-400" disabled={readOnly}>{compact ? '-' : 'Tel...'}</button>
    );
  }

  // Person — member picker dropdown
  if (property.type === 'person') {
    return (
      <PersonPicker value={value} onChange={onChange} readOnly={readOnly} compact={compact} />
    );
  }

  // Text (default)
  if (editing) {
    return (
      <input
        type="text"
        value={editValue}
        onChange={e => setEditValue(e.target.value)}
        onBlur={handleSave}
        onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') handleCancel(); }}
        autoFocus
        className="text-xs border border-blue-400 rounded px-2 py-1 w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none"
      />
    );
  }
  return (
    <button
      onClick={handleStartEdit}
      className="text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 text-left truncate max-w-[200px]"
      disabled={readOnly}
    >
      {value || (compact ? '-' : 'Metin girin...')}
    </button>
  );
}

function PersonPicker({ value, onChange, readOnly, compact }) {
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState([]);
  const { currentBoard } = useBoardStore();

  useEffect(() => {
    if (open && currentBoard?.id) {
      api.get(`/boards/${currentBoard.id}/members`)
        .then(res => setMembers(res.data))
        .catch(() => {});
    }
  }, [open, currentBoard?.id]);

  const selectedMember = members.find(m => String(m.user?.id) === String(value));
  const displayName = selectedMember?.user?.fullName || selectedMember?.user?.username || value;

  return (
    <div className="relative">
      <button
        onClick={() => !readOnly && setOpen(!open)}
        className="text-xs text-gray-600 dark:text-gray-400 hover:text-blue-600 flex items-center gap-1"
        disabled={readOnly}
      >
        {value ? (
          <>
            <span className="w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[10px] font-bold flex-shrink-0">
              {(displayName || '?')[0].toUpperCase()}
            </span>
            {displayName}
          </>
        ) : (
          <>{compact ? '-' : <><User className="w-3 h-3" /> Kişi seç</>}</>
        )}
        {!readOnly && <ChevronDown className="w-3 h-3" />}
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30 py-1 max-h-48 overflow-y-auto">
          <button
            onClick={() => { onChange?.(''); setOpen(false); }}
            className="w-full text-left px-3 py-1.5 text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Temizle
          </button>
          {members.map(m => (
            <button
              key={m.user?.id}
              onClick={() => { onChange?.(String(m.user?.id)); setOpen(false); }}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2"
            >
              <span className="w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[10px] font-bold">
                {(m.user?.fullName || m.user?.username || '?')[0].toUpperCase()}
              </span>
              {m.user?.fullName || m.user?.username}
              {String(m.user?.id) === String(value) && <Check className="w-3 h-3 text-blue-600 ml-auto" />}
            </button>
          ))}
          {members.length === 0 && (
            <p className="px-3 py-2 text-xs text-gray-400">Üye bulunamadı</p>
          )}
        </div>
      )}
    </div>
  );
}
