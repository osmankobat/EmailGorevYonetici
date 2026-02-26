import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Toast, { ToastContainer } from '../Toast';

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('rendering', () => {
    it('should render with the provided message', () => {
      render(<Toast message="Operation successful" />);
      expect(screen.getByText('Operation successful')).toBeInTheDocument();
    });

    it('should render a close button', () => {
      render(<Toast message="Close me" />);
      // The close button contains an SVG x icon
      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('type variants', () => {
    it('should render with success styling', () => {
      const { container } = render(<Toast message="Success!" type="success" />);
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('bg-green-500');
    });

    it('should render with error styling', () => {
      const { container } = render(<Toast message="Error!" type="error" />);
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('bg-red-500');
    });

    it('should render with warning styling', () => {
      const { container } = render(<Toast message="Warning!" type="warning" />);
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('bg-yellow-500');
    });

    it('should render with info styling (default)', () => {
      const { container } = render(<Toast message="Info" type="info" />);
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('bg-blue-500');
    });

    it('should default to info type when no type is provided', () => {
      const { container } = render(<Toast message="Default type" />);
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('bg-blue-500');
    });
  });

  describe('type icons', () => {
    it('should render an SVG icon for each type', () => {
      const types = ['success', 'error', 'warning', 'info'];
      types.forEach((type) => {
        const { container, unmount } = render(<Toast message={`${type} toast`} type={type} />);
        const svgs = container.querySelectorAll('svg');
        // Should have at least the type icon and the close button icon
        expect(svgs.length).toBeGreaterThanOrEqual(2);
        unmount();
      });
    });
  });

  describe('auto-dismiss', () => {
    it('should call onClose after the default duration (3000ms)', () => {
      const onClose = vi.fn();
      render(<Toast message="Auto dismiss" onClose={onClose} />);

      // Fast-forward to just before the exit animation starts
      act(() => {
        vi.advanceTimersByTime(3000);
      });

      // The exit animation takes 300ms
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('should call onClose after custom duration', () => {
      const onClose = vi.fn();
      render(<Toast message="Custom duration" duration={5000} onClose={onClose} />);

      // Should NOT have been called before 5000ms
      act(() => {
        vi.advanceTimersByTime(4999);
      });
      expect(onClose).not.toHaveBeenCalled();

      // After 5000ms, the exit animation begins
      act(() => {
        vi.advanceTimersByTime(1);
      });

      // Then 300ms for exit animation
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('should not be visible after auto-dismiss', () => {
      const { container } = render(<Toast message="Will disappear" duration={1000} />);

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      act(() => {
        vi.advanceTimersByTime(300);
      });

      // After auto-dismiss, the component returns null
      expect(container.firstChild).toBeNull();
    });
  });

  describe('close button', () => {
    it('should trigger exit animation and call onClose when close button is clicked', () => {
      const onClose = vi.fn();
      render(<Toast message="Click to close" onClose={onClose} />);

      const closeButton = screen.getByRole('button');
      fireEvent.click(closeButton);

      // onClose is called after 300ms animation delay
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('should add exit animation classes when close button is clicked', () => {
      const { container } = render(<Toast message="Exiting" />);

      const closeButton = screen.getByRole('button');
      fireEvent.click(closeButton);

      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('translate-x-full');
      expect(toastEl.className).toContain('opacity-0');
    });
  });

  describe('exit animation', () => {
    it('should apply exiting classes before disappearing', () => {
      const { container } = render(<Toast message="Animating" duration={1000} />);

      // Before the timer fires, no exit classes
      const toastEl = container.firstChild;
      expect(toastEl.className).toContain('translate-x-0');
      expect(toastEl.className).toContain('opacity-100');

      // After duration, exit classes should be applied
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(toastEl.className).toContain('translate-x-full');
      expect(toastEl.className).toContain('opacity-0');
    });
  });
});

describe('ToastContainer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should render multiple toasts', () => {
    const toasts = [
      { id: '1', message: 'Toast 1', type: 'success' },
      { id: '2', message: 'Toast 2', type: 'error' },
      { id: '3', message: 'Toast 3', type: 'info' },
    ];
    const removeToast = vi.fn();

    render(<ToastContainer toasts={toasts} removeToast={removeToast} />);

    expect(screen.getByText('Toast 1')).toBeInTheDocument();
    expect(screen.getByText('Toast 2')).toBeInTheDocument();
    expect(screen.getByText('Toast 3')).toBeInTheDocument();
  });

  it('should render no toasts when the list is empty', () => {
    const { container } = render(<ToastContainer toasts={[]} removeToast={vi.fn()} />);
    // The container div exists but has no toast children
    expect(container.querySelector('.flex.flex-col')).toBeInTheDocument();
  });

  it('should call removeToast when a toast auto-dismisses', () => {
    const removeToast = vi.fn();
    const toasts = [{ id: 'toast-1', message: 'Will auto-close', type: 'info', duration: 2000 }];

    render(<ToastContainer toasts={toasts} removeToast={removeToast} />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(removeToast).toHaveBeenCalledWith('toast-1');
  });
});
