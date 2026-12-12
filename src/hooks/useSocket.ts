'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const getDefaultSocketUrl = () => {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) return process.env.NEXT_PUBLIC_SOCKET_URL;
  if (process.env.NEXT_PUBLIC_APP_URL) {
    try {
      return new URL(process.env.NEXT_PUBLIC_APP_URL).origin;
    } catch {
      // ignore invalid URL
    }
  }
  return 'http://localhost:3689';
};

const SOCKET_URL = getDefaultSocketUrl();
const SOCKET_PATH = process.env.NEXT_PUBLIC_SOCKET_PATH || '/api/socket.io';

export const useSocket = (vendorId: string | undefined, type: 'vendor' = 'vendor') => {
  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!vendorId) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocketState(null);
        setIsConnected(false);
      }
      return;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    console.log(`Connecting to Socket server: ${SOCKET_URL} (path: ${SOCKET_PATH}) for vendor ${vendorId}`);
    const newSocket = io(SOCKET_URL, {
      path: SOCKET_PATH,
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 20000,
      withCredentials: true,
    });

    socketRef.current = newSocket;
    setSocketState(newSocket);

    const joinRoom = () => {
      console.log('Vendor Socket connected:', newSocket.id, 'joining room vendor_' + vendorId);
      setIsConnected(true);
      newSocket.emit('join', { id: vendorId, type });
    };

    newSocket.on('connect', joinRoom);

    newSocket.on('connect_error', (error) => {
      console.error('Vendor Socket connection error:', error);
      setIsConnected(false);
    });

    newSocket.on('disconnect', () => {
      console.log('Vendor Socket disconnected');
      setIsConnected(false);
    });

    return () => {
      newSocket.off('connect', joinRoom);
      newSocket.disconnect();
      if (socketRef.current === newSocket) {
        socketRef.current = null;
        setSocketState(null);
      }
      setIsConnected(false);
    };
  }, [vendorId, type]);

  const on = (event: string, callback: (...args: any[]) => void) => {
    socketRef.current?.on(event, callback);
  };

  const off = (event: string, callback?: (...args: any[]) => void) => {
    socketRef.current?.off(event, callback);
  };

  const emit = (event: string, data: any) => {
    socketRef.current?.emit(event, data);
  };

  return { socket: socketState, isConnected, on, off, emit };
};

export default useSocket;
