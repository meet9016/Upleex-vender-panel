'use client';

import { useEffect, useCallback, useState } from 'react';
import useSocket from '@/hooks/useSocket';

const extractVendorIdFromStorage = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  try {
    const userStr = localStorage.getItem('user_info');
    if (userStr) {
      const user = JSON.parse(userStr);
      const id = user?._id || user?.id || user?.vendor_id;
      if (id) return String(id);
    }
  } catch (e) {
    console.error('Error parsing vendor from localStorage', e);
  }

  try {
    const token = localStorage.getItem('auth_token');
    if (token && token.includes('.')) {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      const decoded = JSON.parse(jsonPayload);
      if (decoded?.sub) return String(decoded.sub);
    }
  } catch {
    // ignore malformed token
  }

  return undefined;
};

const SocketHandler = () => {
  const [vendorId, setVendorId] = useState<string | undefined>(undefined);

  const loadVendorId = useCallback(() => {
    setVendorId(extractVendorIdFromStorage());
  }, []);

  useEffect(() => {
    loadVendorId();
    window.addEventListener('storage', loadVendorId);
    window.addEventListener('vendorLoggedIn', loadVendorId);
    return () => {
      window.removeEventListener('storage', loadVendorId);
      window.removeEventListener('vendorLoggedIn', loadVendorId);
    };
  }, [loadVendorId]);

  const { socket, isConnected } = useSocket(vendorId, 'vendor');

  const handleVendorNotification = useCallback((notification: any) => {
    console.log('Received vendor notification via socket:', notification);
    window.dispatchEvent(new CustomEvent('new_notification', { detail: notification }));
  }, []);

  const handleSupportChatAdminReply = useCallback((payload: any) => {
    window.dispatchEvent(new CustomEvent('vendor_support_chat_admin_reply', { detail: payload }));
  }, []);

  const handleSupportChatStatusUpdated = useCallback((payload: any) => {
    window.dispatchEvent(new CustomEvent('vendor_support_chat_status_updated', { detail: payload }));
  }, []);

  useEffect(() => {
    if (!socket || !isConnected || !vendorId) return;

    socket.on('new_notification', handleVendorNotification);
    socket.on('support_chat_admin_reply', handleSupportChatAdminReply);
    socket.on('support_chat_status_updated', handleSupportChatStatusUpdated);

    window.dispatchEvent(new CustomEvent('vendor_socket_reconnected'));

    return () => {
      socket.off('new_notification', handleVendorNotification);
      socket.off('support_chat_admin_reply', handleSupportChatAdminReply);
      socket.off('support_chat_status_updated', handleSupportChatStatusUpdated);
    };
  }, [
    socket,
    isConnected,
    vendorId,
    handleVendorNotification,
    handleSupportChatAdminReply,
    handleSupportChatStatusUpdated,
  ]);

  return null;
};

export default SocketHandler;
