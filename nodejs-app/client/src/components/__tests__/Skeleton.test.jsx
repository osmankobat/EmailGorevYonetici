import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import Skeleton, {
  SkeletonBase,
  SkeletonText,
  SkeletonCard,
  SkeletonTable,
  SkeletonTaskCard,
  SkeletonList,
} from '../Skeleton';

describe('SkeletonBase', () => {
  it('should render without crashing', () => {
    const { container } = render(<SkeletonBase />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should have pulse animation class', () => {
    const { container } = render(<SkeletonBase />);
    expect(container.firstChild.className).toContain('animate-pulse');
  });

  it('should have background color classes', () => {
    const { container } = render(<SkeletonBase />);
    expect(container.firstChild.className).toContain('bg-gray-200');
  });

  it('should have rounded class', () => {
    const { container } = render(<SkeletonBase />);
    expect(container.firstChild.className).toContain('rounded');
  });

  it('should apply custom className', () => {
    const { container } = render(<SkeletonBase className="w-20 h-10" />);
    expect(container.firstChild.className).toContain('w-20');
    expect(container.firstChild.className).toContain('h-10');
  });
});

describe('SkeletonText', () => {
  it('should render 3 lines by default', () => {
    const { container } = render(<SkeletonText />);
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines).toHaveLength(3);
  });

  it('should render the specified number of lines', () => {
    const { container } = render(<SkeletonText lines={5} />);
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines).toHaveLength(5);
  });

  it('should render a single line', () => {
    const { container } = render(<SkeletonText lines={1} />);
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines).toHaveLength(1);
  });

  it('should make the last line shorter (w-3/4)', () => {
    const { container } = render(<SkeletonText lines={3} />);
    const lines = container.querySelectorAll('.animate-pulse');
    const lastLine = lines[lines.length - 1];
    expect(lastLine.className).toContain('w-3/4');
  });

  it('should make non-last lines full width', () => {
    const { container } = render(<SkeletonText lines={3} />);
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines[0].className).toContain('w-full');
    expect(lines[1].className).toContain('w-full');
  });

  it('should apply custom className to the container', () => {
    const { container } = render(<SkeletonText className="my-class" />);
    expect(container.firstChild.className).toContain('my-class');
  });

  it('should have spacing between lines', () => {
    const { container } = render(<SkeletonText />);
    expect(container.firstChild.className).toContain('space-y-2');
  });
});

