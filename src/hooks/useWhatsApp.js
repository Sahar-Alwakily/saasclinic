import { useCallback } from 'react';

/**
 * WhatsApp sending is not connected yet (deferred). No token is read in the
 * browser and nothing pretends to send: callers get a plain Arabic error.
 */
export function useWhatsApp() {
  const sendTemplate = useCallback(async () => {
    throw new Error('واتساب غير مربوط بعد، ما انبعتت الرسالة');
  }, []);

  const scheduleMessage = useCallback(async () => {
    throw new Error('واتساب غير مربوط بعد، ما انجدولت الرسالة');
  }, []);

  const cancelScheduled = useCallback(async () => ({ ok: true }), []);

  const getScheduled = useCallback(async () => [], []);

  return { sendTemplate, scheduleMessage, cancelScheduled, getScheduled, configured: false };
}
