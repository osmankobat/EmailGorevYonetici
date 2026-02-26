import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProgressBar, { CircularProgress } from '../ProgressBar';

describe('ProgressBar', () => {
  describe('rendering', () => {
    it('should render without crashing', () => {
      const { container } = render(<ProgressBar />);
      expect(container.firstChild).toBeInTheDocument();
    });

    it('should render a progressbar role element', () => {
      render(<ProgressBar value={50} />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar).toBeInTheDocument();
    });

    it('should set correct aria attributes', () => {
      render(<ProgressBar value={30} max={100} />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar).toHaveAttribute('aria-valuenow', '30');
      expect(progressbar).toHaveAttribute('aria-valuemin', '0');
      expect(progressbar).toHaveAttribute('aria-valuemax', '100');
    });
  });

  describe('percentage display', () => {
    it('should display percentage label by default', () => {
      render(<ProgressBar value={50} max={100} />);
      expect(screen.getByText('50%')).toBeInTheDocument();
    });

    it('should display correct rounded percentage', () => {
      render(<ProgressBar value={33} max={100} />);
      expect(screen.getByText('33%')).toBeInTheDocument();
    });

    it('should display 0% for zero value', () => {
      render(<ProgressBar value={0} max={100} />);
      expect(screen.getByText('0%')).toBeInTheDocument();
    });

    it('should display 100% for full value', () => {
      render(<ProgressBar value={100} max={100} />);
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('should cap percentage at 100% even if value exceeds max', () => {
      render(<ProgressBar value={150} max={100} />);
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('should floor percentage at 0% for negative values', () => {
      render(<ProgressBar value={-10} max={100} />);
      expect(screen.getByText('0%')).toBeInTheDocument();
    });

    it('should hide label when showLabel is false', () => {
      render(<ProgressBar value={50} max={100} showLabel={false} />);
      expect(screen.queryByText('50%')).not.toBeInTheDocument();
    });

    it('should calculate percentage correctly with custom max', () => {
      render(<ProgressBar value={25} max={50} />);
      expect(screen.getByText('50%')).toBeInTheDocument();
    });
  });

  describe('progress bar width', () => {
    it('should set correct width style based on percentage', () => {
      const { container } = render(<ProgressBar value={75} max={100} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.style.width).toBe('75%');
    });

    it('should set 0% width for zero value', () => {
      const { container } = render(<ProgressBar value={0} max={100} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.style.width).toBe('0%');
    });

    it('should cap width at 100% for overflow value', () => {
      render(<ProgressBar value={200} max={100} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.style.width).toBe('100%');
    });
  });

  describe('color variants', () => {
    it('should use blue color by default', () => {
      render(<ProgressBar value={50} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-blue-600');
    });

    it('should apply green color', () => {
      render(<ProgressBar value={50} color="green" />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-green-600');
    });

    it('should apply red color', () => {
      render(<ProgressBar value={50} color="red" />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-red-600');
    });

    it('should apply yellow color', () => {
      render(<ProgressBar value={50} color="yellow" />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-yellow-500');
    });

    it('should apply purple color', () => {
      render(<ProgressBar value={50} color="purple" />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-purple-600');
    });

    it('should apply gradient color', () => {
      render(<ProgressBar value={50} color="gradient" />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('bg-gradient-to-r');
    });
  });

  describe('size variants', () => {
    it('should use md size by default (h-3)', () => {
      render(<ProgressBar value={50} />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar.className).toContain('h-3');
    });

    it('should apply xs size (h-1)', () => {
      render(<ProgressBar value={50} size="xs" />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar.className).toContain('h-1');
    });

    it('should apply sm size (h-2)', () => {
      render(<ProgressBar value={50} size="sm" />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar.className).toContain('h-2');
    });

    it('should apply lg size (h-4)', () => {
      render(<ProgressBar value={50} size="lg" />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar.className).toContain('h-4');
    });

    it('should apply xl size (h-6)', () => {
      render(<ProgressBar value={50} size="xl" />);
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar.className).toContain('h-6');
    });
  });

  describe('animation', () => {
    it('should have shimmer animation by default', () => {
      render(<ProgressBar value={50} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      expect(fill.className).toContain('overflow-hidden');
      // Check for the shimmer div inside
      const shimmer = fill.querySelector('.animate-shimmer');
      expect(shimmer).toBeInTheDocument();
    });

    it('should not have shimmer when animated is false', () => {
      render(<ProgressBar value={50} animated={false} />);
      const progressbar = screen.getByRole('progressbar');
      const fill = progressbar.firstChild;
      const shimmer = fill.querySelector('.animate-shimmer');
      expect(shimmer).toBeNull();
    });
  });

  describe('custom className', () => {
    it('should apply custom className to wrapper', () => {
      const { container } = render(<ProgressBar value={50} className="my-class" />);
      expect(container.firstChild.className).toContain('my-class');
    });
  });
});

describe('CircularProgress', () => {
  it('should render without crashing', () => {
    const { container } = render(<CircularProgress />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should render an SVG element', () => {
    const { container } = render(<CircularProgress value={50} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('should render two circles (background and progress)', () => {
    const { container } = render(<CircularProgress value={50} />);
    const circles = container.querySelectorAll('circle');
    expect(circles).toHaveLength(2);
  });

  it('should show percentage value by default', () => {
    render(<CircularProgress value={50} max={100} />);
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('should hide value when showValue is false', () => {
    render(<CircularProgress value={50} max={100} showValue={false} />);
    expect(screen.queryByText('50%')).not.toBeInTheDocument();
  });

  it('should cap percentage at 100%', () => {
    render(<CircularProgress value={200} max={100} />);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('should floor percentage at 0%', () => {
    render(<CircularProgress value={-50} max={100} />);
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('should set correct SVG dimensions based on size prop', () => {
    const { container } = render(<CircularProgress value={50} size={120} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '120');
    expect(svg).toHaveAttribute('height', '120');
  });

  it('should apply custom className', () => {
    const { container } = render(<CircularProgress value={50} className="test-class" />);
    expect(container.firstChild.className).toContain('test-class');
  });

  it('should apply the correct color class', () => {
    const { container } = render(<CircularProgress value={50} color="green" />);
    const circles = container.querySelectorAll('circle');
    const progressCircle = circles[1]; // second circle is the progress
    expect(progressCircle.getAttribute('class')).toContain('text-green-600');
  });
});
