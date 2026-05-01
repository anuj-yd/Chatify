# 💬 Chatify — Real-Time Chat Application (v2)

A full-stack MERN real-time chat app with 30+ features.

## Live Demo

https://chatify-connect.netlify.app/

---

## 🛠 Tech Stack

| Layer    | Technology                              |
|----------|-----------------------------------------|
| Frontend | React 18, React Router v6, Zustand      |
| Backend  | Node.js, Express.js                     |
| Database | MongoDB + Mongoose                      |
| Realtime | Socket.io                               |
| Auth     | JWT + bcrypt + httpOnly cookies         |
| Storage  | Cloudinary  — for images                |       
| Email    | Nodemailer + Gmail SMTP                 |

---

## ✅ All Features

### Auth
- Register with email verification OTP
- Login with JWT
- Two-Factor Authentication (email OTP)
- Logout with confirmation popup
- Dev mode: OTP shown in terminal if email not configured

### Profile
- Upload & crop profile picture
- Choose from preset avatars (DiceBear)
- Edit display name & bio
- Change password
- Last seen privacy toggle
- Enable/disable 2FA

### Messaging
- Send text messages
- Send images (compressed automatically)
- Send voice messages (record in browser)
- Send file attachments
- Reply to specific messages
- Forward messages to other chats
- Edit sent messages (shows "edited" label)
- Delete messages
- Copy message text
- Message reactions (emoji)
- Pin important messages
- Message search (Ctrl+K)
- Link preview for URLs
- Image lightbox (click to expand)

### Real-time
- Typing indicators
- Online/offline status with green dot
- Read receipts (✓ sent, ✓✓ read)
- Notification sound on new messages
- Unread message badge on sidebar
- Online join/leave activity in groups

### Groups
- Create group chats
- Group info panel
- Add/remove members
- Promote members to admin
- Leave group
- Group admin controls

### UI/UX
- Dark mode / Light mode toggle (saved to localStorage)
- Emoji picker with categories + search
- Scroll-to-bottom button
- Skeleton loading states
- Responsive sidebar with conversation search
- Message timestamp on hover

### Security
- End-to-end encryption (RSA-OAEP + AES-GCM)
- Block/unblock users
- Rate limiting on auth routes
- Input validation & error handling

---

## 🚀 Setup & Run

### 1. Extract zip and go to project folder
```bash
cd chatify
```

### 2. Backend setup
```bash
cd backend
npm install
cp .env.example .env
```

**Edit `backend/.env`** — fill in at minimum:
```env
MONGO_URI=mongodb+srv://yourUser:yourPass@cluster0.xxxxx.mongodb.net/chatify?retryWrites=true&w=majority
JWT_SECRET=any_long_random_string_here
```

Start backend:
```bash
npm start
```

### 3. Frontend setup
```bash
cd ../frontend
npm install
npm run dev
```

### 4. Open browser
```
http://localhost:3000
```

---

## 🔑 Environment Variables

### Required (backend)
| Variable | Description |
|----------|-------------|
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Any random string (min 32 chars) |

### Optional (backend)
| Variable | Description |
|----------|-------------|
| `CLOUDINARY_*` | For profile photo & image uploads |
| `EMAIL_USER` | Gmail address for OTP emails |
| `EMAIL_PASS` | Gmail App Password (16 chars) |

> **Without Cloudinary:** App runs fine but image upload is disabled  
> **Without Email:** OTP code is printed in the terminal (dev mode)

---

## 🧪 How to Test Features

| Feature | How to test |
|---------|------------|
| Register | Go to `/register`, create account |
| Email OTP | Check terminal for OTP code (dev mode) |
| Login | Go to `/login` |
| 2FA | Enable in Profile → logout → login again |
| Chat | Open two browser windows, chat between accounts |
| Voice message | Click mic icon in chat input |
| Reply | Hover message → reply icon |
| React | Hover message → emoji icon |
| Pin message | Hover message → pin icon |
| Search | Press `Ctrl+K` inside a chat |
| Dark mode | Moon icon in sidebar header |
| Group chat | Click pencil icon → Group tab |
| Block user | Open user info panel → Block |

---

## 📡 API Endpoints

### Auth — `/api/auth`
| Method | Route | Description |
|--------|-------|-------------|
| POST | `/register` | Register + send OTP |
| POST | `/verify-email` | Verify email OTP |
| POST | `/resend-otp` | Resend verification OTP |
| POST | `/login` | Login |
| POST | `/verify-2fa` | Verify 2FA OTP |
| POST | `/logout` | Logout |
| GET | `/me` | Get current user |
| PUT | `/update-profile` | Update profile |
| POST | `/toggle-2fa` | Toggle 2FA on/off |
| PUT | `/public-key` | Save E2E public key |

### Conversations — `/api/conversations`
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/` | Get all conversations |
| POST | `/` | Get or create 1-on-1 |
| POST | `/group` | Create group |
| PUT | `/:id` | Update group name/avatar |
| DELETE | `/:id` | Delete conversation |
| POST | `/:id/pin/:messageId` | Toggle pin message |
| DELETE | `/:id/leave` | Leave group |
| POST | `/:id/participants` | Add member |
| DELETE | `/:id/participants/:userId` | Remove member |
| POST | `/:id/promote/:userId` | Promote to admin |
| DELETE | `/:id/clear` | Clear chat history |

### Messages — `/api/messages`
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/:conversationId` | Get messages |
| POST | `/` | Send message |
| POST | `/voice` | Send voice message |
| PUT | `/:id` | Edit message |
| DELETE | `/:id` | Delete message |
| POST | `/:id/react` | Add/remove reaction |
| POST | `/:id/forward` | Forward message |

### Users — `/api/users`
| Method | Route | Description |
|--------|-------|-------------|
| GET | `/search?q=` | Search users |
| GET | `/friends` | Get friends |
| GET | `/:id` | Get user by ID |
| POST | `/block/:id` | Block user |
| DELETE | `/block/:id` | Unblock user |
---

Built with ❤️ using the MERN stack
