import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LoadingSpinner, { LoadingOverlay, LoadingButton } from '../LoadingSpinner';

describe('LoadingSpinner', () => {
  describe('rendering', () => {
    it('should render without crashing', () => {
      const { container } = render(<LoadingSpinner />);
      expect(container.firstChild).toBeInTheDocument();
    });

    it('should render a spinner div with animate-spin class', () => {
      const { container } = render(<LoadingSpinner />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner).toBeInTheDocument();
    });

    it('should have centered flex container', () => {
      const { container } = render(<LoadingSpinner />);
      const wrapper = container.firstChild;
      expect(wrapper.className).toContain('flex');
      expect(wrapper.className).toContain('items-center');
      expect(wrapper.className).toContain('justify-center');
    });
  });

  describe('size variants', () => {
    it('should render with xs size (w-4 h-4)', () => {
      const { container } = render(<LoadingSpinner size="xs" />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('w-4');
      expect(spinner.className).toContain('h-4');
    });

    it('should render with sm size (w-6 h-6)', () => {
      const { container } = render(<LoadingSpinner size="sm" />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('w-6');
      expect(spinner.className).toContain('h-6');
    });

    it('should render with md size by default (w-8 h-8)', () => {
      const { container } = render(<LoadingSpinner />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('w-8');
      expect(spinner.className).toContain('h-8');
    });

    it('should render with lg size (w-12 h-12)', () => {
      const { container } = render(<LoadingSpinner size="lg" />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('w-12');
      expect(spinner.className).toContain('h-12');
    });

    it('should render with xl size (w-16 h-16)', () => {
      const { container } = render(<LoadingSpinner size="xl" />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('w-16');
      expect(spinner.className).toContain('h-16');
    });
  });

  describe('custom className', () => {
    it('should apply additional className to the wrapper', () => {
      const { container } = render(<LoadingSpinner className="my-custom-class" />);
      const wrapper = container.firstChild;
      expect(wrapper.className).toContain('my-custom-class');
    });

    it('should have empty className by default', () => {
      const { container } = render(<LoadingSpinner />);
      const wrapper = container.firstChild;
      // The default classes should still be present
      expect(wrapper.className).toContain('flex');
    });
  });

  describe('spinner styling', () => {
    it('should have border styling for the spinner effect', () => {
      const { container } = render(<LoadingSpinner />);
      const spinner = container.querySelector('.animate-spin');
      expect(spinner.className).toContain('border-4');
      expect(spinner.className).toContain('rounded-full');
      expect(spinner.className).toContain('border-t-blue-600');
    });
  });
});

describe('LoadingOverlay', () => {
  it('should render with default message', () => {
    render(<LoadingOverlay />);
    expect(screen.getByText('Yukleniyor...')).toBeInTheDocument();
  });

  it('should render with custom message', () => {
    render(<LoadingOverlay message="Please wait..." />);
    expect(screen.getByText('Please wait...')).toBeInTheDocument();
  });

  it('should render with a large spinner', () => {
    const { container } = render(<LoadingOverlay />);
    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();
    // lg size = w-12 h-12
    expect(spinner.className).toContain('w-12');
    expect(spinner.className).toContain('h-12');
  });

  it('should have a full-screen overlay background', () => {
    const { container } = render(<LoadingOverlay />);
    const overlay = container.firstChild;
    expect(overlay.className).toContain('fixed');
    expect(overlay.className).toContain('inset-0');
    expect(overlay.className).toContain('z-50');
  });
});

describe('LoadingButton', () => {
  it('should render children when not loading', () => {
    render(<LoadingButton loading={false}>Submit</LoadingButton>);
    const buttonText = screen.getByText('Submit');
    expect(buttonText).toBeInTheDocument();
    expect(buttonText.className).not.toContain('invisible');
  });

  it('should show spinner and hide children when loading', () => {
    const { container } = render(<LoadingButton loading={true}>Submit</LoadingButton>);
    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();

    const buttonText = screen.getByText('Submit');
    expect(buttonText.className).toContain('invisible');
  });

  it('should be disabled when loading', () => {
    render(<LoadingButton loading={true}>Submit</LoadingButton>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });

  it('should be disabled when disabled prop is true', () => {
    render(<LoadingButton loading={false} disabled={true}>Submit</LoadingButton>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });

  it('should not be disabled when not loading and not disabled', () => {
    render(<LoadingButton loading={false}>Submit</LoadingButton>);
    const button = screen.getByRole('button');
    expect(button).not.toBeDisabled();
  });

  it('should apply cursor-wait class when loading', () => {
    render(<LoadingButton loading={true}>Submit</LoadingButton>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('cursor-wait');
  });

  it('should apply custom className', () => {
    render(<LoadingButton loading={false} className="btn-primary">Submit</LoadingButton>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('btn-primary');
  });

  it('should pass through additional props', () => {
    const onClick = vi.fn();
    render(<LoadingButton loading={false} onClick={onClick}>Click Me</LoadingButton>);
    const button = screen.getByRole('button');
    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
