import { useState, useRef, useCallback } from 'react';

export default function useSwipeGesture(options = {}) {
  const {
    onSwipeLeft,
    onSwipeRight,
    onSwipeUp,
    onSwipeDown,
    threshold = 50,
    preventScroll = false
  } = options;

  const [swiping, setSwiping] = useState(false);
  const [swipeDirection, setSwipeDirection] = useState(null);
  const [swipeDistance, setSwipeDistance] = useState(0);

  const startX = useRef(0);
  const startY = useRef(0);
  const currentX = useRef(0);
  const currentY = useRef(0);

  const handleTouchStart = useCallback((e) => {
    const touch = e.touches[0];
    startX.current = touch.clientX;
    startY.current = touch.clientY;
    currentX.current = touch.clientX;
    currentY.current = touch.clientY;
    setSwiping(true);
    setSwipeDirection(null);
    setSwipeDistance(0);
  }, []);

  const handleTouchMove = useCallback((e) => {
    if (!swiping) return;

    const touch = e.touches[0];
    currentX.current = touch.clientX;
    currentY.current = touch.clientY;

    const diffX = currentX.current - startX.current;
    const diffY = currentY.current - startY.current;

    // Determine direction
    if (Math.abs(diffX) > Math.abs(diffY)) {
      setSwipeDirection(diffX > 0 ? 'right' : 'left');
      setSwipeDistance(Math.abs(diffX));
      if (preventScroll) e.preventDefault();
    } else {
      setSwipeDirection(diffY > 0 ? 'down' : 'up');
      setSwipeDistance(Math.abs(diffY));
    }
  }, [swiping, preventScroll]);

  const handleTouchEnd = useCallback(() => {
    if (!swiping) return;

    const diffX = currentX.current - startX.current;
    const diffY = currentY.current - startY.current;

    if (Math.abs(diffX) > threshold && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX > 0) {
        onSwipeRight?.();
      } else {
        onSwipeLeft?.();
      }
    } else if (Math.abs(diffY) > threshold && Math.abs(diffY) > Math.abs(diffX)) {
      if (diffY > 0) {
        onSwipeDown?.();
      } else {
        onSwipeUp?.();
      }
    }

    setSwiping(false);
    setSwipeDirection(null);
    setSwipeDistance(0);
  }, [swiping, threshold, onSwipeLeft, onSwipeRight, onSwipeUp, onSwipeDown]);

  const handlers = {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
    onTouchCancel: handleTouchEnd
  };

  return {
    handlers,
    swiping,
    swipeDirection,
    swipeDistance,
    swipeProgress: threshold > 0 ? Math.min(swipeDistance / threshold, 1) : 0
  };
}
