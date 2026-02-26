export function SkeletonBase({ className = '' }) {
  return (
    <div className={`animate-pulse bg-gray-200 dark:bg-gray-700 rounded ${className}`} />
  );
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBase
          key={i}
          className={`h-4 ${i === lines - 1 ? 'w-3/4' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg p-4 shadow ${className}`}>
      <div className="flex items-center gap-3 mb-4">
        <SkeletonBase className="w-10 h-10 rounded-full" />
        <div className="flex-1">
          <SkeletonBase className="h-4 w-1/2 mb-2" />
          <SkeletonBase className="h-3 w-1/3" />
        </div>
      </div>
      <SkeletonText lines={2} />
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 4 }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
      {/* Header */}
      <div className="flex gap-4 p-4 border-b border-gray-200 dark:border-gray-700">
        {Array.from({ length: cols }).map((_, i) => (
          <SkeletonBase key={i} className="h-4 flex-1" />
        ))}
      </div>
      {/* Rows */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="flex gap-4 p-4 border-b border-gray-100 dark:border-gray-700 last:border-0"
        >
          {Array.from({ length: cols }).map((_, colIndex) => (
            <SkeletonBase key={colIndex} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonTaskCard() {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-4 shadow">
      <div className="flex justify-between items-start mb-3">
        <SkeletonBase className="h-5 w-2/3" />
        <SkeletonBase className="h-6 w-16 rounded-full" />
      </div>
      <SkeletonText lines={2} className="mb-3" />
      <div className="flex gap-2">
        <SkeletonBase className="h-6 w-20 rounded-full" />
        <SkeletonBase className="h-6 w-16 rounded-full" />
      </div>
    </div>
  );
}

export function SkeletonList({ count = 5 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonTaskCard key={i} />
      ))}
    </div>
  );
}

export default function Skeleton({ variant = 'text', ...props }) {
  switch (variant) {
    case 'text':
      return <SkeletonText {...props} />;
    case 'card':
      return <SkeletonCard {...props} />;
    case 'table':
      return <SkeletonTable {...props} />;
    case 'task':
      return <SkeletonTaskCard {...props} />;
    case 'list':
      return <SkeletonList {...props} />;
    default:
      return <SkeletonBase {...props} />;
  }
}
