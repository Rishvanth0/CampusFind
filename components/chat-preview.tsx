"use client";

import { useRef } from "react";
import { MessageCircle, Send, X } from "lucide-react";

export function ChatPreview({ title }: { title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <div className="report-actions">
      <button type="button" className="button button-secondary" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <MessageCircle size={18} aria-hidden="true" /> Chat
      </button>
      <dialog ref={dialog} className="chat-preview" aria-labelledby="chat-recipient">
        <header>
          <span className="avatar" aria-hidden="true">AM</span>
          <div>
            <strong id="chat-recipient">Alex Morgan</strong>
            <p>Demo chat · {title}</p>
          </div>
          <button type="button" aria-label="Close chat" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </header>
        <div className="chat-messages">
          <p>Hi! Thanks for reaching out about the report.</p>
          <p>Could we meet at the library help desk?</p>
          <p>Sure! I’ll be there at 2 pm.</p>
        </div>
        <footer>
          <input aria-label="Message" placeholder="Type a message…" />
          <button type="button" className="button button-primary" disabled aria-label="Send message (demo only)">
            <Send size={16} aria-hidden="true" /> Send
          </button>
        </footer>
      </dialog>
    </div>
  );
}
