import { useEffect, useRef } from "react";
import useChatStore from "../../store/chatStore";
import useAuthStore from "../../store/authStore";
import styles from "./OnlineToast.module.css";

// We keep a ref to previous online list to detect changes
let prevOnlineUsers = [];
let toastQueue = [];
let showing = false;

const TOAST_DURATION = 3500;

export const useOnlineToast = () => {
  const { onlineUsers, conversations } = useChatStore();
  const { user } = useAuthStore();

  useEffect(() => {
    if (!user || prevOnlineUsers.length === 0) {
      prevOnlineUsers = [...onlineUsers];
      return;
    }

    // Find people who just came online
    const justOnline = onlineUsers.filter(
      (id) => id !== user._id && !prevOnlineUsers.includes(id)
    );

    // Find people who just went offline
    const justOffline = prevOnlineUsers.filter(
      (id) => id !== user._id && !onlineUsers.includes(id)
    );

    // Get all known participants from conversations
    const allParticipants = {};
    conversations.forEach((c) => {
      c.participants?.forEach((p) => {
        if (p._id && p.name) allParticipants[p._id] = p;
      });
    });

    [...justOnline.map(id => ({ id, online: true })),
     ...justOffline.map(id => ({ id, online: false }))].forEach(({ id, online }) => {
      const person = allParticipants[id];
      if (person) {
        showOnlineToast(person.name, person.avatar, online);
      }
    });

    prevOnlineUsers = [...onlineUsers];
  }, [onlineUsers]);
};

// Simple toast manager — shows one at a time, queues rest
const listeners = new Set();

export const showOnlineToast = (name, avatar, isOnline) => {
  const id = Date.now() + Math.random();
  listeners.forEach((fn) => fn({ id, name, avatar, isOnline }));
};

export const subscribeToOnlineToast = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
