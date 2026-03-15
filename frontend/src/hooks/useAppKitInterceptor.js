/**
 * AppKit Interceptor Hook
 * 
 * This hook works with the intercepted wallet adapters defined in appkit.js.
 * The adapters are wrapped to intercept connect() calls and open our popup instead.
 */
import { useEffect, useCallback } from 'react';
import { appkit, interceptorCallbacks } from '../config/appkit.js';

export function useAppKitInterceptor({ onSuccess, onError }) {
  // Register callbacks when component mounts
  useEffect(() => {
    interceptorCallbacks.onSuccess = onSuccess;
    interceptorCallbacks.onError = onError;
    
    return () => {
      interceptorCallbacks.onSuccess = null;
      interceptorCallbacks.onError = null;
    };
  }, [onSuccess, onError]);

  // Return a function to open the real AppKit modal
  const openModal = useCallback(() => {
    appkit.open();
  }, []);

  return { openModal };
}

export default useAppKitInterceptor;
