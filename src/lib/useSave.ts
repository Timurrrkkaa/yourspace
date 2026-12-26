import { useCallback } from 'react';
import { useToast } from '../context/ToastContext';

/** For quick saves nobody waits for (a tick, a switch, a like): says so when one fails. */
export function useSave() {
  const toast = useToast();
  return useCallback((write: Promise<unknown>) => {
    write.catch(e => { console.error('save', e); toast('Could not save. Check your connection and try again.', 'error'); });
  }, [toast]);
}
