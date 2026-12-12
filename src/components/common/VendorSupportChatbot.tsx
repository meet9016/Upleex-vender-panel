'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  FileCheck2,
  Headset,
  Loader2,
  MessageCircle,
  PackagePlus,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { toast } from 'react-toastify';
import { useKyc } from '@/context/KycContext';
import {
  vendorSupportChatService,
  VendorSupportConversationItem,
  VendorSupportMessageItem,
  VendorSupportTopic,
} from '@/utils/supportChatService';

const TOPIC_OPTIONS: { id: VendorSupportTopic; label: string }[] = [
  { id: 'kyc', label: 'KYC Help' },
  { id: 'product_upload', label: 'Product Upload' },
  { id: 'general', label: 'General' },
];

const QUICK_PROMPTS: {
  label: string;
  text: string;
  topic: VendorSupportTopic;
  requestAdmin?: boolean;
}[] = [
  {
    label: 'KYC Verification Help',
    text: 'I need help with my Vendor KYC verification and document upload.',
    topic: 'kyc',
  },
  {
    label: 'KYC Pending / Rejected',
    text: 'My KYC is pending or rejected. Please check my KYC status and help me.',
    topic: 'kyc',
  },
  {
    label: 'Product Upload Help',
    text: 'I need help uploading a product and getting it approved.',
    topic: 'product_upload',
  },
  {
    label: 'Images / SKU / Plan Help',
    text: 'How do listing plans, product images, and SKU work while uploading a product?',
    topic: 'product_upload',
  },
  {
    label: 'Talk to Super Admin',
    text: 'I want to talk directly with Super Admin support.',
    topic: 'general',
    requestAdmin: true,
  },
];

