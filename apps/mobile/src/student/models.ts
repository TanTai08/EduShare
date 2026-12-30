// Khai báo kiểu dữ liệu dùng chung cho giao diện sinh viên.
import type { AssistantSource, ChatAttachment, Listing, PublicUser, SessionUser } from '../../../../packages/contracts';

export type LibraryData = { rows: Listing[]; saved: string[]; recent: string[]; acquired: string[] };

export type User = SessionUser;
export type ModerationNotice = { documentId?: string; id: string; title: string; action: string; note?: string; createdAt: string };
export type AiTurn = { question: string; answer: string; mode?: 'ai' | 'catalog' | 'guide'; sources: AssistantSource[] };
export type Deal = { updatedAt?: string; proposedTime?: string; proposedBy?: string; cancellationReason?: string; _id: string; doc: string; buyer: string; seller: string; type: string; price: number; time: string; location: string; status: string; confirmations: string[]; qrRequired?: boolean; qrVerifiedAt?: string; reviewed?: boolean; counterparty?: PublicUser; document?: { title: string; cover?: string } };
export type Conversation = PublicUser & { lastMessage?: Pick<Message, 'text' | 'from' | 'createdAt'> };
export type Message = { unread?: boolean; _id: string; from: string; text: string; doc?: string; attachment?: ChatAttachment; createdAt?: string };
export type Point = { createdAt?: string; _id: string; amount: number; reason: string };
export type Page = 'collection' | 'welcome' | 'login' | 'register' | 'home' | 'detail' | 'publish' | 'preview' | 'posted' | 'account' | 'saved' | 'mine' | 'wallet' | 'deals' | 'appointment' | 'inbox' | 'chat' | 'profile' | 'assistant' | 'report' | 'edit' | 'education' | 'review' | 'region' | 'notifications' | 'dealProgress' | 'handoff' | 'reportSent' | 'community';
export const status: Record<string, string> = { requested: 'Chờ người đăng xác nhận', scheduled: 'Đã hẹn', waiting: 'Chờ bên còn lại xác nhận', completed: 'Hoàn tất', cancelled: 'Đã hủy', pending: 'Chờ duyệt', approved: 'Đã duyệt', revision: 'Cần sửa', rejected: 'Đã từ chối', removed: 'Đã gỡ', remove: 'Đã gỡ' };
export const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
export const price = (doc: Listing) => {
  if (doc.type === 'digital') return 'Miễn phí';
  if (doc.reservation === 'requested') return 'Đang chờ xác nhận';
  if (doc.reservation === 'scheduled') return 'Đã có người đặt';
  if (doc.reservation === 'unavailable') return 'Không khả dụng';
  if (doc.fulfilled) return doc.type === 'sale' ? 'Đã bán' : doc.type === 'gift' ? 'Đã tặng' : 'Đã đổi';
  if (doc.type === 'gift') return 'Miễn phí';
  if (doc.type === 'barter') return 'Đổi sách 1-1';
  return doc.type === 'sale' ? money(doc.price) : doc.price + ' điểm';
};
export const searchable = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
export const emptyLibrary: LibraryData = { rows: [], saved: [], acquired: [], recent: [] };
export const blank = { title: '', subject: '', category: '', description: '', condition: '', cost: '', fileUrl: '', cover: '', fileData: '', fileName: '' };