describe('SkeletonCard', () => {
  it('should render without crashing', () => {
    const { container } = render(<SkeletonCard />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should have card styling with shadow', () => {
    const { container } = render(<SkeletonCard />);
    expect(container.firstChild.className).toContain('shadow');
    expect(container.firstChild.className).toContain('rounded-lg');
  });

  it('should contain a circular avatar skeleton', () => {
    const { container } = render(<SkeletonCard />);
    const circularElement = container.querySelector('.rounded-full');
    expect(circularElement).toBeInTheDocument();
  });

  it('should contain text skeleton lines', () => {
    const { container } = render(<SkeletonCard />);
    const pulseElements = container.querySelectorAll('.animate-pulse');
    // Avatar + 2 header lines + 2 text lines (from SkeletonText lines=2)
    expect(pulseElements.length).toBeGreaterThanOrEqual(4);
  });

  it('should apply custom className', () => {
    const { container } = render(<SkeletonCard className="extra-class" />);
    expect(container.firstChild.className).toContain('extra-class');
  });
});

describe('SkeletonTable', () => {
  it('should render without crashing', () => {
    const { container } = render(<SkeletonTable />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should render default 5 rows', () => {
    const { container } = render(<SkeletonTable />);
    // 1 header row + 5 body rows = 6 total flex rows
    const rows = container.querySelectorAll('.flex.gap-4');
    expect(rows).toHaveLength(6);
  });

  it('should render custom number of rows', () => {
    const { container } = render(<SkeletonTable rows={3} />);
    // 1 header + 3 body rows = 4 total
    const rows = container.querySelectorAll('.flex.gap-4');
    expect(rows).toHaveLength(4);
  });

  it('should render default 4 columns in each row', () => {
    const { container } = render(<SkeletonTable />);
    // Check header row has 4 skeleton items
    const headerRow = container.querySelector('.border-b');
    const headerCols = headerRow.querySelectorAll('.animate-pulse');
    expect(headerCols).toHaveLength(4);
  });

  it('should render custom number of columns', () => {
    const { container } = render(<SkeletonTable cols={6} />);
    const headerRow = container.querySelector('.border-b');
    const headerCols = headerRow.querySelectorAll('.animate-pulse');
    expect(headerCols).toHaveLength(6);
  });

  it('should have card styling', () => {
    const { container } = render(<SkeletonTable />);
    expect(container.firstChild.className).toContain('rounded-lg');
    expect(container.firstChild.className).toContain('shadow');
  });
});

describe('SkeletonTaskCard', () => {
  it('should render without crashing', () => {
    const { container } = render(<SkeletonTaskCard />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should have card styling', () => {
    const { container } = render(<SkeletonTaskCard />);
    expect(container.firstChild.className).toContain('rounded-lg');
    expect(container.firstChild.className).toContain('shadow');
  });

  it('should contain rounded-full tag skeletons', () => {
    const { container } = render(<SkeletonTaskCard />);
    const roundedFullElements = container.querySelectorAll('.rounded-full');
    expect(roundedFullElements.length).toBeGreaterThanOrEqual(2);
  });

  it('should contain multiple pulse elements', () => {
    const { container } = render(<SkeletonTaskCard />);
    const pulseElements = container.querySelectorAll('.animate-pulse');
    expect(pulseElements.length).toBeGreaterThanOrEqual(4);
  });
});

describe('SkeletonList', () => {
  it('should render without crashing', () => {
    const { container } = render(<SkeletonList />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should render 5 task cards by default', () => {
    const { container } = render(<SkeletonList />);
    // Each SkeletonTaskCard has a top-level div with shadow class
    const cards = container.querySelectorAll('.shadow');
    expect(cards).toHaveLength(5);
  });

  it('should render custom number of task cards', () => {
    const { container } = render(<SkeletonList count={3} />);
    const cards = container.querySelectorAll('.shadow');
    expect(cards).toHaveLength(3);
  });

  it('should have spacing between cards', () => {
    const { container } = render(<SkeletonList />);
    expect(container.firstChild.className).toContain('space-y-4');
  });
});

describe('Skeleton (default export)', () => {
  it('should render SkeletonText for variant="text"', () => {
    const { container } = render(<Skeleton variant="text" lines={2} />);
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines).toHaveLength(2);
  });

  it('should render SkeletonCard for variant="card"', () => {
    const { container } = render(<Skeleton variant="card" />);
    const circular = container.querySelector('.rounded-full');
    expect(circular).toBeInTheDocument();
    expect(container.firstChild.className).toContain('shadow');
  });

  it('should render SkeletonTable for variant="table"', () => {
    const { container } = render(<Skeleton variant="table" rows={2} cols={3} />);
    const rows = container.querySelectorAll('.flex.gap-4');
    // 1 header + 2 body rows
    expect(rows).toHaveLength(3);
  });

  it('should render SkeletonTaskCard for variant="task"', () => {
    const { container } = render(<Skeleton variant="task" />);
    expect(container.firstChild.className).toContain('shadow');
    const roundedFullElements = container.querySelectorAll('.rounded-full');
    expect(roundedFullElements.length).toBeGreaterThanOrEqual(2);
  });

  it('should render SkeletonList for variant="list"', () => {
    const { container } = render(<Skeleton variant="list" count={2} />);
    const cards = container.querySelectorAll('.shadow');
    expect(cards).toHaveLength(2);
  });

  it('should render SkeletonBase for unknown variant', () => {
    const { container } = render(<Skeleton variant="unknown" className="w-20 h-20" />);
    expect(container.firstChild.className).toContain('animate-pulse');
    expect(container.firstChild.className).toContain('w-20');
  });

  it('should default to text variant', () => {
    const { container } = render(<Skeleton />);
    // Default text variant renders 3 lines
    const lines = container.querySelectorAll('.animate-pulse');
    expect(lines).toHaveLength(3);
  });
});
