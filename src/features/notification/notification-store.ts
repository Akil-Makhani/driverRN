/** Replaces lib/screens/notification/view_model/notification_view_model.dart. */
import { create } from 'zustand';

import { NotificationRepository } from '@/core/services/notification-repository';
import type { NotificationDoc } from '@/types/notification';

const PER_PAGE = 10;

interface NotificationState {
  isLoading: boolean;
  currentPage: number;
  hasNextPage: boolean;
  notificationCount: number;
  notificationList: NotificationDoc[];

  /** Appends the next page; a no-op while loading or once exhausted. */
  getNotifications: () => Promise<void>;
  /** Discards the list so the next fetch starts from page 1. */
  reset: () => void;
  markClicked: (notificationId: string) => Promise<void>;
  /** Deletes every notification (server: clear-all). */
  clearAll: () => Promise<void>;
  /** Deletes the given ones; true when the server took it. */
  deleteMany: (ids: string[]) => Promise<boolean>;
  getNotificationCount: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  isLoading: false,
  currentPage: 1,
  hasNextPage: true,
  notificationCount: 0,
  notificationList: [],

  async getNotifications() {
    const { isLoading, hasNextPage, currentPage } = get();
    if (isLoading || !hasNextPage) return;

    set({ isLoading: true });
    try {
      const response = await NotificationRepository.getNotification(
        currentPage,
        PER_PAGE,
      );
      const docs = response.data?.docs ?? [];
      if (docs.length === 0) {
        set({ hasNextPage: false });
      } else {
        // After a delete the server's pages shift up, so the next page can
        // repeat rows already shown: keep each id once.
        const seen = new Set(get().notificationList.map((n) => n.id));
        set({
          notificationList: [...get().notificationList, ...docs.filter((d) => !d.id || !seen.has(d.id))],
          currentPage: currentPage + 1,
        });
      }
    } catch (e) {
      if (__DEV__) console.log('getNotifications failed:', e);
    }
    set({ isLoading: false });
  },

  reset: () => set({ notificationList: [], currentPage: 1, hasNextPage: true }),

  async markClicked(notificationId) {
    try {
      await NotificationRepository.notificationClick(notificationId);
      // Flip the flag locally rather than refetching page 1: Dart called
      // getNotifications() here, which appended a duplicate page on top of the
      // list it had already loaded.
      set({
        notificationList: get().notificationList.map((n) =>
          n.id === notificationId ? { ...n, hasClicked: true } : n,
        ),
      });
      await get().getNotificationCount();
    } catch (e) {
      if (__DEV__) console.log('markClicked failed:', e);
    }
  },

  async clearAll() {
    set({ isLoading: true });
    try {
      await NotificationRepository.clearedAllNotification();
      // Rebuild from page 1 — "clear all" marks every row read server-side, so
      // the cached pages are all stale.
      set({
        notificationList: [],
        currentPage: 1,
        hasNextPage: true,
        isLoading: false,
      });
      await get().getNotifications();
      await get().getNotificationCount();
      return;
    } catch (e) {
      if (__DEV__) console.log('clearAll failed:', e);
    }
    set({ isLoading: false });
  },

  async deleteMany(ids) {
    if (!ids.length) return true;
    const before = get().notificationList;
    // Gone from the list at once; put back if the server says no.
    set({ notificationList: before.filter((n) => !n.id || !ids.includes(n.id)) });
    try {
      const response =
        ids.length === 1
          ? await NotificationRepository.deleteNotification(ids[0])
          : await NotificationRepository.deleteNotifications(ids);
      if (response?.status !== 'success') throw new Error(response?.message);
      await get().getNotificationCount();
      return true;
    } catch (e) {
      if (__DEV__) console.log('deleteMany failed:', e);
      set({ notificationList: before });
      return false;
    }
  },

  async getNotificationCount() {
    try {
      const response = await NotificationRepository.notificationCount();
      set({ notificationCount: response.data ?? 0 });
    } catch (e) {
      if (__DEV__) console.log('getNotificationCount failed:', e);
    }
  },
}));
