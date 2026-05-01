import { useState } from "react";
import styles from "./MessageReactions.module.css";
import useChatStore from "../../store/chatStore";
import { useSocket } from "../../context/SocketContext";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

const MessageReactions = ({ message, isOwn, conversationId }) => {
  const [showPicker, setShowPicker] = useState(false);
  const { reactToMessage } = useChatStore();
  const socketRef = useSocket();

  const handleReact = async (emoji) => {
    setShowPicker(false);
    try {
      const result = await reactToMessage(message._id, emoji);
      socketRef?.current?.emit("message:react", {
        conversationId,
        messageId: result.messageId,
        reactions: result.reactions,
      });
    } catch (_) {}
  };

  // Group reactions by emoji
  const grouped = (message.reactions || []).reduce((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className={`${styles.wrapper} ${isOwn ? styles.own : ""}`}>
      {/* Reaction trigger button — shown on hover via parent */}
      <button
        className={styles.trigger}
        onClick={() => setShowPicker((p) => !p)}
        title="React"
      >
        😊
      </button>

      {showPicker && (
        <div className={`${styles.picker} ${isOwn ? styles.pickerOwn : ""}`}>
          {QUICK_EMOJIS.map((e) => (
            <button key={e} className={styles.emojiBtn} onClick={() => handleReact(e)}>
              {e}
            </button>
          ))}
        </div>
      )}

      {Object.keys(grouped).length > 0 && (
        <div className={styles.counts}>
          {Object.entries(grouped).map(([emoji, count]) => (
            <button
              key={emoji}
              className={styles.reactionBadge}
              onClick={() => handleReact(emoji)}
              title={`${count} reaction${count > 1 ? "s" : ""}`}
            >
              {emoji} {count > 1 && <span>{count}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default MessageReactions;
