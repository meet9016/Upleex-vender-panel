import { api } from './axiosInstance';
import endPointApi from './endPointApi';

export type VendorSupportTopic =
  | 'general'
  | 'kyc'
  | 'product_upload'
  | 'service_upload'
  | 'payout_order'
  | '';

export interface VendorSupportMessageItem {
  _id: string;
  conversationId: string;
  senderType: 'vendor' | 'bot' | 'admin';
  senderId?: string | null;
  senderName?: string;
  topic?: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface VendorSupportConversationItem {
  _id: string;
  participantType: 'vendor';
  sessionId: string;
  vendorId?: string | null;
  businessName?: string;
  contactName?: string;
  kycStatus?: string;
  topic?: VendorSupportTopic;
  displayName: string;
  email?: string;
  phone?: string;
  status: 'open' | 'resolved';
  mode: 'bot' | 'admin';
  lastMessage: string;
  lastMessageBy: 'vendor' | 'bot' | 'admin';
  lastMessageAt: string;
  unreadByAdmin: number;
  unreadByUser: number;
}

class VendorSupportChatService {
  async initChat(topic?: VendorSupportTopic) {
    const res = await api.post(endPointApi.vendorSupportChatInit, {
      ...(topic ? { topic } : {}),
    });
    return res.data;
  }

  async getMessages(markRead = false) {
    const url = markRead
      ? `${endPointApi.vendorSupportChatMessages}?markRead=true`
      : endPointApi.vendorSupportChatMessages;
    const res = await api.get(url);
    return res.data;
  }

  async sendMessage(payload: {
    message: string;
    topic?: VendorSupportTopic;
    requestAdmin?: boolean;
  }) {
    const res = await api.post(endPointApi.vendorSupportChatSend, payload);
    return res.data;
  }

  async markRead() {
    const res = await api.post(endPointApi.vendorSupportChatMarkRead, {});
    return res.data;
  }
}

export const vendorSupportChatService = new VendorSupportChatService();