const formatTime = (dateStr?: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const VendorSupportChatbot: React.FC = () => {
  const pathname = usePathname() ?? '';
  const { kycApproved } = useKyc();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<VendorSupportMessageItem[]>([]);
  const [conversation, setConversation] = useState<VendorSupportConversationItem | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<VendorSupportTopic>('general');
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [vendorName, setVendorName] = useState('Vendor');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // Default topic contextually based on current route / KYC status
  useEffect(() => {
    if (pathname.startsWith('/kyc') || kycApproved === false) {
      setSelectedTopic('kyc');
    } else if (pathname.startsWith('/product')) {
      setSelectedTopic('product_upload');
    }
  }, [pathname, kycApproved]);

  useEffect(() => {
    try {
      const userStr = typeof window !== 'undefined' ? localStorage.getItem('user_info') : null;
      if (userStr) {
        const u = JSON.parse(userStr);
        setVendorName(u.business_name || u.full_name || u.name || u.number || 'Vendor');
      }
    } catch {
      // ignore malformed localStorage
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }, []);

  const fetchChatHistory = useCallback(async (markAsRead = false) => {
    try {
      const res = await vendorSupportChatService.getMessages(markAsRead);
      if (res?.success && res?.data) {
        setConversation(res.data.conversation);
        setMessages(res.data.messages || []);
        setUnreadCount(markAsRead ? 0 : res.data.conversation?.unreadByUser || 0);
      }
    } catch {
      // silent fail on background load
    }
  }, []);

  // Load initial unread count on mount
  useEffect(() => {
    fetchChatHistory(false);
  }, [fetchChatHistory]);

  // Initialize & mark read when opened
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadOnOpen = async () => {
      setLoading(true);
      try {
        const res = await vendorSupportChatService.initChat(selectedTopic);
        if (!active) return;
        if (res?.success && res?.data) {
          setConversation(res.data.conversation);
          setMessages(res.data.messages || []);
          if ((res.data.conversation?.unreadByUser || 0) > 0) {
            await vendorSupportChatService.markRead();
          }
          setUnreadCount(0);
          scrollToBottom();
        }
      } catch {
        // keep UI usable
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOnOpen();
    return () => {
      active = false;
    };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages.length, isOpen, scrollToBottom]);

  // Listen for real-time Super Admin replies via SocketHandler
  useEffect(() => {
    const onAdminReply = (e: Event) => {
      const payload = (e as CustomEvent).detail;
      const incomingMsg: VendorSupportMessageItem | undefined = payload?.message;
      const updatedConv: VendorSupportConversationItem | undefined = payload?.conversation;

      if (updatedConv) {
        setConversation(updatedConv);
      }

      if (incomingMsg) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === incomingMsg._id)) return prev;
          return [...prev, incomingMsg];
        });
      }

      if (isOpenRef.current) {
        setUnreadCount(0);
        vendorSupportChatService.markRead().catch(() => {});
      } else {
        setUnreadCount((prev) =>
          typeof updatedConv?.unreadByUser === 'number' ? updatedConv.unreadByUser : prev + 1
        );
        toast.info('New reply from Super Admin Support', {
          toastId: 'vendor_support_reply',
        });
      }
    };

    const onStatusUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.conversation) {
        setConversation(detail.conversation);
      }
    };

    const onReconnect = () => {
      fetchChatHistory(isOpenRef.current);
    };

    window.addEventListener('vendor_support_chat_admin_reply', onAdminReply);
    window.addEventListener('vendor_support_chat_status_updated', onStatusUpdated);
    window.addEventListener('vendor_socket_reconnected', onReconnect);
    return () => {
      window.removeEventListener('vendor_support_chat_admin_reply', onAdminReply);
      window.removeEventListener('vendor_support_chat_status_updated', onStatusUpdated);
      window.removeEventListener('vendor_socket_reconnected', onReconnect);
    };
  }, [fetchChatHistory]);

  const handleSend = async (
    customText?: string,
    requestAdmin = false,
    topicOverride?: VendorSupportTopic
  ) => {
    const text = (customText ?? inputText).trim();
    if (!text || sending) return;

    const effectiveTopic = topicOverride || selectedTopic || 'general';
    if (topicOverride) {
      setSelectedTopic(topicOverride);
    }
    if (!customText) {
      setInputText('');
    }
    setSending(true);

    try {
      const res = await vendorSupportChatService.sendMessage({
        message: text,
        topic: effectiveTopic,
        requestAdmin,
      });

      if (res?.success && res?.data) {
        const { conversation: updatedConv, vendorMessage, botReply } = res.data;
        if (updatedConv) setConversation(updatedConv);
        setMessages((prev) => {
          const next = [...prev];
          if (vendorMessage && !next.some((m) => m._id === vendorMessage._id)) {
            next.push(vendorMessage);
          }
          if (botReply && !next.some((m) => m._id === botReply._id)) {
            next.push(botReply);
          }
          return next;
        });
        scrollToBottom();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to send message');
      if (!customText) {
        setInputText(text);
      }
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const displayVendorName = conversation?.displayName || vendorName;
  const kycStatusLabel =
    conversation?.kycStatus || (kycApproved ? 'approved' : 'pending');

  // Avoid overlapping mobile BottomNav when KYC is approved
  const bottomButtonPosition =
    kycApproved === false ? 'bottom-5 right-4 lg:bottom-6 lg:right-6' : 'bottom-20 right-4 lg:bottom-6 lg:right-6';

  const bottomPopupPosition =
    kycApproved === false ? 'bottom-22 right-3 sm:right-6' : 'bottom-36 lg:bottom-24 right-3 sm:right-6';

  return (
    <>
      {/* Floating Support Chatbot Button */}
      <motion.div
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2 }}
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.95 }}
        className={`fixed ${bottomButtonPosition} z-[9999]`}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center justify-center w-14 h-14 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 text-white rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 group cursor-pointer border-2 border-white/80 dark:border-gray-800 relative"
          title="Vendor Support Chat (KYC & Product Upload)"
          aria-label="Open Vendor Support Chatbot"
        >
          {isOpen ? (
            <X size={24} className="transition-transform" />
          ) : (
            <Headset size={25} className="group-hover:scale-110 transition-transform" />
          )}
          {!isOpen && unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-xs w-6 h-6 rounded-full flex items-center justify-center font-bold animate-pulse shadow">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
          {!isOpen && unreadCount === 0 && (
            <span className="absolute top-0.5 right-0.5 w-3 h-3 bg-emerald-400 border-2 border-indigo-600 rounded-full" />
          )}
        </button>
      </motion.div>

      {/* Chatbot Popup Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className={`fixed ${bottomPopupPosition} z-[9999] w-[calc(100vw-24px)] sm:w-[390px] h-[520px] max-h-[76vh] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-gray-800 flex flex-col overflow-hidden`}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 text-white px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                  {conversation?.mode === 'admin' ? (
                    <Headset size={20} className="text-white" />
                  ) : (
                    <Bot size={20} className="text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-sm truncate">Vendor Support</h3>
                    <span className="w-2 h-2 rounded-full bg-emerald-300 shrink-0" />
                  </div>
                  <p className="text-[11px] text-blue-100 truncate">
                    {conversation?.mode === 'admin'
                      ? 'Connected with Super Admin'
                      : 'KYC, Product Upload & Admin Help'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {conversation?.mode !== 'admin' && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSend('I would like to talk directly with Super Admin.', true, selectedTopic)
                    }
                    disabled={sending}
                    className="text-[11px] font-medium bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                    title="Connect directly with Super Admin"
                  >
                    Talk to Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                  aria-label="Close vendor chat"
                >
                  <ChevronDown size={18} />
                </button>
              </div>
            </div>

            {/* Vendor Identity & Topic Selector Bar */}
            <div className="bg-slate-50 dark:bg-gray-800/70 border-b border-slate-100 dark:border-gray-800 px-3.5 py-2 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  Chatting as <strong className="text-slate-800 dark:text-white">{displayVendorName}</strong>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize shrink-0 ${
                    kycStatusLabel === 'approved'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : kycStatusLabel === 'rejected'
                      ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  KYC: {kycStatusLabel}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {TOPIC_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTopic(t.id)}
                    className={`flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      selectedTopic === t.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-gray-700 hover:bg-slate-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    {t.id === 'kyc' && <FileCheck2 size={11} />}
                    {t.id === 'product_upload' && <PackagePlus size={11} />}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Messages list */}
            <div className="relative flex-1 min-h-0 flex flex-col bg-[#F4F7FB] dark:bg-gray-950">
              <div
                className="pointer-events-none absolute inset-0 bg-repeat opacity-95 dark:opacity-10 dark:invert"
                style={{
                  backgroundImage: "url('/images/chat-bg.jpg')",
                  backgroundSize: '320px auto',
                }}
              />
              <div className="relative z-10 flex-1 overflow-y-auto p-3.5 space-y-3">
              {loading ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                  <Loader2 size={22} className="animate-spin text-indigo-500" />
                  <span className="text-xs">Loading support conversation...</span>
                </div>
              ) : (
                <>
                  {/* Default welcome message */}
                  <div className="flex items-start gap-2">
                    <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles size={14} />
                    </div>
                    <div className="max-w-[84%] bg-white dark:bg-gray-800 border border-slate-200/80 dark:border-gray-700 rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs">
                      <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mb-0.5">
                        Upleex Vendor Assistant
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        Hi {displayVendorName}! Need help with <strong>KYC verification</strong> or{' '}
                        <strong>Product Upload</strong>? Select a topic or send a message — your messages go
                        directly to the Super Admin Support Vendor team.
                      </p>
                    </div>
                  </div>

                  {messages.map((msg) => {
                    const isVendor = msg.senderType === 'vendor';
                    const isAdmin = msg.senderType === 'admin';

                    if (isVendor) {
                      return (
                        <div key={msg._id} className="flex justify-end">
                          <div className="max-w-[82%] bg-gradient-to-r from-indigo-600 to-blue-600 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 shadow-xs">
                            <p className="text-xs whitespace-pre-wrap break-words leading-relaxed">
                              {msg.message}
                            </p>
                            <p className="text-[10px] text-blue-100 text-right mt-1">
                              {formatTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg._id} className="flex items-start gap-2">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            isAdmin
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                              : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-300'
                          }`}
                        >
                          {isAdmin ? <Headset size={14} /> : <Bot size={14} />}
                        </div>
                        <div
                          className={`max-w-[82%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-xs border ${
                            isAdmin
                              ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800'
                              : 'bg-white border-slate-200/80 dark:bg-gray-800 dark:border-gray-700'
                          }`}
                        >
                          <p
                            className={`text-[11px] font-semibold mb-0.5 ${
                              isAdmin
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          >
                            {isAdmin ? msg.senderName || 'Super Admin Support' : 'Upleex Vendor Assistant'}
                          </p>
                          <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                            {msg.message}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1">
                            {formatTime(msg.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  {/* Quick reply chips */}
                  {messages.length < 4 && (
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {QUICK_PROMPTS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={sending}
                          onClick={() => handleSend(item.text, !!item.requestAdmin, item.topic)}
                          className="text-[11px] px-2.5 py-1.5 rounded-full bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {conversation?.status === 'resolved' && (
                    <div className="text-center py-1">
                      <span className="inline-block text-[11px] bg-slate-200/80 dark:bg-gray-800 text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full">
                        This ticket was marked resolved. Send a message to reopen.
                      </span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
              </div>
            </div>

            {/* Input area */}
            <div className="px-3 py-2 bg-white dark:bg-gray-900 border-t border-slate-100 dark:border-gray-800 shrink-0">
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl px-2.5 py-1 focus-within:border-indigo-400 focus-within:bg-white dark:focus-within:bg-gray-800 transition-colors min-h-[38px]">
                <textarea
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    selectedTopic === 'kyc'
                      ? 'Ask about KYC documents or verification...'
                      : selectedTopic === 'product_upload'
                      ? 'Ask about product upload, images, or approval...'
                      : 'Type your message to Super Admin...'
                  }
                  className="flex-1 bg-transparent text-xs leading-5 py-1 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none max-h-20 overflow-y-auto"
                />
                <button
                  type="button"
                  onClick={() => handleSend()}
                  disabled={!inputText.trim() || sending}
                  className="w-7 h-7 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-center shrink-0 disabled:opacity-40 hover:opacity-95 transition-opacity cursor-pointer"
                  aria-label="Send message"
                >
                  {sending ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Send size={13} />
                  )}
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 px-0.5">
                <span className="flex items-center gap-1">
                  <MessageCircle size={10} /> Sent directly to Super Admin Support
                </span>
                <span>Enter to send</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default VendorSupportChatbot;
