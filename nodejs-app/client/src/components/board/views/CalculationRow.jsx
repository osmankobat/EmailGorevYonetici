import { useState } from 'react';
import { Calculator, ChevronDown, X } from 'lucide-react';

const CALC_TYPES = {
  // Universal
  count: { label: 'Sayı', icon: '#', applies: 'all' },
  countEmpty: { label: 'Boş Sayısı', icon: '∅', applies: 'all' },
  countNotEmpty: { label: 'Dolu Sayısı', icon: '✓', applies: 'all' },
  countValues: { label: 'Benzersiz Değer', icon: '◆', applies: 'all' },
  countUniqueValues: { label: 'Tekil Değer', icon: '◇', applies: 'all' },
  // Numeric
  sum: { label: 'Toplam', icon: 'Σ', applies: 'number' },
  average: { label: 'Ortalama', icon: 'x̄', applies: 'number' },
  median: { label: 'Medyan', icon: 'M', applies: 'number' },
  min: { label: 'Minimum', icon: '↓', applies: 'number' },
  max: { label: 'Maksimum', icon: '↑', applies: 'number' },
  range: { label: 'Aralık', icon: '↕', applies: 'number' },
  // Checkbox
  countChecked: { label: 'İşaretli', icon: '☑', applies: 'checkbox' },
  countUnchecked: { label: 'İşaretsiz', icon: '☐', applies: 'checkbox' },
  percentChecked: { label: '% İşaretli', icon: '%☑', applies: 'checkbox' },
  percentUnchecked: { label: '% İşaretsiz', icon: '%☐', applies: 'checkbox' },
  // Date
  earliestDate: { label: 'En Erken', icon: '←', applies: 'date' },
  latestDate: { label: 'En Geç', icon: '→', applies: 'date' },
  dateRange: { label: 'Tarih Aralığı (gün)', icon: '⇔', applies: 'date' }
};

function getApplicableCalcTypes(propType) {
  const types = {};
  for (const [key, val] of Object.entries(CALC_TYPES)) {
    if (val.applies === 'all') {
      types[key] = val;
    } else if (val.applies === 'number' && propType === 'number') {
      types[key] = val;
    } else if (val.applies === 'checkbox' && propType === 'checkbox') {
      types[key] = val;
    } else if (val.applies === 'date' && (propType === 'date' || propType === 'dateTime')) {
      types[key] = val;
    }
  }
  return types;
}

function computeLocally(cards, propertyId, calcType) {
  const values = cards.map(card => {
    const pv = card.propertyValues?.find(v => v.propertyId === propertyId);
    return pv?.value || '';
  });

  const nums = values.map(v => Number(v)).filter(n => !isNaN(n));

  switch (calcType) {
    case 'count': return values.length;
    case 'countEmpty': return values.filter(v => !v || v.trim() === '').length;
    case 'countNotEmpty': return values.filter(v => v && v.trim() !== '').length;
    case 'countValues': return new Set(values.filter(v => v && v.trim() !== '')).size;
    case 'countUniqueValues': return new Set(values.filter(v => v && v.trim() !== '')).size;
    case 'countChecked': return values.filter(v => v === 'true').length;
    case 'countUnchecked': return values.filter(v => v !== 'true').length;
    case 'percentChecked': return values.length ? Math.round((values.filter(v => v === 'true').length / values.length) * 100) + '%' : '0%';
    case 'percentUnchecked': return values.length ? Math.round((values.filter(v => v !== 'true').length / values.length) * 100) + '%' : '0%';
    case 'sum': return nums.reduce((a, b) => a + b, 0);
    case 'average': return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0;
    case 'median': {
      if (!nums.length) return 0;
      const sorted = [...nums].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
    case 'min': return nums.length ? Math.min(...nums) : '-';
    case 'max': return nums.length ? Math.max(...nums) : '-';
    case 'range': return nums.length ? Math.max(...nums) - Math.min(...nums) : '-';
    case 'earliestDate': {
      const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
      if (!dates.length) return '-';
      return new Date(Math.min(...dates)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    }
    case 'latestDate': {
      const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
      if (!dates.length) return '-';
      return new Date(Math.max(...dates)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    }
    case 'dateRange': {
      const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
      if (dates.length < 2) return '-';
      const diff = Math.max(...dates) - Math.min(...dates);
      return Math.round(diff / (1000 * 60 * 60 * 24)) + ' gün';
    }
    default: return '-';
  }
}

export default function CalculationRow({ cards, visibleProps, calculations, onCalculationChange }) {
  const [openMenu, setOpenMenu] = useState(null);

  return (
    <tr className="bg-gray-50/80 dark:bg-gray-900/40 border-t-2 border-gray-300 dark:border-gray-600">
      {/* # column */}
      <td className="sticky left-0 z-10 bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-700 px-3 py-1.5">
        <Calculator className="w-3.5 h-3.5 text-gray-400 mx-auto" />
      </td>
      {/* Title column - show count */}
      <td className="border-r border-gray-200 dark:border-gray-700 px-3 py-1.5">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums">
          Sayı: {cards.length}
        </span>
      </td>
      {/* Property columns */}
      {visibleProps.map(prop => {
        const calcType = calculations[prop.id];
        const applicable = getApplicableCalcTypes(prop.type);
        const result = calcType ? computeLocally(cards, prop.id, calcType) : null;
        const calcInfo = calcType ? CALC_TYPES[calcType] : null;

        return (
          <td
            key={prop.id}
            className="border-r border-gray-200 dark:border-gray-700 px-3 py-1.5 relative"
          >
            {calcType && result !== null ? (
              <button
                onClick={() => setOpenMenu(openMenu === prop.id ? null : prop.id)}
                className="flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 tabular-nums group"
              >
                <span className="text-[10px] text-blue-400 dark:text-blue-500">{calcInfo?.icon}</span>
                <span>{result}</span>
                <X
                  className="w-3 h-3 opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 ml-0.5"
                  onClick={e => { e.stopPropagation(); onCalculationChange(prop.id, null); }}
                />
              </button>
            ) : (
              <button
                onClick={() => setOpenMenu(openMenu === prop.id ? null : prop.id)}
                className="text-[11px] text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400 flex items-center gap-1 transition-colors"
              >
                <Calculator className="w-3 h-3" />
                Hesapla
              </button>
            )}

            {/* Calculation type dropdown */}
            {openMenu === prop.id && (
              <div className="absolute left-0 bottom-full mb-1 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-2xl z-30 py-1 max-h-64 overflow-y-auto">
                <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">
                  Hesaplama Seç
                </div>
                {calcType && (
                  <button
                    onClick={() => { onCalculationChange(prop.id, null); setOpenMenu(null); }}
                    className="w-full text-left px-3 py-1.5 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                  >
                    <X className="w-3 h-3" /> Kaldır
                  </button>
                )}
                <div className="border-t border-gray-100 dark:border-gray-700 my-1" />
                {Object.entries(applicable).map(([key, val]) => (
                  <button
                    key={key}
                    onClick={() => { onCalculationChange(prop.id, key); setOpenMenu(null); }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 ${
                      calcType === key
                        ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <span className="w-5 text-center text-gray-400">{val.icon}</span>
                    {val.label}
                    {calcType === key && <span className="ml-auto text-blue-600">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </td>
        );
      })}
      {/* Action column */}
      <td className="px-1 py-1.5" />
    </tr>
  );
}
