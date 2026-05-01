import { useState, useRef } from "react";
import { FiX, FiSettings, FiUserPlus, FiUserMinus, FiStar, FiLogOut, FiCamera } from "react-icons/fi";
import toast from "react-hot-toast";
import useChatStore from "../../store/chatStore";
import useAuthStore from "../../store/authStore";
import { useSocket } from "../../context/SocketContext";
import { getInitials } from "../../utils/helpers";
import ImageCropModal from "./ImageCropModal";
import styles from "./GroupAdminModal.module.css";

const GroupAdminModal = ({ onClose }) => {
  const { user } = useAuthStore();
  const { activeConversation, updateGroup, removeGroupMember, promoteToAdmin, leaveGroup, addGroupMember } = useChatStore();
  const socketRef = useSocket();
  const [groupName, setGroupName] = useState(activeConversation?.groupName || "");
  const [avatarPreview, setAvatarPreview] = useState(activeConversation?.groupAvatar || "");
  const [avatarData, setAvatarData] = useState(null);
  const [cropSrc, setCropSrc] = useState(null);
  const [addEmail, setAddEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const fileRef = useRef(null);

  const isAdmin = activeConversation?.groupAdmin === user._id ||
    activeConversation?.groupAdmin?._id === user._id;

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error("Image must be under 10MB");
    const reader = new FileReader();
    reader.onloadend = () => setCropSrc(reader.result);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCropConfirm = (croppedBase64) => {
    setAvatarPreview(croppedBase64);
    setAvatarData(croppedBase64);
    setCropSrc(null);
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      const updated = await updateGroup(activeConversation._id, {
        groupName: groupName || activeConversation.groupName,
        groupAvatar: avatarData,
      });
      socketRef?.current?.emit("group:update", { conversationId: activeConversation._id, conversation: updated });
      toast.success("Group updated!");
      onClose();
    } catch {
      toast.error("Failed to update group");
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (memberId) => {
    try {
      const updated = await removeGroupMember(activeConversation._id, memberId);
      socketRef?.current?.emit("group:update", { conversationId: activeConversation._id, conversation: updated });
      toast.success("Member removed");
    } catch {
      toast.error("Failed to remove member");
    }
  };

  const handlePromote = async (memberId) => {
    try {
      const updated = await promoteToAdmin(activeConversation._id, memberId);
      // Emit both group:update and group:admin_promoted so all members see badge change in real-time
      socketRef?.current?.emit("group:update", { conversationId: activeConversation._id, conversation: updated });
      const promotedMember = activeConversation.participants?.find((p) => (p._id || p) === memberId);
      socketRef?.current?.emit("group:admin_promoted", {
        conversationId: activeConversation._id,
        promotedUserId: memberId,
        promotedName: promotedMember?.name || "Member",
        promotedBy: user.name,
        groupName: activeConversation?.groupName || "the group",
        conversation: updated,
      });
      toast.success("Promoted to admin!");
    } catch {
      toast.error("Failed to promote");
    }
  };

  // FIX: handle new leaveGroup response (admin transfer + group deletion)
  const handleLeave = async () => {
    if (!window.confirm("Leave this group?")) return;
    try {
      const result = await leaveGroup(activeConversation._id);
      if (result?.groupDeleted) {
        socketRef?.current?.emit("group:deleted", { conversationId: activeConversation._id });
        toast.success("You were the last member. Group deleted.");
      } else if (result?.newAdminId) {
        socketRef?.current?.emit("group:leave", {
          conversationId: activeConversation._id,
          userId: user._id,
          userName: user.name,
          newAdminId: result.newAdminId,
          conversation: result.conversation,
        });
        socketRef?.current?.emit("group:update", {
          conversationId: activeConversation._id,
          conversation: result.conversation,
        });
        toast.success("Left the group. Admin transferred automatically.");
      } else {
        socketRef?.current?.emit("group:leave", {
          conversationId: activeConversation._id,
          userId: user._id,
          userName: user.name,
        });
        toast.success("Left the group");
      }
      onClose();
    } catch {
      toast.error("Failed to leave group");
    }
  };

  const adminId = activeConversation?.groupAdmin?._id || activeConversation?.groupAdmin;

  return (
    <div className={styles.overlay}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}><FiSettings size={15} /> Group Settings</h3>
          <button className={styles.close} onClick={onClose}><FiX size={17} /></button>
        </div>

        <div className={styles.body}>
          {/* Avatar + Name */}
          <div className={styles.avatarSection}>
            <div className={styles.avatarWrap} onClick={() => isAdmin && fileRef.current?.click()}>
              <div className="avatar" style={{ width: 72, height: 72, fontSize: 22 }}>
                {avatarPreview
                  ? <img src={avatarPreview} alt="group" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
                  : getInitials(groupName || activeConversation?.groupName)}
              </div>
              {isAdmin && <div className={styles.cameraOverlay}><FiCamera size={16} /></div>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleAvatarChange} />
          </div>

          {isAdmin && (
            <div className={styles.field}>
              <label className={styles.label}>Group Name</label>
              <input
                className={styles.input}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Enter group name"
              />
            </div>
          )}

          {/* Members */}
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <span>Members ({activeConversation?.participants?.length})</span>
            </div>
            <div className={styles.memberList}>
              {activeConversation?.participants?.map((p) => {
                const pId = p._id || p;
                const pName = p.name || "Member";
                const isThisAdmin = pId === adminId || p?._id === adminId;
                const isSelf = pId === user._id;
                return (
                  <div key={pId} className={styles.member}>
                    <div className="avatar" style={{ width: 34, height: 34, fontSize: 12, flexShrink: 0 }}>
                      {p.avatar ? <img src={p.avatar} alt={pName} style={{ width: "100%", height: "100%", borderRadius: "50%" }} /> : getInitials(pName)}
                    </div>
                    <div className={styles.memberInfo}>
                      <span className={styles.memberName}>{pName}{isSelf ? " (you)" : ""}</span>
                      {isThisAdmin && <span className={styles.adminBadge}><FiStar size={9} /> Admin</span>}
                    </div>
                    {isAdmin && !isSelf && !isThisAdmin && (
                      <div className={styles.memberActions}>
                        <button className={styles.memberBtn} onClick={() => handlePromote(pId)} title="Make admin"><FiStar size={12} /></button>
                        <button className={`${styles.memberBtn} ${styles.dangerBtn}`} onClick={() => handleRemove(pId)} title="Remove"><FiUserMinus size={12} /></button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className={styles.footer}>
            {isAdmin && (
              <button className={styles.saveBtn} onClick={handleSave} disabled={loading}>
                {loading ? "Saving…" : "Save Changes"}
              </button>
            )}
            <button className={styles.leaveBtn} onClick={handleLeave}>
              <FiLogOut size={14} /> Leave Group
            </button>
          </div>
        </div>
      </div>
    </div>

      {cropSrc && (
        <ImageCropModal
          src={cropSrc}
          onConfirm={handleCropConfirm}
          onCancel={() => setCropSrc(null)}
        />
      )}
  );
};

export default GroupAdminModal;
